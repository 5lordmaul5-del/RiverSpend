// RC-169: approvals are bound to actor references and roles derived from verified identity claims.
import { createHmac, timingSafeEqual, createHash, randomBytes } from "node:crypto";
import path from "node:path";
import { exactDataObject } from "./engine.mjs";
import { storeApprovalForLifecycleAtomic, consumeApprovalAndTransitionAtomic } from "./rc17-atomic-lifecycle.mjs";

const BINDING_KEYS = ["jobId", "projectId", "profile", "target", "commit", "digest"];
const ROLES = new Set(["owner", "admin", "operator", "auditor", "viewer"]);
const APPROVAL_ROLES = new Set(["owner", "admin", "operator"]);

function normalizeBinding(input) {
  const data = exactDataObject(input, BINDING_KEYS);
  if (!data || typeof data.jobId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(data.jobId) ||
      data.projectId !== "riverspend" || !["node-static", "node-tests"].includes(data.profile) ||
      data.target !== "staging" || typeof data.commit !== "string" || !/^[a-f0-9]{40}$/i.test(data.commit) ||
      typeof data.digest !== "string" || !/^[a-f0-9]{64}$/i.test(data.digest)) return null;
  return Object.freeze({ jobId: data.jobId, projectId: data.projectId, profile: data.profile, target: data.target,
    commit: data.commit.toLowerCase(), digest: data.digest.toLowerCase() });
}

function snapshotApprovalActor(input, errorCode) {
  try {
    const data = exactDataObject(input, ["actorRef", "roles"]);
    if (!data || typeof data.actorRef !== "string" || !/^[a-f0-9]{64}$/i.test(data.actorRef) ||
        !Array.isArray(data.roles) || Object.getPrototypeOf(data.roles) !== Array.prototype ||
        Object.getOwnPropertySymbols(data.roles).length) throw new Error();
    const keys = Reflect.ownKeys(data.roles);
    if (data.roles.length < 1 || data.roles.length > 5 || keys.length !== data.roles.length + 1 || !keys.includes("length")) throw new Error();
    const roles = [];
    for (let i = 0; i < data.roles.length; i++) {
      const descriptor = Object.getOwnPropertyDescriptor(data.roles, String(i));
      if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, "value") ||
          typeof descriptor.value !== "string" || !ROLES.has(descriptor.value)) throw new Error();
      roles.push(descriptor.value);
    }
    const normalizedRoles = [...new Set(roles)].sort();
    if (normalizedRoles.length !== roles.length || !normalizedRoles.some(role => APPROVAL_ROLES.has(role))) throw new Error();
    return Object.freeze({ actorRef: data.actorRef.toLowerCase(), roles: Object.freeze(normalizedRoles) });
  } catch {
    throw new Error(errorCode);
  }
}

const canonical = binding => JSON.stringify(normalizeBinding(binding));
const signature = (secret, payload) => createHmac("sha256", secret).update(payload).digest("hex");
const tokenId = token => createHash("sha256").update(token).digest("hex");

export function approvalPayload(binding, expiresAt, nonce, approverActor) {
  const normalized = normalizeBinding(binding);
  const actor = snapshotApprovalActor(approverActor, "invalid_approval_actor");
  if (!normalized || !Number.isSafeInteger(expiresAt) || expiresAt <= 0 || typeof nonce !== "string" || !/^[a-f0-9]{64}$/.test(nonce)) {
    throw new Error("invalid_approval_payload");
  }
  return JSON.stringify([normalized, expiresAt, nonce, actor.actorRef, actor.roles]);
}

export async function issueApproval({ storeDir, binding, secret, ttlMs = 300000, approverActor } = {}) {
  const normalized = normalizeBinding(binding);
  if (!normalized || typeof storeDir !== "string" || !storeDir.trim() || typeof secret !== "string" ||
      secret.length < 32 || secret.startsWith("CHANGE_ME") || !Number.isSafeInteger(ttlMs) || ttlMs < 1000 || ttlMs > 3600000) {
    throw new Error("invalid_approval_request");
  }
  const actor = snapshotApprovalActor(approverActor, "invalid_approval_actor");
  const expiresAt = Date.now() + ttlMs, nonce = randomBytes(32).toString("hex");
  const token = signature(secret, approvalPayload(normalized, expiresAt, nonce, actor));
  await storeApprovalForLifecycleAtomic(path.join(storeDir, "lifecycle.json"), {
    tokenId: tokenId(token), jobId: normalized.jobId, binding: normalized, expiresAt, nonce,
    approver: actor.actorRef, approverRoles: actor.roles
  });
  return { token, expiresAt, binding: normalized, approverActorRef: actor.actorRef, approverRoles: actor.roles };
}

export async function consumeApproval({ storeDir, binding, secret, token, consumerActor } = {}) {
  const normalized = normalizeBinding(binding);
  if (!normalized || typeof storeDir !== "string" || !storeDir.trim() || typeof secret !== "string" ||
      secret.length < 32 || secret.startsWith("CHANGE_ME") || typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) {
    throw new Error("invalid_approval");
  }
  const actor = snapshotApprovalActor(consumerActor, "invalid_consumer_actor");
  const id = tokenId(token);
  return consumeApprovalAndTransitionAtomic(path.join(storeDir, "lifecycle.json"), {
    tokenId: id, binding: normalized, consumerActorRef: actor.actorRef, consumerRoles: actor.roles,
    verifyApproval(record) {
      const recordBinding = normalizeBinding(record.binding);
      let recordActor;
      try { recordActor = snapshotApprovalActor({ actorRef: record.approver, roles: record.approverRoles }, "invalid_approval_record"); }
      catch { return false; }
      if (!recordBinding || canonical(recordBinding) !== canonical(normalized)) return false;
      let expected;
      try { expected = signature(secret, approvalPayload(recordBinding, record.expiresAt, record.nonce, recordActor)); }
      catch { return false; }
      const actual = Buffer.from(token), wanted = Buffer.from(expected);
      return actual.length === wanted.length && timingSafeEqual(actual, wanted);
    }
  });
}
