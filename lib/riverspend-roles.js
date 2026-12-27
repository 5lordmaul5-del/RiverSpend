// RiverSpend role hierarchy. CEO is unique (Maurizio); nobody can be
// promoted to CEO through the app. Guests have no row and strict limits.
export const ROLE_RANK = { guest: 0, customer: 1, collaborator: 2, vice_ceo: 3, ceo: 4 };
export const COLLABORATOR_CATEGORIES = ["shop", "spacesignals", "scrollchat", "support", "marketing", "general"];

export function canManageRoles(role) { return role === "ceo" || role === "vice_ceo"; }
export function canGrantRole(actorRole, targetRole) {
  if (targetRole === "ceo") return false; // CEO is never grantable in-app
  if (actorRole === "ceo") return true;
  if (actorRole === "vice_ceo") return targetRole === "collaborator" || targetRole === "customer";
  return false;
}
export function hasAreaAccess(role, category, area) {
  if (role === "ceo" || role === "vice_ceo") return true;
  if (role === "collaborator") return category === "general" || category === area;
  return false;
}
