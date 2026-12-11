const MAX_CONTRIBUTIONS = 30;
const MAX_CONTENT_LENGTH = 12000;
const MAX_TASK_LENGTH = 12000;

function clean(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function normalizeForComparison(value) {
  return value.toLocaleLowerCase("it").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ").trim()
    .replace(/[.,;:!?]+$/g, "");
}

export function createUltronMind(task, options = {}) {
  const objective = clean(task, MAX_TASK_LENGTH);
  if (!objective) throw new Error("ULTRON_TASK_REQUIRED");
  if (task.length > MAX_TASK_LENGTH) throw new Error("ULTRON_TASK_TOO_LONG");

  return {
    mind: "ULTRON",
    version: "0.1.0",
    orchestrator: "RiverStein",
    coordinator: options.coordinator || "nova",
    objective,
    state: "awaiting_contributions",
    memoryPolicy: "request-scoped",
    contributions: [],
    createdAt: options.createdAt || null
  };
}

export function addUltronContribution(mind, contribution) {
  if (!mind || mind.mind !== "ULTRON" || !Array.isArray(mind.contributions)) {
    throw new Error("ULTRON_MIND_INVALID");
  }
  if (mind.contributions.length >= MAX_CONTRIBUTIONS) throw new Error("ULTRON_CONTRIBUTION_LIMIT");
  const provider = clean(contribution?.provider, 64);
  const model = clean(contribution?.model, 128);
  const agent = clean(contribution?.agent, 64);
  const content = clean(contribution?.content, MAX_CONTENT_LENGTH);
  if (!provider || !model || !agent || !content) throw new Error("ULTRON_CONTRIBUTION_INVALID");

  const entry = {
    provider,
    model,
    agent,
    content,
    role: clean(contribution.role, 64) || "specialist",
    status: "received"
  };
  mind.contributions.push(entry);
  mind.state = "deliberating";
  return entry;
}

export function evaluateUltronMind(mind) {
  if (!mind || mind.mind !== "ULTRON" || !Array.isArray(mind.contributions)) {
    throw new Error("ULTRON_MIND_INVALID");
  }
  const groups = new Map();
  for (const item of mind.contributions) {
    const key = normalizeForComparison(item.content);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const agreements = [...groups.values()]
    .filter((group) => new Set(group.map((item) => item.provider)).size >= 2)
    .map((group) => ({
      providers: [...new Set(group.map((item) => item.provider))],
      agents: [...new Set(group.map((item) => item.agent))],
      contributionCount: group.length,
      statement: group[0].content
    }));
  const providerCount = new Set(mind.contributions.map((item) => item.provider)).size;
  const hasDisagreement = groups.size > 1;

  return {
    mind: mind.mind,
    state: mind.contributions.length ? "ready_for_synthesis" : "awaiting_contributions",
    contributionCount: mind.contributions.length,
    providerCount,
    agreements,
    hasDisagreement,
    consensusMeaning: "Agreement is corroboration between model outputs, not proof of truth.",
    missingPerspectives: mind.contributions.length < 2
      ? ["Serve almeno un secondo contributo indipendente per confrontare i modelli."]
      : [],
    contributions: mind.contributions.map((item) => ({ ...item }))
  };
}

export function buildUltronSynthesisPrompt(mind) {
  const evaluation = evaluateUltronMind(mind);
  if (!mind.contributions.length) throw new Error("ULTRON_NO_CONTRIBUTIONS");
  return [
    "Sei ULTRON, la mente coordinata da RiverStein. Nova produce la risposta finale.",
    "Integra i contributi senza confondere consenso, verità e certezza.",
    "Evidenzia esplicitamente disaccordi, lacune, ipotesi e affermazioni non verificate.",
    "Non inventare fonti, test, risultati o azioni eseguite.",
    "Se i modelli concordano, descrivi l'accordo come corroborazione, mai come prova.",
    "OBIETTIVO:",
    mind.objective,
    "VALUTAZIONE DEL CONFRONTO:",
    JSON.stringify({
      providerCount: evaluation.providerCount,
      agreements: evaluation.agreements,
      hasDisagreement: evaluation.hasDisagreement,
      consensusMeaning: evaluation.consensusMeaning
    }),
    "CONTRIBUTI DEI MOTORI E DEGLI AGENTI:",
    ...mind.contributions.map((item, index) =>
      "[" + (index + 1) + "] provider=" + item.provider +
      "; model=" + item.model + "; agent=" + item.agent +
      "; role=" + item.role + "\n" + item.content
    ),
    "Produci una sintesi strutturata: conclusione, elementi condivisi, disaccordi, verifiche necessarie, livello di incertezza e prossima azione consigliata."
  ].join("\n\n");
}
