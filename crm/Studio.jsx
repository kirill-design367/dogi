import { reportDates, shiftDay } from "./funnel";
import { Pulse, ContentPeriod } from "./Insights";
import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Image,
  Film,
  Link2,
  Plus,
  Sparkles,
} from "lucide-react";
import {
  day,
  dateLabel,
  short,
  Field,
  Empty,
  useApp,
  num,
  rub,
} from "./common";
import { Tabs, Add, cents } from "./Operations";
const stages = {
  idea: "Идея",
  script: "Сценарий",
  shoot: "Съёмка",
  edit: "Монтаж",
  ready: "Готово",
  live: "Опубликовано",
};
const stats = {
  views: "Просмотры",
  reach: "Охват",
  likes: "Лайки",
  comments: "Комментарии",
  saves: "Сохранения",
  shares: "Репосты",
  follows: "Подписки",
  starts: "Запуски ChatPlace",
  leads: "Обращения",
};
const services = {
  chatplace_api: "ChatPlace · API",
  chatplace: "ChatPlace · вебхук Direct",
  cdek: "СДЭК · тестовые ПВЗ",
  bank: "Т-Банк · тестовый статус",
  ai: "OpenAI · помощник",
};
const assetURL = (id) => "/index.php?r=asset&id=" + id;
const shift = (d, n) =>
  new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
