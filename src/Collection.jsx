import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { Icon, Tube, money, number } from "./ui";
gsap.registerPlugin(Flip);
const Model = lazy(() => import("./Model"));
class ModelFallback extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
const lowMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const lightDevice = () =>
  lowMotion() || navigator.connection?.saveData || navigator.deviceMemory <= 2;
const captions = ["Лакомства", "С игрушкой", "С шоппером"];
export function Collection({ products, selected, select, add }) {
  const region = useRef(null),
    touch = useRef(null),
    saved = useRef(null),
    heading = useRef(null),
    first = useRef(true),
    leaving = useRef(null);
  const [mobile, setMobile] = useState(0),
    [model, setModel] = useState(false);
  const active = products.findIndex((p) => p.id === selected),
    p = products[active];
  function change(i) {
    const el = region.current.querySelector(
      p ? ".detail-tube" : ".piece-" + i + " .tube-img",
    );
    if (el && !lowMotion()) saved.current = Flip.getState(el);
    if (i >= 0) setMobile(i);
    const destination = i >= 0 ? products[i].id : null;
    if (
      !p &&
      i >= 0 &&
      !lightDevice() &&
      !matchMedia("(max-width:680px)").matches
    ) {
      leaving.current?.kill();
      const others = region.current.querySelectorAll(
        ".piece:not(.piece-" + i + ") .tube-motion",
      );
      leaving.current = gsap.to(others, {
        opacity: 0,
        y: 12,
        duration: 0.18,
        onComplete: () => select(destination),
      });
    } else select(destination);
  }
  React.useLayoutEffect(() => {
    const el = region.current.querySelector(
      p ? ".detail-tube" : ".piece-" + mobile + " .tube-img",
    );
    if (saved.current && el && !lowMotion())
      Flip.from(saved.current, {
        targets: el,
        duration: 0.65,
        ease: "power3.inOut",
        absolute: true,
        scale: true,
      });
    saved.current = null;
    setModel(false);
    if (!first.current && (p || ["#collection", ""].includes(location.hash))) {
      heading.current?.focus({ preventScroll: true });
      region.current.scrollIntoView({ block: "start", behavior: "instant" });
    }
    first.current = false;
    if (p && !lightDevice()) {
      const timer = setTimeout(() => setModel(true), lowMotion() ? 0 : 560);
      return () => clearTimeout(timer);
    }
  }, [selected]);
  function step(n) {
    const i = ((p ? active : mobile) + n + 3) % 3;
    if (p) change(i);
    else setMobile(i);
  }
  const swipe = {
    onTouchStart: (e) =>
      (touch.current = [e.touches[0].clientX, e.touches[0].clientY]),
    onTouchEnd: (e) => {
      if (!touch.current) return;
      const dx = e.changedTouches[0].clientX - touch.current[0],
        dy = e.changedTouches[0].clientY - touch.current[1];
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5)
        step(dx < 0 ? 1 : -1);
      touch.current = null;
    },
  };
  return (
    <section
      className={"collection wrap " + (p ? "is-detail" : "")}
      id="collection"
      ref={region}
    >
      {p ? (
        <>
          <div className="detail-head">
            <button className="text-action" onClick={() => change(-1)}>
              <Icon name="back" /> Вся коллекция
            </button>
            <div className="detail-tabs">
              {products.map((v, i) => (
                <button
                  key={v.id}
                  aria-pressed={active === i}
                  onClick={() => change(i)}
                >
                  {v.id}
                </button>
              ))}
            </div>
          </div>
          <div className={"detail-layout tone-" + active}>
            <div
              className={"detail-art " + (model ? "with-model" : "")}
              {...swipe}
            >
              <div className="art-code">{p.id} / Распаковка</div>
              <img
                key={p.id}
                src="/media/opened.webp"
                width="490"
                height="680"
                className="detail-tube"
                data-flip-id="selected-tube"
                alt="Открытый крафтовый тубус с индивидуальными упаковками"
              />
              {model ? (
                <ModelFallback key={p.id}>
                  <Suspense fallback={null}>
                    <Model />
                  </Suspense>
                </ModelFallback>
              ) : null}
              <div className="detail-art-foot">
                <button
                  aria-label="Предыдущий бокс"
                  className="circle"
                  onClick={() => step(-1)}
                >
                  <Icon name="back" />
                </button>
                <span>0{active + 1} / 03</span>
                <button
                  aria-label="Следующий бокс"
                  className="circle"
                  onClick={() => step(1)}
                >
                  <Icon />
                </button>
              </div>
            </div>
            <div className="detail-info">
              <span className="eyebrow">THE DOGI COLLECTION</span>
              <h1 tabIndex="-1" ref={heading}>
                {p.id}
              </h1>
              <p className="spec">
                {number(p.grams)} г <span> / </span>
                {p.treats.length} разновидностей
              </p>
              <h3>Внутри бокса</h3>
              <ul>
                {[...p.treats, ...p.extras].map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
              <p className="muted">
                Каждое лакомство в отдельной упаковке. Размер тубуса одинаков
                для всей коллекции.
              </p>
              <div className="buy-bar">
                <b>{money(p.price)}</b>
                <button
                  className="btn black"
                  disabled={p.available === 0}
                  onClick={() => add(p.id)}
                >
                  {p.available === 0 ? "Нет в наличии" : "В корзину"}{" "}
                  <Icon name="bag" />
                </button>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="intro">
            <div>
              <span className="eyebrow">
                <i /> THE DOGI COLLECTION
              </span>
              <h1 ref={heading} tabIndex="-1">
                Лакомства с<br />
                хорошим вкусом<span>.</span>
              </h1>
            </div>
            <div className="intro-aside">
              <p>
                Натуральные мясные лакомства
                <br className="desktop" /> для собак.
              </p>
              <a className="underlink" href="#compare">
                Сравнить боксы <Icon name="down" size={15} />
              </a>
            </div>
          </div>
          <div className="exhibit" {...swipe} style={{ "--active": mobile }}>
            {products.map((v, i) => (
              <article
                className={
                  "piece piece-" + i + (i === mobile ? " mobile-current" : "")
                }
                key={v.id}
              >
                <button
                  className="stage"
                  onClick={() => change(i)}
                  aria-label={"Посмотреть, что внутри " + v.id}
                >
                  <span className="stage-index">
                    0{i + 1}
                    <span> / 03</span>
                  </span>
                  <span className="stage-shadow" />
                  <span className="tube-motion">
                    <Tube
                      data-flip-id="selected-tube"
                      fetchPriority={i === 1 ? "high" : "auto"}
                    />
                  </span>
                  <span className="stage-tag">
                    <i />
                    {captions[i]}
                  </span>
                  <span className="inspect">
                    Посмотреть, что внутри <Icon name="diagonal" size={14} />
                  </span>
                </button>
                <button className="product-line" onClick={() => change(i)}>
                  <div>
                    <h2>{v.id}</h2>
                    <small>
                      {number(v.grams)} г <span>·</span> {v.treats.length} видов
                    </small>
                  </div>
                  <span className="price">{money(v.price)}</span>
                  <span className="circle">
                    <Icon name="diagonal" size={18} />
                  </span>
                </button>
              </article>
            ))}
          </div>
          <div className="mobile-picker">
            {products.map((v, i) => (
              <button
                key={v.id}
                aria-pressed={mobile === i}
                onClick={() => setMobile(i)}
              >
                {v.id}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
