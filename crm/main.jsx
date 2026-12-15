import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Warehouse,
  Wallet,
  Clapperboard,
  LayoutDashboard,
  ShoppingBag,
  UsersRound,
  Settings2,
  RefreshCw,
  ArrowUpRight,
  LogOut,
  Plus,
  Search,
  LockKeyhole,
  ArrowRight,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";
import {
  Context,
  useApp,
  actions,
  roleName,
  day,
  short,
  stamp,
  sources,
  leads,
  stages,
  Field,
  Options,
  OrderRow,
  PersonRow,
  Empty,
  Badge,
} from "./common";
import Dashboard from "./Dashboard";
import Drawer from "./Drawer";
import logo from "../public/media/dogi.svg";
import photo from "../public/media/moment-0.webp";
import "./style.css";
import { CustomerGroups } from "./Retention";
import { segmentCustomers, segments, groups, inGroup } from "./customers";
import { Stock, Finance } from "./Operations";
import { Studio, Reviews, Connections } from "./Studio";

const pages = {
  home: ["Обзор", LayoutDashboard],
  orders: ["Заказы", ShoppingBag],
  people: ["Клиенты", UsersRound],
  stock: ["Склад", Warehouse],
  finance: ["Финансы", Wallet],
  studio: ["Контент", Clapperboard],
  settings: ["Настройки", Settings2],
};
function SignIn({ me, send, busy, error, exit }) {
  return (
    <main className="login">
      <div className="sign">
        <img src={logo} className="brand" alt="dogi" />
        <form
          key={me ? "change" : "signin"}
          onSubmit={(e) => {
            e.preventDefault();
            send(
              me ? "password" : "login",
              Object.fromEntries(new FormData(e.target)),
            );
          }}
        >
          <h1>{me ? "Новый пароль" : "Вход в CRM"}</h1>
          <p>
            {me
              ? "Задайте личный пароль. После смены войдите снова."
              : "Управление магазином DOGI"}
          </p>
          {me ? (
            <Field
              type="password"
              label="Временный пароль"
              name="current"
              autoComplete="current-password"
              required
            />
          ) : (
            <Field label="Профиль">
              <select name="role">
                <option value="owner">Собственник</option>
                <option value="admin">Администратор</option>
              </select>
            </Field>
          )}
          <Field
            label={me ? "Новый пароль · минимум 12 символов" : "Пароль"}
            type="password"
            name="password"
            minLength={me ? 12 : 1}
            required
            autoComplete={me ? "new-password" : "current-password"}
          />
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="solid wide">
            {me ? "Сохранить пароль" : "Войти"}
            <ArrowRight />
          </button>
          {me && (
            <button type="button" onClick={exit}>
              Выйти
            </button>
          )}
        </form>
        <small>
          <LockKeyhole /> Закрытый доступ
        </small>
      </div>
      <div className="cover">
        <img src={photo} alt="" />
      </div>
    </main>
  );
}
function Directory({ type, initialFilter }) {
  const { data, customers, open, go } = useApp();
  const [q, search] = useState(""),
    [filter, setFilter] = useState(initialFilter || "");
  const [sorting, sort] = useState("recent");
  const isOrder = type === "orders",
    isLead = type === "leads";
  const list = isOrder ? data.orders : isLead ? data.leads : data.clients;
  const options = isOrder
    ? {
        ...stages,
        waiting: "Ожидает оплаты",
        process: "Нужно собрать",
        due: "К отправке",
        today: "Пора отправить",
      }
    : isLead
      ? leads
      : { ...groups, ...segments };
  const shown = list.filter((row) => {
    const c = customers[row.customer ?? row.id] || row;
    if (filter) {
      if (type === "people") {
        if (!inGroup(c, filter)) return false;
      } else if (filter === "waiting") {
        if (row.payment !== "pending") return false;
      } else if (filter === "process") {
        if (
          !["new", "confirmed", "packing"].includes(row.stage) ||
          !["paid", "test_paid"].includes(row.payment)
        )
          return false;
      } else if (filter === "today") {
        if (
          !row.due ||
          row.due > day() ||
          !["new", "confirmed", "packing", "ready"].includes(row.stage)
        )
          return false;
      } else if (filter === "due") {
        if (row.stage !== "ready") return false;
      } else if (row.stage !== filter) return false;
    }
    return [
      row.id,
      c.name,
      c.email,
      c.phone,
      c.city,
      c.instagram,
      c.telegram,
      row.track,
      row.note,
      row.name,
      row.phone,
      sources[row.source],
      ...c.pets.map((x) => x.pet),
    ]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase());
  });
  if (type === "people" && sorting !== "recent") {
    shown.sort((a, b) =>
      sorting === "spent"
        ? customers[b.id].spent - customers[a.id].spent
        : (customers[a.id].contactDay || "9999").localeCompare(
            customers[b.id].contactDay || "9999",
          ),
    );
  }
  return (
    <>
      {type === "people" && (
        <CustomerGroups
          clients={Object.values(customers)}
          filter={filter}
          onSelect={(id) => {
            search("");
            setFilter(id);
            sort(id === "secondDue" ? "contact" : "recent");
          }}
        />
      )}
      {type !== "people" && (
        <div className="tabs">
          <button className={isOrder ? "on" : ""} onClick={() => go("orders")}>
            Заказы
          </button>
          <button className={isLead ? "on" : ""} onClick={() => go("leads")}>
            Заявки
          </button>
        </div>
      )}
      <div className="bar tools">
        <label className="search">
          <Search />
          <input
            value={q}
            onChange={(e) => search(e.target.value)}
            placeholder="Поиск"
            aria-label="Поиск"
          />
        </label>
        {type === "people" && (
          <select
            className="sortClients"
            aria-label="Сортировка клиентов"
            value={sorting}
            onChange={(e) => sort(e.target.value)}
          >
            <option value="recent">Сначала новые</option>
            <option value="spent">По сумме покупок</option>
            <option value="contact">По дате контакта</option>
          </select>
        )}
        <select
          aria-label="Фильтр"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">Все</option>
          <Options values={options} />
        </select>
      </div>
      <div className="panel list">
        {shown.length === 0 && (
          <Empty>{q || filter ? "Совпадений нет" : "Записей пока нет"}</Empty>
        )}
        {shown.map((x) =>
          isOrder ? (
            <OrderRow key={x.id} o={x} />
          ) : isLead ? (
            <button
              key={x.id}
              className="lineRow"
              onClick={() => open("lead", x)}
            >
              <span className="grow">
                <strong>{customers[x.customer]?.name}</strong>
                <small>
                  {short(x.id)} · {sources[x.source]} · {stamp(x.date)}
                </small>
              </span>
              <span className="orderInfo">{x.product}</span>
              <Badge value={x.stage} dict={leads} />
            </button>
          ) : (
            <PersonRow key={x.id} c={customers[x.id]} />
          ),
        )}
      </div>
    </>
  );
}
function Settings() {
  const { data, send, busy, exit } = useApp();
  const owner = data.me.role === "owner";
  return (
    <div className="columns">
      <div className="stack">
        <form
          className="panel stack"
          onSubmit={(e) => {
            e.preventDefault();
            send("password", Object.fromEntries(new FormData(e.target)));
          }}
        >
          <h2>{roleName(data.me.role)}</h2>
          <Field
            label="Текущий пароль"
            name="current"
            type="password"
            required
            autoComplete="current-password"
          />
          <Field
            label="Новый пароль · от 12 символов"
            name="password"
            type="password"
            minLength={12}
            required
            autoComplete="new-password"
          />
          <div className="bar">
            <button className="solid" disabled={busy}>
              Изменить пароль
            </button>
            <button type="button" className="outline" onClick={exit}>
              <LogOut /> Выйти
            </button>
          </div>
        </form>
        {owner && <Connections />}
        {owner && (
          <form
            className="panel stack"
            key={JSON.stringify(data.admin)}
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.target;
              const d = new FormData(form);
              if (
                await send("admin", {
                  password: d.get("password"),
                })
              )
                form.reset();
            }}
          >
            <h2>Доступ администратора</h2>
            <p>
              Заказы, заявки, склад и контент. Администратор сразу входит с этим
              паролем. Замена завершит его сеансы.
            </p>
            <Field
              type="password"
              label="Пароль администратора"
              name="password"
              autoComplete="new-password"
              placeholder="От 12 символов"
              minLength={12}
              required
            />
            <button className="solid" disabled={busy}>
              Сохранить доступ
            </button>
          </form>
        )}
        {owner && <Reviews />}
        {owner && "backup" in data && (
          <section className="panel">
            <h2>Резервная копия</h2>
            <p>
              {data.backup
                ? "Последняя копия базы · " + stamp(data.backup) + " МСК"
                : "Копий пока нет"}
            </p>
            <p>
              {data.scheduled
                ? "Ежедневно · хранение 7 дней"
                : "Проверьте расписание в ISPmanager → Планировщик CRON"}
            </p>
          </section>
        )}
      </div>
      {owner && (
        <section className="panel">
          <h2>Журнал действий</h2>
          <div className="log">
            {data.audit.map((e, i) => (
              <div className="lineRow" key={i}>
                <span className="grow">
                  {actions[e.action] || e.action} {e.entity && short(e.entity)}
                  <small>{roleName(e.role)}</small>
                </span>
                <small>{stamp(e.date)}</small>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
async function request(route, body, token) {
  const res = await fetch("/index.php?r=" + route, {
    cache: "no-store",
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-Crm-Csrf": token || "" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok)
    throw Object.assign(new Error(json.error), { status: res.status });
  return json;
}
function App() {
  const [data, setData] = useState(null),
    [ready, start] = useState(false),
    [busy, setBusy] = useState(false),
    [error, fail] = useState(""),
    [notice, notify] = useState("");
  const [view, setView] = useState({ type: "home" }),
    [panel, show] = useState(null);
  const generation = useRef(0),
    lock = useRef(false);
  const go = (type, filter = "") => {
    setView({ type, filter });
    show(null);
    fail("");
    window.scrollTo(0, 0);
  };
  const open = (kind, record = {}) => {
    fail("");
    show({ kind, record });
  };
  const clear = () => {
    setData(null);
    go("home");
    notify("");
  };
  async function refresh() {
    const id = ++generation.current;
    try {
      const snapshot = await request("state");
      if (id === generation.current) {
        setData(snapshot);
        fail("");
        return true;
      }
    } catch (e) {
      if (id !== generation.current) return;
      if (e.status === 401) clear();
      else
        fail(
          "Не удалось получить данные. Проверьте подключение и обновите страницу.",
        );
    } finally {
      start(true);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  useEffect(() => {
    const update = () => {
      if (
        !lock.current &&
        !document.hidden &&
        !panel &&
        view.type !== "settings"
      )
        refresh();
    };
    const t = setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", update);
    };
  }, [view, panel]);
  useEffect(() => {
    if (!data?.socialConnected || !["home", "studio"].includes(view.type))
      return;
    let active = true,
      running = false;
    const poll = async () => {
      if (document.hidden || running || lock.current) return;
      const checked = data.sync?.checked;
      if (
        checked &&
        Date.now() - Date.parse(checked.replace(" ", "T") + "Z") < 330000
      )
        return;
      running = true;
      try {
        await request("socialSync", {}, data.me.csrf);
        if (active && !lock.current) await refresh();
      } catch {
        // Keep the last successful values until the next scheduled attempt.
      } finally {
        running = false;
      }
    };
    poll();
    const timer = setInterval(poll, 300000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [data?.sync?.checked, data?.socialConnected, view.type, data?.me.csrf]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => notify(""), 2700);
      return () => clearTimeout(t);
    }
  }, [notice]);
  async function send(route, body, next) {
    if (lock.current) return;
    lock.current = true;
    generation.current++;
    setBusy(true);
    fail("");
    try {
      const res = await request(route, body, data?.me.csrf);
      if (["logout", "password"].includes(route)) {
        clear();
        return true;
      }
      if (!(await refresh())) {
        show(null);
        return true;
      }
      if (route !== "login") {
        show(null);
        notify("Сохранено");
        next?.(res);
      }
      return true;
    } catch (e) {
      if (e.status === 401 && data) clear();
      fail(e.status ? e.message : "Проверьте соединение и обновите данные.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  const exit = () => send("logout", {});
  if (!ready)
    return (
      <div className="loading">
        <LoaderCircle className="spin" />
      </div>
    );
  if (!data || data.me.change)
    return <SignIn me={data?.me} {...{ send, busy, error, exit }} />;
  const admin = data.me.role === "admin";
  const visible = Object.entries(pages).filter(
    ([id]) => !admin || ["orders", "stock", "studio"].includes(id),
  );
  const type =
    admin && !["orders", "leads", "stock", "studio"].includes(view.type)
      ? "orders"
      : view.type;
  const filter = type === view.type ? view.filter : "";
  const tab = type === "leads" ? "orders" : type;
  const customers = segmentCustomers(
    data.clients,
    data.orders,
    day(),
    data.leads,
  );
  const newLead = data.leads.filter((x) => x.stage === "new").length;
  return (
    <Context.Provider
      value={{
        data,
        customers,
        request,
        refresh,
        send,
        busy,
        error,
        exit,
        go,
        open,
        close: () => {
          show(null);
          fail("");
        },
      }}
    >
      <div className="shell">
        <aside>
          <img className="brand" src={logo} alt="dogi" />
          <small className="navTitle">Управление</small>
          <nav style={{ "--count": visible.length }}>
            {visible.map(([id, [title, Icon]]) => (
              <button
                key={id}
                aria-label={title}
                aria-current={tab === id ? "page" : undefined}
                onClick={() => go(id)}
              >
                <Icon />
                {title}
                {id === "orders" && newLead > 0 && <b>{newLead}</b>}
              </button>
            ))}
          </nav>
          <div className="lower">
            <a href="https://dogibox.shop/" target="_blank" rel="noreferrer">
              Открыть магазин <ArrowUpRight />
            </a>
            <div className="bar profile">
              <span className="avatar">
                <ShieldCheck />
              </span>
              <strong>{roleName(data.me.role)}</strong>
              <button aria-label="Выйти" onClick={exit}>
                <LogOut />
              </button>
            </div>
          </div>
        </aside>
        <main className="content">
          <div className="bar top">
            <div>
              <img className="brand" src={logo} alt="dogi" />
              <span>Рабочее пространство</span>
            </div>
            <div className="bar">
              {admin ? (
                <button className="link" onClick={exit}>
                  Выйти
                </button>
              ) : (
                <span className="mode">Тестовые платежи</span>
              )}
              <button aria-label="Обновить" disabled={busy} onClick={refresh}>
                <RefreshCw />
              </button>
            </div>
          </div>
          <div className="bar heading">
            <h1>{pages[tab][0]}</h1>
            {["home", "orders", "people"].includes(tab) && (
              <button
                className="solid"
                onClick={() =>
                  open(
                    type === "people"
                      ? "client"
                      : type === "leads"
                        ? "lead"
                        : "order",
                  )
                }
              >
                <Plus />
                {type === "people"
                  ? "Клиент"
                  : type === "leads"
                    ? "Заявка"
                    : "Новый заказ"}
              </button>
            )}
          </div>
          {error && !panel && <p role="alert">{error}</p>}
          {type === "stock" ? (
            <Stock key={filter} filter={filter} />
          ) : type === "studio" ? (
            <Studio key={filter} filter={filter} />
          ) : type === "finance" ? (
            <Finance />
          ) : type === "home" ? (
            <Dashboard />
          ) : type === "settings" ? (
            <Settings />
          ) : (
            <Directory key={type + filter} type={type} initialFilter={filter} />
          )}
          {notice && <div role="status">{notice}</div>}
        </main>
        {panel && <Drawer key={panel.kind + panel.record.id} {...panel} />}
      </div>
    </Context.Provider>
  );
}
createRoot(document.getElementById("root")).render(<App />);