function Thumb({ asset }) {
  if (asset?.mime === "image/jpeg")
    return (
      <img className="thumb" alt="" src={assetURL(asset.id)} loading="lazy" />
    );
  const Icon = asset?.url ? Link2 : asset?.mime ? Film : Image;
  return (
    <span className="avatar">
      <Icon />
    </span>
  );
}
function Post({ p, shoot }) {
  const { open, data } = useApp();
  const a = data.assets.find((a) => a.id === p.asset);
  return (
    <button className="post" onClick={() => open("publication", p)}>
      {p.asset > 0 && <Thumb asset={a} />}
      <strong>{p.title}</strong>
      <small>
        {shoot
          ? "Съёмка"
          : [p.format, p.date && dateLabel(p.date), stages[p.stage]]
              .filter(Boolean)
              .join(" · ")}
      </small>
    </button>
  );
}
function Board() {
  const { data, open, send, busy } = useApp();
  const steps = Object.keys(stages);
  const move = (p, stage) =>
    send("publication", {
      ...p,
      ...p.stats,
      stage,
      date: stage === "live" && !p.date ? day() : p.date,
      key: crypto.randomUUID(),
    });
  return (
    <div className="board">
      {steps.map((s, i) => {
        const cards = data.posts.filter((p) => p.stage === s);
        return (
          <section key={s}>
            <div className="bar">
              <strong>
                {stages[s]} · {cards.length}
              </strong>
              <button
                aria-label={"Добавить · " + stages[s]}
                onClick={() => open("publication", { stage: s })}
              >
                <Plus />
              </button>
            </div>
            {cards.map((p) => (
              <div key={p.id} className="tile">
                <Post p={p} />
                <div className="bar">
                  {i > 0 && (
                    <button
                      disabled={busy}
                      onClick={() => move(p, steps[i - 1])}
                      aria-label="Назад"
                    >
                      <ArrowLeft />
                    </button>
                  )}
                  {i < 5 && (
                    <button
                      className="link"
                      disabled={busy}
                      onClick={() => move(p, steps[i + 1])}
                    >
                      {stages[steps[i + 1]]}
                      <ArrowRight />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
function Calendar() {
  const { data, open } = useApp();
  const [mode, view] = useState("week"),
    [cursor, set] = useState(day());
  const month = mode === "month",
    week = mode === "week";
  const start = month ? cursor.slice(0, 8) + "01" : cursor;
  const first = shift(
    start,
    mode === "day" ? 0 : -((new Date(start).getUTCDay() + 6) % 7),
  );
  const next = (dir) =>
    set(
      month
        ? new Date(
            Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1 + dir, 1),
          )
            .toISOString()
            .slice(0, 10)
        : shift(cursor, dir * (week ? 7 : 1)),
    );
  return (
    <section className="panel stack">
      <div className="bar wrap">
        <Tabs
          items={{ day: "День", week: "Неделя", month: "Месяц" }}
          change={view}
          value={mode}
        />
        <div className="bar">
          <button aria-label="Раньше" onClick={() => next(-1)}>
            <ArrowLeft />
          </button>
          <strong>
            {dateLabel(start)} {start.slice(0, 4)}
          </strong>
          <button aria-label="Позже" onClick={() => next(1)}>
            <ArrowRight />
          </button>
          <button onClick={() => set(day())}>Сегодня</button>
        </div>
      </div>
      <div className={"calendar " + mode}>
        {Array.from({ length: month ? 42 : week ? 7 : 1 }, (_, i) => {
          const date = shift(first, i);
          return (
            <div
              className={
                date === day()
                  ? "today"
                  : month && date.slice(5, 7) !== start.slice(5, 7)
                    ? "outside"
                    : ""
              }
              key={date}
            >
              <button
                className="bar"
                onClick={() => open("publication", { date })}
              >
                {new Date(date).toLocaleDateString("ru-RU", {
                  timeZone: "UTC",
                  weekday: "short",
                  day: "numeric",
                })}{" "}
                <Plus />
              </button>
              {data.posts
                .filter((p) => p.shoot === date)
                .map((p) => (
                  <Post key={"shoot" + p.id} p={p} shoot />
                ))}
              {data.posts
                .filter((p) => p.date === date)
                .map((p) => (
                  <Post p={p} key={p.id} />
                ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
function Analytics({ dates }) {
  const { data, open } = useApp();
  const [key, select] = useState("views");
  const rows = data.posts
    .filter((x) => dates.includes(x.date) && x.stats[key] != null)
    .sort((a, b) => b.stats[key] - a.stats[key]);
  const series = rows
    .filter((x) => x.date)
    .sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div className="stack">
      <div className="bar wrap">
        <select
          className="compact"
          aria-label="Метрика"
          value={key}
          onChange={(e) => select(e.target.value)}
        >
          {Object.entries(stats).map(([k, s]) => (
            <option key={k} value={k}>
              {s}
            </option>
          ))}
        </select>
        <button className="outline" onClick={() => open("importStats")}>
          Импорт CSV
        </button>
      </div>
      <section className="panel">
        <h2>По дате публикации</h2>
        <p>
          Публикации, вышедшие за выбранный период. У каждой показан последний
          сохранённый результат за всё время.
        </p>
        {series.length > 0 && (
          <div className="spark">
            {series.map((p) => (
              <button
                key={p.id}
                title={p.title}
                onClick={() => open("publication", p)}
              >
                <span>{num(p.stats[key])}</span>
                <i
                  style={{
                    height:
                      (p.stats[key] / Math.max(1, rows[0].stats[key])) * 100 +
                      2 +
                      "px",
                  }}
                />
                <small>{dateLabel(p.date)}</small>
              </button>
            ))}
          </div>
        )}
      </section>
      <section className="panel">
        <h2>Лучшие публикации</h2>
        {!rows.length && (
          <Empty>Внесите статистику в карточке или через CSV</Empty>
        )}
        {rows.map((p) => (
          <button
            key={p.id}
            className="lineRow"
            onClick={() => open("publication", p)}
          >
            <span className="grow">
              {p.title}
              <small>
                № {p.id} · {p.date}
              </small>
            </span>
            <b>{num(p.stats[key])}</b>
          </button>
        ))}
      </section>
    </div>
  );
}
export function Studio({ filter }) {
  const { data, open } = useApp();
  const [tab, set] = useState(filter || "ideas"),
    [q, query] = useState("");
  const [period, change] = useState("7");
  const [range, setRange] = useState(() => [shiftDay(day(), -6), day()]);
  const dates = reportDates(day(), period, range);
  const ideas = data.posts.filter((x) => x.stage === "idea");
  return (
    <div className="stack">
      <div className="bar wrap">
        <Tabs
          value={tab}
          change={set}
          items={{
            ideas: "Идеи",
            board: "Производство",
            calendar: "Календарь",
            library: "Медиатека",
            stats: "Аналитика",
          }}
        />
        <Add onClick={() => open(tab === "library" ? "asset" : "publication")}>
          {tab === "library" ? "Материал" : "Идея"}
        </Add>
      </div>
      {(tab === "ideas" || tab === "stats") && (
        <>
          <ContentPeriod {...{ period, change, range, setRange, dates }} />
          {dates.length > 0 && (
            <Pulse key={dates[0] + dates.at(-1)} dates={dates} />
          )}
        </>
      )}
      {tab === "ideas" && (
        <>
          <div className="bar">
            <h2>Идеи · {ideas.length}</h2>
            {data.connections?.includes("ai") && (
              <button className="outline" onClick={() => open("assistant")}>
                <Sparkles />
                Помощник
              </button>
            )}
          </div>
          {!ideas.length ? (
            <section className="panel">
              <Empty>Сохраните первую идею или ссылку на референс</Empty>
            </section>
          ) : (
            <div className="triptych">
              {ideas.map((p) => (
                <div key={p.id} className="panel">
                  <Post p={p} />
                  <p>{p.description}</p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {tab === "calendar" && <Calendar />}
      {tab === "board" && <Board />}
      {tab === "stats" && dates.length > 0 && <Analytics dates={dates} />}
      {tab === "library" && (
        <>
          <input
            type="search"
            placeholder="Название или категория"
            value={q}
            onChange={(e) => query(e.target.value)}
          />
          <section className="panel">
            {!data.assets.length && (
              <Empty>Добавьте материалы или ссылки на облако</Empty>
            )}
            {data.assets
              .filter((a) =>
                (a.name + a.category).toLowerCase().includes(q.toLowerCase()),
              )
              .map((a) => (
                <a
                  key={a.id}
                  className="lineRow"
                  target="_blank"
                  rel="noreferrer"
                  href={a.url || assetURL(a.id)}
                >
                  <Thumb asset={a} />
                  <span className="grow">
                    {a.name}
                    <small>{a.category}</small>
                  </span>
                  <ChevronRight />
                </a>
              ))}
          </section>
        </>
      )}
    </div>
  );
}
export function Reviews() {
  const { data, open, customers } = useApp();
  return (
    <section className="panel">
      <div className="bar">
        <h2>Отзывы на сайте</h2>
        <Add onClick={() => open("review")}>Отзыв</Add>
      </div>
      {!data.reviews.length && (
        <Empty>Добавьте первый отзыв с разрешения покупателя</Empty>
      )}
      {data.reviews.map((r) => (
        <button
          className="lineRow"
          key={r.id}
          onClick={() => open("review", r)}
        >
          <span className="grow">
            <strong>{r.pet_name}</strong>
            <small>
              {customers[r.customer]?.name} · {r.body.slice(0, 80)}
            </small>
          </span>
          <small>
            {r.published ? "На сайте" : r.consent ? "Черновик" : "Нет согласия"}
          </small>
          <ChevronRight />
        </button>
      ))}
    </section>
  );
}
export function Connections() {
  const { data, open } = useApp();
  return (
    <section className="panel">
      <h2>Интеграции</h2>
      <p>
        Платежи и отправки отключены. Для ChatPlace API доступ проверяется при
        сохранении.
      </p>
      {Object.entries(services).map(([service, v]) => (
        <button
          className="lineRow"
          key={service}
          onClick={() => open("connection", { service })}
        >
          <span className="grow">
            {v}
            <small>
              {data.connections.includes(service)
                ? service === "chatplace"
                  ? "Секрет вебхука сохранён"
                  : "Ключ сохранён"
                : "Не настроено"}
            </small>
          </span>
          <ChevronRight />
        </button>
      ))}
    </section>
  );
}
async function encode(file) {
  if (!file?.size) return "";
  if (file.type === "video/mp4") {
    if (file.size > 2097152)
      throw Error("Для видео больше 2 МБ добавьте ссылку в медиатеку.");
    const result = await new Promise((ok, no) => {
      const reader = new FileReader();
      reader.onload = () => ok(reader.result);
      reader.onerror = no;
      reader.readAsDataURL(file);
    });
    return result.split(",")[1];
  }
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas"),
    ratio = Math.min(1, 1400 / Math.max(image.width, image.height));
  canvas.width = image.width * ratio;
  canvas.height = image.height * ratio;
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}
const upload = async ({ file, ...d }) => ({ ...d, upload: await encode(file) });
function FileField() {
  return (
    <Field
      type="file"
      accept="image/*,video/mp4"
      label="Фото или короткое видео MP4 до 2 МБ"
      name="file"
    />
  );
}
function PostForm({ r, Form }) {
  const { data } = useApp();
  return (
    <Form
      route="publication"
      build={async (d) => ({
        ...(await upload(d)),
        id: r.id,
        revision: r.revision,
        cents: cents(d.price),
      })}
    >
      {r.id && <small>№ {r.id}</small>}
      <Field
        name="title"
        label="Название"
        defaultValue={r.title}
        required
        maxLength="150"
      />
      <div className="pair">
        <Field label="Этап">
          <select name="stage" defaultValue={r.stage}>
            {Object.entries(stages).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Дата публикации"
          type="date"
          name="date"
          defaultValue={r.date}
        />
      </div>
      <Field
        label="Когда снимать"
        name="shoot"
        type="date"
        defaultValue={r.shoot}
      />
      <div className="pair">
        <Field label="Рубрика" name="topic" defaultValue={r.topic} />
        <Field
          label="Формат"
          name="format"
          list="formats"
          defaultValue={r.format}
        />
        <datalist id="formats">
          <option>Reels</option>
          <option>Карусель</option>
          <option>История</option>
        </datalist>
      </div>
      <Field label="Описание">
        <textarea name="description" defaultValue={r.description} />
      </Field>
      <Field
        label="Референс"
        name="reference"
        type="url"
        defaultValue={r.reference}
      />
      <details>
        <summary>Сценарий и материалы</summary>
        <div className="stack">
          {Object.entries({
            hook: "Хук",
            script: "Сценарий",
            story: "Раскадровка",
            caption: "Текст публикации",
          }).map(([k, v]) => (
            <Field key={k} label={v}>
              <textarea name={k} rows="4" defaultValue={r[k]} />
            </Field>
          ))}
          <Field label="Материал из медиатеки">
            <select name="asset" defaultValue={r.asset}>
              <option value="">Не выбран</option>
              {data.assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Field>
          <FileField />
          <Field
            label="Ссылка на материалы"
            type="url"
            name="materials"
            defaultValue={r.materials}
          />
          {data.me.finance && (
            <>
              <Field
                label="Бюджет производства, ₽"
                name="price"
                type="number"
                min="0"
                step=".01"
                defaultValue={r.cents ? r.cents / 100 : ""}
              />
              <p>Фактические расходы вносите в «Финансы».</p>
            </>
          )}
        </div>
      </details>
      <Field
        label="Ссылка на публикацию"
        type="url"
        name="url"
        defaultValue={r.url}
      />
      <details>
        <summary>Статистика</summary>
        <div className="pair">
          {Object.entries(stats).map(([k, v]) => (
            <Field
              key={k}
              type="number"
              min="0"
              name={k}
              label={v}
              defaultValue={r.stats?.[k]}
            />
          ))}
        </div>
      </details>
    </Form>
  );
}
function ReviewForm({ r, Form }) {
  const { data } = useApp();
  const [cid, change] = useState(r.customer || ""),
    [consent, agree] = useState(!!r.consent),
    [published, publish] = useState(!!r.published);
  return (
    <Form
      route="review"
      build={async (d) => ({
        ...(await upload(d)),
        id: r.id,
        customer: cid,
        revision: r.revision,
        consent,
        published: !!d.published,
        remove: !!d.remove,
      })}
    >
      <Field label="Покупатель">
        <select
          required
          disabled={!!r.id}
          value={cid}
          onChange={(e) => change(+e.target.value)}
        >
          <option value="">Выберите клиента</option>
          {data.clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.phone || c.instagram || c.email}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Заказ">
        <select name="order" key={cid} defaultValue={r.order || ""}>
          <option value="">Не выбран</option>
          {data.orders
            .filter((x) => x.customer === cid)
            .map((o) => (
              <option key={o.id} value={o.id}>
                {short(o.id)} · {rub(o.total)}
              </option>
            ))}
        </select>
      </Field>
      <Field
        label="Подпись на сайте · кличка"
        name="pet_name"
        defaultValue={r.pet_name}
        required
        maxLength="100"
      />
      <Field label="Отзыв">
        <textarea
          name="body"
          defaultValue={r.body}
          rows="5"
          required
          maxLength="2500"
        />
      </Field>
      {r.asset && (
        <>
          <a href={assetURL(r.asset)} target="_blank" rel="noreferrer">
            Открыть вложение ↗
          </a>
          <label className="check">
            <input name="remove" type="checkbox" />
            Убрать вложение
          </label>
        </>
      )}
      <FileField />
      <label className="check">
        <input
          type="checkbox"
          name="consent"
          checked={consent}
          onChange={(e) => {
            agree(e.target.checked);
            publish(false);
          }}
        />
        Есть согласие на публикацию
      </label>
      {consent && (
        <label className="check">
          <input
            name="published"
            type="checkbox"
            checked={published}
            onChange={(e) => publish(e.target.checked)}
          />
          Показывать на dogibox.shop
        </label>
      )}
      {r.published && (
        <p>Чтобы снять отзыв с сайта, уберите отметку и сохраните.</p>
      )}
    </Form>
  );
}
function Provider({ r, assistant, Form }) {
  const { data, request, send, open } = useApp();
  const [reply, set] = useState(r.checked || ""),
    [loading, wait] = useState(false);
  const s = assistant ? "ai" : r.service;
  const api = s === "chatplace_api";
  const active = data.connections.includes(s);
  const [token] = useState(() => crypto.randomUUID());
  const run = async (e) => {
    e.preventDefault();
    wait(true);
    set("");
    try {
      const res = await request(
        assistant ? "assistant" : "providerTest",
        { service: s, ...Object.fromEntries(new FormData(e.target)) },
        data.me.csrf,
      );
      set(res.text);
    } catch (e) {
      set(e.message);
    } finally {
      wait(false);
    }
  };
  return (
    <>
      <h2>{services[s]}</h2>
      {api && (
        <p>
          CRM проверит доступ к списку ботов через mcp.chatplace.io и сохранит
          ключ в зашифрованном виде. Статистика обновляется каждые 5 минут. Для
          передачи заявок нужен отдельный вебхук Direct.
        </p>
      )}
      {s === "chatplace" && (
        <>
          <p>
            Для внешнего запроса из автоматизации. Отправляйте JSON методом POST
            на адрес
          </p>
          <code>https://crm.dogibox.shop/index.php?r=chatplace</code>
          <p>
            Заголовок X-Dogi-Token должен содержать секрет ниже. В теле нужны
            event_id и instagram. Необязательные поля — name и message.
            Повторный event_id игнорируется.
          </p>
        </>
      )}
      {assistant ? (
        <p>
          Отправляется ваш запрос и каталог DOGI. Не указывайте личные данные
          клиентов. Запрос оплачивается через ваш API-аккаунт.
        </p>
      ) : (
        <Form
          route="connection"
          title={
            api
              ? active
                ? "Проверить и заменить"
                : "Проверить и сохранить"
              : active
                ? "Заменить ключ"
                : "Сохранить ключ"
          }
          after={
            api
              ? (res) =>
                  open("connection", {
                    service: s,
                    id: crypto.randomUUID(),
                    checked: res.text,
                  })
              : undefined
          }
          build={(d) => ({ ...d, service: s })}
        >
          {s !== "chatplace" && !api && (
            <Field
              label={
                {
                  ai: "Модель OpenAI",
                  bank: "Терминал DEMO",
                  cdek: "Идентификатор тестового аккаунта",
                }[s]
              }
              name="account"
              required
            />
          )}
          {s === "chatplace" && (
            <p>
              {active
                ? "Показан новый секрет. Сохранение отключит старый."
                : "Скопируйте секрет перед сохранением."}
            </p>
          )}
          <Field
            type={s === "chatplace" ? "text" : "password"}
            defaultValue={s === "chatplace" ? token : ""}
            readOnly={s === "chatplace"}
            label={
              s === "chatplace"
                ? "Секрет DOGI для X-Dogi-Token"
                : api
                  ? "API-ключ ChatPlace"
                  : "Секрет или API-ключ"
            }
            name="secret"
            required
            autoComplete="off"
          />
        </Form>
      )}
      {active && s !== "chatplace" && (s !== "ai" || assistant) && (
        <form className="stack" onSubmit={run}>
          {api ? null : assistant ? (
            <Field label="Задача">
              <textarea
                name="prompt"
                required
                rows="5"
                placeholder="Предложи три идеи Reels для знакомства с боксами"
              />
            </Field>
          ) : s === "cdek" ? (
            <Field name="city" label="Код города СДЭК" required />
          ) : (
            <Field name="payment" label="PaymentId в тестовой среде" required />
          )}
          <button className="outline" disabled={loading}>
            {loading
              ? "Запрос…"
              : api
                ? "Проверить сохранённый ключ"
                : assistant
                  ? "Отправить запрос"
                  : s === "cdek"
                    ? "Проверить ПВЗ"
                    : "Проверить статус"}
          </button>
          {reply && <div className="answer">{reply}</div>}
        </form>
      )}
      {active && !assistant && (
        <button
          className="danger"
          onClick={() => {
            if (window.confirm("Отключить интеграцию?"))
              send("connection", {
                key: crypto.randomUUID(),
                service: s,
                disable: true,
              });
          }}
        >
          Отключить
        </button>
      )}
    </>
  );
}
export const studioTitles = {
  publication: "Публикация",
  asset: "Материал",
  importStats: "Импорт статистики",
  connection: "Интеграция",
  assistant: "Помощник",
  review: "Отзыв",
};
export function StudioForm({ kind, r, Form }) {
  if (kind === "review") return <ReviewForm r={r} Form={Form} />;
  if (kind === "publication") return <PostForm r={r} Form={Form} />;
  if (kind === "connection" || kind === "assistant")
    return <Provider r={r} Form={Form} assistant={kind === "assistant"} />;
  if (kind === "asset")
    return (
      <Form route="asset" build={upload}>
        <Field label="Название" name="name" required />
        <Field label="Категория" name="category" list="types" required />
        <datalist id="types">
          {[
            "Фото",
            "Видео",
            "Логотипы",
            "Бренд",
            "Сертификаты",
            "Розыгрыши",
            "ИИ",
            "Референсы",
          ].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </datalist>
        <Field label="Ссылка на внешнее хранилище" type="url" name="url" />
        <FileField />
      </Form>
    );
  if (kind === "importStats")
    return (
      <Form
        route={kind}
        build={async (d) => {
          const [header, ...lines] = (await d.file.text())
            .trim()
            .split(/\r?\n/);
          const keys = header.split(/[,;]/).map((k) => k.trim());
          if (
            !keys.includes("id") ||
            keys.some((k) => !["id", ...Object.keys(stats)].includes(k))
          )
            throw Error("Проверьте заголовки CSV");
          return {
            rows: lines.map((l) =>
              Object.fromEntries(
                l.split(/[,;]/).map((v, i) => [keys[i], v.trim()]),
              ),
            ),
          };
        }}
      >
        <p>
          В первой строке укажите id публикации и нужные метрики. Ниже —
          числовые значения через запятую. Пустые ячейки сохраняют предыдущие
          данные.
        </p>
        <code>id,{Object.keys(stats).join(",")}</code>
        <Field
          label="Файл CSV"
          type="file"
          name="file"
          accept=".csv"
          required
        />
      </Form>
    );
}
