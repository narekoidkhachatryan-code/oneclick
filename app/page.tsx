'use client';

import { FormEvent, useEffect, useMemo, useState } from "react";
import { createClient, Session, SupabaseClient } from "@supabase/supabase-js";
import {
  ArrowLeft, Bell, Building2, CheckCircle2, ChevronDown, Download, ExternalLink,
  Globe, LayoutDashboard, LogOut, Mail, MapPin, MessageCircle, Navigation, Phone,
  Search, Star, Users, X
} from "lucide-react";

type LeadStatus = "Новый" | "В работе" | "Связались" | "Отложен" | "Не подходит";
type Lead = {
  id: string;
  name: string;
  category: string;
  city: string;
  address: string;
  phone: string;
  email?: string;
  website: string;
  status: LeadStatus;
  source: string;
  point?: { lon?: number; lat?: number } | null;
};
type SearchResult = Omit<Lead, "status">;
type SearchResponse = { items: SearchResult[]; total: number };
type View = "search" | "results" | "favorites";
type StoredWorkspace = {
  results: Lead[];
  savedLeads: Lead[];
  favorites: string[];
  searchTotal: number;
};

const statuses: LeadStatus[] = ["Новый", "В работе", "Связались", "Отложен", "Не подходит"];
const cities = ["Алматы", "Астана", "Шымкент", "Караганда", "Актобе"];

function uniqueLeads(leads: Lead[]) {
  const map = new Map<string, Lead>();
  leads.forEach(lead => { if (!map.has(lead.id)) map.set(lead.id, lead); });
  return Array.from(map.values());
}

function phoneLink(phone: string) {
  return "tel:" + phone.replace(/[^\d+]/g, "");
}

function whatsappLink(lead: Lead) {
  const digits = lead.phone.replace(/\D/g, "");
  const message = "Здравствуйте! Пишу по поводу вашей компании " + lead.name + ".";
  return "https://wa.me/" + digits + "?text=" + encodeURIComponent(message);
}

function mapLink(lead: Lead) {
  const q = [lead.name, lead.address, lead.city].filter(Boolean).join(" ");
  return "https://2gis.kz/search/" + encodeURIComponent(q);
}

function baSearchLink(lead: Lead) {
  const url = new URL("https://ba.prg.kz/list");
  const query = lead.phone || [lead.name, lead.city].filter(Boolean).join(" ");
  url.searchParams.set("text", query);
  return url.toString();
}

function websiteLink(website: string) {
  if (!website) return "";
  return /^https?:\/\//i.test(website) ? website : "https://" + website;
}

