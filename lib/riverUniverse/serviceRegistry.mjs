const STATUSES = new Set(["prototype", "planned"]);
const LAYERS = new Set(["foundation", "network", "intelligence", "services", "economy"]);
const EXPOSURES = new Set(["local-only", "private-network", "public-planned"]);
const DATA_CLASSES = new Set(["public", "internal", "personal", "secret"]);

const definitions = [
  { id: "river-core", name: "River Core", layer: "foundation", status: "prototype", exposure: "local-only", dataClass: "internal", dependsOn: [], purpose: "Shared runtime contracts, configuration and service discovery." },
  { id: "river-id", name: "River ID", layer: "foundation", status: "planned", exposure: "public-planned", dataClass: "personal", dependsOn: ["river-core"], purpose: "User identity, sessions, consent and account portability." },
  { id: "river-shield", name: "River Shield", layer: "foundation", status: "planned", exposure: "private-network", dataClass: "secret", dependsOn: ["river-core", "river-id"], purpose: "Policy enforcement, threat controls and security evidence." },
  { id: "river-network", name: "River Network", layer: "network", status: "planned", exposure: "private-network", dataClass: "internal", dependsOn: ["river-core", "river-shield"], purpose: "Authenticated service-to-service links and future federation." },
  { id: "river-cloud", name: "River Cloud", layer: "foundation", status: "prototype", exposure: "local-only", dataClass: "personal", dependsOn: ["river-core", "river-shield"], purpose: "Self-hosted object storage and backup foundation." },
  { id: "river-git", name: "River Git", layer: "foundation", status: "prototype", exposure: "local-only", dataClass: "internal", dependsOn: ["river-core", "river-shield"], purpose: "Self-hosted source hosting and collaboration." },
  { id: "river-ai", name: "River AI", layer: "intelligence", status: "prototype", exposure: "local-only", dataClass: "personal", dependsOn: ["river-core", "river-shield"], purpose: "Local-first model routing, inference and specialist agents." },
  { id: "river-commander", name: "River Commander", layer: "intelligence", status: "prototype", exposure: "local-only", dataClass: "internal", dependsOn: ["river-core", "river-ai", "river-shield"], purpose: "Durable orchestration, execution, retry and acceptance control." },
  { id: "river-store", name: "River Store", layer: "economy", status: "planned", exposure: "public-planned", dataClass: "personal", dependsOn: ["river-core", "river-id", "river-shield"], purpose: "Reviewed distribution and updates for first-party and third-party apps." },
  { id: "river-search", name: "River Search", layer: "services", status: "planned", exposure: "public-planned", dataClass: "public", dependsOn: ["river-core", "river-ai", "river-shield"], purpose: "Search and discovery across permitted public and user-authorized content." },
  { id: "river-browser", name: "River Browser", layer: "services", status: "planned", exposure: "public-planned", dataClass: "personal", dependsOn: ["river-core", "river-shield"], purpose: "Privacy-aware browsing client and web application entry point." },
  { id: "river-mail", name: "River Mail", layer: "services", status: "planned", exposure: "public-planned", dataClass: "personal", dependsOn: ["river-core", "river-id", "river-cloud", "river-shield"], purpose: "User-controlled messaging and mailbox services." },
  { id: "river-maps", name: "River Maps", layer: "services", status: "planned", exposure: "public-planned", dataClass: "personal", dependsOn: ["river-core", "river-shield"], purpose: "Maps, places and navigation using licensed and attributable data." },
  { id: "river-video", name: "River Video", layer: "services", status: "planned", exposure: "public-planned", dataClass: "personal", dependsOn: ["river-core", "river-cloud", "river-shield"], purpose: "Video publishing, streaming and creator services." },
  { id: "river-signals", name: "River Signals", layer: "services", status: "prototype", exposure: "public-planned", dataClass: "personal", dependsOn: ["river-core", "river-id", "river-shield"], purpose: "Private messaging and real-time communication." },
  { id: "river-pay", name: "River Pay", layer: "economy", status: "planned", exposure: "public-planned", dataClass: "secret", dependsOn: ["river-core", "river-id", "river-shield"], purpose: "Payment orchestration through authorized payment providers." },
  { id: "river-spend-shop", name: "RiverSpend Shop", layer: "economy", status: "prototype", exposure: "public-planned", dataClass: "personal", dependsOn: ["river-core", "river-id", "river-store", "river-pay", "river-shield"], purpose: "Marketplace and commerce experience." }
];

