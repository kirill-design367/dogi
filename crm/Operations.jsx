import React, { useState } from "react";
import { ArrowUpRight, ChevronRight, Plus, Boxes } from "lucide-react";
import {
  Field,
  useApp,
  day,
  paid,
  stamp,
  num,
  rub,
  short,
  Empty,
} from "./common";
import {
  supplies,
  estimate,
  totals,
  displayAmount,
  baseAmount,
  quantity,
} from "./accounting";
const operations = {
  opening: "Начальный остаток",
  purchase: "Приход",
  waste: "Списание",
  count: "Инвентаризация",
  reserve: "Резерв",
  packed: "Сборка",
  release: "Снятие резерва",
};
const categories = [
  "Сырьё",
  "Упаковка",
  "Доставка",
  "Эквайринг",
  "Маркетинг",
  "Контент",
  "Зарплата",
  "Аренда",
  "Налоги",
  "Подписки",
  "Прочее",
];
export const cents = (v) => Math.round(+v * 100);
export function Tabs({ items, value, change }) {
  return (
    <div className="switches">
      {Object.entries(items).map(([k, v]) => (
        <button
          type="button"
          key={k}
          aria-pressed={value === k}
          onClick={() => change(k)}
        >
          {v}
        </button>
      ))}
    </div>
  );
}
export function Numbers({ items }) {
  return (
    <div className="metrics amounts">
      {items.map(([label, value, note]) => (
        <section className="panel" key={label}>
          <small>{label}</small>
          <b>{value}</b>
          {note && <p>{note}</p>}
        </section>
      ))}
    </div>
  );
}
export function Add({ children, onClick }) {
  return (
    <button className="solid" onClick={onClick}>
      <Plus />
      {children}
    </button>
  );
}
export function warehouseAlerts(data) {
  const items = supplies(data, day());
  const soon = new Date(Date.parse(day()) + 7 * 86400000)
    .toISOString()
    .slice(0, 10);
  return {
    items,
    low: items.filter((m) => m.low),
    expiry: items.filter((m) =>
      m.lots.some((l) => l.expires && l.quantity && l.expires <= soon),
    ),
  };
}
function RecipeInfo({ p, recipe, parts }) {
  const { data } = useApp();
  const { capacity, limiter, cost } = estimate(
    parts,
    supplies(data, day()),
    day(),
  );
  return (
    <div className="recipeInfo">
      <div className="bar">
        <strong>{p.id}</strong>
        <span className="badge">
          {recipe?.enabled ? "По компонентам" : "По готовым боксам"}
        </span>
      </div>
      <h2>{capacity == null ? "Состав не заполнен" : capacity + " шт."}</h2>
      {limiter && <p>Ограничивает · {limiter}</p>}
      {data.materials
        .filter((m) => parts[m.id])
        .map((m) => {
          const free = data.lots
            .filter(
              (l) => l.material === m.id && (!l.expires || l.expires >= day()),
            )
            .reduce((s, l) => s + l.quantity - l.reserved, 0);
          return parts[m.id] > free ? (
            <p key={m.id} className="warn">
              На один бокс не хватает · {m.name}{" "}
              {quantity(parts[m.id] - free, m.unit)}
            </p>
          ) : null;
        })}
      {data.me.finance && (
        <p>
          {cost == null
            ? "Нет данных для расчёта"
            : rub(cost) +
              " за бокс · маржа " +
              num((1 - cost / p.price) * 100) +
              "%"}
        </p>
      )}
    </div>
  );
}
export function Stock({ filter }) {
  const { data, open } = useApp();
  const [tab, set] = useState("goods"),
    [search, q] = useState(""),
    [scope, pick] = useState(filter || "items");
  const { items, low, expiry } = warehouseAlerts(data);
  const list = ({ items, low, expiry }[scope] || items).filter((x) =>
    [x.name, x.category, x.supplier]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const owner = data.me.role === "owner";
  const names = Object.fromEntries(
    data.lots.map((l) => [l.id, items.find((m) => m.id === l.material)]),
  );
  return (
    <div className="stack">
      <div className="bar wrap">
        <Tabs
          items={{ goods: "Остатки", recipes: "Техкарты", moves: "Движения" }}
          value={tab}
          change={set}
        />
        <Add onClick={() => open("material")}>Позиция</Add>
      </div>
      {tab === "goods" ? (
        <>
          <div className="bar tools">
            <input
              type="search"
              value={search}
              placeholder="Найти позицию или поставщика"
              onChange={(e) => q(e.target.value)}
            />
            <select
              aria-label="Остатки"
              value={scope}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="items">Все · {items.length}</option>
              <option value="low">Докупить · {low.length}</option>
              <option value="expiry">Срок ≤ 7 дней · {expiry.length}</option>
            </select>
          </div>
          <section className="panel">
            <div className="bar">
              <h2>Сырьё и упаковка</h2>
              <Boxes />
            </div>
            <p>Доступно для сборки без резерва и просроченных партий</p>
            {!list.length && (
              <Empty>
                {items.length
                  ? "Нет совпадений"
                  : "Создайте первую позицию. Затем откройте её и добавьте партию."}
              </Empty>
            )}
            {list.map((m) => (
              <button
                className="lineRow"
                key={m.id}
                onClick={() => open("lots", m)}
              >
                <span className="grow">
                  <strong>{m.name}</strong>
                  <small>
                    {m.category} · резерв {quantity(m.reserved, m.unit)}
                  </small>
                  {expiry.includes(m) && (
                    <small className="warn">Проверьте срок годности</small>
                  )}
                </span>
                <span className="end">
                  <b>{quantity(m.free, m.unit)}</b>
                  {m.unit === "г" && m.free >= 1000 && (
                    <small>{quantity(m.free, "кг")}</small>
                  )}
                  <small className={m.low ? "warn" : ""}>
                    {m.low ? "Докупить" : "Мин. " + quantity(m.minimum, m.unit)}
                  </small>
                </span>
                <ChevronRight />
              </button>
            ))}
          </section>
        </>
      ) : tab === "recipes" ? (
        <>
          <p>
            Расчёт для каждого бокса по отдельности. Одни и те же запасы могут
            входить в несколько техкарт.
          </p>
          <div className="triptych">
            {data.catalog.map((p) => {
              const recipe = data.recipes[p.id];
              return (
                <button
                  key={p.id}
                  className="panel"
                  onClick={() => open("recipe", { ...recipe, sku: p.id })}
                >
                  <RecipeInfo
                    p={p}
                    recipe={recipe}
                    parts={recipe?.parts || {}}
                  />
                  <span className="link">
                    {owner ? "Изменить" : "Открыть"} <ArrowUpRight />
                  </span>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <section className="panel">
          <h2>Последние движения</h2>
          {!data.moves.length && <Empty>Движений пока нет</Empty>}
          {data.moves.map((x) => (
            <div key={x.id} className="lineRow">
              <span className="grow">
                <strong>
                  {names[x.batch]?.name} · {operations[x.operation]}
                </strong>
                <small>
                  {stamp(x.created)} · партия № {x.batch} ·{" "}
                  {x.note.length === 24 ? short(x.note) : x.note}
                </small>
              </span>
              <b>{quantity(x.delta || x.held, names[x.batch]?.unit)}</b>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
export function Finance() {
  const { data, open, busy } = useApp();
  const [start, from] = useState(day().slice(0, 8) + "01"),
    [end, to] = useState(day());
  const sales = data.orders.filter(
    (o) => paid(o) && day(o.date) >= start && day(o.date) <= end,
  );
  const t = totals(data, sales, start, end);
  const money = (n) => (n == null ? "—" : rub(n));
  const recurrent = data.expenses.filter((x) => x.monthly && !x.ends);
  return (
    <div className="stack">
      <div className="bar wrap">
        <h2>Доходы и расходы</h2>
        {data.me.role === "owner" && (
          <Add onClick={() => open("expense")}>Расход</Add>
        )}
      </div>
      <div className="pair">
        <Field
          label="С"
          type="date"
          max={day()}
          value={start}
          onChange={(e) => from(e.target.value)}
        />
        <Field
          label="По"
          type="date"
          max={day()}
          value={end}
          onChange={(e) => to(e.target.value)}
        />
      </div>
      {!start || !end || end < start || end > day() ? (
        <p role="alert">Выберите прошедший период или сегодняшний день</p>
      ) : (
        <>
          <Numbers
            items={[
              ["Выручка", rub(t.revenue), "Только реальные оплаты"],
              [
                "Валовая прибыль",
                money(t.gross),
                t.gross == null
                  ? "Нет себестоимости"
                  : t.revenue
                    ? "Маржа " + num((t.gross / t.revenue) * 100) + "%"
                    : "Нет продаж",
              ],
              ["Чистая прибыль", money(t.net), "После расходов и потерь"],
              ["Денежный поток", money(t.flow), "С учётом закупок"],
            ]}
          />
          <div className="columns">
            <section className="panel">
              <h2>Расчёт прибыли</h2>
              {[
                ["Продано на", t.revenue],
                ["Себестоимость", t.costs],
                ["Расходы", t.operating],
                ["Потери и корректировки", t.loss],
                ["Закупки · только денежный поток", t.purchased],
              ].map(([s, n]) => (
                <div className="bar lineRow" key={s}>
                  <span className="grow">{s}</span>
                  <b>{money(n)}</b>
                </div>
              ))}
              <p>
                Тестовые заказы исключены. Закупки учитываются через приход на
                склад. Остальные расходы вводите вручную.
              </p>
            </section>
            <section className="panel">
              <h2>Расходы периода</h2>
              {!t.entries.length && <Empty>Здесь появятся расходы</Empty>}
              {t.entries.map((e) => (
                <div className="lineRow" key={e.id + e.date}>
                  <span className="grow">
                    <strong>{e.label}</strong>
                    <small>
                      {e.date} · {e.category}
                    </small>
                  </span>
                  <b>{rub(e.cents / 100)}</b>
                  {!e.monthly && data.me.role === "owner" && (
                    <button
                      className="link"
                      disabled={busy}
                      onClick={() => open("endExpense", e)}
                    >
                      Сторно
                    </button>
                  )}
                </div>
              ))}
              {t.purchases.map((e, i) => (
                <div className="lineRow" key={i}>
                  <span className="grow">
                    {e.name}
                    <small>Закупка · {e.day}</small>
                  </span>
                  {rub(e.cents / 100)}
                </div>
              ))}
            </section>
          </div>
          <section className="panel">
            <h2>Ежемесячные расходы</h2>
            <p>
              Включаются в расчёт с указанной даты в тот же день каждого месяца.
              При необходимости — в последний день. Банковских списаний нет.
            </p>
            {recurrent.map((e) => (
              <div className="lineRow" key={e.id}>
                <span className="grow">
                  {e.label}
                  <small>с {e.starts}</small>
                </span>
                {rub(e.cents / 100)}
                {data.me.role === "owner" && (
                  <button
                    className="link"
                    onClick={() => open("endExpense", e)}
                  >
                    Остановить
                  </button>
                )}
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
export const operationTitles = {
  lots: "Партии",
  material: "Позиция склада",
  receipt: "Новая партия",
  stock: "Изменить остаток",
  recipe: "Техкарта",
  expense: "Новый расход",
  endExpense: "Изменить учёт",
};
export function OperationForm({ kind, r, Form }) {
  const { data, open } = useApp();
  const [parts, edit] = useState(r.parts || {}),
    [unit, setUnit] = useState(r.unit || "г"),
    [minimum, setMinimum] = useState(displayAmount(r.minimum || 0, unit));
  const kg = unit === "кг";
  const m = data.materials.find((m) => m.id === r.material);
  if (kind === "material")
    return (
      <Form
        route={kind}
        build={(d) => ({
          ...d,
          id: r.id,
          unit,
          minimum: baseAmount(d.minimum, unit),
        })}
      >
        <Field label="Название" name="name" defaultValue={r.name} required />
        <Field label="Единица">
          <select
            name="unit"
            value={unit}
            disabled={r.unit === "шт"}
            onChange={(e) => {
              const next = e.target.value;
              if (minimum !== "" && unit !== "шт" && next !== "шт") {
                const grams = Number(minimum) * (kg ? 1000 : 1);
                setMinimum(displayAmount(Number(grams.toPrecision(14)), next));
              }
              setUnit(next);
            }}
          >
            <option>г</option>
            <option>кг</option>
            {(!r.id || r.unit === "шт") && <option>шт</option>}
          </select>
        </Field>
        <Field
          label="Категория"
          name="category"
          list="groups"
          required
          defaultValue={r.category}
        />
        <datalist id="groups">
          {["Лакомства", "Упаковка", "Игрушки", "Расходники", "Другое"].map(
            (s) => (
              <option key={s}>{s}</option>
            ),
          )}
        </datalist>
        <Field
          label={"Минимальный остаток, " + unit}
          name="minimum"
          type="number"
          step={kg ? 0.001 : 1}
          value={minimum}
          onChange={(e) => setMinimum(e.target.value)}
          min="0"
          required
        />
        <Field label="Поставщик" name="supplier" defaultValue={r.supplier} />
      </Form>
    );
  if (kind === "lots")
    return (
      <>
        <h2>{r.name}</h2>
        <p>
          {r.supplier} · всего {quantity(r.onHand, r.unit)} · резерв{" "}
          {quantity(r.reserved, r.unit)} · доступно {quantity(r.free, r.unit)}
        </p>
        <div className="bar">
          <button className="outline" onClick={() => open("material", r)}>
            Изменить
          </button>
          <Add onClick={() => open("receipt", r)}>Приход</Add>
        </div>
        {r.lots.map((l) => (
          <button
            className="lineRow"
            key={l.id}
            onClick={() => open("stock", l)}
          >
            <span className="grow">
              <strong>{l.label || "Партия № " + l.id}</strong>
              <small>
                Приход {l.received} · резерв {quantity(l.reserved, r.unit)}
              </small>
              {l.expires && (
                <small className={l.expires < day() ? "warn" : ""}>
                  Годен до {l.expires}
                </small>
              )}
              {l.cents != null && (
                <small>
                  {rub(l.cents / 100)} за {quantity(l.initial, r.unit)}
                </small>
              )}
            </span>
            {quantity(l.quantity, r.unit)}
            <ChevronRight />
          </button>
        ))}
      </>
    );
  if (kind === "receipt")
    return (
      <Form
        route={kind}
        build={(d) => ({
          ...d,
          id: r.id,
          qty: baseAmount(d.qty, unit),
          cents: cents(d.price),
          opening: !!d.opening,
        })}
      >
        <h2>{r.name}</h2>
        {r.unit !== "шт" && (
          <Tabs
            items={{ g: "Граммы", kg: "Килограммы" }}
            value={kg ? "kg" : "g"}
            change={(k) => setUnit(k === "kg" ? "кг" : "г")}
          />
        )}
        <Field
          key={String(kg)}
          label={"Количество, " + unit}
          name="qty"
          type="number"
          min={kg ? 0.001 : 1}
          step={kg ? 0.001 : 1}
          required
        />
        <Field
          label="Стоимость всей партии, ₽"
          type="number"
          min="0"
          step=".01"
          name="price"
          required
        />
        <Field label="Номер или название партии" name="label" />
        <Field
          label="Поступление"
          type="date"
          name="received"
          defaultValue={day()}
          max={day()}
          required
        />
        <Field label="Годен до" type="date" name="expires" />
        <label className="check">
          <input type="checkbox" name="opening" />
          Начальный остаток без расхода денег
        </label>
      </Form>
    );
  if (kind === "stock")
    return (
      <Form
        route="stock"
        build={(d) => ({
          ...d,
          id: r.id,
          before: r.quantity,
          qty: baseAmount(d.qty, m.unit),
        })}
      >
        <h2>
          {m.name} · {quantity(r.quantity, m.unit)}
        </h2>
        <p>Резерв {quantity(r.reserved, m.unit)}</p>
        <Field label="Операция">
          <select name="operation">
            <option value="waste">Списание · сколько убрать</option>
            <option value="count">Инвентаризация · сколько есть всего</option>
          </select>
        </Field>
        <Field
          label={"Количество, " + m.unit}
          step={m.unit === "кг" ? 0.001 : 1}
          type="number"
          min="0"
          name="qty"
          required
        />
        <Field label="Причина" name="note" required />
      </Form>
    );
  if (kind === "recipe") {
    const p = data.catalog.find((p) => p.id === r.sku);
    const locked = data.me.role !== "owner";
    const content = (
      <>
        <RecipeInfo p={p} recipe={r} parts={parts} />
        <p>
          Количество на один бокс. Для исключения компонента очистите поле.
          Стоимость считается по ближайшим срокам годности.
        </p>
        {data.materials.map((m) => (
          <Field
            key={m.id}
            label={m.name + " · " + m.unit}
            type="number"
            min="0"
            disabled={locked}
            step={m.unit === "кг" ? 0.001 : 1}
            defaultValue={displayAmount(r.parts?.[m.id] || 0, m.unit) || ""}
            onChange={(e) => {
              const next = { ...parts };
              if (e.target.validity.valid && +e.target.value > 0)
                next[m.id] = baseAmount(e.target.value, m.unit);
              else delete next[m.id];
              edit(next);
            }}
          />
        ))}
      </>
    );
    if (locked || !data.materials.length)
      return (
        <>
          {content}
          {!data.materials.length && (
            <p>Сначала добавьте материалы в разделе «Остатки».</p>
          )}
        </>
      );
    return (
      <Form
        route="recipe"
        build={(d) => ({
          sku: r.sku,
          revision: r.revision,
          parts,
          enabled: !!d.enabled,
        })}
      >
        {content}
        <label className="check">
          <input type="checkbox" name="enabled" defaultChecked={!!r.enabled} />
          Применить техкарту в магазине
        </label>
        <p>
          После включения доступность определяется только указанными
          компонентами. Проверьте полный состав и остатки.
        </p>
      </Form>
    );
  }
  if (kind === "expense")
    return (
      <Form
        route="expense"
        build={(d) => ({ ...d, cents: cents(d.price), monthly: !!d.monthly })}
      >
        <Field
          label="Сумма, ₽"
          name="price"
          type="number"
          step=".01"
          min=".01"
          required
        />
        <Field label="Категория">
          <select name="category">
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Описание" name="label" />
        <Field
          type="date"
          label="Дата"
          name="starts"
          defaultValue={day()}
          max={day()}
          required
        />
        <label className="check">
          <input type="checkbox" name="monthly" />
          Каждый месяц
        </label>
        <p>
          Приход сырья и упаковки вносите на складе. Здесь указывайте только
          дополнительные расходы.
        </p>
      </Form>
    );
  if (kind === "endExpense")
    return (
      <Form
        route={kind}
        build={() => ({ id: r.id })}
        title={r.monthly ? "Остановить повторение" : "Исключить расход"}
      >
        <h2>
          {r.label} · {rub(r.cents / 100)}
        </h2>
        <p>
          {r.monthly
            ? "Будущие начисления прекратятся. Начисленное сохранится."
            : "Эта запись останется в базе и перестанет влиять на расчёты."}
        </p>
      </Form>
    );
}
