import React, { useState } from "react";
import { ArrowDownRight, Activity, MousePointerClick } from "lucide-react";
import { day, stamp, useApp, dateLabel, num, sources, paid } from "./common";
import {
  summarizeFunnel,
  socialPeriod,
  metricSummary,
  shiftDay,
} from "./funnel";

const metrics = {
  views: "Просмотры",
  starts: "Запуски автоматизаций",
  reach: "Охват",
  likes: "Лайки",
  comments: "Комментарии",
  shares: "Репосты",
  saves: "Сохранения",
};
const percent = (a, b) =>
  b ? (a > 0 && a / b < 0.0001 ? "<0,01" : num((100 * a) / b)) + "%" : "—";
const ig = (source) => ["bio", "instagram", "dm"].includes(source);

const options = {
  1: "Сегодня",
  yesterday: "Вчера",
  7: "7 дней",
  30: "30 дней",
  month: "Этот месяц",
  custom: "Свои даты",
};
function windowLabel(start, end) {
  const fmt = (d) =>
    new Date(d + "T12:00Z").toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  return start === end ? fmt(start) : fmt(start) + " — " + fmt(end);
}
function scopeText(v, dates) {
  if (!v) return "Нет данных";
  if (v.kind === "snapshot") {
    if (v.from && v.to) return windowLabel(v.from, v.to);
    if (v.lifetime) return "За всё время по данным ChatPlace";
    if (v.rolling) return "Последние " + v.rolling + " сут. по данным API";
    return "ChatPlace не указал период";
  }
  if (v.kind === "range") return "За выбранный период";
  const coverage =
    v.days === dates.length
      ? "За выбранный период"
      : "Данные за " + v.days + " из " + dates.length + " дн.";
  return v.kind === "average"
    ? "Средний за день · " + coverage.toLowerCase()
    : coverage;
}
export function ContentPeriod({ period, change, range, setRange, dates }) {
  return (
    <div className="contentPeriod">
      <div className="bar wrap">
        <div className="switches">
          {["1", "yesterday", "7", "30", "month", "custom"].map((id) => (
            <button
              type="button"
              key={id}
              aria-pressed={period === id}
              onClick={() => change(id)}
            >
              {options[id]}
            </button>
          ))}
        </div>
        {dates.length > 0 && (
          <small>{windowLabel(dates[0], dates.at(-1))} · МСК</small>
        )}
      </div>
      {period === "custom" && (
        <div className="period">
          {range.map((d, i) => (
            <label key={i}>
              {i ? "По" : "С"}{" "}
              <input
                aria-label={i ? "Конец периода" : "Начало периода"}
                type="date"
                min="2000-01-01"
                max={day()}
                value={d}
                onChange={(e) =>
                  setRange(range.map((v, j) => (i === j ? e.target.value : v)))
                }
              />
            </label>
          ))}
        </div>
      )}
      {!dates.length && (
        <p role="alert">
          Выберите от 1 до 366 дней по сегодняшнюю дату включительно.
        </p>
      )}
    </div>
  );
}

