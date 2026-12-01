export const RIVER_FACTORY_TEAMS = Object.freeze([
  { id: "architect", name: "RiverArchitect", responsibility: "architecture, decomposition, technical decisions" },
  { id: "builder", name: "RiverBuilder", responsibility: "implementation and component delivery" },
  { id: "qa", name: "RiverQA", responsibility: "automated tests and acceptance criteria" },
  { id: "fortress", name: "RiverFortress", responsibility: "security review and threat checks" },
  { id: "fix", name: "RiverFix", responsibility: "diagnose failures and propose corrective changes" },
  { id: "integrator", name: "RiverIntegrator", responsibility: "integration readiness and compatibility checks" },
  { id: "ops", name: "RiverOps", responsibility: "runtime observability, health, deployment readiness" }
]);
export function getTeam(id) { return RIVER_FACTORY_TEAMS.find((team) => team.id === id) ?? null; }
