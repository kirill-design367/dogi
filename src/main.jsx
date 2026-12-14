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
// Session attribution only. No personal or browser identifiers are sent to visit counters.
function recordVisit() {
  const params = new URLSearchParams(location.search);
  const utm = {};
  for (const key of [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
    "utm_term",
  ]) {
    const clean = params
      .get(key)
      ?.replace(/[\x00-\x1f\x7f]/g, "")
      .trim()
      .slice(0, 160);
    if (clean) utm[key] = clean;
  }
  let ref = "";
  try {
    if (document.referrer) ref = new URL(document.referrer).hostname;
  } catch {}
  const external = ref && ref !== location.hostname;
  if (!utm.utm_source && external) {
    utm.utm_source = /(^|\.)instagram\.com$/.test(ref)
      ? "instagram"
      : /(^|\.)vk\.(com|ru)$/.test(ref)
        ? "vk"
        : /(^|\.)t\.me$/.test(ref)
          ? "telegram"
          : /(^|\.)(yandex|google)\.(ru|com)$/.test(ref)
            ? "search"
            : "unknown";
  }
  const last = readStorage("sessionStorage", "dogi.visit", null);
  const fresh = !last || Date.now() - last.time > 1800000;
  if (!utm.utm_source && !fresh) return;
  if (!utm.utm_source) utm.utm_source = ref ? "unknown" : "direct";
  save("sessionStorage", "dogi.utm", utm);
  const key = JSON.stringify(utm);
  if (!fresh && last.key === key) return;
  save("sessionStorage", "dogi.visit", { time: Date.now(), key });
  api("visit", {
    body: { utm_source: utm.utm_source, utm_medium: utm.utm_medium },
  }).catch(() => {});
}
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
    recordVisit();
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
