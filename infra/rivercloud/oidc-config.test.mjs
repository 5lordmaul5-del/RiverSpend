import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, chmod, rm, symlink, link, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseEnvText, validateRiverCloudOidcConfig, validateEnvFile } from "./oidc-config.mjs";

const secret = Buffer.alloc(32, 7).toString("base64");
const fixture = {
  RIVERCLOUD_DOMAIN: "cloud.rivercloud-demo.net",
  RIVERCLOUD_OIDC_ISSUER_URL: "https://identity.rivercloud-demo.net/oidc",
  RIVERCLOUD_OIDC_CLIENT_ID: "rivercloud-test-client",
  RIVERCLOUD_OIDC_CLIENT_SECRET: "test-only-client-secret-16-plus",
  RIVERCLOUD_OIDC_EMAIL_DOMAINS: "rivercloud-demo.net",
  RIVERCLOUD_OIDC_ALLOWED_GROUPS: "RiverCloudOperators,RiverCloudAuditors",
  RIVERCLOUD_OIDC_GROUPS_CLAIM: "groups",
  RIVERCLOUD_OAUTH2_PROXY_COOKIE_SECRET: secret,
  RIVERCLOUD_ACTOR_PSEUDONYM_SECRET: secret
};

test("accepts a syntactically valid provider-independent fixture without exposing secrets", () => {
  const result = validateRiverCloudOidcConfig(fixture);
  assert.equal(result.ok, true);
  assert.deepEqual(result.summary, { domain: fixture.RIVERCLOUD_DOMAIN, issuer: "https://identity.rivercloud-demo.net/oidc", allowedGroups: 2, allowedEmailDomains: 1, groupsClaim: "groups" });
  assert.doesNotMatch(JSON.stringify(result), /test-only-client-secret|[A-Za-z0-9+/]{43}=/);
});

test("rejects reserved placeholder domain and issuer, credentials, query and non-HTTPS issuer", () => {
  for (const issuer of ["http://identity.rivercloud-demo.net", "https://user:pass@identity.rivercloud-demo.net", "https://identity.rivercloud-demo.net?x=1", "https://issuer.example.com/oidc"]) {
    assert.equal(validateRiverCloudOidcConfig({ ...fixture, RIVERCLOUD_OIDC_ISSUER_URL: issuer }).ok, false);
  }
  assert.equal(validateRiverCloudOidcConfig({ ...fixture, RIVERCLOUD_DOMAIN: "cloud.example.com" }).ok, false);
});

test("rejects placeholder and malformed secrets, duplicate or broad group allowlists", () => {
  assert.ok(validateRiverCloudOidcConfig({ ...fixture, RIVERCLOUD_OAUTH2_PROXY_COOKIE_SECRET: "CHANGE_ME" }).errors.includes("cookie_secret_must_be_32_byte_base64"));
  assert.ok(validateRiverCloudOidcConfig({ ...fixture, RIVERCLOUD_ACTOR_PSEUDONYM_SECRET: "short" }).errors.includes("actor_pseudonym_secret_must_be_32_byte_base64"));
  assert.ok(validateRiverCloudOidcConfig({ ...fixture, RIVERCLOUD_OIDC_ALLOWED_GROUPS: "RiverCloudOperators,RiverCloudOperators" }).errors.includes("allowed_groups_list_invalid"));
  assert.ok(validateRiverCloudOidcConfig({ ...fixture, RIVERCLOUD_OIDC_ALLOWED_GROUPS: "*" }).errors.includes("allowed_groups_invalid"));
  assert.ok(validateRiverCloudOidcConfig({ ...fixture, RIVERCLOUD_OIDC_EMAIL_DOMAINS: "*" }).errors.includes("email_domains_invalid"));
});


test("RC-162 rejects accessors, hidden, symbol and non-data config entries without getter invocation", () => {
  let calls = 0;
  const hostile = { ...fixture };
  Object.defineProperty(hostile, "RIVERCLOUD_DOMAIN", { enumerable: true, get() { calls++; return fixture.RIVERCLOUD_DOMAIN; } });
  assert.equal(validateRiverCloudOidcConfig(hostile).errors[0], "env_object_invalid");
  assert.equal(calls, 0);

  const hidden = { ...fixture };
  Object.defineProperty(hidden, "HIDDEN", { value: "x", enumerable: false });
  assert.equal(validateRiverCloudOidcConfig(hidden).errors[0], "env_object_invalid");

  const symbols = { ...fixture };
  symbols[Symbol("hidden")] = "x";
  assert.equal(validateRiverCloudOidcConfig(symbols).errors[0], "env_object_invalid");

  const nonString = { ...fixture, EXTRA: 1 };
  assert.equal(validateRiverCloudOidcConfig(nonString).errors[0], "env_object_invalid");

  const inherited = Object.create({ EXTRA: "x" });
  Object.assign(inherited, fixture);
  assert.equal(validateRiverCloudOidcConfig(inherited).errors[0], "env_object_invalid");

  const oversized = { ...fixture };
  for (let i = 0; i < 120; i++) oversized["EXTRA_" + i] = "x";
  assert.equal(validateRiverCloudOidcConfig(oversized).errors[0], "env_object_invalid");

  const nullPrototype = Object.assign(Object.create(null), fixture);
  assert.equal(validateRiverCloudOidcConfig(nullPrototype).ok, true);
});

