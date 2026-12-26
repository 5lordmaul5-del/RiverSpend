function ruleMatches(pattern, pathname) {
  const anchored = pattern.endsWith("$");
  const raw = anchored ? pattern.slice(0, -1) : pattern;
  const source = raw.split("*").map((part) => part.replace(/[|\\{}()[\]^$+?.]/g, "\\$&")).join(".*");
  return new RegExp("^" + source + (anchored ? "$" : "")).test(pathname);
}

export function parseRobotsTxt(input, userAgent = "RiverSSearchBot") {
  const groups = [];
  let agents = [];
  let rules = [];
  let crawlDelaySeconds = 0;
  let hasDirective = false;

  const flush = () => {
    if (agents.length) groups.push({ agents, rules, crawlDelaySeconds });
    agents = [];
    rules = [];
    crawlDelaySeconds = 0;
    hasDirective = false;
  };

  for (const rawLine of String(input || "").split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, "").trim();
    if (!line) continue;
    const separator = line.indexOf(":");
    if (separator < 0) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (key === "user-agent") {
      if (hasDirective) flush();
      if (value) agents.push(value.toLowerCase());
    } else if (agents.length && (key === "allow" || key === "disallow")) {
      if (value) rules.push({ type: key, path: value });
      hasDirective = true;
    } else if (agents.length && key === "crawl-delay") {
      const delay = Number(value);
      if (Number.isFinite(delay) && delay >= 0) crawlDelaySeconds = Math.max(crawlDelaySeconds, Math.min(delay, 86400));
      hasDirective = true;
    }
  }
  flush();

  const token = String(userAgent).toLowerCase();
  const specific = groups.filter((group) => group.agents.some((agent) => agent !== "*" && token.includes(agent)));
  const selected = specific.length
    ? specific
    : groups.filter((group) => group.agents.includes("*"));
  const combinedRules = selected.flatMap((group) => group.rules);
  const delay = selected.reduce((max, group) => Math.max(max, group.crawlDelaySeconds), 0);

  return {
    crawlDelaySeconds: delay,
    isAllowed(path) {
      const target = String(path || "/").startsWith("/") ? String(path || "/") : "/" + String(path);
      const matches = combinedRules
        .filter((rule) => ruleMatches(rule.path, target))
        .sort((a, b) => b.path.replace(/\*|\$$/g, "").length - a.path.replace(/\*|\$$/g, "").length);
      return matches.length === 0 || matches[0].type === "allow";
    },
  };
}

export function isAllowedByRobots(robots, path) {
  return !robots || typeof robots.isAllowed !== "function" || robots.isAllowed(path);
}
