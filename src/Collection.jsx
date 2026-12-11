import gsap from "gsap";
import React, {
  Component,
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Icon, AnimatedButton, Wordmark, Tube, money, number } from "./ui";
import { calm, lite } from "./motion";
const Studio = lazy(() => import("./Model"));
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
// One shared pointer for all three products. Only selection changes enter React.
function useProductPointer(stage, cursor, setHover) {
  useLayoutEffect(() => {
    const root = stage.current,
      node = cursor.current;
    const mm = gsap.matchMedia();
    mm.add(
      "(hover:hover) and (pointer:fine) and (min-width:720px) and (prefers-reduced-motion:no-preference)",
      () => {
        const x = gsap.quickTo(node, "x", {
          duration: 0.2,
          ease: "power3.out",
        });
        const y = gsap.quickTo(node, "y", {
          duration: 0.2,
          ease: "power3.out",
        });
        let active = null,
          halfW,
          halfH;
        const size = () => {
          halfW = node.offsetWidth / 2 + 10;
          halfH = node.offsetHeight / 2 + 10;
        };
        size();
        const observer = new ResizeObserver(size);
        observer.observe(node);
        function hide() {
          if (!active) return;
          active = null;
          setHover(null);
          root.classList.remove("tracking");
        }
        function track(e) {
          const hit = e.target.closest(".target");
          if (!hit || e.pointerType !== "mouse") return hide();
          const left = gsap.utils.clamp(
            halfW,
            document.documentElement.clientWidth - halfW,
            e.clientX,
          );
          const top = gsap.utils.clamp(halfH, innerHeight - halfH, e.clientY);
          if (!active) {
            x.tween.pause();
            y.tween.pause();
            gsap.set(node, { x: left, y: top });
            root.classList.add("tracking");
          } else {
            x(left);
            y(top);
          }
          if (active !== hit) {
            active = hit;
            setHover(hit.dataset.product);
          }
        }
        root.addEventListener("pointermove", track);
        root.addEventListener("pointerover", track);
        root.addEventListener("pointerleave", hide);
        root.addEventListener("click", hide);
        window.addEventListener("blur", hide);
        return () => {
          root.removeEventListener("pointermove", track);
          root.removeEventListener("pointerover", track);
          root.removeEventListener("pointerleave", hide);
          root.removeEventListener("click", hide);
          window.removeEventListener("blur", hide);
          observer.disconnect();
          hide();
        };
      },
    );
    return () => mm.revert();
  }, [stage, cursor, setHover]);
}
export function Collection({ products, select }) {
  const [hover, setHover] = useState(null);
  const [graphics, setGraphics] = useState(false),
    [ready, setReady] = useState(false);
  const cursor = useRef(null),
    stage = useRef(null);
  useProductPointer(stage, cursor, setHover);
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
  return (
    <section id="collection" className="collection">
      <div className="scene-meta">
        <span className="collection-label">THE DOGI COLLECTION</span>
      </div>
      <div className="studio" ref={stage}>
        {!ready && (
          <div className="poster-logo" aria-hidden="true">
            <Wordmark />
          </div>
        )}
        <div
          className={"posters " + (ready ? "rendered" : "")}
          aria-hidden="true"
        >
          {products.map((p, i) => (
            <div className={"poster poster-" + i} key={p.id}>
              <Tube large alt="" />
            </div>
          ))}
        </div>
        {graphics && (
          <StudioBoundary
            onFail={() => {
              setReady(false);
              setGraphics(false);
            }}
          >
            <Suspense fallback={null}>
              <Studio hover={hover} products={products} onReady={setReady} />
            </Suspense>
          </StudioBoundary>
        )}
        <div className="targets">
          {products.map((p, i) => (
            <button
              key={p.id}
              className={"target target-" + i}
              data-product={p.id}
              aria-label={
                p.id +
                ", " +
                money(p.price) +
                ", " +
                number(p.grams) +
                " г, " +
                p.treats.length +
                " видов. Посмотреть, что внутри"
              }
              onClick={() => select(p.id)}
            >
              <span className="tube-hit" aria-hidden="true" />
              <span className="product-label">
                <b>
                  {p.id}
                  <Icon name="diagonal" size={12} />
                </b>
                <span>{money(p.price)}</span>
                <small>
                  {number(p.grams)} г · {p.treats.length} видов
                </small>
                <span className="touch-view">Что внутри</span>
              </span>
            </button>
          ))}
        </div>
        <div className="product-pointer" ref={cursor} aria-hidden="true">
          <span>Посмотреть, что внутри</span>
        </div>
      </div>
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
          <AnimatedButton as="a" className="btn black" href="#compare">
            Выбрать свой бокс <Icon name="arrow" size={17} />
          </AnimatedButton>
        </div>
      </div>
    </section>
  );
}
