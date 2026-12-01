/**
 * RiverSSAI Tool Registry — Step 1 (safe, read-only).
 * Tools receive only their bounded input; no shell, filesystem, network or write adapters.
 */
const MAX_INPUT_CHARS = 2000;

function result(ok, code, message, data = null) {
  return Object.freeze({ ok, code, message, data });
}

const tools = Object.freeze({
  text_preview: Object.freeze({
    description: "Returns a bounded preview and basic counts for supplied text.",
    permission: "read",
    execute(args) {
      const text = args.text;
      return result(true, "OK", "Preview elaborata.", {
        preview: text.slice(0, 500),
        chars: text.length,
        words: text.trim() ? text.trim().split(/\\s+/).length : 0
      });
    }
  })
});

export function listTools() {
  return Object.entries(tools).map(([name, tool]) => ({
    name, description: tool.description, permission: tool.permission
  }));
}

export function executeTool(name, args, context = {}) {
  if (!Object.hasOwn(tools, name)) return result(false, "TOOL_NOT_FOUND", "Strumento non autorizzato o inesistente.");
  if (!context.permissions || !context.permissions.includes(tools[name].permission)) {
    return result(false, "PERMISSION_DENIED", "Permesso insufficiente.");
  }
  if (!args || typeof args !== "object" || Array.isArray(args)) return result(false, "INVALID_ARGS", "Argomenti non validi.");
  if (name === "text_preview") {
    if (typeof args.text !== "string") return result(false, "INVALID_ARGS", "Il campo text deve essere una stringa.");
    if (args.text.length > MAX_INPUT_CHARS) return result(false, "INPUT_TOO_LARGE", "Testo oltre il limite di 2000 caratteri.");
  }
  try {
    const outcome = tools[name].execute(args);
    return result(outcome.ok, outcome.code, outcome.message, outcome.data);
  } catch {
    return result(false, "TOOL_FAILED", "Esecuzione dello strumento fallita.");
  }
}

export const TOOL_REGISTRY_LIMITS = Object.freeze({ maxInputChars: MAX_INPUT_CHARS });
