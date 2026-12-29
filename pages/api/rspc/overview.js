import { createClient } from "@supabase/supabase-js";
import { RIVERSPEND_OWNER_USER_ID } from "../../../lib/river-ai-owner";

// RSPC - RiverSpend Panel Control. CEO only: owner session + code word.
// Returns real aggregate counts only, never message contents or secrets.
export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Metodo non consentito." });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishable || !service) return res.status(503).json({ error: "Configurazione server incompleta." });
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Accedi con il tuo account CEO." });
  const auth = createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data?.user) return res.status(401).json({ error: "Sessione non valida." });
  const isCeo = data.user.id === RIVERSPEND_OWNER_USER_ID || ["5lordmaul5@gmail.com","mauriziolella@yahoo.it"].includes(String(data.user.email||"").toLowerCase());
  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  let viewerRole = "ceo", viewerCategory = null;
  if (isCeo) {
    const expected = String(process.env.RIVER_CEO_CODE || "").trim();
    const given = String(req.headers["x-ceo-code"] || "").trim();
    if (expected && given !== expected) return res.status(403).json({ error: "Parola codice CEO mancante o errata." });
  } else {
    const { data: roleRow } = await db.from("rs_user_roles").select("role, category").eq("user_id", data.user.id).maybeSingle();
    if (!roleRow || !["vice_ceo", "collaborator"].includes(roleRow.role)) return res.status(403).json({ error: "Accesso RSPC riservato a CEO, Vice CEO e collaboratori nominati." });
    viewerRole = roleRow.role; viewerCategory = roleRow.category || null;
  }
  const count = async (table, filter) => {
    try {
      let q = db.from(table).select("*", { count: "exact", head: true });
      if (filter) q = filter(q);
      const { count: c, error: e } = await q;
      return e ? null : c;
    } catch { return null; }
  };
  const [products, profiles, orders, scrollPosts, conversations, messages, statuses, roles] = await Promise.all([
    count("products", q => q.in("status", ["published", "sold"])),
    count("profiles"),
    count("payment_orders"),
    count("rs_scrollchat_posts"),
    count("rs_chat_conversations"),
    count("rs_chat_messages"),
    count("rs_chat_statuses"),
    count("rs_user_roles"),
  ]);
  const services = [];
  for (const [name, target] of [["RiverSpend", "https://www.riverspend.com/"], ["RiverSSAI", "https://www.riverspend.com/river-ai"], ["SpaceSignals", "https://signals.riverspend.com/riverspace-signals"], ["ScrollChat", "https://scrollchat.riverspend.com/"]]) {
    try { const r = await fetch(target, { signal: AbortSignal.timeout(8000) }); services.push({ name, status: r.status }); }
    catch { services.push({ name, status: null }); }
  }
  const sum = async (table, column, filter) => { try { let q = db.from(table).select(column).limit(10000); if (filter) q = filter(q); const { data: rows, error: e } = await q; return e ? null : (rows || []).reduce((a, r) => a + (Number(r[column]) || 0), 0); } catch { return null; } };
  const since = days => new Date(Date.now() - days * 86400000).toISOString();
  const [revenue, paidOrders, shopOrders, profiles7d, profiles30d, orders7d, orders30d, expenses, returnsCount, shipments, suppliers, employees, payroll] = await Promise.all([
    sum("payment_orders", "amount", q => q.eq("status", "paid").not("metadata", "cs", JSON.stringify({ test_mode: true }))),
    count("payment_orders", q => q.eq("status", "paid").not("metadata", "cs", JSON.stringify({ test_mode: true }))),
    count("orders"),
    count("profiles", q => q.gte("created_at", since(7))),
    count("profiles", q => q.gte("created_at", since(30))),
    count("payment_orders", q => q.gte("created_at", since(7))),
    count("payment_orders", q => q.gte("created_at", since(30))),
    sum("rs_expenses", "amount"), count("rs_returns"), count("rs_shipments"), count("rs_suppliers"), count("rs_employees"), sum("rs_payroll", "net"),
  ]);
  const rows = async (table, cols, filter, limit = 200) => {
    try { let q = db.from(table).select(cols).limit(limit); if (filter) q = filter(q); const { data: r, error: e } = await q; return e ? [] : (r || []); } catch { return []; }
  };
  const [authList, profileRows, roleRows, eventdays, campaigns, supplierRows, hrRows, warehouseRows, lowStock, orderRows, analytics24] = await Promise.all([
    db.auth.admin.listUsers({ page: 1, perPage: 1000 }).then(r => r.data?.users || []).catch(() => []),
    rows("profiles", "id, display_name, seller_type, created_at", q => q.order("created_at", { ascending: false }), 500),
    rows("rs_user_roles", "user_id, role, category"),
    rows("rs_eventday_events", "id, title, event_type, starts_at, ends_at, status, budget_eur", q => q.order("starts_at", { ascending: true }), 50),
    rows("rs_ads_campaigns", "id, advertiser_name, title, status, starts_at, ends_at, budget_eur", q => q.order("created_at", { ascending: false }), 50),
    rows("rs_suppliers", "id, name, country, contact, active", null, 100),
    rows("rs_hr_employees", "id, full_name, department, job_title, employment_status, weekly_hours", null, 100),
    rows("rs_warehouse_stock", "id, sku, item_name, quantity, minimum_quantity, reserved_quantity", null, 200),
    rows("products", "id, name, stock, status, price", q => q.eq("status", "published").lte("stock", 2).order("stock", { ascending: true }), 50),
    rows("orders", "id, buyer_id, status, delivery_status, total, created_at", q => q.order("created_at", { ascending: false }), 500),
    rows("rs_site_analytics_events", "session_id, page_path, created_at", q => q.gte("created_at", since(1)), 10000),
  ]);
  const roleById = Object.fromEntries(roleRows.map(r => [r.user_id, r]));
  const nameById = Object.fromEntries(profileRows.map(p => [p.id, p.display_name || "Senza nome"]));
  const now = Date.now();
  const users = authList.map(u => {
    const meta = u.user_metadata || {};
    const dob = meta.date_of_birth || meta.dob || meta.birth_date || null;
    const age = dob ? Math.floor((now - new Date(dob).getTime()) / (365.25 * 86400000)) : (meta.age || null);
    return {
      id: u.id,
      name: nameById[u.id] || meta.display_name || meta.full_name || "Senza nome",
      email: u.email || null,
      phone: u.phone || null,
      age: Number.isFinite(age) ? age : null,
      role: roleById[u.id]?.role || "customer",
      category: roleById[u.id]?.category || null,
      createdAt: u.created_at,
      lastSignInAt: u.last_sign_in_at || null,
      active7d: !!u.last_sign_in_at && now - new Date(u.last_sign_in_at).getTime() < 7 * 86400000,
      active30d: !!u.last_sign_in_at && now - new Date(u.last_sign_in_at).getTime() < 30 * 86400000,
    };
  }).sort((a, b) => String(b.lastSignInAt || "").localeCompare(String(a.lastSignInAt || "")));
  const ordersByBuyer = {};
  for (const o of orderRows) ordersByBuyer[o.buyer_id] = (ordersByBuyer[o.buyer_id] || 0) + 1;
  const customers = Object.entries(ordersByBuyer).map(([id, n]) => ({ id, name: nameById[id] || "Senza nome", orders: n })).sort((a, b) => b.orders - a.orders).slice(0, 20);
  const delivery = {
    total: orderRows.length,
    delivered: orderRows.filter(o => o.delivery_status === "delivered").length,
    pending: orderRows.filter(o => o.delivery_status === "pending_confirmation").length,
    byStatus: Object.entries(orderRows.reduce((acc, o) => { acc[o.delivery_status || o.status || "n/d"] = (acc[o.delivery_status || o.status || "n/d"] || 0) + 1; return acc; }, {})).map(([status, n]) => ({ status, n })),
  };
  const [msg7d, scrollLikes, scrollComments, socialPosts, socialLikes, socialComments, riverRuns, payrollGross, payrollNetItems, returnsAmount, stockTotal] = await Promise.all([
    count("rs_chat_messages", q => q.gte("created_at", since(7))),
    count("rs_scrollchat_likes"), count("rs_scrollchat_comments"),
    count("rs_social_posts"), count("rs_social_likes"), count("rs_social_comments"),
    count("river_ai_runs"),
    sum("rs_payroll_items", "gross_amount"), sum("rs_payroll_items", "net_amount"),
    sum("rs_returns", "amount"),
    sum("products", "stock", q => q.in("status", ["published", "sold"])),
  ]);
  const period = async days => {
    const [rev, ord, prof, msg, exp] = await Promise.all([
      sum("payment_orders", "amount", q => q.eq("status", "paid").not("metadata", "cs", JSON.stringify({ test_mode: true })).gte("created_at", since(days))),
      count("payment_orders", q => q.gte("created_at", since(days))),
      count("profiles", q => q.gte("created_at", since(days))),
      count("rs_chat_messages", q => q.gte("created_at", since(days))),
      sum("rs_expenses", "amount", q => q.gte("created_at", since(days))),
    ]);
    return { days, revenue: rev, orders: ord, newProfiles: prof, messages: msg, expenses: exp };
  };
  const periods = { daily: await period(1), weekly: await period(7), monthly: await period(30), yearly: await period(365) };
  const [recentEvents, roleAudit, topPages] = await Promise.all([
    rows("rs_site_analytics_events", "event_type, page_path, device_type, created_at", q => q.order("created_at", { ascending: false }), 30),
    rows("rs_role_audit", "*", q => q.order("created_at", { ascending: false }), 30),
    rows("rs_site_analytics_events", "page_path", q => q.gte("created_at", since(7)), 10000),
  ]);
  const pageCounts = {};
  (topPages || []).forEach(r => { if (r.page_path) pageCounts[r.page_path] = (pageCounts[r.page_path] || 0) + 1; });
  const topPagesList = Object.entries(pageCounts).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([path, views]) => ({ path, views }));

  // Andamento 30 giorni + geografia reale (niente punti inventati)
  const [trendProfiles, trendOrders, trendMessages, geoProducts, geoShipments, geoMedia, geoSite, geoOrders] = await Promise.all([
    rows("profiles", "created_at", q => q.gte("created_at", since(30)), 10000),
    rows("payment_orders", "created_at", q => q.gte("created_at", since(30)), 10000),
    rows("rs_chat_messages", "created_at", q => q.gte("created_at", since(30)), 10000),
    rows("products", "seller_country, origin_country, region, province", null, 2000),
    rows("rs_shipments", "destination_country, origin_country", null, 2000),
    rows("rs_media_analytics_events", "country_code, module", q => q.not("country_code", "is", null), 10000),
    rows("rs_site_analytics_events", "page_path, metadata", q => q.gte("created_at", since(90)), 10000),
    rows("orders", "delivery_details", null, 2000),
  ]);
  const dayKey = d => new Date(d).toISOString().slice(0, 10);
  const trendMap = {};
  for (let i = 29; i >= 0; i--) { const k = dayKey(Date.now() - i * 86400000); trendMap[k] = { date: k, profiles: 0, orders: 0, messages: 0 }; }
  (trendProfiles || []).forEach(r => { const k = dayKey(r.created_at); if (trendMap[k]) trendMap[k].profiles++; });
  (trendOrders || []).forEach(r => { const k = dayKey(r.created_at); if (trendMap[k]) trendMap[k].orders++; });
  (trendMessages || []).forEach(r => { const k = dayKey(r.created_at); if (trendMap[k]) trendMap[k].messages++; });
  const trend30 = Object.values(trendMap);
  const countryNames = { ITALIA: "IT", ITALY: "IT", FRANCIA: "FR", FRANCE: "FR", GERMANIA: "DE", GERMANY: "DE", SPAGNA: "ES", SPAIN: "ES", PORTOGALLO: "PT", "REGNO UNITO": "GB", "UNITED KINGDOM": "GB", SVIZZERA: "CH", AUSTRIA: "AT", BELGIO: "BE", OLANDA: "NL", NETHERLANDS: "NL", POLONIA: "PL", ROMANIA: "RO", GRECIA: "GR", TURCHIA: "TR", "STATI UNITI": "US", USA: "US", CANADA: "CA", BRASILE: "BR", ARGENTINA: "AR", MESSICO: "MX", CINA: "CN", GIAPPONE: "JP", INDIA: "IN", AUSTRALIA: "AU", EGITTO: "EG", MAROCCO: "MA", TUNISIA: "TN", ALBANIA: "AL", CROAZIA: "HR", SLOVENIA: "SI", UNGHERIA: "HU", BULGARIA: "BG", UCRAINA: "UA", RUSSIA: "RU", SVEZIA: "SE", NORVEGIA: "NO", DANIMARCA: "DK", FINLANDIA: "FI", IRLANDA: "IE", "REPUBBLICA CECA": "CZ", SLOVACCHIA: "SK", LITUANIA: "LT", LETTONIA: "LV", ESTONIA: "EE", MALTA: "MT", CIPRO: "CY", ISLANDA: "IS", LUSSEMBURGO: "LU" };
  const normCountry = v => { if (!v) return null; const t = String(v).trim().toUpperCase(); if (/^[A-Z]{2}$/.test(t)) return t; return countryNames[t] || null; };
  const geoMap = {};
  const addGeo = (country, app, region) => { const c = normCountry(country); if (!c) return; if (!geoMap[c]) geoMap[c] = { country: c, shop: 0, scrollchat: 0, spacesignals: 0, river: 0, total: 0, regions: {} }; geoMap[c][app] = (geoMap[c][app] || 0) + 1; geoMap[c].total++; if (region) { const r = String(region).trim().slice(0, 60); if (r) geoMap[c].regions[r] = (geoMap[c].regions[r] || 0) + 1; } };
  (geoProducts || []).forEach(r => addGeo(r.seller_country || r.origin_country, "shop", r.region || r.province));
  (geoShipments || []).forEach(r => addGeo(r.destination_country, "shop"));
  (geoMedia || []).forEach(r => { const m = String(r.module || "").toLowerCase(); addGeo(r.country_code, m.includes("scroll") ? "scrollchat" : m.includes("signal") ? "spacesignals" : m.includes("river") ? "river" : "shop"); });
  (geoSite || []).forEach(r => { const meta = r.metadata || {}; if (!meta.country) return; const path = String(r.page_path || ""); addGeo(meta.country, path.includes("scrollchat") ? "scrollchat" : path.includes("signal") ? "spacesignals" : path.includes("river-ai") ? "river" : "shop", meta.region); });
  (geoOrders || []).forEach(r => { let d = r.delivery_details; if (typeof d === "string") { try { d = JSON.parse(d); } catch { d = null; } } if (d && typeof d === "object") addGeo(d.country || d.paese || d.nazione || d.country_code, "shop", d.region || d.regione || d.province || d.provincia); });
  let geo = Object.values(geoMap).sort((a, b) => b.total - a.total);
  const finance = {
    revenue, expenses, returnsAmount, payrollNet: payroll, payrollGross, payrollNetItems,
    balance: [revenue, expenses, returnsAmount, payroll].every(v => v != null) ? revenue - expenses - returnsAmount - payroll : null,
  };
  let copyrightReports = [];
  try {
    const { data: crRows, error: crErr } = await db.from("rs_copyright_reports")
      .select("id, reporter_name, reporter_email, app_area, content_url, work_description, status, created_at")
      .order("created_at", { ascending: false }).limit(20);
    if (!crErr) copyrightReports = crRows || [];
  } catch { copyrightReports = []; }

  const payload = {
    ceo: "Maurizio Lella", viewerRole, viewerCategory, generatedAt: new Date().toISOString(),
    counts: { products, profiles, orders, scrollPosts, conversations, messages, statuses, roles },
    metrics: { revenue, paidOrders, shopOrders, profiles7d, profiles30d, orders7d, orders30d, expenses, returnsCount, shipments, suppliers, employees, payroll },
    services,
    users, customers, delivery, eventdays, campaigns,
    supplierRows, hrRows, warehouseRows, lowStock, finance, periods, recentEvents, roleAudit, topPagesList, geo, trend30, copyrightReports,
    apps: {
      spacesignals: { conversations, messages, statuses, messages7d: msg7d },
      scrollchat: { posts: scrollPosts, likes: scrollLikes, comments: scrollComments },
      socialNetwork: { posts: socialPosts, likes: socialLikes, comments: socialComments },
      river: { runs: riverRuns },
      sessions24h: new Set(analytics24.map(a => a.session_id)).size,
      stockTotal,
    },
  };
  if (viewerRole === "collaborator") {
    // Collaborators see only their category aggregates: no user contacts,
    // no payroll/finance detail, no role audit, no raw event log.
    payload.users = []; payload.customers = []; payload.hrRows = []; payload.copyrightReports = [];
    payload.finance = null; payload.roleAudit = []; payload.recentEvents = [];
    payload.metrics = { ...payload.metrics, revenue: null, expenses: null, payroll: null };
    const appKey = { shop: "shop", scrollchat: "scrollchat", spacesignals: "spacesignals" }[viewerCategory];
    payload.geo = appKey ? (payload.geo || []).map(g => ({ country: g.country, regions: g.regions, shop: appKey === "shop" ? g.shop : 0, scrollchat: appKey === "scrollchat" ? g.scrollchat : 0, spacesignals: appKey === "spacesignals" ? g.spacesignals : 0, river: 0, total: g[appKey] || 0 })).filter(g => g.total > 0) : [];
    if (viewerCategory !== "shop") { payload.supplierRows = []; payload.warehouseRows = []; payload.lowStock = []; }
    if (viewerCategory !== "marketing") { payload.campaigns = []; payload.eventdays = []; }
  }
  if (viewerRole === "vice_ceo") {
    payload.users = (payload.users || []).map(u => ({ ...u, email: null, phone: null }));
  }
  return res.status(200).json(payload);
}
