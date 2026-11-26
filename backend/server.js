require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { createClient } = require("@supabase/supabase-js");
const app = express();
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
app.get("/api/companies", requireUser, async (req, res) => {
  const search = String(req.query.search || "").replace(/[,%()]/g, " ").trim();
  const city = String(req.query.city || ""); const status = String(req.query.status || "");
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 250);
  const offset = Math.max(Number(req.query.offset) || 0, 0);
  let q = admin.from("companies").select("*", { count: "exact" }).order("created_at", { ascending: false }).range(offset, offset + limit - 1);
  if (city) q = q.eq("city", city); if (status) q = q.eq("status", status);
  if (search) q = q.or("name.ilike.%"+search+"%,bin.ilike.%"+search+"%,city.ilike.%"+search+"%");
  const { data, error, count } = await q;
  if (error) return res.status(500).json({ error: error.message });
  res.json({ items: data || [], total: count || 0, limit, offset });
});
app.get("/api/companies/:id", requireUser, async (req, res) => {
  const { data, error } = await admin.from("companies").select("*").eq("id", req.params.id).maybeSingle();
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
  const keys = ["name","city","address","phone","website","source","status","manager_id","notes"];
  const patch = Object.fromEntries(keys.filter(k => req.body[k] !== undefined).map(k => [k, req.body[k]]));
  if (!Object.keys(patch).length) return res.status(400).json({ error: "Нет полей для изменения" });
  patch.updated_at = new Date().toISOString();
  const { data, error } = await admin.from("companies").update(patch).eq("id", req.params.id).select("*").maybeSingle();
  if (error) return res.status(400).json({ error: error.message });
  if (!data) return res.status(404).json({ error: "Компания не найдена" }); res.json(data);
});
app.delete("/api/companies/:id", requireUser, async (req, res) => {
  const { error } = await admin.from("companies").delete().eq("id", req.params.id);
  if (error) return res.status(400).json({ error: error.message }); res.json({ deleted: true });
});
app.use((err, _req, res, _next) => { console.error(err); res.status(500).json({ error: "Внутренняя ошибка сервера" }); });
const port = Number(process.env.PORT) || 10000;
app.listen(port, "0.0.0.0", () => console.log("OneClick API listening on " + port));