export function Pulse({ dates }) {
  const { data, request } = useApp();
  const [metric, select] = useState("views");
  const [response, setRemote] = useState(null);
  const remote =
    dates.at(-1) < day() || response?.sync === data.sync?.checked
      ? response
      : null;
  const [loading, wait] = useState(false);
  const from = dates[0],
    to = dates.at(-1);
  const previous = dates.map((d) => shiftDay(d, -dates.length));
  const values = Object.fromEntries(
    Object.keys(metrics).map((k) => [
      k,
      metricSummary(data.social, dates, k, remote?.metrics?.[k]),
    ]),
  );
  const current = values[metric];
  const prior = metricSummary(data.social, previous, metric);
  const compare =
    to < day() &&
    current &&
    current.kind !== "snapshot" &&
    prior &&
    prior.kind !== "snapshot" &&
    prior.days === dates.length &&
    current.days === dates.length &&
    prior.kind === current.kind &&
    prior.value > 0;
  const gain = compare
    ? ((current.value - prior.value) / prior.value) * 100
    : null;
  const inbox = data.leads.filter(
    (l) => ig(l.source) && dates.includes(day(l.date)),
  ).length;
  const stale =
    !data.sync?.checked ||
    Date.now() - Date.parse(data.sync.checked.replace(" ", "T") + "Z") > 660000;
  const fetchRange = async () => {
    wait(true);
    try {
      setRemote({
        ...(await request("socialRange", { from, to }, data.me.csrf)),
        sync: data.sync?.checked,
      });
    } catch (e) {
      setRemote({
        sync: data.sync?.checked,
        issue: e.message || "Не удалось получить сводку ChatPlace.",
      });
    } finally {
      wait(false);
    }
  };
  return (
    <section className="panel pulse">
      <div className="bar wrap">
        <h2>Instagram · ChatPlace</h2>
        <small className="syncLabel">
          <i
            className={
              data.socialConnected && !stale && !data.sync?.issue ? "fresh" : ""
            }
          />
          {!data.socialConnected
            ? "API не подключён"
            : data.sync
              ? "Проверка " + stamp(data.sync.checked) + " МСК"
              : "Ожидаем первый запрос"}
        </small>
      </div>
      <div className="pulseBody">
        <div>
          <p>
            {metrics[metric]}
            {current?.kind === "snapshot" ? " · снимок счётчика" : ""}
          </p>
          <strong className="bigCounter">
            {current ? num(current.value) : "—"}
          </strong>
          <b className="scopeLabel">{scopeText(current, dates)}</b>
          {current?.at && <small>Замер {stamp(current.at)} МСК</small>}
          {gain != null && (
            <p>
              {gain > 0 ? "+" : ""}
              {num(gain)}% к периоду {windowLabel(previous[0], previous.at(-1))}
            </p>
          )}
          <p>
            Заявки из Instagram за период · <b>{inbox}</b>
          </p>
        </div>
        <div className="pulseTiles">
          {Object.entries(metrics).map(([key, title]) => {
            const v = values[key];
            return (
              <button
                key={key}
                className={key === metric ? "selected" : ""}
                aria-pressed={key === metric}
                onClick={() => select(key)}
              >
                <small>{title}</small>
                <strong>{v ? num(v.value) : "—"}</strong>
                {v && <small>{scopeText(v, dates)}</small>}
              </button>
            );
          })}
        </div>
      </div>
      {current?.kind === "snapshot" && (
        <p>
          Показан последний замер в выбранные даты. Снимки не складываются и не
          участвуют в расчёте конверсии.
        </p>
      )}
      <DailyChart dates={dates} metric={metric} compact />
      <div className="bar wrap">
        <small>
          Обновление каждые 5 минут ·{" "}
          {data.sync?.issue ||
            (stale && data.social.length
              ? "Последняя проверка устарела"
              : "Прочерк означает отсутствие данных")}
        </small>
        {data.socialConnected && (
          <button className="outline" disabled={loading} onClick={fetchRange}>
            {loading ? "Загрузка…" : "Запросить период в ChatPlace"}
          </button>
        )}
      </div>
      {remote && (
        <p role="status">
          {remote.issue ||
            "Получен ответ ChatPlace. Период указан рядом с каждым показателем."}
        </p>
      )}
    </section>
  );
}

function DailyChart({ dates, metric, compact }) {
  const { data } = useApp();
  const [focus, setFocus] = useState(null);
  const counts = socialPeriod(data.social, dates, metric);
  const snapshots = new Map(
    data.social.map((r) => [r.day, r.metrics[metric]?.value]),
  );
  const aggregate =
    counts.every((n) => n == null) &&
    dates.some((d) => snapshots.get(d) != null);
  const values = aggregate ? dates.map((d) => snapshots.get(d)) : counts;
  const max = Math.max(1, ...values.filter((v) => v != null));
  const index =
    focus !== null && focus < dates.length ? focus : dates.length - 1;
  if (values.every((n) => n == null))
    return compact ? null : <p>Дневных данных за этот период пока нет.</p>;
  return (
    <div className="dailyPlot">
      <div className="bar">
        <small>
          {metrics[metric]} · {aggregate ? "показания счётчика" : "по дням"}
        </small>
        <b>
          {dateLabel(dates[index])} ·{" "}
          {values[index] == null ? "—" : num(values[index])}
        </b>
      </div>
      <div
        className="dailyBars"
        style={dates.length > 90 ? { gap: 0 } : undefined}
        onMouseLeave={() => setFocus(null)}
      >
        {values.map((n, i) => (
          <button
            key={dates[i]}
            onMouseEnter={() => setFocus(i)}
            onClick={() => setFocus(i)}
            onFocus={() => setFocus(i)}
            title={dateLabel(dates[i]) + " · " + (n ?? "—")}
            aria-label={dateLabel(dates[i]) + " · " + (n ?? "—")}
          >
            <span
              style={{
                height: n == null ? "0" : Math.max(2, (100 * n) / max) + "%",
              }}
              className={n == null ? "missing" : i === index ? "active" : ""}
            />
          </button>
        ))}
      </div>
      <div className="bar">
        <small>{dateLabel(dates[0])}</small>
        <small>{dateLabel(dates.at(-1))}</small>
      </div>
    </div>
  );
}

