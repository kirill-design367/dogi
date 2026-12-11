import { useLayoutEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Flip } from "gsap/Flip";

gsap.registerPlugin(ScrollTrigger, Flip);
export const calm = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;
export function moveIndicator(indicator, button) {
  if (!indicator || !button) return;
  const state = Flip.getState(indicator);
  button.append(indicator);
  if (!calm())
    Flip.from(state, { duration: 0.36, ease: "power3.out", absolute: true });
}

export function useChapterMotion(ref) {
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add(
      "(prefers-reduced-motion: no-preference)",
      () => {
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
        const finale = root.querySelector(".final-tube");
        if (finale)
          gsap.fromTo(
            finale,
            { rotation: -28, xPercent: -36 },
            {
              rotation: 11,
              xPercent: 0,
              ease: "none",
              scrollTrigger: {
                trigger: finale.parentElement,
                start: "top bottom",
                end: "center center",
                scrub: 0.65,
              },
            },
          );
      },
      ref,
    );
    return () => mm.revert();
  }, [ref]);
}
