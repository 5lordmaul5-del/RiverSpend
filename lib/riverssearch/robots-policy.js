function escapeRegex(value) {
  return value.replace(/[|\\{}()[\]^$+?.]/g, "\\$&");
}

function ruleMatches(pattern, pathname) {
  const anchored = pattern.endsWith("$");
  const source = pattern.replace(/\*+/g, "\\*").replace(/\\\*/g, ".*");
  const expression = new RegExp("^" + source + (anchored ? "$" : ""));
  return expression.test(pathname);
}

export function parseRobotsTxt(input, userAgent = "RiverSSearchBot") {
  const lines = String(input || "").split(/\r?\n/);
  const groups = [];
  let agents = [];
  let rules = [];
  let hasDirective = false;

  const flush = () => {
    if (agents.length) groups.push({ agents, rules });
    agents = [];
    rules = [];
    hasDirective = false;
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*/, "").trim();
    if (!line) continue;
    const separator = line.indexOf(":");
    if (separator < 0) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (key === "user-agent") {
      if (hasDirective) flush();
      agents.push(value.toLowerCase());
      continue;
    }
    if (key === "allow" || key === "disallow") {
      if (!agents.length || value === "") continue;
      rules.push({ type: key, path: value });
      hasDirective = true;
    }
  }
  flush();

  const token = String(userAgent).toLowerCase();
  const matching = groups.filter((group) => group.agents.some((agent) => agent === "*" || (agent && token.includes(agent))));
  if (!matching.length) return { allowed: true, crawlDelaySeconds: 0, matchedRule: null };

  const specific = matching.filter((group) => group.agents.some((agent) => agent !== "*" && token.includes(agent)));
  const selected = specific.length ? specific : matching;
  const combinedRules = selected.flatMap((group) => group.rules);
  const urlPath = "/";
  return {
    allowed: true,
    crawlDelaySeconds: 0,
    matchedRule: null,
    rules: combinedRules,
    // Use the returned evaluator for a URL path after parsing.
    isAllowed(path) {
      const target = String(path || "/").startsWith("/") ? String(path || "/") : "/" + String(path);
      const matches = combinedRules.filter((rule) => ruleMatches(rule.path, target));
      if (!matches.length) return true;
      matches.sort((a, b) => b.path.replace(/\*|\$$/g, "").length - a.path.replace(/\*|\$$/g, "").length);
      const best = matches[0];
      return best.type === "allow";
    },
  };
}

export function isAllowedByRobots(robots, path) {
  if (!robots || typeof robots.isAllowed !== "function") return true;
  return robots.isAllowed(path);
}
