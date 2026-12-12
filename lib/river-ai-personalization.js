const CATEGORY_ALIASES = Object.freeze({
  moda: ['moda','fashion','abbigliamento','vestiti','accessori','lifestyle'],
  tecnologia: ['tecnologia','technology','tech','elettronica','informatica','smartphone','computer'],
  gaming: ['gaming','videogiochi','video games','games','giochi'],
  sport: ['sport','sports','fitness','palestra','outdoor'],
  arte: ['arte','art','creativita','creatività','artigianato','handmade'],
  food: ['food','cibo','cucina','alimentari','gastronomia'],
  viaggi: ['viaggi','travel','turismo','vacanze'],
  casa: ['casa','home','arredamento','giardino','design'],
  motori: ['motori','auto','automotive','moto','veicoli'],
  libri: ['libri','books','lettura','editoria']
});
const CATEGORY_LOOKUP = new Map(Object.entries(CATEGORY_ALIASES)
  .flatMap(([canonical, aliases]) => aliases.map((alias) => [alias, canonical])));

export function normalizeRiverAICategory(value) {
  const normalized = String(value || '').trim().toLocaleLowerCase('it')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
  return CATEGORY_LOOKUP.get(normalized) || normalized;
}

const EVENT_WEIGHTS = Object.freeze({
  impression: 0.05, watch: 1, skip: -0.8, like: 2, comment: 2.5,
  follow: 3, save: 3.5, hide: -5, search: 1.5, product_view: 1,
  purchase: 2.5, cart_add: 1.8, ad_click: 0.5, feature_open: 1.2, feature_use: 2
});

export function buildCategoryAffinity(events = []) {
  const affinity = new Map();
  for (const event of events) {
    const category = normalizeRiverAICategory(event?.category);
    if (!category) continue;
    const weight = EVENT_WEIGHTS[event.event_type] ?? 0;
    const watchBonus = event.event_type === 'watch'
      ? Math.min(Math.max(Number(event.watch_seconds) || 0, 0), 120) / 30
      : 0;
    affinity.set(category, (affinity.get(category) || 0) + weight + watchBonus);
  }
  return affinity;
}

export function rankRiverAIRecommendations(candidates = [], events = [], options = {}) {
  const affinity = buildCategoryAffinity(events);
  const muted = new Set((options.mutedCategories || []).map(normalizeRiverAICategory));
  const mode = ['balanced', 'explore', 'focused'].includes(options.diversityMode)
    ? options.diversityMode : 'balanced';
  const scored = candidates
    .map((item, index) => ({ item, index, category: normalizeRiverAICategory(item?.category) }))
    .filter(({ category }) => !muted.has(category))
    .map(({ item, index, category }) => {
      const interest = affinity.get(category) || 0;
      const freshness = Math.max(0, Math.min(1, Number(item?.freshness ?? 0.5)));
      const quality = Math.max(0, Math.min(1, Number(item?.quality ?? 0.5)));
      const exploration = mode === 'explore' ? (interest <= 0 ? 2 : 0)
        : mode === 'focused' ? interest * 1.5 : (interest <= 0 ? 0.8 : 0);
      return { ...item, riverAiScore: interest + freshness * 0.7 + quality * 0.5 + exploration, originalIndex: index };
    });
  return scored.sort((a, b) => b.riverAiScore - a.riverAiScore || a.originalIndex - b.originalIndex)
    .map(({ riverAiScore, originalIndex, ...item }) => ({ ...item, riverAiScore }));
}

export async function recordRiverAIEvent(supabase, event) {
  if (!supabase || !event?.userId || !event?.surface || !event?.eventType) {
    return { recorded: false, reason: 'invalid_event' };
  }
  const { data: preference, error: preferenceError } = await supabase
    .from('rs_ai_personalization_preferences')
    .select('enabled')
    .eq('user_id', event.userId)
    .maybeSingle();
  if (preferenceError) return { recorded: false, reason: 'preferences_unavailable' };
  if (!preference?.enabled) return { recorded: false, reason: 'personalization_disabled' };
  const { error } = await supabase.from('rs_ai_personalization_events').insert({
    user_id: event.userId,
    surface: event.surface,
    event_type: event.eventType,
    content_id: event.contentId || null,
    category: event.category ? normalizeRiverAICategory(event.category) : null,
    watch_seconds: Math.max(0, Math.min(86400, Math.floor(Number(event.watchSeconds) || 0))),
    metadata: event.metadata && typeof event.metadata === 'object' ? event.metadata : {}
  });
  return error ? { recorded: false, reason: 'write_failed' } : { recorded: true };
}
