import React, { useState } from "react";
import { ArrowDownRight, Activity, MousePointerClick } from "lucide-react";
import { day, stamp, useApp, dateLabel, num, sources, paid } from "./common";
import { summarizeFunnel, socialPeriod } from "./funnel";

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

export function Pulse() {
  const { data } = useApp();
  const snapshot = data.social[0];
  const [metric, select] = useState("views");
  const item = snapshot?.metrics[metric];
  const stampAt = item?.at || snapshot?.at;
  const stale =
    !stampAt ||
    Date.now() - Date.parse(stampAt.replace(" ", "T") + "Z") > 660000;
  const inbox = data.leads.filter(
    (l) => ig(l.source) && day(l.date) === day(),
  ).length;
  const dates = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.parse(day()) - (6 - i) * 86400000).toISOString().slice(0, 10),
  );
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
          <p>{metrics[metric]}</p>
          <strong className="bigCounter">{item ? num(item.value) : "—"}</strong>
          <small>
            {item
              ? (item.daily ? dateLabel(snapshot.day) : "Счётчик API") +
                " · " +
                stamp(item.at) +
                " МСК"
              : "Нет данных API"}
          </small>
          <p>
            Заявки из Instagram сегодня · <b>{inbox}</b>
          </p>
        </div>
        <div className="pulseTiles">
          {Object.entries(metrics).map(([key, title]) => {
            const v = snapshot?.metrics[key];
            return (
              <button
                key={key}
                className={key === metric ? "selected" : ""}
                aria-pressed={key === metric}
                onClick={() => select(key)}
              >
                <small>{title}</small>
                <strong>{v ? num(v.value) : "—"}</strong>
                {v && (
                  <small>
                    {v.daily ? dateLabel(snapshot.day) : "Счётчик API"}
                  </small>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <DailyChart dates={dates} metric={metric} compact />
      <small>
        Обновление каждые 5 минут ·{" "}
        {data.sync?.issue ||
          (stale && snapshot
            ? "Показаны последние полученные данные"
            : "Прочерк означает отсутствие данных")}
      </small>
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
      <div className="dailyBars" onMouseLeave={() => setFocus(null)}>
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
