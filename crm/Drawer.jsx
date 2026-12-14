import React, { useState, useEffect, useRef } from "react";
import { X, Plus, ChevronRight, Repeat2, PawPrint, Check } from "lucide-react";
import {
  useApp,
  Field,
  Options,
  OrderRow,
  Empty,
  Badge,
  sources,
  leads,
  short,
  stamp,
  paid,
  rub,
  actions,
  payments,
  pickup,
} from "./common";

const fields = {
  name: "Имя",
  phone: "Телефон",
  email: "Email",
  city: "Город",
  instagram: "Instagram",
  telegram: "Telegram",
  note: "Комментарий",
  pet: "Кличка",
  breed: "Порода",
  birthday: "День рождения",
  weight: "Вес, кг",
  favorites: "Любимые лакомства",
  allergy: "Аллергии и особенности со слов владельца",
  due: "Отправить до",
  track: "Трек-номер",
  pickup: "Доставка и пункт выдачи",
};
function Fields({ names, record = {}, required = [] }) {
  return names
    .split(" ")
    .map((key) => (
      <Field
        key={key}
        name={key}
        type={
          ["birthday", "due"].includes(key)
            ? "date"
            : key === "email"
              ? "email"
              : key === "phone"
                ? "tel"
                : "text"
        }
        label={fields[key]}
        defaultValue={record[key] || ""}
        required={required.includes(key)}
        maxLength={key === "note" ? 750 : 250}
      />
    ));
}
function ContactFields({ record }) {
  return (
    <>
      <Fields names="name phone email" required={["name"]} record={record} />
      <p>Нужен хотя бы один контакт. Для заказа потребуется телефон.</p>
      <div className="pair">
        <Fields names="instagram telegram" record={record} />
      </div>
      <Fields names="city" record={record} />
    </>
  );
}
function ClientPicker({ value, change, lead = false }) {
  const { data, open } = useApp();
  return (
    <>
      <Field label="Клиент">
        <select
          name="customer"
          required={!lead}
          value={value}
          onChange={(e) => change(+e.target.value)}
        >
          <option value="">{lead ? "Новый клиент" : "Выберите клиента"}</option>
          {data.clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.phone || c.email || c.instagram || c.telegram}
            </option>
          ))}
        </select>
      </Field>
      {!value &&
        (lead ? (
          <ContactFields />
        ) : (
          <button
            className="outline"
            type="button"
            onClick={() => open("client", { returnToOrder: true })}
          >
            <Plus />
            Новый клиент
          </button>
        ))}
    </>
  );
}
function Source({ value }) {
  return (
    <Field label="Источник">
      <select name="source" defaultValue={value || "unknown"}>
        <Options values={sources} />
      </select>
    </Field>
  );
}
function Form({
  route,
  children,
  title = "Сохранить",
  build = (d) => d,
  after,
}) {
  const { send, busy } = useApp();
  const [key] = useState(() => crypto.randomUUID());
  const [error, fail] = useState("");
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        try {
          fail("");
          const payload = await build(Object.fromEntries(f));
          await send(route, { ...payload, key }, after);
        } catch {
          fail("Проверьте данные и формат фотографии.");
        }
      }}
    >
      {children}
      {error && <p role="alert">{error}</p>}
      <button className="solid wide" disabled={busy}>
        {title}
      </button>
    </form>
  );
}
function Lead({ record: r }) {
  const { data, open, customers } = useApp();
  const [cid, select] = useState(r.customer || "");
  const order = data.orders.find((x) => x.lead === r.id);
  if (order)
    return (
      <>
        <p>{r.note}</p>
        <OrderRow o={order} />
      </>
    );
  return (
    <>
      <Form route="lead" build={(d) => ({ ...d, id: r.id, customer: cid })}>
        {r.id ? (
          <h2>{customers[cid]?.name}</h2>
        ) : (
          <ClientPicker value={cid} change={select} lead />
        )}
        <Source value={r.source} />
        <Field label="Интересует">
          <select name="product" defaultValue={r.product}>
            <option value="">Пока не выбран</option>
            {data.catalog.map((p) => (
              <option key={p.id}>{p.id}</option>
            ))}
          </select>
        </Field>
        <Field label="Статус">
          <select name="stage" defaultValue={r.stage}>
            {["new", "working", "lost"].map((i) => (
              <option key={i} value={i}>
                {leads[i]}
              </option>
            ))}
          </select>
        </Field>
        <Fields names="note" record={r} />
      </Form>
      {r.id && r.stage !== "lost" && (
        <button
          className="outline wide"
          onClick={() =>
            open("order", {
              lead: r.id,
              customer: cid,
              source: r.source,
              product: r.product,
            })
          }
        >
          Оформить заказ по заявке <ChevronRight />
        </button>
      )}
    </>
  );
}
function Order({ record: r }) {
  const { customers, data, open } = useApp();
  const [cid, select] = useState(r.customer || "");
  const c = customers[cid];
  const [qty, set] = useState(() =>
    Object.fromEntries(
      data.catalog.map((p, i) => [
        p.id,
        r.lines
          ? r.lines[p.id]?.qty || 0
          : r.product
            ? +(r.product === p.id)
            : +(i === 0),
      ]),
    ),
  );
  const [discount, reduce] = useState(r.discount || 0);
  const total = data.catalog.reduce((s, p) => s + qty[p.id] * p.price, 0);
  return (
    <Form
      route="order"
      after={(res) => open("detail", res)}
      title={"Создать заказ · " + rub(total - discount)}
      build={(d) => ({
        ...d,
        customer: cid,
        lead: r.lead,
        discount,
        total,
        items: Object.fromEntries(Object.entries(qty).filter(([, q]) => q > 0)),
      })}
    >
      {r.lead ? (
        <h2>
          {c.name} · {sources[r.source]}
        </h2>
      ) : (
        <>
          <ClientPicker value={cid} change={select} />
          <Source value={r.source} />
        </>
      )}
      {c && !c.phone && (
        <button
          type="button"
          className="outline"
          onClick={() =>
            open("client", { ...c, returnToOrder: true, order: r })
          }
        >
          Добавить телефон клиента
        </button>
      )}
      {c?.pets.length > 0 && (
        <Field label="Питомец">
          <select name="pet" key={cid} defaultValue={r.pet || ""}>
            <option value="">Не выбран</option>
            {c.pets.map((p) => (
              <option key={p.id}>{p.pet}</option>
            ))}
          </select>
        </Field>
      )}
      <div>
        {data.catalog.map((p) => (
          <div className="lineRow" key={p.id}>
            <span className="grow">
              <strong>
                {p.id} · {rub(p.price)}
              </strong>
              <small>Доступно {p.available} шт.</small>
            </span>
            <input
              type="number"
              min="0"
              max={Math.min(p.available, 10)}
              value={qty[p.id]}
              aria-label={"Количество " + p.id}
              onChange={(e) => set({ ...qty, [p.id]: +e.target.value })}
            />
          </div>
        ))}
      </div>
      <Field
        label="Скидка, ₽"
        type="number"
        value={discount}
        min={0}
        max={Math.max(0, total - 1)}
        onChange={(e) => reduce(+e.target.value)}
      />
      <Fields
        key={"address" + cid}
        names="city pickup due"
        required={["city", "pickup"]}
        record={{
          city: c?.city,
          pickup: r.customer === cid ? pickup(r.pickup) : "",
        }}
      />
      <Fields names="note" />
      <p>
        Тестовый заказ. Резерв на 30 минут. Деньги не списываются, заявка в
        службу доставки не создаётся.
      </p>
    </Form>
  );
}
function Profile({ record: r }) {
  const { data, open, customers } = useApp(),
    c = customers[r.id];
  const orders = data.orders.filter((x) => x.customer === r.id),
    sales = orders.filter(paid);
  const first = [
    ...orders,
    ...data.leads.filter((x) => x.customer === r.id),
  ].sort((a, b) => a.date.localeCompare(b.date))[0];
  return (
    <>
      <div>
        <h2>{c.name}</h2>
        {["phone", "email", "instagram", "telegram", "city", "note"].map(
          (k) =>
            c[k] && (
              <div className="lineRow" key={k}>
                <small>{fields[k]}</small>
                <span>{c[k]}</span>
              </div>
            ),
        )}
      </div>
      <div className="bar">
        <button className="outline" onClick={() => open("client", c)}>
          Изменить
        </button>
        <button
          className="solid"
          onClick={() =>
            open("order", { customer: c.id, source: first?.source })
          }
        >
          <Plus />
          Заказ
        </button>
      </div>
      <div className="bar">
        <h2>Питомцы</h2>
        <button
          className="link"
          onClick={() => open("pet", { customer: c.id })}
        >
          <Plus />
          Добавить
        </button>
      </div>
      {c.pets.map((p) => (
        <button
          className="lineRow"
          key={p.id}
          onClick={() => open("pet", { ...p, customer: r.id })}
        >
          {p.photo ? (
            <img className="pet" alt="" src={"/index.php?r=photo&id=" + p.id} />
          ) : (
            <span className="avatar">
              <PawPrint />
            </span>
          )}
          <span className="grow">
            <strong>{p.pet}</strong>
            <small>
              {[p.breed, p.weight && p.weight + " кг", p.birthday]
                .filter(Boolean)
                .join(" · ")}
            </small>
            {p.allergy && <small>{p.allergy}</small>}
          </span>
          <ChevronRight />
        </button>
      ))}
      <div>
        <h2>
          Покупки · {sales.length} ·{" "}
          {rub(sales.reduce((s, x) => s + x.total, 0))}
        </h2>
        {first && <p>Первый источник · {sources[first.source]}</p>}
        {sales.length > 0 && <p>Последняя покупка · {stamp(sales[0].date)}</p>}
        {orders.length ? (
          orders.map((o) => <OrderRow key={o.id} o={o} />)
        ) : (
          <Empty>Заказов пока нет</Empty>
        )}
      </div>
    </>
  );
}
function Detail({ record: r }) {
  const { data, send, open, busy, customers } = useApp();
  const o = data.orders.find((x) => x.id === r.id),
    c = customers[o.customer];
  const [track, change] = useState(o.track || "");
  useEffect(() => change(o.track || ""), [o.track]);
  const [confirm, set] = useState(false);
  const next = {
    new: ["confirmed", "Подтвердить заказ"],
    confirmed: ["packing", "Начать сборку"],
    packing: ["ready", "Заказ собран"],
    ready: ["sent", "Отметить отправленным"],
    sent: ["done", "Заказ получен"],
  }[o.stage];
  const base = { id: o.id, revision: o.revision };
  const advance = (action) =>
    send("fulfillment", { ...base, action, track }, () => open("detail", o));
  const canPay = o.test && o.payment === "pending" && o.stage !== "cancelled";
  return (
    <>
      <div className="bar">
        <Badge value={o.stage} />
        <strong>{rub(o.total)}</strong>
      </div>
      <p>
        {stamp(o.date)} · {sources[o.source]}
        <br />
        {payments[o.payment]}
        {o.test ? " · Без списания денег" : ""}
      </p>
      <button className="lineRow" onClick={() => open("profile", c)}>
        <span className="grow">
          <strong>{o.name || c.name}</strong>
          <small>
            {o.phone || c.phone} · {o.email || c.email}
          </small>
          <small>{o.pet}</small>
        </span>
        <ChevronRight />
      </button>
      <div>
        <h2>Лист сборки</h2>
        {c.pets
          .filter((p) => p.pet === o.pet && p.allergy)
          .map((p) => (
            <p key={p.id}>
              <strong>Особенности со слов владельца · {p.allergy}</strong>
            </p>
          ))}
        {Object.entries(o.lines).map(([id, line]) => {
          const p = data.catalog.find((x) => x.id === id);
          return (
            <div key={id} className="pack">
              <div className="bar">
                <strong>
                  {id} × {line.qty}
                </strong>
                <b>{rub(line.qty * line.price)}</b>
              </div>
              {p && (
                <p>
                  На бокс · {p.grams} г<br />
                  {[...p.treats, ...p.extras].join(" · ")}
                </p>
              )}
            </div>
          );
        })}
        {o.discount > 0 && <p>Скидка · {rub(o.discount)}</p>}
      </div>
      <div>
        <h2>Доставка</h2>
        <p>
          {o.city} · {pickup(o.pickup)}
        </p>
        <p>{[o.due, o.track, o.note].filter(Boolean).join(" · ")}</p>
      </div>
      <details>
        <summary>Изменить отправку или комментарий</summary>
        <Form
          route="fulfillment"
          build={(d) => ({ ...base, ...d, action: "edit" })}
          after={() => open("detail", o)}
        >
          <Fields names="due track note" record={o} />
        </Form>
      </details>
      {o.stage === "ready" && (
        <Field
          label="Трек-номер для отправки"
          value={track}
          onChange={(e) => change(e.target.value)}
        />
      )}
      {canPay && (
        <button
          className="outline"
          disabled={busy}
          onClick={() =>
            send("simulate", { id: o.id }, () => open("detail", o))
          }
        >
          Провести тестовую оплату
        </button>
      )}
      {next && !(o.stage === "confirmed" && o.payment === "pending") && (
        <button
          className="solid"
          disabled={busy || (o.stage === "ready" && !track.trim())}
          onClick={() => advance(next[0])}
        >
          <Check />
          {next[1]}
        </button>
      )}
      <button
        className="outline"
        onClick={() =>
          open("order", {
            customer: c.id,
            lines: o.lines,
            pet: o.pet,
            pickup: o.pickup,
            source: o.source,
          })
        }
      >
        <Repeat2 />
        Повторить заказ
      </button>
      {next && o.stage !== "sent" && o.test && (
        <button
          className="danger"
          disabled={busy}
          onClick={() => (confirm ? advance("cancelled") : set(true))}
        >
          {confirm ? "Да, отменить и вернуть резерв" : "Отменить заказ"}
        </button>
      )}
      <details>
        <summary>История заказа</summary>
        {[...o.history]
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((e, i) => (
            <div className="lineRow" key={i}>
              {actions[e.action] || e.action}
              <small>{stamp(e.date)}</small>
            </div>
          ))}
      </details>
    </>
  );
}
async function petData({ file, ...fields }, record) {
  const result = { ...fields, customer: record.customer, id: record.id };
  if (file.size) {
    const image = await createImageBitmap(file);
    const canvas = document.createElement("canvas"),
      scale = Math.min(1, 800 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, image.width * scale);
    canvas.height = Math.max(1, image.height * scale);
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    result.jpg = canvas.toDataURL("image/jpeg", 0.82).split(",")[1];
  }
  return result;
}
export default function Drawer({ kind, record: r }) {
  const { error, close, open } = useApp();
  const dialog = useRef();
  useEffect(() => {
    const d = dialog.current;
    d.showModal();
    return () => d.close();
  }, []);
  const title = {
    order: "Новый заказ",
    client: r.id ? "Изменить клиента" : "Новый клиент",
    lead: r.id ? "Заявка " + short(r.id) : "Новая заявка",
    profile: "Карточка клиента",
    detail: "Заказ " + short(r.id),
    pet: "Питомец",
  }[kind];
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (
          e.target === dialog.current &&
          e.clientX < dialog.current.getBoundingClientRect().left
        )
          close();
      }}
    >
      <div className="bar drawerTop">
        <h2>{title}</h2>
        <button aria-label="Закрыть" onClick={close}>
          <X />
        </button>
      </div>
      <div className="stack drawer">
        {kind === "order" && <Order record={r} />}
        {kind === "lead" && <Lead record={r} />}
        {kind === "client" && (
          <Form
            route="client"
            build={(d) => ({ ...d, id: r.id })}
            after={(res) =>
              r.returnToOrder
                ? open("order", { ...r.order, customer: res.id })
                : open("profile", res)
            }
          >
            <ContactFields record={r} />
            <Fields names="note" record={r} />
          </Form>
        )}
        {kind === "pet" && (
          <Form
            route="pet"
            build={(d) => petData(d, r)}
            after={() => open("profile", { id: r.customer })}
          >
            <Fields
              names="pet breed birthday weight favorites allergy"
              required={["pet"]}
              record={r}
            />
            <Field type="file" label="Фото" accept="image/*" name="file" />
          </Form>
        )}
        {kind === "profile" && <Profile record={r} />}
        {kind === "detail" && <Detail record={r} />}
        {error && <p role="alert">{error}</p>}
      </div>
    </dialog>
  );
}