export function Insights({ dates, orders }) {
  const { data } = useApp();
  const [channel, choose] = useState("all"),
    [campaign, filter] = useState(""),
    [metric, select] = useState("views");
  const rows = data.journeys.filter(
    (r) => r.day >= dates[0] && r.day <= dates.at(-1),
  );
  const selected = rows.filter(
    (r) => channel === "all" || r.source === channel,
  );
  const names = [...new Set(selected.map((r) => r.campaign).filter(Boolean))];
  const steps = summarizeFunnel(
    selected.filter(
      (r) => !names.includes(campaign) || campaign === r.campaign,
    ),
  );
  const counters = socialPeriod(data.social, dates, "views");
  const covered = dates.filter((d, i) => counters[i] != null);
  const views = counters.reduce((a, v) => a + (v || 0), 0);
  const purchases = orders.filter((o) => paid(o) && ig(o.source));
  const sales = purchases.filter((o) => covered.includes(day(o.date))).length;
  const instagramVisits = rows
    .filter((r) => ig(r.source))
    .reduce((s, r) => s + Number(r.visits), 0);
  const instagramLeads = data.leads.filter(
    (l) => ig(l.source) && dates.includes(day(l.date)),
  ).length;
  const labels = ["Визит", "Корзина", "Оформление", "Заказ создан", "Оплата"];
  const drops = steps.slice(0, 3).map((v, i) => v - steps[i + 1]);
  const worst = drops.indexOf(Math.max(...drops));
  return (
    <div className="columns insights">
      <section className="panel">
        <div className="bar wrap">
          <h2>
            <Activity size={18} /> Instagram
          </h2>
          <select
            className="compact"
            aria-label="Динамика контента"
            value={metric}
            onChange={(e) => select(e.target.value)}
          >
            {["views", "starts", "likes", "comments", "saves", "shares"].map(
              (k) => (
                <option key={k} value={k}>
                  {metrics[k]}
                </option>
              ),
            )}
          </select>
        </div>
        <DailyChart dates={dates} metric={metric} />
        <div className="conversion">
          <div>
            <small>Визиты на сайт</small>
            <b>{num(instagramVisits)}</b>
          </div>
          <div>
            <small>Заявки</small>
            <b>{num(instagramLeads)}</b>
          </div>
          <div>
            <small>Продажи</small>
            <b>{num(purchases.length)}</b>
          </div>
        </div>
        <div className="conversion">
          <div>
            <small>Просмотры</small>
            <b>{covered.length ? num(views) : "—"}</b>
          </div>
          <div>
            <small>Продажи за дни замеров</small>
            <b>{covered.length ? sales : "—"}</b>
          </div>
          <div>
            <small>Просмотр → продажа</small>
            <b>{percent(sales, views)}</b>
          </div>
        </div>
        <p>
          Сравнение за дни с данными о просмотрах ({covered.length} из{" "}
          {dates.length}). Учитываем реальные покупки из профиля и Direct. Один
          человек может посмотреть несколько роликов.
        </p>
      </section>
      <section className="panel">
        <div className="bar wrap">
          <h2>
            <MousePointerClick size={18} /> Путь на сайте
          </h2>
          <select
            className="compact"
            aria-label="Источник визита"
            value={channel}
            onChange={(e) => {
              choose(e.target.value);
              filter("");
            }}
          >
            <option value="all">Все источники</option>
            {Object.entries(sources).map(([k, s]) => (
              <option key={k} value={k}>
                {s}
              </option>
            ))}
          </select>
        </div>
        {names.length > 0 && (
          <select
            aria-label="Кампания UTM"
            value={campaign}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">Все кампании</option>
            {names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        )}
        <div className="journeyList">
          {steps.map((n, i) => (
            <div key={labels[i]}>
              <div className="bar">
                <span>{labels[i]}</span>
                <strong>
                  {num(n)}{" "}
                  {i > 0 && <small>· {percent(n, steps[i - 1])}</small>}
                </strong>
              </div>
              <div className="stepMeter">
                <div style={{ width: (100 * n) / (steps[0] || 1) + "%" }} />
              </div>
            </div>
          ))}
        </div>
        {drops[worst] > 0 && (
          <div>
            <strong>
              <ArrowDownRight size={16} /> Больше всего потерь · {labels[worst]}{" "}
              → {labels[worst + 1].toLowerCase()} ({drops[worst]})
            </strong>
            <p>
              {
                [
                  "Проверьте, легко ли сравнить боксы и найти кнопку покупки.",
                  "Проверьте итоговую стоимость и условия доставки в корзине.",
                  "Проверьте заполнение формы и выбор ПВЗ на телефоне.",
                ][worst]
              }
            </p>
          </div>
        )}
        <p>
          Один визит учитывается один раз на каждом этапе. Процент от
          предыдущего шага. Тестовые оплаты исключены.
        </p>
      </section>
    </div>
  );
}
