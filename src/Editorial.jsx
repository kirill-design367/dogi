import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { Icon, Photo, api, money, number, Modal } from "./ui";
const questions = [
  [
    "Сколько стоит доставка?",
    "Доставка всех трёх боксов по России бесплатна. В тестовой версии можно выбрать условный пункт выдачи при оформлении.",
  ],
  [
    "Чем отличаются боксы?",
    "Весом и количеством разновидностей лакомств. В dogi.02 дополнительно входит игрушка, в dogi.03 — игрушка и фирменный шоппер. Фактический размер крафтового тубуса одинаков.",
  ],
  [
    "Как упакованы лакомства?",
    "Каждая разновидность упакована отдельно. Все упаковки собраны в цилиндрическом крафтовом тубусе DOGI.",
  ],
  [
    "Как оформить заказ?",
    "Выберите бокс, добавьте его в корзину и укажите контакты и пункт выдачи. Регистрация не требуется. Сейчас оплата работает в тестовом режиме без списания денег.",
  ],
];
export function Editorial({ products, choose }) {
  const [box, setBox] = useState(0),
    [reviews, setReviews] = useState(null),
    [retry, setRetry] = useState(0),
    [legal, setLegal] = useState("");
  const section = useRef(null);
  useEffect(() => {
    const abort = new AbortController();
    api("reviews", { signal: abort.signal })
      .then(setReviews)
      .catch((e) => {
        if (e.name !== "AbortError") setReviews(false);
      });
    return () => abort.abort();
  }, [retry]);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let ctx,
      alive = true;
    import("gsap/ScrollTrigger").then(({ ScrollTrigger }) => {
      if (!alive) return;
      gsap.registerPlugin(ScrollTrigger);
      ctx = gsap.context(
        () =>
          section.current.querySelectorAll(".reveal").forEach((el) => {
            gsap.from(el, {
              y: 22,
              duration: 0.65,
              ease: "power2.out",
              scrollTrigger: { trigger: el, start: "top 94%", once: true },
            });
          }),
        section,
      );
    });
    return () => {
      alive = false;
      ctx?.revert();
    };
  }, []);
  const p = products[box];
  return (
    <div ref={section}>
      <section id="inside" className="inside section wrap reveal">
        <div className="section-title">
          <span className="eyebrow">
            <i /> НАПОЛНЕНИЕ
          </span>
          <h2>
            Что внутри<span>.</span>
          </h2>
        </div>
        <div className="split">
          <figure>
            <Photo
              name="treats"
              alt="Концепт мясных лакомств на светлом фоне"
            />
            <figcaption>Лакомства DOGI · Концептуальная съёмка</figcaption>
          </figure>
          <div className="ingredients">
            <div className="tabs">
              {products.map((v, i) => (
                <button
                  key={v.id}
                  aria-pressed={i === box}
                  onClick={() => setBox(i)}
                >
                  {v.id}
                </button>
              ))}
            </div>
            <h3>{p.treats.length} разновидностей</h3>
            <ol>
              {p.treats.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ol>
            <button className="underlink" onClick={() => choose(p.id)}>
              Открыть бокс <Icon name="diagonal" size={15} />
            </button>
          </div>
        </div>
      </section>
      <section id="compare" className="comparison section wrap reveal">
        <div className="section-title">
          <span className="eyebrow">
            <i /> КОЛЛЕКЦИЯ
          </span>
          <h2>
            Сравнить боксы<span>.</span>
          </h2>
        </div>
        <table>
          <thead>
            <tr>
              <th scope="col">Наполнение</th>
              {products.map((p) => (
                <th scope="col" key={p.id}>
                  <button onClick={() => choose(p.id)}>
                    {p.id}
                    <Icon name="diagonal" size={14} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              ["Вес лакомств", (p) => number(p.grams) + " г"],
              ["Разновидности", (p) => p.treats.length],
              ["Игрушка", (p) => (p.extras.length ? "Есть" : "—")],
              ["Шоппер DOGI", (p) => (p.extras.length === 2 ? "Есть" : "—")],
              ["Цена", (p) => money(p.price)],
            ].map(([title, get]) => (
              <tr key={title}>
                <th scope="row">{title}</th>
                {products.map((p) => (
                  <td key={p.id}>{get(p)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted">
          Размер тубуса одинаков у всех боксов. Изображения упаковки —
          концептуальные визуализации.
        </p>
      </section>
      <section id="about" className="story">
        <div className="wrap story-grid reveal">
          <div>
            <span className="eyebrow">
              <i /> О БРЕНДЕ
            </span>
            <h2>
              Время
              <br />
              для двоих<span>.</span>
            </h2>
            <p>
              DOGI собирает натуральные мясные лакомства для собак небольших и
              средних пород. Для тех самых минут, когда вы рядом.
            </p>
          </div>
          <figure>
            <Photo name="editorial" alt="Такса тянется за лакомством из руки" />
            <figcaption>Визуальная концепция DOGI</figcaption>
          </figure>
        </div>
      </section>
      <section className="section wrap unboxing reveal">
        <div className="split">
          <figure>
            <Photo
              name="unpack"
              alt="Концепт открытого бокса с индивидуальными упаковками, игрушкой и шоппером"
            />
            <figcaption>Распаковка dogi.03 · Визуализация</figcaption>
          </figure>
          <div>
            <span className="eyebrow">
              <i /> РАСПАКОВКА
            </span>
            <h2>
              Под крышкой<span>.</span>
            </h2>
            <p>
              Откройте крафтовый тубус, достаньте одну из индивидуальных
              упаковок и выберите лакомство для вашего ритуала.
            </p>
            <button className="underlink" onClick={() => choose("dogi.03")}>
              Распаковать dogi.03 <Icon name="diagonal" size={16} />
            </button>
          </div>
        </div>
      </section>
      <section className="wrap reviews section reveal">
        <span className="eyebrow">
          <i /> ОТЗЫВЫ
        </span>
        <h2>
          От вас<span>.</span>
        </h2>
        {reviews === false ? (
          <p>
            Не удалось загрузить отзывы.{" "}
            <button className="underlink" onClick={() => setRetry(retry + 1)}>
              Повторить
            </button>
          </p>
        ) : reviews === null ? (
          <p>Загружаем отзывы…</p>
        ) : reviews.length ? (
          <div className="review-feed">
            {reviews.map((r) => (
              <figure key={r.id}>
                {/^\/media\/reviews\/[\w.-]+$/.test(r.media_path) &&
                  (r.media_type === "video" ? (
                    <video controls preload="none" src={r.media_path} />
                  ) : (
                    <img loading="lazy" src={r.media_path} alt={r.pet_name} />
                  ))}
                <blockquote>{r.body}</blockquote>
                <figcaption>{r.pet_name}</figcaption>
              </figure>
            ))}
          </div>
        ) : (
          <div className="review-placeholder">
            <span>“</span>
            <p>Здесь появятся истории покупателей DOGI.</p>
            <small>Место для реальных отзывов, фото и видео</small>
          </div>
        )}
      </section>
      <section id="delivery" className="section wrap faq reveal">
        <div>
          <span className="eyebrow">
            <i /> ДОСТАВКА И ЗАКАЗ
          </span>
          <h2>
            Есть вопрос<span>?</span>
          </h2>
        </div>
        <div>
          {questions.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Icon name="plus" />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <footer>
        <div className="wrap">
          <div className="footer-top">
            <h2>
              Выберите свой бокс<span>.</span>
            </h2>
            <button className="btn light" onClick={() => choose(null)}>
              К коллекции <Icon name="diagonal" />
            </button>
          </div>
          <div className="footer-links">
            <b>DOGI</b>
            <a
              href="https://www.instagram.com/dogi.box/"
              target="_blank"
              rel="noreferrer"
            >
              @dogi.box <Icon name="diagonal" size={13} />
            </a>
            <button onClick={() => setLegal("Конфиденциальность")}>
              Конфиденциальность
            </button>
            <button onClick={() => setLegal("Условия оплаты и доставки")}>
              Оплата и доставка
            </button>
            <button onClick={() => setLegal("Оферта")}>Оферта</button>
          </div>
        </div>
      </footer>
      {legal && (
        <Modal title={legal} onClose={() => setLegal("")}>
          <div className="dialog-content">
            <p>
              {legal === "Конфиденциальность"
                ? "В тестовом магазине используйте вымышленные контактные данные. Контакты, имя питомца и пункт выдачи хранятся в зашифрованном виде для обработки тестового заказа."
                : legal === "Оферта"
                  ? "Магазин работает в тестовом режиме. Публикация оферты с реквизитами продавца предусмотрена перед началом продаж."
                  : "Доставка по России бесплатная. В тестовом режиме деньги не списываются, посылки не отправляются."}
            </p>
            <p>
              Связь с DOGI —{" "}
              <a href="https://www.instagram.com/dogi.box/">@dogi.box</a>.
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
}
