import { createClient } from "@supabase/supabase-js";
import { createOwnerAuthClient, verifyRiverSpendOwner } from "../../../../lib/river-ai-owner";

const TOKEN_URL = "https://auth.thefork.io/oauth/token";
const API_BASE = "https://api.thefork.io/manager/v1";
let cachedToken = null;
let tokenExpiresAt = 0;

function json(res, status, body) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

function validDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value + "T12:00:00Z"));
}

async function getAccessToken() {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt - 60000) return cachedToken;
  const clientId = process.env.THEFORK_CLIENT_ID;
  const clientSecret = process.env.THEFORK_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    const error = new Error("TheFork non ancora collegato: credenziali partner mancanti.");
    error.status = 503;
    throw error;
  }
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      audience: "https://api.thefork.io",
      grant_type: "client_credentials",
      client_id: clientId,
      client_secret: clientSecret
    }),
    signal: AbortSignal.timeout(10000),
    cache: "no-store"
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || typeof payload.access_token !== "string") {
    const error = new Error("Autenticazione TheFork non riuscita.");
    error.status = response.status === 401 ? 503 : 502;
    throw error;
  }
  cachedToken = payload.access_token;
  tokenExpiresAt = now + Math.max(60, Number(payload.expires_in) || 8600) * 1000;
  return cachedToken;
}

async function theForkRequest(path, token, options = {}) {
  const url = new URL(API_BASE + path);
  const response = await fetch(url, {
    ...options,
    headers: {
      Accept: "application/json",
      Authorization: "Bearer " + token,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    },
    signal: AbortSignal.timeout(12000),
    cache: "no-store"
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(
      response.status === 403 ? "TheFork non ha autorizzato questa funzione o questo ristorante." :
      response.status === 404 ? "Ristorante o disponibilità non trovati su TheFork." :
      response.status === 429 ? "Limite temporaneo TheFork raggiunto." :
      "TheFork non ha completato la richiesta."
    );
    error.status = response.status === 429 ? 429 : response.status >= 500 ? 502 : 400;
    throw error;
  }
  return payload;
}

export default async function handler(req, res) {
  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST");
    return json(res, 405, { error: "Metodo non consentito." });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const authorization = req.headers.authorization || "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!supabaseUrl || !publishableKey || !accessToken) return json(res, 401, { error: "Accesso RiverSSAI richiesto." });

  const authClient = createOwnerAuthClient(createClient, supabaseUrl, publishableKey);
  const { user, error: authError } = await verifyRiverSpendOwner(authClient, accessToken);
  if (authError || !user) return json(res, 403, { error: "Accesso non autorizzato." });

  const restaurantUuid = process.env.THEFORK_RESTAURANT_UUID;
  if (!restaurantUuid) {
    return json(res, 503, {
      connected: false,
      error: "TheFork non è ancora attivato: manca l'identificativo del ristorante autorizzato."
    });
  }

  try {
    const token = await getAccessToken();
    if (req.method === "GET") {
      const date = String(req.query?.date || "");
      const partySize = Number(req.query?.partySize || 2);
      if (!validDate(date) || !Number.isInteger(partySize) || partySize < 1 || partySize > 20) {
        return json(res, 400, { error: "Indica una data valida e il numero di persone (1–20)." });
      }
      const result = await theForkRequest(
        "/restaurants/" + encodeURIComponent(restaurantUuid) + "/availabilities?" +
        new URLSearchParams({ startDate: date, endDate: date, partySize: String(partySize) }),
        token
      );
      return json(res, 200, { connected: true, restaurantUuid, availability: result });
    }

    const body = req.body || {};
    if (body.action !== "book" || body.confirmed !== true) {
      return json(res, 400, { error: "Per prenotare serve una conferma esplicita dopo aver mostrato i dettagli." });
    }
    const mealDate = typeof body.mealDate === "string" ? body.mealDate : "";
    const partySize = Number(body.partySize);
    const customer = body.customer || {};
    if (!mealDate || Number.isNaN(Date.parse(mealDate)) || Date.parse(mealDate) <= Date.now() ||
        !Number.isInteger(partySize) || partySize < 1 || partySize > 20) {
      return json(res, 400, { error: "Data/orario futuro e numero di persone non validi." });
    }
    const email = typeof customer.email === "string" ? customer.email.trim() : "";
    const firstName = typeof customer.firstName === "string" ? customer.firstName.trim() : "";
    const lastName = typeof customer.lastName === "string" ? customer.lastName.trim() : "";
    const locale = typeof customer.locale === "string" ? customer.locale : "it_IT";
    const civility = typeof customer.civility === "string" ? customer.civility : "mx";
    if (!/^\S+@\S+\.\S+$/.test(email) || !firstName || !lastName ||
        !/^([a-z]{2,3})(?:_([A-Z]{2}))?$/.test(locale) ||
        !["mr","mrs","ms","mr_and_mrs","mx","doctor","professor","counsel","ambassador","madam_ambassador","president","madam_president","magister","chef","lord","prince","princess","count","countess","duke","duchess","sir","lady","highness","baron","baroness","company"].includes(civility)) {
      return json(res, 400, { error: "Completa nome, cognome, email e titolo richiesti dal servizio di prenotazione." });
    }
    const reservation = await theForkRequest(
      "/restaurants/" + encodeURIComponent(restaurantUuid) + "/reservations",
      token,
      {
        method: "POST",
        body: JSON.stringify({
          mealDate,
          partySize,
          customer: { email, firstName, lastName, locale, civility },
          customerNote: typeof body.customerNote === "string" ? body.customerNote.slice(0, 1000) : null,
          optins: { restaurantNewsletter: false }
        })
      }
    );
    const confirmed = reservation?.status === "RECORDED";
    return json(res, confirmed ? 200 : 202, {
      submitted: true,
      confirmed,
      status: reservation?.status || "UNKNOWN",
      reservationUuid: reservation?.reservationUuid || null,
      mealDate: reservation?.mealDate || mealDate,
      partySize: reservation?.partySize || partySize,
      message: confirmed
        ? "Prenotazione registrata e confermata da TheFork."
        : "Richiesta inviata ma non ancora confermata dal ristorante."
    });
  } catch (error) {
    return json(res, Number(error.status) || 502, { error: error.message || "Servizio prenotazioni non disponibile." });
  }
}
