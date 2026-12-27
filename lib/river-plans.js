// RiverSSAI subscription plans. Prices are placeholders until CEO approval
// and payment provider setup; limits are enforced server-side by plan.
export const RIVER_PLANS = {
  bronze:  { name: { it: "Bronzo", en: "Bronze", es: "Bronce", fr: "Bronze", de: "Bronze", pt: "Bronze" },
             priceMonthlyEur: 0, messagesPerDay: 30, creationsPerDay: 3, specialists: 0, voice: false, memory: false, secretary: false },
  silver:  { name: { it: "Argento", en: "Silver", es: "Plata", fr: "Argent", de: "Silber", pt: "Prata" },
             priceMonthlyEur: null, messagesPerDay: 200, creationsPerDay: 20, specialists: 2, voice: true, memory: true, secretary: false },
  gold:    { name: { it: "Oro", en: "Gold", es: "Oro", fr: "Or", de: "Gold", pt: "Ouro" },
             priceMonthlyEur: null, messagesPerDay: 1000, creationsPerDay: 100, specialists: 4, voice: true, memory: true, secretary: true },
  diamond: { name: { it: "Diamante", en: "Diamond", es: "Diamante", fr: "Diamant", de: "Diamant", pt: "Diamante" },
             priceMonthlyEur: null, messagesPerDay: 5000, creationsPerDay: 500, specialists: 8, voice: true, memory: true, secretary: true },
};
export const RIVER_LANGUAGES = ["it", "en", "es", "fr", "de", "pt"];
export function planForUser(role, plan) {
  if (role === "ceo" || role === "vice_ceo") return "diamond";
  return RIVER_PLANS[plan] ? plan : "bronze";
}
