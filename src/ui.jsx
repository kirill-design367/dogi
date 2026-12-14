import { createPortal } from "react-dom";
import { lockPage } from "./motion";
import React, { useLayoutEffect, useRef } from "react";
export const number = (n) => new Intl.NumberFormat("ru-RU").format(n);
export const money = (n) => number(n) + " ₽";
export function Icon({ name = "arrow", size = 19, ...props }) {
  const paths = {
    arrow: "M4 12h15m-6-6 6 6-6 6",
    diagonal: "M5 19 19 5M6 5h13v13",
    down: "M5 5l14 14m-1-12 1 12-12-1",
    bag: "M4.5 7.5h15l1 13h-17zM8 8V6a4 4 0 0 1 8 0v2",
    box: "m3 7 9-4 9 4-9 4zM3 7v10l9 4 9-4V7m-9 4v10m-5-16 9 4",
    truck:
      "M2 5h12v11H2zm12 4h4l4 4v3h-8M8 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm12 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0z",
    menu: "M3 8h18M3 16h18",
    close: "m5 5 14 14m0-14L5 19",
    minus: "M5 12h14",
    plus: "M5 12h14m-7-7v14",
    back: "M20 12H4m7-7-7 7 7 7",
    check: "m4 12 5 5L20 6",
    compare: "M3 5h18M3 12h13M3 19h8",
  };
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function AnimatedButton({
  as: Element = "button",
  children,
  className = "",
  ...props
}) {
  return (
    <Element {...props} className={"animated-button " + className}>
      <span className="roll-mask">
        <span className="roll-label">{children}</span>
        <span className="roll-label" aria-hidden="true">
          {children}
        </span>
      </span>
    </Element>
  );
}
export function Wordmark() {
  return (
    <img
      className="wordmark"
      src="/media/dogi.svg"
      width="596"
      height="310"
      alt="DOGI"
    />
  );
}
export function Photo({ name, alt, ...props }) {
  return (
    <img
      src={"/media/" + name + "-640.webp"}
      srcSet={
        "/media/" + name + "-640.webp 640w, /media/" + name + "-1280.webp 1280w"
      }
      sizes="(max-width: 680px) 100vw, 58vw"
      width="1536"
      height="1024"
      alt={alt}
      loading="lazy"
      {...props}
    />
  );
}
export function Tube({ className = "", large = false, ...props }) {
  return (
    <img
      className={"tube-img " + className}
      src="/media/tube-220.webp"
      srcSet="/media/tube-220.webp 220w, /media/tube-420.webp 420w, /media/tube-600.webp 600w"
      sizes={large ? "220px" : "(max-width: 640px) 110px, 150px"}
      width="600"
      height="1295"
      alt="Крафтовый тубус DOGI"
      draggable="false"
      {...props}
    />
  );
}
export function Modal({ title, children, onClose, variant = "drawer" }) {
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const dialog = ref.current,
      original = document.activeElement,
      unlock = lockPage();
    dialog.showModal();

    return () => {
      dialog.close();
      unlock();
      original?.focus?.({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      data-lenis-prevent=""
      className={"modal " + variant}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close.current();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const b = e.target.getBoundingClientRect();
          if (
            e.clientX < b.left ||
            e.clientX > b.right ||
            e.clientY < b.top ||
            e.clientY > b.bottom
          )
            close.current();
        }
      }}
    >
      <div className="dialog-head">
        <strong>{title}</strong>
        <button aria-label="Закрыть" className="circle" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>,
    document.body,
  );
}
export async function api(route, { body, headers = {}, signal } = {}) {
  const r = await fetch("/api/index.php?r=" + route, {
    method: body ? "POST" : "GET",
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  let data;
  try {
    data = await r.json();
  } catch {
    throw Error("Сервис временно недоступен. Попробуйте ещё раз.");
  }
  if (!r.ok) throw Error(data.error || "Не удалось выполнить запрос.");
  return data;
}
let sessionUtm;
export function readStorage(storage, key, initial) {
  if (storage === "sessionStorage" && key === "dogi.utm" && sessionUtm)
    return sessionUtm;
  try {
    return JSON.parse(window[storage].getItem(key)) ?? initial;
  } catch {
    return initial;
  }
}
export function save(storage, key, value) {
  if (storage === "sessionStorage" && key === "dogi.utm") sessionUtm = value;
  try {
    window[storage].setItem(key, JSON.stringify(value));
  } catch {}
}
