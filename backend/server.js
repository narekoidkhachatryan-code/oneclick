require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { createClient } = require("@supabase/supabase-js");
const app = express();
app.use((req, res, next) => {
  if (req.path === "/api/search/2gis" || (req.method === "OPTIONS" && req.path.startsWith("/api/"))) {
    const origin = req.get("origin") || null;
    console.log("API request", { method: req.method, path: req.path, origin });
    res.on("finish", () => console.log("API response", {
      method: req.method,
      path: req.path,
      status: res.statusCode,
      origin
    }));
  }
  next();
});
app.use(cors({ origin: (process.env.ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean), allowedHeaders: ["Content-Type", "Authorization"], methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"] }));
app.use(express.json({ limit: "1mb" }));
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !SUPABASE_ANON_KEY) { console.error("Missing Supabase environment variables"); process.exit(1); }
const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
async function requireUser(req, res, next) {
  const h = req.headers.authorization || ""; const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Требуется авторизация" });
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user) return res.status(401).json({ error: "Недействительная сессия" });
  req.user = data.user; next();
}
app.get("/health", async (_req, res) => {
  const { error } = await admin.from("companies").select("id", { head: true, count: "exact" });
  if (error) return res.status(503).json({ status: "error", database: error.message });
  res.json({ status: "ok", database: "connected" });
});
const regionCache = new Map();

function safe2gisErrorMessage(payload, apiKey) {
  const value = payload?.meta?.error?.message || payload?.meta?.message || payload?.error?.message || payload?.error;
  if (!value) return null;
  const message = typeof value === "string" ? value : JSON.stringify(value);
  return message.replaceAll(apiKey, "[redacted]").slice(0, 300);
}

async function resolve2gisRegion(city, apiKey) {
  const cacheKey = city.toLocaleLowerCase("ru-KZ");
  if (regionCache.has(cacheKey)) return regionCache.get(cacheKey);

  const url = new URL("https://catalog.api.2gis.com/2.0/region/search");
  url.searchParams.set("q", city);
  url.searchParams.set("locale", "ru_KZ");
  url.searchParams.set("key", apiKey);

  const response = await fetch(url);
  const payload = await response.json();
  if (!response.ok || payload?.meta?.code !== 200) {
    const code = payload?.meta?.code || response.status;
    const detail = safe2gisErrorMessage(payload, apiKey);
    console.warn("2GIS region lookup failed", { city, status: response.status, code, detail });
    return { error: code, detail };
  }

  const normalize = value => String(value || "").toLocaleLowerCase("ru-KZ").replace(/ё/g, "е").trim();
  const regions = (payload.result?.items || []).filter(item => item.type === "region" && item.id);
  const region = regions.find(item => normalize(item.name) === normalize(city)) || regions[0];
  if (!region) return { error: "REGION_NOT_FOUND" };

  const result = { id: String(region.id), name: region.name || city };
  regionCache.set(cacheKey, result);
  return result;
}

async function search2gisRegion(query, city, apiKey, page, pageSize) {
  let lastCode = "UNKNOWN";
  let lastDetail = null;
  const region = await resolve2gisRegion(city, apiKey);
  if (region.error) return { error: region.error, detail: region.detail || null };

  const fieldSets = [
    "items.full_address_name,items.contact_groups,items.rubrics,items.point",
    "items.full_address_name,items.rubrics,items.point",
    null
  ];

  for (let attempt = 0; attempt < fieldSets.length; attempt += 1) {
    const fields = fieldSets[attempt];
    const url = new URL("https://catalog.api.2gis.com/3.0/items");
    url.searchParams.set("q", query);
    url.searchParams.set("region_id", region.id);
    url.searchParams.set("type", "branch");
    url.searchParams.set("page", String(page));
    url.searchParams.set("page_size", String(pageSize));
    if (fields) url.searchParams.set("fields", fields);
    url.searchParams.set("key", apiKey);

    let response;
    let payload;
    try {
      response = await fetch(url);
      payload = await response.json();
    } catch (error) {
      console.error("2GIS request failed", {
        city,
        attempt: attempt + 1,
        errorType: error?.name || "Error"
      });
      return { error: "NETWORK_ERROR" };
    }

    if (response.ok && payload?.meta?.code === 200) {
      return { payload, city: region.name };
    }

    lastCode = payload?.meta?.code || response.status;
    lastDetail = safe2gisErrorMessage(payload, apiKey);
    console.warn("2GIS search attempt failed", {
      city,
      attempt: attempt + 1,
      status: response.status,
      code: lastCode,
      detail: lastDetail,
      requestedContacts: Boolean(fields && fields.includes("items.contact_groups"))
    });
  }

  return { error: lastCode, detail: lastDetail };
}

app.get("/api/search/2gis", requireUser, async (req, res) => {
  const apiKey = process.env.TWOGIS_API_KEY;
  if (!apiKey) return res.status(503).json({ error: "Поиск 2GIS пока не настроен" });
  const query = String(req.query.q || "").trim();
  const city = String(req.query.city || "").trim();
  if (!query) return res.status(400).json({ error: "Укажите поисковый запрос" });
  const page = Math.max(Number(req.query.page) || 1, 1);
  const pageSize = Math.min(Math.max(Number(req.query.limit) || 10, 1), 10);
  const targetCities = city ? [city] : ["Алматы", "Астана", "Шымкент", "Караганда", "Актобе"];

  try {
    const uniqueItems = new Map();
    let total = 0;
    let lastError = null;
    let lastDetail = null;

    for (const targetCity of targetCities) {
      const result = await search2gisRegion(query, targetCity, apiKey, page, pageSize);
      if (result.error) {
        lastError = result.error;
        lastDetail = result.detail || lastDetail;
        console.warn("2GIS regional search skipped", {
          city: targetCity,
          code: result.error,
          detail: result.detail || null
        });
        continue;
      }

      const found = result.payload.result?.items || [];
      total += result.payload.result?.total || found.length;
      for (const item of found) {
        const normalize = value => String(value || "")
          .toLocaleLowerCase("ru-KZ")
          .replace(/ё/g, "е")
          .replace(/[^\p{L}\p{N}]+/gu, " ")
          .trim();
        const nameKey = normalize(item.name);
        const addressKey = normalize(item.full_address_name || item.address_name);
        // 2GIS may return the same branch more than once with different item IDs.
        // Match by normalized name + address; fall back to the stable 2GIS ID when
        // the address is missing so we don't collapse unrelated businesses.
        const key = nameKey && addressKey
          ? nameKey + "|" + addressKey
          : String(item.id || targetCity + ":" + nameKey);
        if (!uniqueItems.has(key)) uniqueItems.set(key, { ...item, _searchCity: result.city });
      }
    }

    if (!uniqueItems.size && lastError) {
      console.error("2GIS search failed in all requested regions", { code: lastError, detail: lastDetail });
      return res.status(502).json({ error: "2GIS не выполнил поиск", code: lastError, detail: lastDetail });
    }

    const items = Array.from(uniqueItems.values()).map(item => {
      const contacts = (item.contact_groups || []).flatMap(group => group.contacts || []);
      const phone = contacts.find(contact => contact.type === "phone");
      const email = contacts.find(contact => contact.type === "email");
      const website = contacts.find(contact => contact.type === "website");
      const address = item.full_address_name || item.address_name || "";
      return {
        id: item.id,
        name: item.name,
        category: (item.rubrics || []).map(rubric => rubric.name).filter(Boolean).join(", "),
        city: item._searchCity || city || address.split(",")[0] || "Казахстан",
        address,
        phone: phone?.value || phone?.text || "",
        email: email?.value || email?.text || "",
        website: website?.url || website?.value || "",
        point: item.point || null,
        source: "2GIS"
      };
    });
    res.json({ items, total: total || items.length, page, limit: pageSize });
  } catch (error) {
    console.error("2GIS search handler failed", { errorType: error?.name || "Error" });
    res.status(502).json({ error: "Не удалось обработать ответ 2GIS", code: "HANDLER_ERROR" });
  }
});
app.get("/api/companies", requireUser, async (req, res) => {
  const search = String(req.query.search || "").replace(/[,%()]/g, " ").trim();
  const city = String(req.query.city || ""); const status = String(req.query.status || "");
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 250);
  const offset = Math.max(Number(req.query.offset) || 0, 0);
  let q = admin.from("companies").select("*", { count: "exact" }).eq("manager_id", req.user.id).order("created_at", { ascending: false }).range(offset, offset + limit - 1);
  if (city) q = q.eq("city", city); if (status) q = q.eq("status", status);
  if (search) q = q.or("name.ilike.%"+search+"%,bin.ilike.%"+search+"%,city.ilike.%"+search+"%");
  const { data, error, count } = await q;
  if (error) return res.status(500).json({ error: error.message });
  res.json({ items: data || [], total: count || 0, limit, offset });
});
app.get("/api/companies/:id", requireUser, async (req, res) => {
  const { data, error } = await admin.from("companies").select("*").eq("id", req.params.id).eq("manager_id", req.user.id).maybeSingle();
  if (error) return res.status(500).json({ error: error.message });
  if (!data) return res.status(404).json({ error: "Компания не найдена" }); res.json(data);
});
app.post("/api/companies", requireUser, async (req, res) => {
  const keys = ["name","bin","city","address","phone","website","source","status","notes"];
  const record = Object.fromEntries(keys.filter(k => req.body[k] !== undefined).map(k => [k, req.body[k]]));
  if (!record.name || !record.bin) return res.status(400).json({ error: "Название и БИН обязательны" });
  record.manager_id = req.user.id;
  const { data, error } = await admin.from("companies").insert(record).select("*").single();
  if (error) return res.status(400).json({ error: error.message }); res.status(201).json(data);
});
app.patch("/api/companies/:id", requireUser, async (req, res) => {
  const keys = ["name","city","address","phone","website","source","status","notes"];
  const patch = Object.fromEntries(keys.filter(k => req.body[k] !== undefined).map(k => [k, req.body[k]]));
  if (!Object.keys(patch).length) return res.status(400).json({ error: "Нет полей для изменения" });
  patch.updated_at = new Date().toISOString();
  const { data, error } = await admin.from("companies").update(patch).eq("id", req.params.id).eq("manager_id", req.user.id).select("*").maybeSingle();
  if (error) return res.status(400).json({ error: error.message });
  if (!data) return res.status(404).json({ error: "Компания не найдена" }); res.json(data);
});
app.delete("/api/companies/:id", requireUser, async (req, res) => {
  const { error } = await admin.from("companies").delete().eq("id", req.params.id).eq("manager_id", req.user.id);
  if (error) return res.status(400).json({ error: error.message }); res.json({ deleted: true });
});
app.use((err, _req, res, _next) => { console.error(err); res.status(500).json({ error: "Внутренняя ошибка сервера" }); });
const port = Number(process.env.PORT) || 10000;
app.listen(port, "0.0.0.0", () => console.log("OneClick API listening on " + port));
