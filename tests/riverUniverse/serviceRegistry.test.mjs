import test from "node:test";
import assert from "node:assert/strict";
import {
  RIVER_UNIVERSE_SERVICES,
  assertValidRiverUniverseRegistry,
  getRiverUniverseService,
  listRiverUniverseServices,
  validateRiverUniverseRegistry
} from "../../lib/riverUniverse/serviceRegistry.mjs";

const service = (id, dependsOn = []) => ({
  id,
  name: id,
  layer: "services",
  status: "planned",
  exposure: "public-planned",
  dataClass: "public",
  dependsOn,
  purpose: "test service"
});

test("the initial River Universe service registry is valid and acyclic", () => {
  assert.equal(assertValidRiverUniverseRegistry(), true);
  assert.equal(validateRiverUniverseRegistry().valid, true);
  assert.ok(RIVER_UNIVERSE_SERVICES.length >= 15);
});

test("service identifiers are unique and lookup is deterministic", () => {
  const ids = RIVER_UNIVERSE_SERVICES.map(entry => entry.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(getRiverUniverseService("river-ai")?.name, "River AI");
  assert.equal(getRiverUniverseService("not-a-service"), null);
});

test("registry filters by layer and maturity without mutating the source", () => {
  assert.ok(listRiverUniverseServices({ layer: "intelligence" }).every(entry => entry.layer === "intelligence"));
  assert.ok(listRiverUniverseServices({ status: "prototype" }).every(entry => entry.status === "prototype"));
  assert.ok(Object.isFrozen(RIVER_UNIVERSE_SERVICES));
  assert.ok(Object.isFrozen(RIVER_UNIVERSE_SERVICES[0].dependsOn));
});

test("registry rejects duplicate identifiers and unknown dependencies", () => {
  const result = validateRiverUniverseRegistry([service("river-one"), service("river-one", ["missing-service"])]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.includes("duplicate_id:river-one"));
  assert.ok(result.errors.includes("unknown_dependency:river-one:missing-service"));
});

test("registry rejects dependency cycles", () => {
  const result = validateRiverUniverseRegistry([service("river-one", ["river-two"]), service("river-two", ["river-one"])]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.startsWith("dependency_cycle:")));
});

test("registry rejects malformed exposure, status and dependency data", () => {
  const invalid = { ...service("river-invalid"), status: "live", exposure: "internet-wide", dependsOn: ["river-invalid", "river-invalid"] };
  const result = validateRiverUniverseRegistry([invalid]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.includes("service_0_invalid_status"));
  assert.ok(result.errors.includes("service_0_invalid_exposure"));
  assert.ok(result.errors.includes("service_0_duplicate_dependencies"));
  assert.ok(result.errors.includes("self_dependency:river-invalid"));
});
