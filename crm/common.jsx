import { segments } from "./customers";
import React, { createContext, useContext } from "react";
import { ChevronRight, Package, UserRound } from "lucide-react";
export const Context = createContext(null),
  useApp = () => useContext(Context);
export const sources = {
  bio: "Instagram · профиль",
  dm: "Instagram · Direct",
  instagram: "Instagram",
  telegram: "Telegram",
  vk: "ВКонтакте",
  partner: "Партнёры",
  giveaway: "Розыгрыши",
  search: "Поиск",
  direct: "Прямой переход",
  unknown: "Неизвестно",
};
export const stages = {
  new: "Новый",
  confirmed: "Подтверждён",
  packing: "На сборке",
  ready: "Готов к отправке",
  sent: "Отправлен",
  done: "Получен",
  cancelled: "Отменён",
};
export const payments = {
  pending: "Ожидает оплаты",
  test_paid: "Тестовая оплата",
  test_declined: "Отказ",
  expired: "Резерв истёк",
  cancelled: "Отменён",
  paid: "Оплачен",
};
export const leads = {
  new: "Новая заявка",
  working: "В работе",
  converted: "Создан заказ",
  lost: "Закрыта",
};
export const actions = {
  ...payments,
  ...stages,
  material: "Материал",
  receipt: "Приход",
  stock: "Корректировка",
  recipe: "Техкарта",
  expense: "Расход",
  endExpense: "Изменение расхода",
  publication: "Публикация",
  asset: "Медиатека",
  review: "Отзыв",
  inbound: "ChatPlace",
  connection: "Интеграции",
  importStats: "Импорт",
  login: "Вход",
  logout: "Выход",
  password: "Смена пароля",
  admin: "Доступ администратора",
  client: "Карточка клиента",
  pet: "Карточка питомца",
  lead: "Заявка",
  createOrder: "Заказ вручную",
  testPayment: "Тест оплаты",
  edit: "Данные отправки",
};
export const roleName = (r) =>
  r === "system" ? "Система" : r === "owner" ? "Собственник" : "Администратор";
export const num = (x) =>
    Number(x).toLocaleString("ru-RU", { maximumFractionDigits: 2 }),
  rub = (x) => num(x) + " ₽";
export const short = (id) => "№ " + String(id).slice(-8).toUpperCase();
export const msk = (x) =>
  new Date(
    (x ? Date.parse(x.replace(" ", "T") + "Z") : Date.now()) + 10800000,
  ).toISOString();
export const day = (x) => msk(x).slice(0, 10);
export const dateLabel = (d) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export const stamp = (x) => dateLabel(day(x)) + " · " + msk(x).slice(11, 16);
export const paid = (o) =>
  !o.test && o.payment === "paid" && o.stage !== "cancelled";
export const pickup = (v) =>
  ({
    "sandbox-center": "Тестовый ПВЗ · Центр",
    "sandbox-station": "Тестовый ПВЗ · Вокзал",
  })[v] || v;
export function Badge({ value, dict = stages }) {
  return <span className={"badge " + value}>{dict[value] || value}</span>;
}
export function OrderRow({ o }) {
  const { customers, open } = useApp(),
    c = customers[o.customer];
  return (
    <button className="lineRow orderRow" onClick={() => open("detail", o)}>
      <span className="avatar">
        <Package />
      </span>
      <span className="grow">
        <strong>{o.name || c?.name}</strong>
        <small>
          {short(o.id)} · {stamp(o.date)}
        </small>
      </span>
      <span className="orderInfo">
        {Object.keys(o.lines).join(", ")}
        <small>{sources[o.source]}</small>
      </span>
      <span className="orderStatus">
        <Badge value={o.stage} />
      </span>
      <span className="end">
        <strong>{rub(o.total)}</strong>
        <small>{payments[o.payment]}</small>
      </span>
      <ChevronRight className="chev" />
    </button>
  );
}
export function PersonRow({ c }) {
  const { open } = useApp();
  return (
    <button className="lineRow" onClick={() => open("profile", c)}>
      <span className="avatar">
        <UserRound />
      </span>
      <span className="grow">
        <strong>{c.name}</strong>
        <small>{c.phone || c.email || c.instagram || c.telegram}</small>
        <small>
          {segments[c.segment]}
          {c.sales > 0 &&
            " · " + rub(c.spent) + " · " + c.idle + " дн. с покупки"}
        </small>
        <small className={c.follow || c.activeLead ? "warn" : ""}>
          {c.action}
          {c.contactDay && " · " + dateLabel(c.contactDay)}
        </small>
      </span>
      <span className="end">
        {c.city}
        <small>{c.pets.map((x) => x.pet).join(" · ")}</small>
      </span>
      <ChevronRight className="chev" />
    </button>
  );
}
export function Empty({ children }) {
  return <p className="empty">{children}</p>;
}
export function Field({ label, children, ...props }) {
  return (
    <label>
      {label}
      {children || <input {...props} />}
    </label>
  );
}
export function Options({ values }) {
  return Object.entries(values).map(([key, label]) => (
    <option key={key} value={key}>
      {label}
    </option>
  ));
}
