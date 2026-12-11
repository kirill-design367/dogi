import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Collection } from "./Collection";
import { useScroll, goTo } from "./motion";
import { Editorial } from "./Editorial";
import {
  Wordmark,
  AnimatedButton,
  Icon,
  Modal,
  api,
  readStorage,
  save,
} from "./ui";
import initial from "../database/catalog.json";
import "./style.css";
import "./chapters.css";
import Cart from "./Cart";
const links = [
  ["inside", "Что внутри"],
  ["about", "Мир DOGI"],
  ["reviews", "Отзывы"],
  ["delivery", "Доставка"],
  ["questions", "Вопросы"],
];
function activeProduct() {
  const h = location.hash.slice(1);
  return initial.some((p) => p.id === h) ? h : null;
}
function App() {
  useScroll();
  const [products, setProducts] = useState(initial),
    [selected, setSelected] = useState(() => activeProduct() || initial[0].id),
    [panel, setPanel] = useState("");
  const [cart, setCart] = useState(() => {
    const a = readStorage("localStorage", "dogi.cart", {});
    return Object.fromEntries(
      initial
        .filter((p) => Number.isInteger(a?.[p.id]) && a[p.id] > 0)
        .map((p) => [p.id, Math.min(10, a[p.id])]),
    );
  });
  const refresh = () =>
    api("products")
      .then((v) => {
        if (Array.isArray(v) && v.length === 3) setProducts(v);
      })
      .catch(() => {});
  useEffect(() => {
    refresh();
    const url = new URL(location.href),
      utm = {};
    for (const k of [
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_content",
      "utm_term",
    ]) {
      if (url.searchParams.get(k))
        utm[k] = url.searchParams.get(k).slice(0, 160);
    }
    if (Object.keys(utm).length) save("sessionStorage", "dogi.utm", utm);
    const handleHash = () => {
      if (!location.hash) return;
      const product = activeProduct(),
        section = location.hash.slice(1);
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
      if (product) choose(product);
      else if (
        ["collection", "compare", ...links.map(([id]) => id)].includes(section)
      )
        goTo(section, true);
    };
    handleHash();
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, []);
  useEffect(() => save("localStorage", "dogi.cart", cart), [cart]);
  function choose(id) {
    if (id) setSelected(id);
    goTo(id ? "inside" : "collection");
  }
  function update(id, n) {
    setCart((old) => {
      const next = { ...old };
      if (n <= 0) delete next[id];
      else next[id] = Math.min(n, 10);
      return next;
    });
  }
  function add(id, quantity = 1) {
    const avail = products.find((p) => p.id === id)?.available ?? 10;
    if (!avail) return;
    update(id, Math.min((cart[id] || 0) + quantity, avail));
    setPanel("bag");
  }
  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  return (
    <>
      <a className="skip" href="#collection">
        К коллекции
      </a>
      <header className="header">
        <div className="header-inner wrap">
          <a
            href="#collection"
            className="brand"
            aria-label="DOGI — к коллекции"
            onClick={(e) => {
              e.preventDefault();
              choose(null);
            }}
          >
            <Wordmark />
          </a>
          <nav aria-label="Основная навигация">
            {links.map(([id, t]) => (
              <a key={id} href={"#" + id}>
                {t}
              </a>
            ))}
          </nav>
          <div className="header-actions">
            <AnimatedButton
              className="cart-button"
              onClick={() => setPanel("bag")}
            >
              <Icon name="bag" size={18} />
              <span>Корзина</span>
              <b>{count}</b>
            </AnimatedButton>
            <button
              className="menu-button"
              aria-label="Открыть меню"
              onClick={() => setPanel("menu")}
            >
              <Icon name="menu" />
            </button>
          </div>
        </div>
      </header>
      <main>
        <Collection products={products} select={choose} />
        <Editorial
          box={selected}
          setBox={setSelected}
          products={products}
          choose={choose}
          add={add}
        />
      </main>
      {panel === "menu" && (
        <Modal title="Меню" onClose={() => setPanel("")}>
          <div className="menu-links">
            {links.map(([id, t]) => (
              <a
                href={"#" + id}
                key={id}
                onClick={(e) => {
                  e.preventDefault();
                  setPanel("");
                  goTo(id);
                }}
              >
                {t}
                <Icon name="diagonal" />
              </a>
            ))}
          </div>
        </Modal>
      )}
      {panel === "bag" && (
        <Cart
          products={products}
          cart={cart}
          update={update}
          clear={() => setCart({})}
          onClose={() => setPanel("")}
          onBrowse={() => {
            setPanel("");
            choose(null);
          }}
          refresh={refresh}
        />
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
