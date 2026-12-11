import React, {
  Component,
  lazy,
  Suspense,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { Icon, Wordmark, Tube, money, number } from "./ui";
import { calm, lite } from "./motion";
const Studio = lazy(() => import("./Model"));
const nextState = {
  INTRO: "COLLECTION",
  SELECTING: "PRODUCT FOCUS",
  "PRODUCT FOCUS": "UNBOXING",
  UNBOXING: "CONTENT",
  "BACK TO COLLECTION": "COLLECTION",
};
function transition(state, action) {
  switch (action.type) {
    case "select":
      return { phase: "SELECTING", id: action.id };
    case "back":
      return { phase: "BACK TO COLLECTION", id: null };
    case "advance":
      return state.phase === action.from && nextState[state.phase]
        ? { ...state, phase: nextState[state.phase] }
        : state;
    case "hover":
      return state.id
        ? state
        : { phase: action.id ? "HOVER" : "COLLECTION", id: null };
    default:
      return state;
  }
}
export class StudioBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
export function Switcher({ products, value, onChange, label }) {
  const active = products.findIndex((p) => p.id === value);
  return (
    <div className="switcher" aria-label={label} role="group">
      <i
        aria-hidden="true"
        style={{ transform: "translateX(" + active * 100 + "%)" }}
      />
      {products.map((p) => (
        <button
          key={p.id}
          aria-pressed={p.id === value}
          onClick={() => onChange(p.id)}
        >
          <span>{p.id}</span>
        </button>
      ))}
    </div>
  );
}
export function Collection({ products, selected, select, add }) {
  const p = products.find((item) => item.id === selected);
  const [state, dispatch] = useReducer(transition, {
    phase: selected ? "SELECTING" : "INTRO",
    id: selected,
  });
  const [hover, setHover] = useState(null),
    [qty, setQty] = useState(1);
  const [graphics, setGraphics] = useState(false),
    [ready, setReady] = useState(false);
  const section = useRef(null),
    pointer = useRef(null);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setReady(false);
      setGraphics(!query.matches && !lite() && !!window.WebGL2RenderingContext);
    };
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (selected) dispatch({ type: "select", id: selected });
    else if (state.id) dispatch({ type: "back" });
    setQty(1);
    setHover(null);
  }, [selected]);
  useEffect(() => {
    if (
      !nextState[state.phase] ||
      (state.phase === "INTRO" && graphics && !ready)
    )
      return;
    const ms = {
      INTRO: 1150,
      SELECTING: 390,
      "PRODUCT FOCUS": 90,
      UNBOXING: 620,
      "BACK TO COLLECTION": 400,
    };
    const timer = setTimeout(
      () => dispatch({ type: "advance", from: state.phase }),
      calm() ? 0 : ms[state.phase],
    );
    return () => clearTimeout(timer);
  }, [state.phase, state.id, graphics, ready]);
  function point(id) {
    setHover(id);
    dispatch({ type: "hover", id });
  }
  const limit = Math.min(p?.available ?? 10, 10);
  function swipe(e) {
    if (!p || !pointer.current) return;
    const [x, y] = pointer.current;
    pointer.current = null;
    const dx = e.clientX - x;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(e.clientY - y) * 1.5)
      select(products[(products.indexOf(p) + (dx < 0 ? 1 : 2)) % 3].id);
  }
  return (
    <section
      id="collection"
      className={"collection " + (p ? "focused" : "")}
      ref={section}
      data-phase={state.phase}
    >
      <div className="scene-meta">
        {p ? (
          <button className="back" onClick={() => select(null)}>
            <Icon name="back" size={16} /> Вся коллекция
          </button>
        ) : (
          <span className="collection-label">THE DOGI COLLECTION</span>
        )}
      </div>
      <div
        className="studio"
        onPointerDown={(e) => {
          pointer.current = [e.clientX, e.clientY];
        }}
        onPointerUp={swipe}
      >
        {p ? (
          <div className="backtype" aria-hidden="true" key={p.id}>
            {p.id}
          </div>
        ) : (
          !ready && (
            <div className="poster-logo" aria-hidden="true">
              <Wordmark />
            </div>
          )
        )}
        <div
          className={"posters " + (ready ? "rendered" : "")}
          aria-hidden="true"
        >
          {p ? (
            <img className="opened-poster" src="/media/opened.webp" alt="" />
          ) : (
            products.map((v, i) => (
              <div className={"poster poster-" + i} key={v.id}>
                <Tube large alt="" />
              </div>
            ))
          )}
        </div>
        {graphics && (
          <StudioBoundary
            onFail={() => {
              setReady(false);
              setGraphics(false);
            }}
          >
            <Suspense fallback={null}>
              <Studio
                phase={state.phase}
                selected={selected}
                hover={hover}
                products={products}
                onReady={setReady}
              />
            </Suspense>
          </StudioBoundary>
        )}
        {!p && (
          <div className="targets" onPointerLeave={() => point(null)}>
            {products.map((v, i) => (
              <button
                key={v.id}
                className={"target target-" + i}
                aria-label={
                  v.id +
                  ", " +
                  money(v.price) +
                  ", " +
                  number(v.grams) +
                  " г, " +
                  v.treats.length +
                  " видов. Посмотреть, что внутри"
                }
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") point(v.id);
                }}
                onFocus={() => point(v.id)}
                onBlur={() => point(null)}
                onClick={() => select(v.id)}
              >
                <span className="product-label">
                  <b>
                    {v.id} <Icon name="diagonal" size={12} />
                  </b>
                  <span>{money(v.price)}</span>
                  <small>
                    {number(v.grams)} г · {v.treats.length} видов
                  </small>
                </span>
                <span className="hint">Посмотреть, что внутри</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {p ? (
        <div className="focus-panel">
          <Switcher
            products={products}
            value={p.id}
            onChange={select}
            label="Выбрать бокс"
          />
          <h1>{p.id}</h1>
          <p className="focus-spec">
            {number(p.grams)} г · {p.treats.length} видов
          </p>
          <p>
            {p.extras.length
              ? p.extras.join(" и ")
              : "Мясные лакомства в крафтовом тубусе"}
            .
          </p>
          <details key={p.id}>
            <summary>
              Что внутри <Icon name="plus" size={16} />
            </summary>
            <ul>
              {p.treats.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <small>Размер тубуса одинаков у всех трёх боксов.</small>
          </details>
          <div className="focus-buy">
            <div className="qty">
              <button
                aria-label="Уменьшить количество"
                disabled={qty <= 1}
                onClick={() => setQty(qty - 1)}
              >
                −
              </button>
              {qty}
              <button
                aria-label="Увеличить количество"
                disabled={qty >= limit}
                onClick={() => setQty(qty + 1)}
              >
                +
              </button>
            </div>
            <button
              className="btn black"
              disabled={!limit}
              onClick={() => add(p.id, qty)}
            >
              {limit ? "В корзину" : "Нет в наличии"}{" "}
              <span>{money(p.price * qty)}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="hero-caption">
          <h1>
            <span className="line">
              <span>Лакомства</span>
            </span>
            <span className="line">
              <span>с хорошим вкусом.</span>
            </span>
          </h1>
          <div className="hero-note">
            <p>
              Натуральные мясные лакомства для собак.
              <br />
              Три бокса с разным наполнением.
            </p>
            <a className="btn black" href="#compare">
              Выбрать свой бокс <Icon name="arrow" size={17} />
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
