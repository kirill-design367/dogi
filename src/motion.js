import { useLayoutEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

gsap.registerPlugin(ScrollTrigger);
export const calm = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;
export const lite = () =>
  navigator.connection?.saveData ||
  navigator.deviceMemory <= 2 ||
  navigator.hardwareConcurrency <= 2;
let scroll;
// Lock one scrolling element. A disappearing scrollbar resizes the Three viewport.
export function lockPage() {
  const root = document.documentElement;
  const gutter = window.innerWidth - root.clientWidth;
  if (gutter && !CSS.supports("scrollbar-gutter: stable"))
    root.style.paddingRight = gutter + "px";
  root.toggleAttribute("data-modal", true);
  scroll?.stop();
  return () => {
    root.removeAttribute("data-modal");
    root.style.removeProperty("padding-right");
    scroll?.start();
  };
}
export function goTo(id, instant = false) {
  requestAnimationFrame(() => {
    const section = document.getElementById(id);
    if (!section) return;
    const target =
      id === "inside" && matchMedia("(max-width: 719px)").matches
        ? section.querySelector(".inside-copy")
        : section;
    const top =
      id === "collection"
        ? 0
        : Math.max(
            0,
            window.scrollY +
              target.getBoundingClientRect().top -
              document.querySelector("header").offsetHeight -
              10,
          );
    if (scroll) scroll.scrollTo(top, { force: true, immediate: instant });
    else
      window.scrollTo({
        top,
        behavior: instant || calm() ? "instant" : "smooth",
      });
    if (id === "inside")
      section.querySelector("h2").focus({ preventScroll: true });
  });
}
export function useScroll() {
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      if (lite()) return;
      const lenis = new Lenis({
        lerp: 0.125,
        autoRaf: false,
        syncTouch: false,
      });
      scroll = lenis;
      const tick = (time) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      lenis.on("scroll", ScrollTrigger.update);
      if (document.documentElement.hasAttribute("data-modal")) lenis.stop();
      return () => {
        scroll = null;
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    });
    const anchor = (e) => {
      const link = e.target.closest("a[href^='#']");
      if (
        !link ||
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      )
        return;
      const id = link.hash.slice(1);
      if (!document.getElementById(id)) return;
      e.preventDefault();
      goTo(id);
    };
    document.addEventListener("click", anchor);
    return () => {
      mm.revert();
      document.removeEventListener("click", anchor);
    };
  }, []);
}

export function useChapterMotion(ref) {
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add(
      "(prefers-reduced-motion: no-preference)",
      () => {
        if (lite()) return;
        const root = ref.current;
        const onEnter = (el) => ({ trigger: el, start: "top 96%", once: true });
        root.querySelectorAll("[data-lines]").forEach((el) => {
          gsap.from(el.querySelectorAll(".line > span"), {
            yPercent: 102,
            duration: 0.85,
            ease: "power4.out",
            stagger: 0.08,
            scrollTrigger: onEnter(el),
          });
        });
        root.querySelectorAll("[data-image-reveal]").forEach((el) => {
          gsap.from(el, {
            clipPath: "inset(12% 0 18% 0)",
            duration: 1,
            ease: "power3.out",
            scrollTrigger: onEnter(el),
          });
        });
        const note = root.querySelector(".world-note");
        gsap.from(note, {
          y: 20,
          opacity: 0,
          duration: 0.85,
          ease: "power3.out",
          scrollTrigger: onEnter(note),
        });
        root.querySelectorAll("[data-drift]").forEach((el) => {
          const shift = Number(el.dataset.drift);
          gsap.fromTo(
            el,
            { yPercent: -shift },
            {
              yPercent: shift,
              ease: "none",
              scrollTrigger: {
                trigger: el.parentElement,
                start: "top bottom",
                end: "bottom top",
                scrub: 0.55,
              },
            },
          );
        });
      },
      ref,
    );
    return () => mm.revert();
  }, [ref]);
}