export const RIVER_UNIVERSE_SERVICES = Object.freeze(definitions.map(service => Object.freeze({
  ...service,
  dependsOn: Object.freeze([...service.dependsOn])
})));

export function listRiverUniverseServices({ layer, status } = {}) {
  return RIVER_UNIVERSE_SERVICES.filter(service =>
    (layer === undefined || service.layer === layer) &&
    (status === undefined || service.status === status)
  );
}

export function getRiverUniverseService(id) {
  return RIVER_UNIVERSE_SERVICES.find(service => service.id === id) ?? null;
}

export function validateRiverUniverseRegistry(services = RIVER_UNIVERSE_SERVICES) {
  const errors = [];
  if (!Array.isArray(services)) return { valid: false, errors: ["registry_must_be_array"] };

  const byId = new Map();
  for (const [index, service] of services.entries()) {
    if (!service || typeof service !== "object" || Array.isArray(service)) {
      errors.push(`service_${index}_must_be_object`);
      continue;
    }
    if (typeof service.id !== "string" || !/^[a-z][a-z0-9-]{1,39}$/.test(service.id)) {
      errors.push(`service_${index}_invalid_id`);
    } else if (byId.has(service.id)) {
      errors.push(`duplicate_id:${service.id}`);
    } else {
      byId.set(service.id, service);
    }
    if (typeof service.name !== "string" || !service.name.trim()) errors.push(`service_${index}_invalid_name`);
    if (!LAYERS.has(service.layer)) errors.push(`service_${index}_invalid_layer`);
    if (!STATUSES.has(service.status)) errors.push(`service_${index}_invalid_status`);
    if (!EXPOSURES.has(service.exposure)) errors.push(`service_${index}_invalid_exposure`);
    if (!DATA_CLASSES.has(service.dataClass)) errors.push(`service_${index}_invalid_data_class`);
    if (typeof service.purpose !== "string" || !service.purpose.trim()) errors.push(`service_${index}_invalid_purpose`);
    if (!Array.isArray(service.dependsOn) || service.dependsOn.some(dependency => typeof dependency !== "string")) {
      errors.push(`service_${index}_invalid_dependencies`);
    } else if (new Set(service.dependsOn).size !== service.dependsOn.length) {
      errors.push(`service_${index}_duplicate_dependencies`);
    }
  }

  for (const service of services) {
    if (!service || typeof service !== "object" || !Array.isArray(service.dependsOn)) continue;
    for (const dependency of service.dependsOn) {
      if (dependency === service.id) errors.push(`self_dependency:${service.id}`);
      else if (!byId.has(dependency)) errors.push(`unknown_dependency:${service.id}:${dependency}`);
    }
  }

  const visiting = new Set();
  const visited = new Set();
  function visit(id) {
    if (visiting.has(id)) {
      errors.push(`dependency_cycle:${id}`);
      return;
    }
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dependency of byId.get(id)?.dependsOn ?? []) {
      if (byId.has(dependency)) visit(dependency);
    }
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of byId.keys()) visit(id);

  return { valid: errors.length === 0, errors };
}

export function assertValidRiverUniverseRegistry(services = RIVER_UNIVERSE_SERVICES) {
  const result = validateRiverUniverseRegistry(services);
  if (!result.valid) throw new Error(`invalid River Universe registry: ${result.errors.join(", ")}`);
  return true;
}
