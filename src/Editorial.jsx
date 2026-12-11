import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Icon, Wordmark, money, number, Modal } from "./ui";
import { StudioBoundary, Switcher } from "./Collection";
import { lite, useChapterMotion } from "./motion";
const Studio = lazy(() => import("./Model"));
const Reviews = lazy(() => import("./ReviewFeed"));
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
function Lines({ children }) {
  return (
    <h2 data-lines>
      {children.map((t) => (
        <span className="line" key={t}>
          <span>{t}</span>
        </span>
      ))}
    </h2>
  );
}
function Buy({ product, add }) {
  return (
    <button
      className="btn black direct-buy"
      disabled={product.available === 0}
      onClick={() => add(product.id)}
    >
      {product.available === 0 ? "Нет в наличии" : "В корзину"} —{" "}
      <span key={product.id}>{money(product.price)}</span>
    </button>
  );
}
function Album() {
  const scenes = [
    ["moment-0", "Спаниель с поводком ждёт у двери", 4],
    ["moment-1", "Руки открывают крафтовый пакет", -6],
    ["moment-2", "Такса следит за лакомством", 3],
    ["moment-3", "Счастливая мордочка спаниеля", -4],
    ["editorial-1280", "Собака берёт угощение с руки", 3],
    ["moment-5", "Открытка и мягкая игрушка в подарке", -7],
  ];
  return (
    <section id="about" className="world">
      <Lines>{["Для тех,", "кого любят."]}</Lines>
      {scenes.map(([image, alt, shift], i) => (
        <figure key={image} className={"frame frame-" + i} data-drift={shift}>
          <div data-image-reveal>
            <img loading="lazy" src={"/media/" + image + ".webp"} alt={alt} />
          </div>
        </figure>
      ))}
      <p className="world-note">
        Иногда для счастья достаточно маленького кусочка.
      </p>
      <small>Мир DOGI · Концептуальные изображения</small>
    </section>
  );
}
function Faq({ title, answer }) {
  const [open, toggle] = useState(false);
  const uid = React.useId();
  return (
    <div className="question">
      <button
        aria-expanded={open}
        aria-controls={uid}
        onClick={() => toggle(!open)}
      >
        {title}
        <i aria-hidden="true" />
      </button>
      <div id={uid} aria-hidden={!open}>
        <div>
          <p>{answer}</p>
        </div>
      </div>
    </div>
  );
}
function Signature() {
  const [visible, setVisible] = useState(false),
    [ready, setReady] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (lite() || !window.WebGL2RenderingContext) return;
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const observer = new IntersectionObserver(
      ([e]) => {
        setVisible(e.isIntersecting);
        if (!e.isIntersecting) setReady(false);
      },
      { rootMargin: "250px" },
    );
    function sync() {
      observer.disconnect();
      setReady(false);
      setVisible(false);
      if (!query.matches) observer.observe(ref.current);
    }
    sync();
    query.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      query.removeEventListener("change", sync);
    };
  }, []);
  return (
    <div className="signature" ref={ref}>
      <div className={visible && ready ? "rendered" : ""}>
        <Wordmark />
      </div>
      {visible && (
        <StudioBoundary onFail={() => setReady(false)}>
          <Suspense fallback={null}>
            <Studio footer onReady={setReady} />
          </Suspense>
        </StudioBoundary>
      )}
    </div>
  );
}
export function Editorial({ products, choose, add }) {
  const [box, setBox] = useState(products[0].id),
    [legal, setLegal] = useState(""),
    [near, setNear] = useState(false);
  const page = useRef(null),
    reviews = useRef(null);
  useChapterMotion(page);
  useEffect(() => {
    const ob = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setNear(true);
          ob.disconnect();
        }
      },
      { rootMargin: "500px" },
    );
    ob.observe(reviews.current);
    return () => ob.disconnect();
  }, []);
  const index = products.findIndex((v) => v.id === box),
    p = products[index];
  const rows = products.reduce(
    (a, b) => (a.length > b.treats.length ? a : b.treats),
    [],
  );
  return (
    <div ref={page} className="chapters">
      <section id="inside" className="inside">
        <div className="inside-image" data-image-reveal>
          {["treats-1280", "moment-1", "moment-5"].map((image, i) => (
            <img
              key={image}
              className={i === index ? "current" : ""}
              src={"/media/" + image + ".webp"}
              loading="lazy"
              alt={
                [
                  "Ассорти мясных лакомств",
                  "Порционная упаковка",
                  "Игрушка и открытка",
                ][i]
              }
              aria-hidden={i !== index}
            />
          ))}
        </div>
        <div className="inside-copy">
          <Lines>{["Что внутри боксов"]}</Lines>
          <Switcher
            products={products}
            value={box}
            onChange={setBox}
            label="Состав бокса"
          />
          <ol className="ingredient-roll">
            {rows.map((_, i) => {
              const item = p.treats[i],
                weight = p.weightGrams?.[i];
              return (
                <li key={i} aria-hidden={!item} style={{ "--i": i }}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  <span>{item || rows[i]}</span>
                  <span>{weight != null ? number(weight) + " г" : ""}</span>
                </li>
              );
            })}
          </ol>
          <div className="inside-buy">
            <Buy product={p} add={add} />
            <span>
              {number(p.grams)} г · {p.treats.length} видов
            </span>
          </div>
        </div>
      </section>
      <section id="compare" className="compare">
        <Lines>{["Выберите свой."]}</Lines>
        <Switcher
          products={products}
          value={box}
          onChange={setBox}
          label="Сравнить боксы"
        />
        <div className="weighing" data-index={index}>
          <div className="weight" aria-label={number(p.grams) + " г"}>
            <div
              style={{ transform: "translateY(-" + index * 100 + "%)" }}
              aria-hidden="true"
            >
              {products.map((item) => (
                <strong key={item.id}>
                  {number(item.grams)}
                  <span> г</span>
                </strong>
              ))}
            </div>
          </div>
          <div className="box-print" aria-hidden="true">
            <div className="tote">
              <img loading="lazy" src="/media/gift-1.webp" alt="" />
              <Wordmark />
            </div>
            <img
              className="open"
              src="/media/opened.webp"
              loading="lazy"
              alt=""
            />
            <img
              className="toy"
              loading="lazy"
              src="/media/gift-0.webp"
              alt=""
            />
          </div>
          <div className="weight-info">
            <h3 key={box}>{p.treats.length} видов лакомств</h3>
            <p>
              {p.extras.length
                ? p.extras.join(" и ")
                : "Лакомства в индивидуальных пакетах"}
            </p>
            <Buy product={p} add={add} />
          </div>
        </div>
        <p className="physical-size">
          Размер тубуса одинаковый у всех боксов. Меняется наполнение.
        </p>
      </section>
      <Album />
      <div id="reviews" ref={reviews} className="reviews-slot">
        {near && (
          <Suspense fallback={null}>
            <Reviews />
          </Suspense>
        )}
      </div>
      <section id="delivery" className="delivery">
        <Icon name="truck" size={38} />
        <Lines>{["Доставка по России", "за наш счёт."]}</Lines>
        <div id="questions" className="faq-cloud">
          {questions.map(([title, answer]) => (
            <Faq key={title} title={title} answer={answer} />
          ))}
        </div>
      </section>
      <footer className="finale">
        <Signature />
        <div className="final-invite">
          <h2>Для тех, у кого хороший вкус.</h2>
          <button className="btn black" onClick={() => choose(null)}>
            Выбрать свой DOGI <Icon name="diagonal" size={17} />
          </button>
        </div>
        <nav className="legal-links" aria-label="Контакты и документы">
          <a
            href="https://www.instagram.com/dogi.box/"
            target="_blank"
            rel="noreferrer"
          >
            Instagram · @dogi.box ↗
          </a>
          <a href="#delivery">Доставка</a>
          <button onClick={() => setLegal("Условия оплаты и доставки")}>
            Оплата
          </button>
          <button onClick={() => setLegal("Оферта")}>Оферта</button>
          <button onClick={() => setLegal("Конфиденциальность")}>
            Конфиденциальность
          </button>
          <button onClick={() => setLegal("Контакты")}>Контакты</button>
        </nav>
      </footer>
      {legal && (
        <Modal title={legal} onClose={() => setLegal("")}>
          <div className="dialog-content">
            <p>
              {legal === "Контакты"
                ? "Напишите нам в Instagram по вопросам коллекции и доставки."
                : legal === "Конфиденциальность"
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
