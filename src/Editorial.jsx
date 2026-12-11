import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Icon, Photo, Tube, Wordmark, money, number, Modal } from "./ui";
import { Switcher } from "./Collection";
import { useChapterMotion } from "./motion";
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
  const p = products.find((v) => v.id === box);
  return (
    <div ref={page} className="chapters">
      <section id="inside" className="inside">
        <div className="inside-image" data-image-reveal>
          <Photo
            name="treats"
            alt="Лёгкое, мясные колечки и полоски вяленого мяса крупным планом"
            data-drift="6"
          />
        </div>
        <div className="inside-copy">
          <Lines>{["Внутри —", "мясные лакомства."]}</Lines>
          <Switcher
            products={products}
            value={box}
            onChange={setBox}
            label="Состав бокса"
          />
          <ol className="ingredient-roll" key={box}>
            {p.treats.map((t, i) => (
              <li key={t} style={{ "--i": i }}>
                <span>{String(i + 1).padStart(2, "0")}</span>
                {t}
              </li>
            ))}
          </ol>
          <button className="underlink" onClick={() => choose(box)}>
            Распаковать {box} <Icon name="diagonal" size={16} />
          </button>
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
        <div className="weighing" key={box}>
          <div className="weight">
            <strong>{number(p.grams)}</strong>
            <span>г</span>
          </div>
          <div className="box-print">
            <img
              src="/media/opened.webp"
              width="300"
              height="420"
              loading="lazy"
              alt="Открытый тубус с порционными пакетами"
            />
          </div>
          <div className="weight-info">
            <h3>{p.treats.length} видов лакомств</h3>
            <p>
              {p.extras.length
                ? p.extras.join(" и ")
                : "Лакомства в индивидуальных пакетах"}
            </p>
            <button
              className="btn black"
              disabled={p.available === 0}
              onClick={() => add(p.id)}
            >
              {p.available === 0 ? "Нет в наличии" : "В корзину"}{" "}
              <span>{money(p.price)}</span>
            </button>
          </div>
        </div>
        <p className="physical-size">
          У всех трёх боксов одинаковый тубус. Отличается наполнение.
        </p>
      </section>
      <section id="about" className="world">
        <div className="world-title">
          <Lines>{["Для тех,", "кого любят."]}</Lines>
        </div>
        <figure className="moment" data-drift="4">
          <div data-image-reveal>
            <Photo
              name="editorial"
              alt="Собака тянется за лакомством из руки"
            />
          </div>
          <figcaption>Мир DOGI · Визуализация</figcaption>
        </figure>
        <figure className="unwrapped" data-drift="-5">
          <div data-image-reveal>
            <Photo name="unpack" alt="Открытый dogi.03, игрушка и шоппер" />
          </div>
          <figcaption>Распаковка dogi.03 · Визуализация</figcaption>
        </figure>
        <p className="world-note">
          Развернуть пакет. Позвать по имени. Поделиться кусочком. У каждого
          свой ритуал.
        </p>
      </section>
      <div ref={reviews} className="reviews-slot">
        {near && (
          <Suspense fallback={<p>Загружаем отзывы…</p>}>
            <Reviews />
          </Suspense>
        )}
      </div>
      <section id="delivery" className="delivery">
        <Icon name="truck" size={38} />
        <Lines>{["Доставка по России", "за наш счёт."]}</Lines>
        <div className="faq-cloud">
          {questions.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Icon name="plus" size={16} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <footer className="finale">
        <div className="signature">
          <Wordmark />
          <div className="final-tube">
            <Tube large loading="lazy" />
          </div>
        </div>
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