test("RC-163 bounds OIDC config snapshots by total UTF-8 bytes and environment key syntax", () => {
  assert.equal(validateRiverCloudOidcConfig(fixture).ok, true);

  const oversizedAscii = { ...fixture, UNUSED: "x".repeat(16_384) };
  assert.equal(validateRiverCloudOidcConfig(oversizedAscii).errors[0], "env_object_invalid");

  const oversizedUtf8 = { ...fixture, UNUSED: "€".repeat(5_500) };
  assert.equal(validateRiverCloudOidcConfig(oversizedUtf8).errors[0], "env_object_invalid");

  const invalidKey = { ...fixture, ["BAD KEY"]: "x" };
  assert.equal(validateRiverCloudOidcConfig(invalidKey).errors[0], "env_object_invalid");

  const overlongKey = { ...fixture, ["A".repeat(129)]: "x" };
  assert.equal(validateRiverCloudOidcConfig(overlongKey).errors[0], "env_object_invalid");

  const multiline = { ...fixture, UNUSED: "first\nsecond" };
  assert.equal(validateRiverCloudOidcConfig(multiline).errors[0], "env_object_invalid");

  const nulValue = { ...fixture, UNUSED: "first\0second" };
  assert.equal(validateRiverCloudOidcConfig(nulValue).errors[0], "env_object_invalid");
});

test("strict env parser rejects duplicate keys, malformed lines and oversized files", () => {
  assert.equal(parseEnvText("A=1\nA=2").errors[0], "env_duplicate_key_A");
  assert.equal(parseEnvText("bad line").ok, false);
  assert.equal(parseEnvText("A=" + "x".repeat(17_000)).ok, false);
  assert.equal(parseEnvText("A=\"value\"\nB='other'").ok, true);
});

test("env-file validation requires a regular private file and never follows symlinks", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "rivercloud-config-"));
  try {
    const file = path.join(dir, "private.env");
    await writeFile(file, Object.entries(fixture).map(([k,v])=>k+"="+v).join("\n"), { mode: 0o600 });
    await chmod(file, 0o600);
    assert.equal((await validateEnvFile(file)).ok, true);
    await chmod(file, 0o644);
    assert.equal((await validateEnvFile(file)).errors[0], "env_file_permissions_not_private");
    await chmod(file, 0o600);
    const symlinkPath = path.join(dir, "link.env");
    await symlink(file, symlinkPath);
    assert.equal((await validateEnvFile(symlinkPath)).errors[0], "env_file_not_regular");

    const hardlinkPath = path.join(dir, "hardlink.env");
    await link(file, hardlinkPath);
    assert.equal((await validateEnvFile(file)).errors[0], "env_file_link_count_invalid");
    await rm(hardlinkPath);

    await writeFile(file, Buffer.concat([
      Buffer.from(Object.entries(fixture).map(([k,v])=>k+"="+v).join("\\n")),
      Buffer.from([0xff])
    ]));
    await chmod(file, 0o600);
    assert.equal((await validateEnvFile(file)).errors[0], "env_file_encoding_invalid");

    await writeFile(file, "x".repeat(16_385), { mode: 0o600 });
    await chmod(file, 0o600);
    assert.equal((await validateEnvFile(file)).errors[0], "env_file_size_invalid");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("placeholder .env example fails config validation and bootstrap wires validation before compose up", async () => {
  const example = await readFile(new URL("./.env.example", import.meta.url), "utf8");
  const parsed = parseEnvText(example);
  assert.equal(parsed.ok, true);
  assert.equal(validateRiverCloudOidcConfig(parsed.env).ok, false);
  const bootstrap = await readFile(new URL("./bootstrap.sh", import.meta.url), "utf8");
  assert.match(bootstrap, /command -v node/);
  assert.match(bootstrap, /chmod 600 \.env/);
  assert.ok(bootstrap.includes("docker compose --env-file .env config >/dev/null"));
  assert.match(bootstrap, /node \.\/oidc-config\.mjs \.env/);
  assert.ok(bootstrap.indexOf("node ./oidc-config.mjs .env") < bootstrap.indexOf("docker compose --env-file .env up -d"));
  assert.ok(bootstrap.indexOf("docker compose --env-file .env config >/dev/null") < bootstrap.indexOf("docker compose --env-file .env up -d"));
});

test("Compose trust boundary keeps public ingress, OIDC proxy and API on distinct peers", async () => {
  const compose = await readFile(new URL("./docker-compose.yml", import.meta.url), "utf8");
  const caddy = await readFile(new URL("./Caddyfile", import.meta.url), "utf8");
  const services = [...compose.matchAll(/^  ([a-z0-9-]+):\n([\s\S]*?)(?=^  [a-z0-9-]+:\n|^networks:\n|^volumes:\n)/gm)].map(match => ({ name: match[1], body: match[2] }));
  const block = name => services.find(service => service.name === name)?.body || "";
  const apiBlock = block("rivercloud-api"), proxyBlock = block("oauth2-proxy"), caddyBlock = block("caddy");
  assert.match(caddyBlock, /ports:/);
  assert.doesNotMatch(proxyBlock, /ports:/);
  assert.doesNotMatch(apiBlock, /ports:/);
  assert.match(proxyBlock, /ipv4_address: 172\.31\.250\.3/);
  assert.match(apiBlock, /RIVERCLOUD_TRUSTED_PROXY_IP: 172\.31\.250\.3/);
  assert.match(proxyBlock, /OAUTH2_PROXY_TRUSTED_PROXY_IPS: 172\.30\.250\.2\/32/);
  assert.match(compose, /rivercloud-api:\n\s+name: rivercloud-api\n\s+internal: true/);
  assert.match(caddy, /reverse_proxy oauth2-proxy:4180/);
});