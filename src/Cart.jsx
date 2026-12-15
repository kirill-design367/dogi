import React, { useEffect, useRef, useState } from "react";
import {
  Modal,
  AnimatedButton,
  Icon,
  Tube,
  api,
  money,
  readStorage,
  save,
} from "./ui";
import { trackStep } from "./journey";
const statuses = {
  pending: "Ожидает тестовой оплаты",
  test_paid: "Тестовая оплата подтверждена",
  test_declined: "Тестовая оплата отклонена",
  cancelled: "Заказ отменён",
  expired: "Время резерва истекло",
};
const fields = [
  ["name", "Ваше имя", "text", "given-name", 100],
  ["phone", "Телефон", "tel", "tel", 30],
  ["email", "Email", "email", "email", 180],
  ["pet", "Имя питомца (по желанию)", "text", "off", 80],
  ["city", "Город", "text", "address-level2", 100],
];
function uniqueId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const a = crypto.getRandomValues(new Uint8Array(16));
  a[6] = (a[6] & 15) | 64;
  a[8] = (a[8] & 63) | 128;
  const b = Array.from(a, (x) => x.toString(16).padStart(2, "0")).join("");
  return [
    b.slice(0, 8),
    b.slice(8, 12),
    b.slice(12, 16),
    b.slice(16, 20),
    b.slice(20),
  ].join("-");
}
export default function Cart({
  products,
  cart,
  update,
  clear,
  onClose,
  onBrowse,
  refresh,
}) {
  const [last, setLast] = useState(() =>
    readStorage("sessionStorage", "dogi.order", null),
  );
  const [step, setStep] = useState(() =>
    last && !Object.values(cart).some(Boolean) ? "order" : "bag",
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [customer, setCustomer] = useState({ pickup: "" }),
    [consent, setConsent] = useState(false);
  const lock = useRef(false),
    retry = useRef(null);
  const lines = products.filter((p) => cart[p.id] > 0),
    total = lines.reduce((n, p) => n + p.price * cart[p.id], 0);
  const remember = (o) => {
    save("sessionStorage", "dogi.order", o);
    setLast(o);
  };
  useEffect(() => {
    if (step !== "order" || !last || last.status !== "pending") return;
    const controller = new AbortController();
    const check = () =>
      api("status&id=" + encodeURIComponent(last.id), {
        headers: { Authorization: "Bearer " + last.token },
        signal: controller.signal,
      })
        .then((o) => {
          if (!controller.signal.aborted) remember({ ...o, token: last.token });
        })
        .catch(() => {});
    check();
    const timer = setInterval(check, 12000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [last?.id, last?.status, step]);
  async function perform(fn) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  function order(e) {
    e.preventDefault();
    perform(async () => {
      const data = {
        customer,
        items: Object.fromEntries(lines.map((p) => [p.id, cart[p.id]])),
        expectedTotal: total,
        consent,
        utm: readStorage("sessionStorage", "dogi.utm", {}),
      };
      const serial = JSON.stringify(data);
      let key;
      if (crypto.subtle) {
        const digest = await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(serial),
        );
        const hash = Array.from(new Uint8Array(digest)).join(".");
        const saved = readStorage("sessionStorage", "dogi.attempt", null);
        key = saved?.hash === hash ? saved.key : uniqueId();
        save("sessionStorage", "dogi.attempt", { key, hash });
      } else {
        if (retry.current?.serial !== serial)
          retry.current = { serial, key: uniqueId() };
        key = retry.current.key;
      }
      const o = await api("orders", {
        body: { ...data, visit: trackStep("checkout") },
        headers: { "Idempotency-Key": key },
      });
      remember(o);
      save("sessionStorage", "dogi.attempt", null);
      clear();
      setCustomer({ pickup: "" });
      setStep("order");
      refresh();
    });
  }
  function pay(result) {
    perform(async () => {
      const o = await api("simulate", {
        body: { id: last.id, result },
        headers: { Authorization: "Bearer " + last.token },
      });
      remember({ ...o, token: last.token });
      refresh();
    });
  }
  const move = (s) => {
    if (s === "checkout") trackStep("checkout");
    setStep(s);
    setError("");
  };
  return (
    <Modal
      title={
        { bag: "Корзина", checkout: "Оформление", order: "Ваш заказ" }[step]
      }
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="dialog-content">
        {step === "bag" && (
          <>
            {lines.length ? (
              <>
                {lines.map((p) => (
                  <div className="bag-line" key={p.id}>
                    <div className="bag-photo">
                      <Tube />
                    </div>
                    <div>
                      <h3>{p.id}</h3>
                      <small>
                        {p.grams} г · {p.treats.length} видов
                      </small>
                      <div className="quantity">
                        <button
                          aria-label={"Уменьшить " + p.id}
                          onClick={() => update(p.id, cart[p.id] - 1)}
                        >
                          −
                        </button>
                        <span>{cart[p.id]}</span>
                        <button
                          aria-label={"Увеличить " + p.id}
                          disabled={
                            cart[p.id] >= Math.min(p.available ?? 10, 10)
                          }
                          onClick={() => update(p.id, cart[p.id] + 1)}
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <b>{money(cart[p.id] * p.price)}</b>
                  </div>
                ))}
                <div className="total">
                  <span>Доставка</span>
                  <span>Бесплатно</span>
                </div>
                <div className="total big">
                  <strong>Итого</strong>
                  <strong>{money(total)}</strong>
                </div>
                <AnimatedButton
                  className="btn black full"
                  onClick={() => move("checkout")}
                >
                  Оформить заказ <Icon />
                </AnimatedButton>
              </>
            ) : (
              <>
                <h2>
                  Корзина пуста<span>.</span>
                </h2>
                <AnimatedButton className="btn black" onClick={onBrowse}>
                  Выбрать бокс <Icon />
                </AnimatedButton>
              </>
            )}{" "}
            {last && (
              <button
                className="underlink follow"
                onClick={() => move("order")}
              >
                Последний заказ <Icon name="diagonal" size={15} />
              </button>
            )}
          </>
        )}
        {step === "checkout" && (
          <>
            <button className="text-action" onClick={() => move("bag")}>
              <Icon name="back" /> В корзину
            </button>
            <h2>
              Данные заказа<span>.</span>
            </h2>
            <p className="notice">
              Тестовый заказ. Используйте вымышленные данные. Деньги не
              списываются, доставка не оформляется.
            </p>
            <form onSubmit={order}>
              <fieldset disabled={busy}>
                {fields.map(([key, label, type, auto, max]) => (
                  <label key={key}>
                    {label}
                    <input
                      name={key}
                      type={type}
                      autoComplete={auto}
                      maxLength={max}
                      required={key !== "pet"}
                      value={customer[key] || ""}
                      onChange={(e) =>
                        setCustomer({ ...customer, [key]: e.target.value })
                      }
                    />
                  </label>
                ))}
                <label>
                  Пункт выдачи
                  <select
                    required
                    name="pickup"
                    value={customer.pickup}
                    onChange={(e) =>
                      setCustomer({ ...customer, pickup: e.target.value })
                    }
                  >
                    <option value="">Выберите пункт</option>
                    <option value="sandbox-center">Тестовый ПВЗ · Центр</option>
                    <option value="sandbox-station">
                      Тестовый ПВЗ · Вокзал
                    </option>
                  </select>
                </label>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    required
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  Согласен на обработку данных для тестового заказа.
                </label>
                <div className="total big">
                  <strong>Итого</strong>
                  <strong>{money(total)}</strong>
                </div>
                <AnimatedButton className="btn black full">
                  {busy ? "Оформляем…" : "Подтвердить заказ"}
                  <Icon />
                </AnimatedButton>
              </fieldset>
            </form>
          </>
        )}
        {step === "order" && last && (
          <>
            <span className="eyebrow">
              ЗАКАЗ № {last.id.slice(-8).toUpperCase()}
            </span>
            <h2 aria-live="polite">
              {statuses[last.status]}
              <span>.</span>
            </h2>
            <div className="total">
              <strong>Сумма заказа</strong>
              <b>{money(last.total)}</b>
            </div>
            <p className="notice">
              Тестовый режим. Деньги не списываются, посылка не отправляется.
            </p>
            {last.status === "pending" && (
              <>
                <AnimatedButton
                  disabled={busy}
                  className="btn black full"
                  onClick={() => pay("test_paid")}
                >
                  Проверить успешную оплату <Icon />
                </AnimatedButton>
                <button
                  disabled={busy}
                  className="underlink follow"
                  onClick={() => pay("test_declined")}
                >
                  Проверить отказ
                </button>
              </>
            )}
            <details className="timeline">
              <summary>История статусов</summary>
              <ol>
                {last.events?.map((item) => (
                  <li key={item.status}>
                    {statuses[item.status]} <small>{item.created_at} UTC</small>
                  </li>
                ))}
              </ol>
            </details>
            <button className="underlink" onClick={onBrowse}>
              К коллекции <Icon name="diagonal" size={15} />
            </button>
          </>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
