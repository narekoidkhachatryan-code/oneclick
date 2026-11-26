'use client';

import { useMemo, useState } from "react";
import { Search, LayoutDashboard, Users, Star, Settings, Bell, ChevronDown, MapPin, Phone, Globe, Download, SlidersHorizontal, Building2, Plus, MoreHorizontal, ExternalLink, CheckCircle2 } from "lucide-react";

type Lead = { id:number; name:string; category:string; city:string; address:string; phone:string; bin:string; status:string; score:number; source:string; site:boolean };
const initial: Lead[] = [
  {id:1,name:"Alem Coffee",category:"Кафе и рестораны",city:"Алматы",address:"пр. Абая, 44",phone:"+7 727 000 11 22",bin:"190540012345",status:"Новый",score:92,source:"2GIS",site:false},
  {id:2,name:"Techno Market KZ",category:"Электроника",city:"Астана",address:"ул. Сыганак, ાન 15",phone:"+7 717 000 22 33",bin:"201140023456",status:"В работе",score:86,source:"2GIS + BA",site:true},
  {id:3,name:"Beauty Room",category:"Красота",city:"Шымкент",address:"ул. Байтурсынова, 8",phone:"+7 725 000 33 44",bin:"180720034567",status:"Новый",score:81,source:"2GIS",site:false},
  {id:4,name:"AutoLine Service",category:"Автосервис",city:"Караганда",address:"ул. Ермекова, 21",phone:"+7 721 000 44 55",bin:"210330045678",status:"Связались",score:75,source:"2GIS + BA",site:false},
  {id:5,name:"Orda Dental",category:"Стоматология",city:"Алматы",address:"мкр. Самал-2, 16",phone:"+7 727 000 55 66",bin:"170910056789",status:"Новый",score:73,source:"2GIS",site:true},
  {id:6,name:"Qazaq Fitness",category:"Фитнес",city:"Актобе",address:"пр. Абилкайыр-хана, 30",phone:"+7 713 000 66 77",bin:"220610067890",status:"Отложен",score:69,source:"2GIS + BA",site:false}
];
const statuses = ["Новый","В работе","Связались","Отложен","Не подходит"];

