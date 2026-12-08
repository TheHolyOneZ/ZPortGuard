import { gsap } from "gsap";

export const ease = {
  settle: "power3.out",
  snap: "expo.out",
};

export const dur = {
  quick: 0.09,
  base: 0.16,
  move: 0.24,
  slow: 0.42,
};

export function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function to(target: gsap.TweenTarget, vars: gsap.TweenVars) {
  if (reducedMotion()) return gsap.set(target, { ...vars, duration: 0, delay: 0 });
  return gsap.to(target, vars);
}

export { gsap };
