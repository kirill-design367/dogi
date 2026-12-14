import React, { useState } from "react";
import {
  CalendarDays,
  ChevronRight,
  ArrowUpRight,
  CheckCircle2,
  PackageCheck,
  MessageCircle,
  Box,
  Truck,
  ChartNoAxesCombined,
  ShoppingBag,
  ReceiptText,
  Wallet,
} from "lucide-react";
import {
  useApp,
  paid,
  OrderRow,
  Empty,
  rub,
  num,
  day,
  dateLabel,
  sources,
} from "./common";

const shift = (d, n) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
const sum = (rows) => rows.reduce((s, o) => s + o.total, 0);
function Chart({ dates, orders }) {
  const [metric, set] = useState("orders"),
    [index, hover] = useState(null);
  const isSales = metric === "sales",
    fmt = isSales ? rub : num;
  const points = Object.fromEntries(dates.map((d) => [d, 0]));
  for (const o of orders) {
    if (isSales && !paid(o)) continue;
    points[day(o.date)] += isSales ? o.total : 1;
  }
  const values = Object.values(points),
    max = Math.max(4, Math.ceil(Math.max(...values) / 4) * 4);
  const x = (i) => (dates.length === 1 ? 50 : (i * 100) / (dates.length - 1));
  const y = (i) => 100 - (values[i] * 100) / max;
  const path = values
    .map((_, i) => (i ? "L" : "M") + x(i) + " " + y(i))
    .join(" ");
  const idx = Math.min(index ?? dates.length - 1, dates.length - 1);
  return (
    <section className="panel chart">
      <div className="bar">
        <h2>Динамика</h2>
        <div className="tabs">
          <button
            className={!isSales ? "on" : ""}
            onClick={() => set("orders")}
          >
            Заказы
          </button>
          <button className={isSales ? "on" : ""} onClick={() => set("sales")}>
            Выручка
          </button>
        </div>
      </div>
      <p>
        {!isSales
          ? "Создано заказов, включая тестовые"
          : "Оплаченные заказы без тестовых платежей"}
      </p>
      <div
        className="plot"
        onPointerLeave={() => hover(null)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          hover(
            Math.max(
              0,
              Math.round(((e.clientX - r.left) / r.width) * (dates.length - 1)),
            ),
          );
        }}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <div className="gridline" key={i} style={{ top: i * 25 + "%" }}>
            <span>{num(((4 - i) * max) / 4)}</span>
          </div>
        ))}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-label={"За период " + fmt(values.reduce((a, b) => a + b, 0))}
        >
          <defs>
            <linearGradient id="under" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#b9804c" stopOpacity=".23" />
              <stop offset="100%" stopColor="#b9804c" stopOpacity=".015" />
            </linearGradient>
          </defs>
          {dates.length > 1 && (
            <>
              <path d={path + " V100 H0 Z"} fill="url(#under)" />
              <path
                d={path}
                stroke="#ad703f"
                strokeWidth="2.5"
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
                fill="none"
              />
            </>
          )}
        </svg>
        <div
          className="dot"
          style={{ top: y(idx) + "%", left: x(idx) + "%" }}
        />
        {(index !== null || dates.length === 1) && (
          <span
            className="tip"
            style={{ left: Math.min(82, Math.max(18, x(idx))) + "%" }}
          >
            {dateLabel(dates[idx])} · {fmt(values[idx])}
          </span>
        )}
        {dates.map(
          (d, i) =>
            (i === dates.length - 1 ||
              (dates.length - 1 - i) % Math.ceil(dates.length / 4) === 0) && (
              <span className="axis" key={d} style={{ left: x(i) + "%" }}>
                {dateLabel(d)}
              </span>
            ),
        )}
      </div>
    </section>
  );
}
function Attention() {
  const { go, data } = useApp();
  const items = [
    [
      MessageCircle,
      "Ждут ответа",
      data.leads.filter((l) => l.stage === "new").length,
      "leads",
      "new",
    ],
    [
      Box,
      "Нужно собрать",
      data.orders.filter(
        (o) =>
          ["new", "confirmed", "packing"].includes(o.stage) &&
          ["paid", "test_paid"].includes(o.payment),
      ).length,
      "orders",
      "process",
    ],
    [
      Truck,
      "Готовы к отправке",
      data.orders.filter((o) => o.stage === "ready").length,
      "orders",
      "due",
    ],
    [
      PackageCheck,
      "Ждут оплаты",
      data.orders.filter((o) => o.payment === "pending").length,
      "orders",
      "waiting",
    ],
  ];
  const overdue = data.orders.filter(
    (o) =>
      o.due &&
      o.due <= day() &&
      ["new", "confirmed", "packing", "ready"].includes(o.stage),
  ).length;
  if (overdue)
    items.unshift([
      CalendarDays,
      "Срок отправки сегодня или раньше",
      overdue,
      "orders",
      "today",
    ]);
  return (
    <section className="panel attention">
      <h2>Требует внимания</h2>
      <p>Сейчас · все периоды</p>
      {items
        .filter((x) => x[2])
        .map(([Icon, t, n, page, f]) => (
          <button className="lineRow" key={f} onClick={() => go(page, f)}>
            <span className="avatar">
              <Icon />
            </span>
            <span className="grow">{t}</span>
            <strong>{n}</strong>
            <ChevronRight />
          </button>
        ))}
      {!items.some((x) => x[2]) && (
        <div className="empty calm">
          <CheckCircle2 />
          <strong>Всё в порядке</strong>
          <span>Нет открытых задач по заказам</span>
        </div>
      )}
    </section>
  );
}
export default function Dashboard() {
  const { data, go } = useApp();
  const [period, setPeriod] = useState("7"),
    today = day();
  const [range, setRange] = useState([shift(today, -6), today]);
  const end =
    period === "custom"
      ? range[1]
      : period === "yesterday"
        ? shift(today, -1)
        : today;
  const start =
    period === "custom"
      ? range[0]
      : period === "month"
        ? today.slice(0, 8) + "01"
        : shift(end, 1 - (+period || 1));
  const count = 1 + (Date.parse(end) - Date.parse(start)) / 86400000;
  const valid = count > 0 && count <= 366;
  const dates = valid
    ? Array.from({ length: count }, (_, i) => shift(start, i))
    : [];
  const within = (d) => d >= start && d <= end;
  const orders = data.orders.filter((o) => within(day(o.date))),
    sales = orders.filter(paid);
  const previous = valid
    ? data.orders.filter(
        (o) => day(o.date) >= shift(start, -count) && day(o.date) < start,
      )
    : [];
  const leads = data.leads.filter((o) => within(day(o.date)));
  const avg = (rows) => (rows.length ? Math.round(sum(rows) / rows.length) : 0);
  const prior = previous.filter(paid);
  const metrics = [
    [Wallet, "Выручка", sum(sales), sum(prior), rub],
    [ChartNoAxesCombined, "Прибыль", null],
    [ShoppingBag, "Заказы", orders.length, previous.length, num],
    [ReceiptText, "Средний чек", avg(sales), avg(prior), rub],
  ];
  const seen = new Set(
    data.orders
      .filter((o) => paid(o) && day(o.date) < start)
      .map((o) => o.customer),
  );
  const buyers = [...new Set(sales.map((o) => o.customer))],
    repeat = buyers.filter((id) => seen.has(id)).length;
  const channels = Object.entries(sources)
    .map(([id, label]) => {
      const visits = (data.visits || [])
        .filter((x) => within(x.day) && x.source === id)
        .reduce((a, x) => a + Number(x.hits), 0);
      const n = leads.filter((l) => l.source === id).length,
        all = orders.filter((o) => o.source === id),
        ok = all.filter(paid);
      return [
        label,
        visits,
        n,
        all.length,
        ok.length,
        rub(sum(ok)),
        all.length ? num((ok.length / all.length) * 100) + "%" : "—",
      ];
    })
    .filter((row) => row[1] + row[2] + row[3]);
  return (
    <div className="stack">
      <div className="period">
        <CalendarDays />
        <select
          aria-label="Период"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
        >
          {[
            ["1", "Сегодня"],
            ["yesterday", "Вчера"],
            ["7", "7 дней"],
            ["30", "30 дней"],
            ["month", "Этот месяц"],
            ["custom", "Выбрать даты"],
          ].map(([id, t]) => (
            <option value={id} key={id}>
              {t}
            </option>
          ))}
        </select>
        {period === "custom" ? (
          range.map((d, i) => (
            <input
              key={i}
              type="date"
              aria-label={i ? "До" : "С"}
              value={d}
              max={today}
              onChange={(e) =>
                setRange(range.map((v, j) => (i === j ? e.target.value : v)))
              }
            />
          ))
        ) : (
          <span>
            {dateLabel(start)} {start !== end ? " — " + dateLabel(end) : ""} ·
            МСК
          </span>
        )}
      </div>
      {!valid ? (
        <p role="alert">Выберите период от 1 до 366 дней.</p>
      ) : (
        <>
          {data.me.finance && (
            <div className="metrics">
              {metrics.map(([Icon, title, value, old, fmt]) => (
                <section className="panel" key={title}>
                  <small>
                    <Icon />
                    {title}
                  </small>
                  <b>{value === null ? "—" : fmt(value)}</b>
                  <p>
                    {value === null
                      ? "Нет данных о затратах"
                      : old === 0
                        ? "Нет базы сравнения"
                        : (value > old ? "+" : "") +
                          num(((value - old) / old) * 100) +
                          "% к прошлому периоду"}
                  </p>
                </section>
              ))}
            </div>
          )}
          {data.me.finance && (
            <div className="summary">
              <span>
                Заявки <b>{leads.length}</b>
              </span>
              <span>
                Оплаты <b>{sales.length}</b>
              </span>
              <span>
                Новые покупатели <b>{buyers.length - repeat}</b>
              </span>
              <span>
                Повторные <b>{repeat}</b>
              </span>
            </div>
          )}
          <div className="columns">
            {data.me.finance ? (
              <Chart dates={dates} orders={orders} />
            ) : (
              <section className="panel">
                <h2>За выбранный период</h2>
                <p>Создано заказов · {orders.length}</p>
                <p>Поступило заявок · {leads.length}</p>
              </section>
            )}
            <Attention />
          </div>
          <div className="columns">
            <section className="panel latest">
              <div className="bar">
                <h2>Последние заказы</h2>
                <button className="link" onClick={() => go("orders")}>
                  Все <ArrowUpRight />
                </button>
              </div>
              {orders.slice(0, 5).map((o) => (
                <OrderRow key={o.id} o={o} />
              ))}
              {!orders.length && <Empty>За этот период заказов нет</Empty>}
            </section>
            <section className="panel">
              <h2>Боксы</h2>
              <p>Доступно сейчас, без резервов</p>
              {data.catalog.map((p) => (
                <div className="lineRow" key={p.id}>
                  <span className="grow">
                    <strong>{p.id}</strong>
                    <small>
                      {p.grams} г · {p.treats.length} видов
                    </small>
                  </span>
                  <span className="end">
                    <b>{p.available} шт.</b>
                    {data.me.finance && (
                      <small>
                        Продано ·{" "}
                        {sales.reduce(
                          (s, o) => s + (o.lines[p.id]?.qty || 0),
                          0,
                        )}
                      </small>
                    )}
                  </span>
                </div>
              ))}
            </section>
          </div>
          {data.me.finance && (
            <section className="panel">
              <h2>Источники</h2>
              <p>
                Оплаты и выручка по дате создания заказа, без тестовых платежей.
                Конверсия из заказа в оплату.
              </p>
              {channels.length ? (
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        {[
                          "Канал",
                          "Визиты",
                          "Заявки",
                          "Заказы",
                          "Оплаты",
                          "Выручка",
                          "Конверсия",
                        ].map((t) => (
                          <th key={t}>{t}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {channels.map((row) => (
                        <tr key={row[0]}>
                          {row.map((v, i) => (
                            <td key={i}>{v}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty>Данных об источниках пока нет</Empty>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
