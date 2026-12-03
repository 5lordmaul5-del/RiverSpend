import test from "node:test";
import assert from "node:assert/strict";
import { validateGroupRoleMap } from "./rc34-group-role-map.mjs";

test("RC-160 rejects accessors without invoking them", () => {
  let calls = 0;
  const hostile = {};
  Object.defineProperty(hostile, "operator", { enumerable: true, get() { calls++; return "operator"; } });
  assert.throws(() => validateGroupRoleMap(hostile), /invalid_group_role_map/);
  assert.equal(calls, 0);
});

test("RC-160 accepts plain and null-prototype data maps", () => {
  assert.deepEqual([...validateGroupRoleMap({ operator: "operator", viewer: "viewer" })], [["operator", "operator"], ["viewer", "viewer"]]);
  const nullProto = Object.create(null);
  nullProto.auditor = "auditor";
  assert.deepEqual([...validateGroupRoleMap(nullProto)], [["auditor", "auditor"]]);
});

test("RC-160 accepts Map using intrinsic iterator and rejects malformed maps", () => {
  const map = new Map([["admin", "admin"]]);
  map.entries = () => { throw new Error("overridden"); };
  assert.deepEqual([...validateGroupRoleMap(map)], [["admin", "admin"]]);
  assert.throws(() => validateGroupRoleMap([]), /invalid_group_role_map/);
  assert.throws(() => validateGroupRoleMap(Object.create({ operator: "operator" })), /invalid_group_role_map/);
  const symbolMap = { operator: "operator" };
  symbolMap[Symbol("hidden")] = "viewer";
  assert.throws(() => validateGroupRoleMap(symbolMap), /invalid_group_role_map/);
  const nonEnumerable = {};
  Object.defineProperty(nonEnumerable, "operator", { value: "operator", enumerable: false });
  assert.throws(() => validateGroupRoleMap(nonEnumerable), /invalid_group_role_map/);
  assert.throws(() => validateGroupRoleMap({ operator: "root" }), /invalid_group_role_map/);
  assert.throws(() => validateGroupRoleMap({ [String.fromCharCode(10)]: "operator" }), /invalid_group_role_map/);
  assert.throws(() => validateGroupRoleMap(Object.fromEntries(Array.from({ length: 101 }, (_, i) => ["g" + i, "viewer"]))), /invalid_group_role_map/);
});
