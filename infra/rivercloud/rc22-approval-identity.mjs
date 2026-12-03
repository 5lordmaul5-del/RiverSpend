// RC-22: approval helpers require claims that passed the RC-13 identity gate.
// This wrapper is not a JWT/OIDC verifier or an API route; callers must supply claims
// from a trusted provider-verification step and a verifier callback that checks provenance.
import { createHmac } from "node:crypto";
import { validateIdentityClaims, hasPermission } from "./rc13-identity.mjs";
import { issueApproval, consumeApproval } from "./approval-bound.mjs";

function requireActorPseudonymSecret(secret) {
  if (typeof secret !== "string" || secret.length < 32 || secret.startsWith("CHANGE_ME")) throw new Error("actor_pseudonym_secret_required");
  return secret;
}
function createActorRef(issuer, subject, secret) {
  return createHmac("sha256", secret).update("rivercloud-actor-v1\0").update(issuer).update("\0").update(subject).digest("hex");
}
function requireApprovalActor(claims, identityOptions) {
  if (!identityOptions || typeof identityOptions !== "object" || typeof identityOptions.verifyIssuer !== "function") throw new Error("verified_identity_required");
  const result = validateIdentityClaims(claims, identityOptions);
  if (!result.ok) throw new Error("identity_rejected:" + result.reason);
  if (!hasPermission(result.actor, "approve_jobs")) throw new Error("approval_permission_denied");
  return result.actor;
}

export async function issueApprovalForIdentity({ claims, identityOptions, storeDir, binding, secret, actorPseudonymSecret, ttlMs = 300000 } = {}) {
  const actor = requireApprovalActor(claims, identityOptions);
  const actorRef = createActorRef(actor.issuer, actor.subject, requireActorPseudonymSecret(actorPseudonymSecret));
  const issued = await issueApproval({ storeDir, binding, secret, ttlMs, approverActor: { actorRef, roles: actor.roles } });
  return { ...issued, approverIdentity: { issuer: actor.issuer, subject: actor.subject } };
}

export async function consumeApprovalForIdentity({ claims, identityOptions, storeDir, binding, secret, token, actorPseudonymSecret } = {}) {
  const actor = requireApprovalActor(claims, identityOptions);
  const actorRef = createActorRef(actor.issuer, actor.subject, requireActorPseudonymSecret(actorPseudonymSecret));
  const consumed = await consumeApproval({ storeDir, binding, secret, token, consumerActor: { actorRef, roles: actor.roles } });
  return { ...consumed, consumer: { issuer: actor.issuer, subject: actor.subject } };
}
