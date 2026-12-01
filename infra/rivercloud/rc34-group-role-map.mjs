const MAX_GROUP_LENGTH = 128;
const KNOWN_ROLES = new Set(["owner", "admin", "operator", "auditor", "viewer"]);
const MAX_ENTRIES = 100;

function invalid() { throw new Error("invalid_group_role_map"); }

export function validateGroupRoleMap(input) {
  let entries;
  if (input instanceof Map) {
    try { entries = [...Map.prototype.entries.call(input)]; }
    catch { invalid(); }
  } else if (input && typeof input === "object" && !Array.isArray(input)) {
    const proto = Object.getPrototypeOf(input);
    if (proto !== Object.prototype && proto !== null) invalid();
    const keys = Reflect.ownKeys(input);
    if (keys.length > MAX_ENTRIES || keys.some(key => typeof key !== "string")) invalid();
    entries = [];
    for (const group of keys) {
      const descriptor = Object.getOwnPropertyDescriptor(input, group);
      if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, "value")) invalid();
      entries.push([group, descriptor.value]);
    }
  } else invalid();

  if (!entries || entries.length > MAX_ENTRIES) invalid();
  const map = new Map();
  for (const [group, role] of entries) {
    if (typeof group !== "string" || !group.trim() || group.length > MAX_GROUP_LENGTH || /[\\r\\n\\0]/.test(group) || !KNOWN_ROLES.has(role)) invalid();
    map.set(group, role);
  }
  return map;
}
