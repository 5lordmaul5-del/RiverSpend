import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root=path.dirname(fileURLToPath(import.meta.url));
const compose=await readFile(path.join(root,"docker-compose.yml"),"utf8");
const dockerfile=await readFile(path.join(root,"Dockerfile"),"utf8");
const apiSource=await readFile(path.join(root,"rc34-proxy-api.mjs"),"utf8");
const workflow=await readFile(path.join(root,"../../.github/workflows/rivercloud-tests.yml"),"utf8");
const services=[...compose.matchAll(/^  ([a-z0-9-]+):\n([\s\S]*?)(?=^  [a-z0-9-]+:\n|^networks:\n|^volumes:\n)/gm)].map(m=>({name:m[1],body:m[2]}));
const block=name=>services.find(s=>s.name===name)?.body||"";

test("RC-35 API container uses an immutable Node base and a non-root entrypoint",()=>{
 assert.match(dockerfile,/FROM node:22\.23\.5-alpine3\.23@sha256:[a-f0-9]{64}/);
 assert.match(dockerfile,/USER node/);
 assert.match(dockerfile,/CMD \["node", "\/app\/infra\/rivercloud\/rc34-proxy-api\.mjs"\]/);
 assert.doesNotMatch(dockerfile,/COPY\s+\.\s+/);
 for(const name of ["rc34-proxy-api.mjs","oidc-jwt.mjs","json-duplicate-keys.mjs","queue.mjs","engine.mjs","rc11-state.mjs","rc13-identity.mjs"]) assert.match(dockerfile,new RegExp(name));
});

test("RC-165/172 API image requires fixed Alpine OpenSSL and BusyBox packages before dropping privileges",()=>{
 const upgrade=dockerfile.slice(dockerfile.indexOf("RUN apk add --no-cache --upgrade"),dockerfile.indexOf("WORKDIR /app"));
 for(const requirement of ["libcrypto3>=3.5.10-r0","libssl3>=3.5.10-r0","busybox>=1.37.0-r31","busybox-binsh>=1.37.0-r31","ssl_client>=1.37.0-r31"]) {
  assert.ok(upgrade.includes(requirement),"API image must require fixed OS package: "+requirement);
 }
 assert.ok(dockerfile.indexOf("RUN apk add --no-cache --upgrade")<dockerfile.indexOf("USER node"),"OS package remediation must happen before the non-root runtime");
});

