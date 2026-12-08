export const RIVERSPEND_EVENT_DAYS = [
  {
    "id": "valentines",
    "label": "San Valentino · 14 febbraio"
  },
  {
    "id": "womens-day",
    "label": "Festa della Donna · 8 marzo"
  },
  {
    "id": "easter",
    "label": "Pasqua"
  },
  {
    "id": "mothers-day",
    "label": "Festa della Mamma"
  },
  {
    "id": "fathers-day",
    "label": "Festa del Papà · 19 marzo"
  },
  {
    "id": "halloween",
    "label": "Halloween · 31 ottobre"
  },
  {
    "id": "christmas",
    "label": "Natale · 25 dicembre"
  },
  {
    "id": "new-year",
    "label": "Capodanno · 31 dicembre"
  }
];

const EVENT_DAY_IDS = new Set(RIVERSPEND_EVENT_DAYS.map((event) => event.id));

export function normalizeRiverSpendEventDays(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim().toLowerCase())
    .filter((item) => EVENT_DAY_IDS.has(item)))];
}
export function isMissingRiverSpendEventDaysColumnError(error) {
  const message = String(error?.message || error?.details || '');
  const code = String(error?.code || '');
  return /event_days/i.test(message) &&
    (code === '42703' || code === 'PGRST204' || /schema cache|does not exist|could not find/i.test(message));
}
