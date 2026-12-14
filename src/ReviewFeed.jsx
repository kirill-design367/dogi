import React, { useState, useEffect, useRef } from "react";
import gsap from "gsap";
import { Modal, api } from "./ui";
import { albumCards } from "./albumCards";
import { lite, calm } from "./motion";

// Rays fan out from a protected central area. Opposite pairs enter at different times.
const lanes = [
  [-0.29, -0.25],
  [0.32, 0.23],
  [0.3, -0.27],
  [-0.34, 0.18],
  [-0.07, 0.32],
  [0.085, -0.34],
  [-0.38, -0.04],
  [0.39, 0.045],
];
const portraitLanes = [
  [-0.34, -0.32],
  [0.33, 0.33],
  [0.32, -0.34],
  [-0.33, 0.32],
  [-0.08, 0.4],
  [0.08, -0.4],
  [-0.4, -0.24],
  [0.4, 0.24],
];
function Flight({ items, open, reading }) {
  const stage = useRef(null);
  const [paused, setPaused] = useState(false),
    [hover, setHover] = useState(false),
    [focus, setFocus] = useState(false);
  const [staticView, setStatic] = useState(
    () => calm() || lite() || items.length < 5,
  );
  const stopped = paused || hover || focus || reading;
  const time = useRef(0);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setStatic(query.matches || lite() || items.length < 5);
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, [items.length]);
  useEffect(() => {
    if (staticView) return;
    const root = stage.current;
    const cards = Array.from(root.children),
      lanesUsed = Math.min(lanes.length, Math.ceil(cards.length / 2));
    let portrait = root.clientWidth < root.clientHeight;
    const shifts = cards.map((card, i) => {
      const ray = i % lanesUsed;
      const groupSize = Math.ceil((cards.length - ray) / lanesUsed);
      return {
        ray,
        period: 10 + ((ray * 3) % 5),
        offset: (ray * 0.277 + Math.floor(i / lanesUsed) / groupSize) % 1,
        card,
      };
    });
    function frame(_, delta = 0) {
      time.current += Math.min(delta, 50) / 1000;
      for (const { ray, period, offset, card } of shifts) {
        const [x, y] = (portrait ? portraitLanes : lanes)[ray];
        const t = (offset + time.current / period) % 1;
        const z = -1050 + t * 1720;
        // Keep the projected inner orbit outside the title at the far plane.
        const drift = 0.94 + (portrait ? 0.94 : 0.86) * (1 - t) ** 2;
        card.style.transform =
          "translate3d(calc(-50% + " +
          x * drift * 100 +
          "cqw), calc(-50% + " +
          y * drift * 100 +
          "cqh), " +
          z +
          "px)";
        card.style.opacity = Math.min(1, t * 9, (1 - t) * 12);
      }
    }
    frame();
    if (stopped) return;
    const observer = new IntersectionObserver(([entry]) => {
      gsap.ticker.remove(frame);
      if (entry.isIntersecting) gsap.ticker.add(frame);
    });
    const size = new ResizeObserver(([{ contentRect }]) => {
      portrait = contentRect.width < contentRect.height;
      frame();
    });
    size.observe(root);
    observer.observe(root);
    return () => {
      size.disconnect();
      observer.disconnect();
      gsap.ticker.remove(frame);
    };
  }, [items, staticView, stopped]);
  return (
    <section
      className={"voices" + (staticView ? " still" : "")}
      aria-label="Отзывы"
    >
      <div className="review-title">
        <h2>Ваши отзывы</h2>
      </div>
      {!staticView && (
        <button
          className="motion-toggle"
          aria-label={paused ? "Продолжить движение" : "Остановить движение"}
          onClick={() => setPaused(!paused)}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            aria-hidden="true"
            fill="currentColor"
          >
            <path
              d={paused ? "M6 3L17 10 6 17Z" : "M5 4h3v12H5zM12 4h3v12h-3z"}
            />
          </svg>
        </button>
      )}
      <div
        ref={stage}
        className="flight"
        onFocus={(e) => setFocus(e.target.matches(":focus-visible"))}
        onBlur={() => setFocus(false)}
        onPointerLeave={() => setHover(false)}
      >
        {items.map((item, i) => (
          <button
            key={item.id}
            className={
              "story-card shape-" + (i % 5) + (item.photo ? " photo" : "")
            }
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") setHover(true);
            }}
            onPointerLeave={() => setHover(false)}
            onClick={() => open(item)}
            aria-label={
              item.editorial
                ? "Мир DOGI · " + item.body
                : "Отзыв о боксе · " + item.pet_name
            }
          >
            {item.photo ? (
              <img loading="lazy" src={item.photo} alt="" />
            ) : (
              <>
                <span>{item.body}</span>
                {(item.caption || item.pet_name) && (
                  <strong>{item.caption || item.pet_name}</strong>
                )}
              </>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}
export default function ReviewFeed() {
  const [items, setItems] = useState(albumCards),
    [current, open] = useState(null);
  useEffect(() => {
    const control = new AbortController();
    api("reviews", { signal: control.signal })
      .then((rows) =>
        setItems(
          rows.length
            ? rows
                .slice(0, 16)
                .map((row) => {
                  const media =
                    row.media_path ===
                      "/api/index.php?r=reviewMedia&id=" + row.id ||
                    /^\/media\/reviews\/[\w.-]+$/.test(row.media_path)
                      ? row.media_path
                      : null;
                  return {
                    ...row,
                    photo: row.media_type !== "video" ? media : null,
                    video: row.media_type === "video" ? media : null,
                  };
                })
                .concat(albumCards.slice(0, Math.max(0, 8 - rows.length)))
            : albumCards,
        ),
      )
      .catch(() => {
        /* Keep the local album if the reviews service is offline. */
      });
    return () => control.abort();
  }, []);
  return (
    <>
      <Flight items={items} open={open} reading={!!current} />
      {current && (
        <Modal
          title={current.editorial ? "Мир DOGI" : "Отзыв"}
          onClose={() => open(null)}
          variant="story-modal"
        >
          <div className="dialog-content">
            {current.photo && (
              <img src={current.photo} alt={current.pet_name || current.body} />
            )}
            {current.video && (
              <video controls playsInline src={current.video} />
            )}
            <blockquote>{current.body}</blockquote>
            <p>{current.caption || current.pet_name}</p>
          </div>
        </Modal>
      )}
    </>
  );
}
