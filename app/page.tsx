'use client';

import { FormEvent, useEffect, useMemo, useState } from "react";
import { createClient, Session, SupabaseClient } from "@supabase/supabase-js";
import { Search, LayoutDashboard, Users, Star, Bell, ChevronDown, MapPin, Phone, Globe, Download, Building2, Plus, MoreHorizontal, ExternalLink, CheckCircle2, LogOut } from "lucide-react";

type Lead = {
  id: string;
  name: string;
  category: string;
  city: string;
  address: string;
  phone: string;
  website: string;
  status: string;
  source: string;
};
type SearchResult = Omit<Lead, "status">;
type SearchResponse = { items: SearchResult[]; total: number };

const statuses = ["Новый", "В работе", "Связались", "Отложен", "Не подходит"];
const cities = ["Алматы", "Астана", "Шымкент", "Караганда", "Актобе"];

export default function Home() {
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authMessage, setAuthMessage] = useState("");

  const [leads, setLeads] = useState<Lead[]>([]);
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("Все города");
  const [status, setStatus] = useState("Все статусы");
  const [tab, setTab] = useState("Все лиды");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");

  useEffect(() => {
    if (!supabaseUrl || !supabaseAnonKey) {
      setAuthReady(true);
      return;
    }
    const client = createClient(supabaseUrl, supabaseAnonKey);
    setSupabase(client);
    client.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => data.subscription.unsubscribe();
  }, [supabaseUrl, supabaseAnonKey]);

  const current = leads.find(item => item.id === selected) || leads[0];
  const filtered = useMemo(
    () => leads.filter(item =>
      (tab !== "Избранное" || favorites.includes(item.id)) &&
      (status === "Все статусы" || item.status === status)
    ),
    [leads, tab, favorites, status]
  );

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setAuthMessage("");
    const result = authMode === "login"
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password });
    if (result.error) {
      setAuthMessage(result.error.message);
      return;
    }
    if (authMode === "signup" && !result.data.session) {
      setAuthMessage("Аккаунт создан. Проверь почту и подтверди регистрацию.");
    }
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!session?.access_token) {
      setError("Сначала войди в аккаунт.");
      return;
    }
    if (!apiBase) {
      setError("Нужно добавить адрес Render в настройки сайта.");
      return;
    }
    if (!query.trim()) {
      setError("Напиши, каких компаний ищем. Например: кафе.");
      return;
    }
    setSearching(true);
    try {
      const params = new URLSearchParams({ q: query.trim(), limit: "50" });
      if (city !== "Все города") params.set("city", city);
      const response = await fetch(apiBase + "/api/search/2gis?" + params.toString(), {
        headers: { Authorization: "Bearer " + session.access_token }
      });
      const payload = await response.json();
      if (!response.ok) {
        const message = payload.error || "Не получилось выполнить поиск.";
        setError(payload.code ? message + " (код " + payload.code + ")" : message);
        return;
      }
      const result = payload as SearchResponse;
      const found = (result.items || []).map(item => ({ ...item, status: "Новый" }));
      setLeads(found);
      setSearchTotal(result.total || found.length);
      setSelected(found[0]?.id || "");
      if (!found.length) setError("По этому запросу компании не нашлись. Попробуй другой запрос или город.");
    } catch {
      setError("Не получилось связаться с сервером. Проверь, что Render работает.");
    } finally {
      setSearching(false);
    }
  }

  function changeStatus(value: string) {
    setLeads(old => old.map(item => item.id === selected ? { ...item, status: value } : item));
  }

  function exportCsv() {
    const csv = ["Название;Категория;Город;Телефон;Сайт;Статус", ...filtered.map(item =>
      [item.name, item.category, item.city, item.phone, item.website, item.status].join(";")
    )].join("\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    link.download = "oneclick-leads.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  if (!authReady) return <main className="auth-screen"><div className="auth-card">Загружаю OneClick…</div></main>;

  if (!supabase) return (
    <main className="auth-screen">
      <div className="auth-card">
        <div className="brand"><div className="brandmark">1</div><div><b>oneclick</b><small>LEAD PLATFORM</small></div></div>
        <h1>Нужно подключить Supabase</h1>
        <p>Добавь в настройках сайта адрес Supabase и публичный ключ. После этого появится вход в OneClick.</p>
      </div>
    </main>
  );

  if (!session) return (
    <main className="auth-screen">
      <form className="auth-card" onSubmit={handleAuth}>
        <div className="brand"><div className="brandmark">1</div><div><b>oneclick</b><small>LEAD PLATFORM</small></div></div>
        <h1>{authMode === "login" ? "Вход в OneClick" : "Создать аккаунт"}</h1>
        <p>Войди, чтобы искать компании через 2GIS.</p>
        <label className="auth-label">Электронная почта
          <input className="auth-input" type="email" value={email} onChange={event => setEmail(event.target.value)} required />
        </label>
        <label className="auth-label">Пароль
          <input className="auth-input" type="password" value={password} onChange={event => setPassword(event.target.value)} required minLength={6} />
        </label>
        {authMessage && <p className="notice">{authMessage}</p>}
        <button className="primary" type="submit">{authMode === "login" ? "Войти" : "Зарегистрироваться"}</button>
        <button className="auth-switch" type="button" onClick={() => { setAuthMode(authMode === "login" ? "signup" : "login"); setAuthMessage(""); }}>
          {authMode === "login" ? "Первый раз? Создать аккаунт" : "Уже есть аккаунт? Войти"}
        </button>
      </form>
    </main>
  );

  const safeWebsite = current?.website && /^https?:\/\//i.test(current.website) ? current.website : "";

  return <main className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brandmark">1</div><div><b>oneclick</b><small>LEAD PLATFORM</small></div></div>
      <div className="workspace"><span className="workspace-dot"/> Казахстан <ChevronDown size={14}/></div>
      <div className="navlabel">РАБОЧЕЕ ПРОСТРАНСТВО</div>
      <button className="nav active"><LayoutDashboard size={18}/> Обзор</button>
      <button className="nav"><Users size={18}/> Найдено <span className="navcount">{searchTotal}</span></button>
      <button className="nav" onClick={() => setTab(tab === "Избранное" ? "Все лиды" : "Избранное")}><Star size={18}/> Избранное</button>
      <div className="navlabel">СИСТЕМА</div>
      <button className="nav" onClick={() => supabase.auth.signOut()}><LogOut size={18}/> Выйти</button>
      <div className="sidebar-bottom"><div className="avatar">{(session.user.email || "U").slice(0, 1).toUpperCase()}</div><div><b>{session.user.email}</b><small>OneClick</small></div><MoreHorizontal size={18}/></div>
    </aside>
    <section className="main">
      <header>
        <div><div className="eyebrow">ПОИСК ЛИДОВ / КАЗАХСТАН</div><h1>Лиды</h1><p>Ищи компании по Казахстану через 2GIS.</p></div>
        <div className="header-actions"><button className="iconbtn" title="Уведомления"><Bell size={18}/></button><div className="avatar">{(session.user.email || "U").slice(0, 1).toUpperCase()}</div></div>
      </header>
      <div className="stats">
        <div className="stat"><span>Найдено компаний</span><strong>{searchTotal}</strong><small>В последнем поиске</small><div className="staticon"><Users/></div></div>
        <div className="stat"><span>Новые</span><strong>{leads.filter(item => item.status === "Новый").length}</strong><small>В этом списке</small><div className="staticon purple"><Plus/></div></div>
        <div className="stat"><span>В работе</span><strong>{leads.filter(item => item.status === "В работе" || item.status === "Связались").length}</strong><small>В этом списке</small><div className="staticon green"><CheckCircle2/></div></div>
        <div className="stat"><span>Без сайта</span><strong>{leads.filter(item => !item.website).length}</strong><small>По данным 2GIS</small><div className="staticon orange"><Globe/></div></div>
      </div>
      <div className="content">
        <div className="listpanel">
          <div className="listhead"><div><h2>Поиск компаний</h2><p>Результаты из 2GIS</p></div><button className="export" onClick={exportCsv} disabled={!filtered.length}><Download size={15}/> Экспорт</button></div>
          <form className="filters" onSubmit={handleSearch}>
            <div className="search"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Например: стоматология, кафе…" /></div>
            <select value={city} onChange={event => setCity(event.target.value)} aria-label="Город">
              <option>Все города</option>{cities.map(item => <option key={item}>{item}</option>)}
            </select>
            <button className="searchbtn" type="submit" disabled={searching}>{searching ? "Ищу…" : "Найти"}</button>
          </form>
          {error && <div className="search-message">{error}</div>}
          <div className="tablehead"><span>КОМПАНИЯ</span><span>ГОРОД</span><span>СТАТУС</span><span>САЙТ</span></div>
          <div className="leadlist">
            {filtered.map(item => <button key={item.id} className={"leadrow " + (selected === item.id ? "chosen" : "")} onClick={() => setSelected(item.id)}>
              <div className="company"><div className="companyicon"><Building2 size={18}/></div><div><b>{item.name}</b><small>{item.category || "Компания"}</small></div></div>
              <span className="city">{item.city}</span>
              <span className={"status s" + item.status.replaceAll(" ", "")}>{item.status}</span>
              <span className="score">{item.website ? "Есть" : "Нет"}</span>
            </button>)}
            {!filtered.length && <div className="empty">Введи вид компании и нажми «Найти».</div>}
          </div>
          <div className="listfoot">Показано {filtered.length} из {searchTotal} компаний</div>
        </div>
        {current && <aside className="detail">
          <div className="detailtop"><span>КАРТОЧКА КОМПАНИИ</span><button onClick={() => setFavorites(list => list.includes(current.id) ? list.filter(id => id !== current.id) : [...list, current.id])} className="starbtn"><Star size={18} fill={favorites.includes(current.id) ? "currentColor" : "none"}/></button></div>
          <div className="detailhero"><div className="heroicon"><Building2 size={25}/></div><h2>{current.name}</h2><p>{current.category || "Компания"}</p><div className="scorepill">Источник: {current.source}</div></div>
          <div className="detailsection"><h3>Контактная информация</h3><div className="info"><MapPin/><span>{current.address || current.city}, Казахстан</span></div><div className="info"><Phone/><span>{current.phone || "Телефон не указан в 2GIS"}</span></div><div className="info"><Globe/><span>{safeWebsite ? <a href={safeWebsite} target="_blank" rel="noreferrer">{current.website}</a> : "Сайт не указан в 2GIS"}</span></div></div>
          <div className="detailsection"><h3>Данные компании</h3><div className="data"><span>БИН</span><b>Пока не получен</b></div><div className="data"><span>Город</span><b>{current.city}</b></div></div>
          <div className="detailsection"><h3>Статус лида</h3><select className="statusselect" value={current.status} onChange={event => changeStatus(event.target.value)}>{statuses.map(item => <option key={item}>{item}</option>)}</select></div>
          {safeWebsite && <a className="primary" href={safeWebsite} target="_blank" rel="noreferrer">Открыть сайт <ExternalLink size={16}/></a>}
        </aside>}
      </div>
      <footer>ONECLICK <span>•</span> ПОИСК / 2GIS <span>•</span> ПОИСК В КАЗАХСТАНЕ</footer>
    </section>
  </main>;
}