export default function Home() {
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authMessage, setAuthMessage] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  const [results, setResults] = useState<Lead[]>([]);
  const [savedLeads, setSavedLeads] = useState<Lead[]>([]);
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("Все города");
  const [statusFilter, setStatusFilter] = useState("Все статусы");
  const [listFilter, setListFilter] = useState("");
  const [view, setView] = useState<View>("search");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [workspaceLoadedFor, setWorkspaceLoadedFor] = useState("");

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
  const userId = session?.user.id || "";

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
    }).catch(() => setAuthReady(true));
    const { data } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => data.subscription.unsubscribe();
  }, [supabaseUrl, supabaseAnonKey]);

  useEffect(() => {
    if (!userId) return;
    setWorkspaceLoadedFor("");
    try {
      const raw = localStorage.getItem("oneclick-workspace-" + userId);
      if (raw) {
        const data = JSON.parse(raw) as StoredWorkspace;
        setResults(Array.isArray(data.results) ? data.results : []);
        setSavedLeads(Array.isArray(data.savedLeads) ? data.savedLeads : []);
        setFavorites(Array.isArray(data.favorites) ? data.favorites : []);
        setSearchTotal(Number(data.searchTotal) || 0);
      } else {
        setResults([]);
        setSavedLeads([]);
        setFavorites([]);
        setSearchTotal(0);
      }
    } catch {
      setResults([]);
      setSavedLeads([]);
      setFavorites([]);
      setSearchTotal(0);
    }
    setWorkspaceLoadedFor(userId);
  }, [userId]);

  useEffect(() => {
    if (!userId || workspaceLoadedFor !== userId) return;
    const data: StoredWorkspace = { results, savedLeads, favorites, searchTotal };
    try {
      localStorage.setItem("oneclick-workspace-" + userId, JSON.stringify(data));
    } catch {
      setNotice("Не удалось сохранить данные на этом устройстве.");
    }
  }, [userId, workspaceLoadedFor, results, savedLeads, favorites, searchTotal]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const allLeads = useMemo(() => uniqueLeads([...savedLeads, ...results]), [savedLeads, results]);
  const sourceList = useMemo(() => {
    if (view === "favorites") return allLeads.filter(item => favorites.includes(item.id));
    return results;
  }, [view, allLeads, favorites, results]);
  const visibleLeads = useMemo(() => sourceList.filter(item => {
    const matchesStatus = statusFilter === "Все статусы" || item.status === statusFilter;
    const needle = listFilter.trim().toLocaleLowerCase("ru");
    const matchesText = !needle || [item.name, item.category, item.city, item.address].join(" ").toLocaleLowerCase("ru").includes(needle);
    return matchesStatus && matchesText;
  }), [sourceList, statusFilter, listFilter]);
  const current = visibleLeads.find(item => item.id === selected) || visibleLeads[0] || null;
  const inWorkCount = allLeads.filter(item => item.status === "В работе" || item.status === "Связались").length;
  const noWebsiteCount = results.filter(item => !item.website).length;
  const currentSaved = current ? savedLeads.some(item => item.id === current.id) : false;
  const currentFavorite = current ? favorites.includes(current.id) : false;
  const safeWebsite = current ? websiteLink(current.website) : "";

  function writeWorkspace(
    nextResults: Lead[] = results,
    nextSavedLeads: Lead[] = savedLeads,
    nextFavorites: string[] = favorites,
    nextSearchTotal: number = searchTotal
  ) {
    if (!userId) return false;
    try {
      localStorage.setItem("oneclick-workspace-" + userId, JSON.stringify({
        results: nextResults,
        savedLeads: nextSavedLeads,
        favorites: nextFavorites,
        searchTotal: nextSearchTotal
      } satisfies StoredWorkspace));
      return true;
    } catch {
      return false;
    }
  }

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || authBusy) return;
    setAuthMessage("");
    setAuthBusy(true);
    try {
      const result = authMode === "login"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });
      if (result.error) {
        setAuthMessage(result.error.message);
      } else if (authMode === "signup" && !result.data.session) {
        setAuthMessage("Аккаунт создан. Проверь почту и подтверди регистрацию.");
      }
    } catch {
      setAuthMessage("Не получилось связаться с Supabase. Попробуй ещё раз.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function signOut() {
    await supabase?.auth.signOut();
    setProfileOpen(false);
    setDetailOpen(false);
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!session?.access_token) {
      setError("Сначала войди в аккаунт.");
      return;
    }
    if (!apiBase) {
      setError("Не задан адрес Render в настройках сайта.");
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
        setError(payload.detail ? message + ": " + payload.detail : payload.code ? message + " (код " + payload.code + ")" : message);
        return;
      }
      const result = payload as SearchResponse;
      const savedMap = new Map(savedLeads.map(item => [item.id, item]));
      const found = (result.items || []).map(item => ({
        ...item,
        status: savedMap.get(item.id)?.status || "Новый"
      } as Lead));
      const nextTotal = result.total || found.length;
      setResults(found);
      setSearchTotal(nextTotal);
      if (!writeWorkspace(found, savedLeads, favorites, nextTotal)) setNotice("Не удалось сохранить поиск в этом браузере.");
      setSelected(found[0]?.id || "");
      setView("results");
      setDetailOpen(false);
      if (!found.length) setError("По этому запросу компании не нашлись. Попробуй другой запрос или город.");
    } catch {
      setError("Не получилось связаться с Render. Проверь интернет и попробуй ещё раз.");
    } finally {
      setSearching(false);
    }
  }

  function toggleSaved(lead: Lead) {
    const exists = savedLeads.some(item => item.id === lead.id);
    const nextSaved = exists ? savedLeads.filter(item => item.id !== lead.id) : [...savedLeads, lead];
    const nextFavorites = exists ? favorites.filter(id => id !== lead.id) : favorites;
    setSavedLeads(nextSaved);
    if (exists) setFavorites(nextFavorites);
    const persisted = writeWorkspace(results, nextSaved, nextFavorites, searchTotal);
    setNotice(!persisted ? "Не удалось сохранить изменения в этом браузере." : exists ? "Лид удалён из сохранённых." : "Лид сохранён на этом устройстве.");
  }

  function toggleFavorite(lead: Lead) {
    const isFavorite = favorites.includes(lead.id);
    const nextFavorites = isFavorite ? favorites.filter(id => id !== lead.id) : [...favorites, lead.id];
    const nextSaved = !isFavorite && !savedLeads.some(item => item.id === lead.id)
      ? [...savedLeads, lead]
      : savedLeads;
    setFavorites(nextFavorites);
    if (nextSaved !== savedLeads) setSavedLeads(nextSaved);
    const persisted = writeWorkspace(results, nextSaved, nextFavorites, searchTotal);
    setNotice(!persisted ? "Не удалось сохранить изменения в этом браузере." : isFavorite ? "Убрано из избранного." : "Добавлено в избранное.");
  }

  function changeStatus(value: LeadStatus) {
    if (!current) return;
    const nextResults = results.map(item => item.id === current.id ? { ...item, status: value } : item);
    const nextSaved = savedLeads.map(item => item.id === current.id ? { ...item, status: value } : item);
    setResults(nextResults);
    setSavedLeads(nextSaved);
    const persisted = writeWorkspace(nextResults, nextSaved, favorites, searchTotal);
    setNotice(persisted ? "Статус обновлён." : "Не удалось сохранить статус в этом браузере.");
  }

  function exportCsv() {
    if (!visibleLeads.length) return;
    const cell = (value: string) => '"' + String(value || "").replace(/"/g, '""') + '"';
    const rows = [
      ["Название", "Категория", "Город", "Адрес", "Телефон", "Email", "Сайт", "Статус"],
      ...visibleLeads.map(item => [item.name, item.category, item.city, item.address, item.phone, item.email || "", item.website, item.status])
    ];
    const csv = rows.map(row => row.map(cell).join(";")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    link.download = "oneclick-leads.csv";
    link.click();
    URL.revokeObjectURL(link.href);
    setNotice("Файл CSV скачан.");
  }

  if (!authReady) return <main className="auth-screen"><div className="auth-card loading-card">Загружаю OneClick…</div></main>;

  if (!supabase) return (
    <main className="auth-screen">
      <div className="auth-card">
        <Brand />
        <h1>Нужно подключить Supabase</h1>
        <p>Добавь в Vercel адрес Supabase и публичный ключ, чтобы включить вход в OneClick.</p>
      </div>
    </main>
  );

  if (!session) return (
    <main className="auth-screen">
      <form className="auth-card" onSubmit={handleAuth}>
        <Brand />
        <h1>{authMode === "login" ? "Вход в OneClick" : "Создать аккаунт"}</h1>
        <p>{authMode === "login" ? "Войди, чтобы искать компании через 2GIS." : "Создай аккаунт, чтобы начать поиск компаний."}</p>
        <label className="auth-label">Электронная почта
          <input className="auth-input" type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" required />
        </label>
        <label className="auth-label">Пароль
          <input className="auth-input" type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete={authMode === "login" ? "current-password" : "new-password"} minLength={6} required />
        </label>
        {authMessage && <p className="notice" role="status">{authMessage}</p>}
        <button className="primary auth-submit" type="submit" disabled={authBusy}>{authBusy ? "Подожди…" : authMode === "login" ? "Войти" : "Зарегистрироваться"}</button>
        <button className="auth-switch" type="button" onClick={() => { setAuthMode(authMode === "login" ? "signup" : "login"); setAuthMessage(""); }}>
          {authMode === "login" ? "Первый раз? Создать аккаунт" : "Уже есть аккаунт? Войти"}
        </button>
      </form>
    </main>
  );

  const heading = view === "favorites" ? "Избранное" : view === "results" ? "Результаты поиска" : "Лиды";
  const subtitle = view === "favorites" ? "Компании, которые ты отметил звездой." : view === "results" ? "Найдено через 2GIS." : "Ищи компании по Казахстану через 2GIS.";

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <Brand />
        <div className="workspace"><span className="workspace-dot" /> Казахстан <ChevronDown size={14} /></div>
        <div className="navlabel">РАБОЧЕЕ ПРОСТРАНСТВО</div>
        <button className={"nav " + (view === "search" ? "active" : "")} onClick={() => { setView("search"); setDetailOpen(false); }}>
          <LayoutDashboard size={18} /><span>Обзор</span>
        </button>
        <button className={"nav " + (view === "results" ? "active" : "")} onClick={() => { setView("results"); setDetailOpen(false); }}>
          <Users size={18} /><span>Найдено</span><span className="navcount">{results.length}</span>
        </button>
        <button className={"nav " + (view === "favorites" ? "active" : "")} onClick={() => { setView("favorites"); setDetailOpen(false); }}>
          <Star size={18} /><span>Избранное</span><span className="navcount">{favorites.length}</span>
        </button>
        <div className="navlabel navlabel-system">СИСТЕМА</div>
        <button className="nav" onClick={signOut}><LogOut size={18} /><span>Выйти</span></button>
        <div className="sidebar-bottom">
          <div className="sidebar-account">
            <span className="avatar">{(session.user.email || "U").slice(0, 1).toUpperCase()}</span>
            <span className="profile-label"><b>{session.user.email}</b><small>OneClick</small></span>
          </div>
        </div>
      </aside>

      <section className="main">
        <header className="topbar">
          <div className="heading-block">
            <div className="eyebrow">ПОИСК ЛИДОВ / КАЗАХСТАН</div>
            <h1>{heading}</h1>
            <p>{subtitle}</p>
          </div>
          <div className="header-actions">
            <button className="icon-button" title="Уведомления" aria-label="Уведомления" aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen(old => !old)}>
              <Bell size={19} />
            </button>
            <button className="avatar avatar-button" onClick={() => setProfileOpen(old => !old)} aria-label="Открыть профиль">
              {(session.user.email || "U").slice(0, 1).toUpperCase()}
            </button>
            {notificationsOpen && <div className="notification-popover">
              <div className="popover-head"><b>Уведомления</b><button onClick={() => setNotificationsOpen(false)} aria-label="Закрыть"><X size={16} /></button></div>
              <p>Пока новых уведомлений нет.</p>
            </div>}
            {profileOpen && <div className="profile-popover">
              <b>{session.user.email}</b>
              <button onClick={signOut}><LogOut size={16} /> Выйти</button>
            </div>}
          </div>
        </header>

        <div className="stats">
          <div className="stat"><span>Найдено компаний</span><strong>{searchTotal}</strong><small>В последнем поиске</small><Users className="staticon" /></div>
          <div className="stat"><span>Сохранено</span><strong>{savedLeads.length}</strong><small>На этом устройстве</small><Building2 className="staticon purple" /></div>
          <div className="stat"><span>В работе</span><strong>{inWorkCount}</strong><small>Из сохранённых и найденных</small><CheckCircle2 className="staticon green" /></div>
          <div className="stat"><span>Без сайта</span><strong>{noWebsiteCount}</strong><small>В последнем поиске</small><Globe className="staticon orange" /></div>
        </div>

        <div className={"content " + (current ? "has-detail" : "no-detail")}>
          <section className="listpanel">
            <div className="listhead">
              <div><h2>{view === "favorites" ? "Избранные компании" : "Поиск компаний"}</h2><p>{view === "favorites" ? "Быстрый доступ к отмеченным лидам." : "Результаты из 2GIS"}</p></div>
              <button className="export-button" onClick={exportCsv} disabled={!visibleLeads.length}><Download size={16} /><span>Экспорт</span></button>
            </div>

            {view !== "favorites" && <form className="filters" onSubmit={handleSearch}>
              <label className="searchbox">
                <Search size={18} />
                <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Например: кафе, стоматология…" aria-label="Что ищем" />
              </label>
              <label className="city-select-wrap">
                <MapPin size={16} />
                <select value={city} onChange={event => setCity(event.target.value)} aria-label="Город">
                  <option>Все города</option>{cities.map(item => <option key={item}>{item}</option>)}
                </select>
                <ChevronDown size={14} />
              </label>
              <button className="search-button" type="submit" disabled={searching}>
                <Search size={17} /><span>{searching ? "Ищу…" : "Найти"}</span>
              </button>
            </form>}

            {view === "favorites" && <div className="list-tools">
              <label className="searchbox compact-search"><Search size={17} /><input value={listFilter} onChange={event => setListFilter(event.target.value)} placeholder="Найти в избранном" aria-label="Фильтр избранного" /></label>
              <select className="status-filter" value={statusFilter} onChange={event => setStatusFilter(event.target.value)} aria-label="Фильтр по статусу">
                <option>Все статусы</option>{statuses.map(item => <option key={item}>{item}</option>)}
              </select>
            </div>}
            {view !== "favorites" && <div className="list-tools">
              <label className="searchbox compact-search"><Search size={17} /><input value={listFilter} onChange={event => setListFilter(event.target.value)} placeholder="Фильтр по названию или адресу" aria-label="Фильтр результатов" /></label>
              <select className="status-filter" value={statusFilter} onChange={event => setStatusFilter(event.target.value)} aria-label="Фильтр по статусу">
                <option>Все статусы</option>{statuses.map(item => <option key={item}>{item}</option>)}
              </select>
            </div>}

            {error && <div className="search-message" role="status">{error}</div>}
            <div className="lead-list">
              {visibleLeads.map(item => (
                <article className={"lead-card " + (selected === item.id ? "selected" : "")} key={item.id}>
                  <button className="lead-main" onClick={() => { setSelected(item.id); setDetailOpen(true); }}>
                    <span className="company-icon"><Building2 size={19} /></span>
                    <span className="company-copy"><b>{item.name}</b><small>{item.category || "Компания"} · {item.city}</small></span>
                    <span className={"status-pill status-" + item.status.replaceAll(" ", "-")}>{item.status}</span>
                  </button>
                  <div className="lead-card-actions">
                    {item.phone && <a className="quick-action" href={phoneLink(item.phone)} aria-label={"Позвонить: " + item.name}><Phone size={16} /><span>Позвонить</span></a>}
                    <button className={"quick-star " + (favorites.includes(item.id) ? "is-favorite" : "")} onClick={() => toggleFavorite(item)} aria-label={favorites.includes(item.id) ? "Убрать из избранного" : "Добавить в избранное"}>
                      <Star size={17} fill={favorites.includes(item.id) ? "currentColor" : "none"} />
                    </button>
                  </div>
                </article>
              ))}
              {!visibleLeads.length && <div className="empty-state">
                <div className="empty-icon"><Building2 size={22} /></div>
                <b>{view === "favorites" ? "Пока нет избранных компаний" : view === "results" && !results.length ? "Сначала выполни поиск" : "Компании не найдены"}</b>
                <span>{view === "favorites" ? "Нажми на звезду в карточке компании, чтобы добавить её сюда." : "Введи запрос, например «кафе», и выбери город."}</span>
                {view === "favorites" && <button className="secondary-button" onClick={() => setView("results")}>К результатам</button>}
              </div>}
            </div>
            <div className="listfoot">Показано {visibleLeads.length} из {view === "favorites" ? favorites.length : searchTotal} компаний</div>
          </section>

          {current && <aside className={"detail " + (detailOpen ? "detail-open" : "")}>
            <div className="detailtop">
              <button className="detail-back" onClick={() => setDetailOpen(false)}><ArrowLeft size={18} /> Назад к компаниям</button>
              <span className="detail-label">КАРТОЧКА КОМПАНИИ</span>
              <button className={"star-button " + (currentFavorite ? "is-favorite" : "")} onClick={() => toggleFavorite(current)} aria-label={currentFavorite ? "Убрать из избранного" : "Добавить в избранное"}>
                <Star size={19} fill={currentFavorite ? "currentColor" : "none"} />
              </button>
            </div>
            <div className="detailhero">
              <div className="hero-icon"><Building2 size={26} /></div>
              <h2>{current.name}</h2>
              <p>{current.category || "Компания"}{current.city ? " · " + current.city : ""}</p>
              <span className="source-pill">Источник: {current.source || "2GIS"}</span>
            </div>

            <div className="contact-actions">
              {current.phone && <a className="contact-button call-button" href={phoneLink(current.phone)}><Phone size={18} /><span>Позвонить</span></a>}
              {current.phone && <a className="contact-button whatsapp-button" href={whatsappLink(current)} target="_blank" rel="noreferrer"><MessageCircle size={18} /><span>Написать в WhatsApp</span></a>}
              {current.email && <a className="contact-button mail-button" href={"mailto:" + current.email}><Mail size={18} /><span>Написать на почту</span></a>}
              <a className="contact-button map-button" href={mapLink(current)} target="_blank" rel="noreferrer"><Navigation size={18} /><span>Открыть в 2GIS</span><ExternalLink size={14} /></a>
              <a className="contact-button ba-button" href={baSearchLink(current)} target="_blank" rel="noopener noreferrer"><Search size={18} /><span>Открыть в BA</span><ExternalLink size={14} /></a>
              {safeWebsite && <a className="contact-button site-button" href={safeWebsite} target="_blank" rel="noreferrer"><Globe size={18} /><span>Открыть сайт</span><ExternalLink size={14} /></a>}
            </div>
            <p className="lookup-note">{current.phone ? "BA откроет поиск по телефону. Сверь результат по названию и адресу." : "Телефона в 2GIS нет — BA откроется с поиском по названию и городу."}</p>

            <div className="detailsection">
              <h3>Контактная информация</h3>
              <div className="info"><MapPin size={17} /><span>{current.address || current.city || "Адрес не указан"}</span></div>
              <div className="info"><Phone size={17} /><span>{current.phone || "Телефон не указан в 2GIS"}</span></div>
              <div className="info"><Mail size={17} /><span>{current.email || "Электронная почта не указана в 2GIS"}</span></div>
              <div className="info"><Globe size={17} /><span>{current.website || "Сайт не указан в 2GIS"}</span></div>
            </div>

            <div className="detailsection">
              <h3>Работа с лидом</h3>
              <label className="status-label">Статус
                <select className="status-select" value={current.status} onChange={event => changeStatus(event.target.value as LeadStatus)}>
                  {statuses.map(item => <option key={item}>{item}</option>)}
                </select>
              </label>
              <button className={"save-button " + (currentSaved ? "saved" : "")} onClick={() => toggleSaved(current)}>
                <CheckCircle2 size={18} />{currentSaved ? "Убрать из сохранённых" : "Сохранить лид"}
              </button>
            </div>
            <p className="local-save-note">Сохранённые лиды хранятся в этом браузере на этом устройстве.</p>
          </aside>}
        </div>

        <footer>ONECLICK <span>•</span> ПОИСК / 2GIS <span>•</span> ПОИСК В КАЗАХСТАНЕ</footer>
      </section>

      <nav className="mobile-nav" aria-label="Главная навигация">
        <button className={view === "search" ? "active" : ""} onClick={() => { setView("search"); setDetailOpen(false); }}><LayoutDashboard size={20} /><span>Обзор</span></button>
        <button className={view === "results" ? "active" : ""} onClick={() => { setView("results"); setDetailOpen(false); }}><Users size={20} /><span>Найдено</span></button>
        <button className={view === "favorites" ? "active" : ""} onClick={() => { setView("favorites"); setDetailOpen(false); }}><Star size={20} /><span>Избранное</span></button>
        <button onClick={signOut}><LogOut size={20} /><span>Выйти</span></button>
      </nav>
      {notice && <div className="toast" role="status">{notice}</div>}
    </main>
  );
}

function Brand() {
  return <div className="brand"><div className="brandmark">1</div><div><b>oneclick</b><small>LEAD PLATFORM</small></div></div>;
}