export default function Home() {
  const [leads,setLeads] = useState(initial);
  const [selected,setSelected] = useState(1);
  const [query,setQuery] = useState("");
  const [city,setCity] = useState("Все города");
  const [status,setStatus] = useState("Все статусы");
  const [tab,setTab] = useState("Все лиды");
  const [favorites,setFavorites] = useState<number[]>([]);
  const current = leads.find(x=>x.id===selected) || leads[0];
  const filtered = useMemo(()=>leads.filter(x=>(tab!=="Избранное" || favorites.includes(x.id)) && (city==="Все города" || x.city===city) && (status==="Все статусы" || x.status===status) && (x.name+" "+x.category+" "+x.city+" "+x.bin).toLowerCase().includes(query.toLowerCase())),[leads,query,city,status,tab,favorites]);
  const changeStatus=(value:string)=>setLeads(old=>old.map(x=>x.id===selected?{...x,status:value}:x));
  const exportCsv=()=>{const csv=["Название;Категория;Город;Телефон;БИН;Статус",...filtered.map(x=>[x.name,x.category,x.city,x.phone,x.bin,x.status].join(";"))].join("\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"}));a.download="oneclick-leads.csv";a.click();URL.revokeObjectURL(a.href)};
  return <main className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brandmark">1</div><div><b>oneclick</b><small>LEAD PLATFORM</small></div></div>
      <div className="workspace"><span className="workspace-dot"/> Казахстан <ChevronDown size={14}/></div>
      <div className="navlabel">РАБОЧЕЕ ПРОСТРАНСТВО</div>
      <button className="nav active"><LayoutDashboard size={18}/> Обзор</button>
      <button className="nav"><Users size={18}/> Все лиды <span className="navcount">{leads.length}</span></button>
      <button className="nav" onClick={()=>setTab(tab==="Избранное"?"Все лиды":"Избранное")}><Star size={18}/> Избранное</button>
      <div className="navlabel">СИСТЕМА</div>
      <button className="nav"><Settings size={18}/> Настройки</button>
      <div className="sidebar-bottom"><div className="avatar">М</div><div><b>Менеджер</b><small>Отдел продаж</small></div><MoreHorizontal size={18}/></div>
    </aside>
    <section className="main">
      <header><div><div className="eyebrow">ПАНЕЛЬ УПРАВЛЕНИЯ / КАЗАХСТАН</div><h1>Лиды</h1><p>Управляйте компаниями и возможностями в одном месте.</p></div><div className="header-actions"><button className="iconbtn"><Bell size={18}/></button><div className="avatar">М</div></div></header>
      <div className="stats">
        <div className="stat"><span>Всего лидов</span><strong>{leads.length}</strong><small>В вашей базе</small><div className="staticon"><Users/></div></div>
        <div className="stat"><span>Новые</span><strong>{leads.filter(x=>x.status==="Новый").length}</strong><small>Ожидают обработки</small><div className="staticon purple"><Plus/></div></div>
        <div className="stat"><span>В работе</span><strong>{leads.filter(x=>x.status==="В работе"||x.status==="Связались").length}</strong><small>Активные контакты</small><div className="staticon green"><CheckCircle2/></div></div>
        <div className="stat"><span>Без сайта</span><strong>{leads.filter(x=>!x.site).length}</strong><small>Потенциальные клиенты</small><div className="staticon orange"><Globe/></div></div>
      </div>
      <div className="content">
        <div className="listpanel">
          <div className="listhead"><div><h2>База компаний</h2><p>Демонстрационные данные интерфейса</p></div><button className="export" onClick={exportCsv}><Download size={15}/> Экспорт</button></div>
          <div className="filters"><div className="search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Поиск по названию, БИН, городу..."/></div><select value={city} onChange={e=>setCity(e.target.value)}><option>Все города</option>{["Алматы","Астана","Шымкент","Караганда","Актобе"].map(x=><option key={x}>{x}</option>)}</select><select value={status} onChange={e=>setStatus(e.target.value)}><option>Все статусы</option>{statuses.map(x=><option key={x}>{x}</option>)}</select><button className="filterbtn"><SlidersHorizontal size={16}/></button></div>
          <div className="tablehead"><span>КОМПАНИЯ</span><span>ГОРОД</span><span>СТАТУС</span><span>ОЦЕНКА</span></div>
          <div className="leadlist">{filtered.map(x=><button key={x.id} className={"leadrow "+(selected===x.id?"chosen":"")} onClick={()=>setSelected(x.id)}><div className="company"><div className="companyicon"><Building2 size={18}/></div><div><b>{x.name}</b><small>{x.category}</small></div></div><span className="city">{x.city}</span><span className={"status s"+x.status.replaceAll(" ","")}>{x.status}</span><span className="score">{x.score}<i>/100</i></span></button>)}{filtered.length===0&&<div className="empty">Ничего не найдено</div>}</div>
          <div className="listfoot">Показано {filtered.length} из {leads.length} компаний</div>
        </div>
        <aside className="detail">
          <div className="detailtop"><span>КАРТОЧКА КОМПАНИИ</span><button onClick={()=>setFavorites(f=>f.includes(current.id)?f.filter(i=>i!==current.id):[...f,current.id])} className="starbtn"><Star size={18} fill={favorites.includes(current.id)?"currentColor":"none"}/></button></div>
          <div className="detailhero"><div className="heroicon"><Building2 size={25}/></div><h2>{current.name}</h2><p>{current.category}</p><div className="scorepill">Потенциал: {current.score}/100</div></div>
          <div className="detailsection"><h3>Контактная информация</h3><div className="info"><MapPin/><span>{current.address}, {current.city}, Казахстан</span></div><div className="info"><Phone/><span>{current.phone}</span></div><div className="info"><Globe/><span>{current.site?"Сайт указан в источнике":"Сайт не обнаружен в демо-данных"}</span></div></div>
          <div className="detailsection"><h3>Данные компании</h3><div className="data"><span>БИН</span><b>{current.bin}</b></div><div className="data"><span>Источники</span><b>{current.source}</b></div></div>
          <div className="detailsection"><h3>Статус лида</h3><select className="statusselect" value={current.status} onChange={e=>changeStatus(e.target.value)}>{statuses.map(x=><option key={x}>{x}</option>)}</select></div>
          <button className="primary" onClick={()=>alert("Подключение контактов и реальной базы будет добавлено на следующем этапе.")}>Открыть профиль <ExternalLink size={16}/></button>
        </aside>
      </div>
      <footer>ONECLICK <span>•</span> MVP / ДЕМО-ИНТЕРФЕЙС <span>•</span> ДАННЫЕ НЕ ПОДКЛЮЧЕНЫ</footer>
    </section>
  </main>;
}
