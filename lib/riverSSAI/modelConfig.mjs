const GROQ_MODEL_REPLACEMENTS = Object.freeze({
  "llama-3.1-8b-instant": "openai/gpt-oss-20b",
  "llama-3.3-70b-versatile": "openai/gpt-oss-120b"
});

export const GROQ_MODEL_DEFAULT = "openai/gpt-oss-20b";

export function resolveGroqModel(configuredModel) {
  const candidate = String(configuredModel || "").trim();
  if (!candidate) return GROQ_MODEL_DEFAULT;
  return GROQ_MODEL_REPLACEMENTS[candidate] || candidate;
}