test("RC-35 API is reachable only through the internal path-mapped proxy",()=>{
 const proxy=block("oauth2-proxy"),api=block("rivercloud-api");
 assert.match(proxy,/OAUTH2_PROXY_UPSTREAMS:.*rivercloud-api:8788\/api\//);
 assert.match(proxy,/rivercloud-api:/);
 assert.match(api,/rivercloud-api:/);
 assert.doesNotMatch(api,/ports:/);
 assert.match(api,/RIVERCLOUD_TRUSTED_PROXY_IP: 172\.31\.250\.3/);
 assert.match(api,/RIVERCLOUD_ACTOR_ISSUER: \$\{RIVERCLOUD_OIDC_ISSUER_URL\}/);
 assert.match(api,/RIVERCLOUD_OIDC_AUDIENCE: \$\{RIVERCLOUD_OIDC_CLIENT_ID\}/);
 assert.match(api,/RIVERCLOUD_OIDC_GROUPS_CLAIM: \$\{RIVERCLOUD_OIDC_GROUPS_CLAIM\}/);
 assert.match(api,/RIVERCLOUD_API_HOST: 0\.0\.0\.0/);
 assert.match(api,/RIVERCLOUD_API_PORT: "8788"/);
});

test("RC-35 API storage is persistent and root filesystem is read-only",()=>{
 const api=block("rivercloud-api");
 assert.match(api,/queue_data:\/data/);
 assert.match(api,/read_only: true/);
 assert.match(api,/cap_drop:\n\s+- ALL/);
 assert.match(api,/no-new-privileges:true/);
});

test("RC-35 public and internal networks are separated",()=>{
 const caddy=block("caddy"),demo=block("rivercloud-demo");
 assert.match(caddy,/rivercloud-public:/);
 assert.doesNotMatch(caddy,/rivercloud-api:/);
 assert.match(demo,/rivercloud-api:/);
 assert.match(compose,/rivercloud-api:\n\s+name: rivercloud-api\n\s+internal: true/);
 assert.match(compose,/rivercloud-public:\n\s+name: rivercloud-public/);
});

test("RC-54 proxy peer defaults and Compose override match the private API network",()=>{
 assert.ok(apiSource.includes('trustedProxyAddress = "172.31.250.3"'));
 assert.ok(apiSource.includes('RIVERCLOUD_TRUSTED_PROXY_IP || "172.31.250.3"'));
 assert.ok(compose.includes("RIVERCLOUD_TRUSTED_PROXY_IP: 172.31.250.3"));
});

test("RC-62 API image initializes the queue data volume with private permissions",()=>{assert.match(dockerfile,/RUN mkdir -p \/data && chown node:node \/data && chmod 700 \/data/);});

test("RC-154 OAuth2 Proxy strips spoofable identity headers and forwards only its signed ID token",()=>{
 const proxy=block("oauth2-proxy");
 assert.match(proxy,/OAUTH2_PROXY_SKIP_AUTH_STRIP_HEADERS: "true"/);
 assert.match(proxy,/OAUTH2_PROXY_PASS_AUTHORIZATION_HEADER: "true"/);
 assert.match(proxy,/OAUTH2_PROXY_PASS_USER_HEADERS: "false"/);
 assert.match(proxy,/OAUTH2_PROXY_PASS_BASIC_AUTH: "false"/);
 assert.match(proxy,/OAUTH2_PROXY_SET_XAUTHREQUEST: "false"/);
 assert.ok(proxy.includes("OAUTH2_PROXY_TRUSTED_PROXY_IPS: 172.30.250.2/32"));
});

test("RC-155 OIDC nonce verification is explicitly enabled rather than skipped by OAuth2 Proxy defaults",()=>{
 const proxy=block("oauth2-proxy");
 assert.match(proxy,/OAUTH2_PROXY_INSECURE_OIDC_SKIP_NONCE: \"false\"/);
 assert.doesNotMatch(proxy,/OAUTH2_PROXY_INSECURE_OIDC_SKIP_NONCE: \"true\"/);
});

// RC-157: enforce browser transport downgrade protection on the HTTPS ingress.
test("RC-157 Caddy ingress sets one-year HSTS without implicitly covering other subdomains",async()=>{
 const caddyfile=await readFile(path.join(root,"Caddyfile"),"utf8");
 assert.match(caddyfile,/^\s*Strict-Transport-Security \"max-age=31536000\"\s*$/m);
 assert.doesNotMatch(caddyfile,/Strict-Transport-Security[^\n]*includeSubDomains/i);
});

test("RC-158 CI loopback smoke uses only a reserved test issuer",()=>{
 assert.match(workflow,/RIVERCLOUD_ACTOR_ISSUER=https:\/\/issuer\.example\.test/);
 assert.doesNotMatch(workflow,/RIVERCLOUD_ACTOR_ISSUER=https:\/\/issuer\.example\.com/);
});

// RC-164: only the API container receives OIDC discovery/JWKS egress.
test("RC-164 API alone receives issuer JWKS egress and ingress services do not",()=>{
 const api=block("rivercloud-api"),proxy=block("oauth2-proxy"),caddy=block("caddy"),demo=block("rivercloud-demo");
 assert.match(api,/rivercloud-oidc-egress:/);
 assert.match(compose,/rivercloud-oidc-egress:\n\s+name: rivercloud-oidc-egress/);
 assert.match(compose,/subnet: 172\.29\.250\.0\/24/);
 assert.equal((proxy.match(/OAUTH2_PROXY_SET_XAUTHREQUEST:/g)||[]).length,1);
 assert.doesNotMatch(proxy,/rivercloud-oidc-egress:/);
 assert.doesNotMatch(caddy,/rivercloud-oidc-egress:/);
 assert.doesNotMatch(demo,/rivercloud-oidc-egress:/);
});

test("RC-159 OAuth2 Proxy session cookie is host-only and hardened",()=>{
 const proxy=block("oauth2-proxy");
 assert.match(proxy,/OAUTH2_PROXY_COOKIE_NAME: "__Host-rivercloud"/);
 assert.match(proxy,/OAUTH2_PROXY_COOKIE_PATH: "\/"/);
 assert.match(proxy,/OAUTH2_PROXY_COOKIE_SECURE: "true"/);
 assert.match(proxy,/OAUTH2_PROXY_COOKIE_HTTPONLY: "true"/);
 assert.match(proxy,/OAUTH2_PROXY_COOKIE_SAMESITE: lax/);
 assert.doesNotMatch(proxy,/OAUTH2_PROXY_COOKIE_DOMAIN:/);
});
