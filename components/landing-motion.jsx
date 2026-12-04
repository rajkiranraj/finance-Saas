"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const select = (name, root = document) => root.querySelector(`[data-anim="${name}"]`);
const selectAll = (name, root = document) => root.querySelectorAll(`[data-anim="${name}"]`);

function enter(target, options = {}) {
  const { y = 22, ...rest } = options;
  return gsap.from(target, { y, opacity: 0, duration: 0.65, immediateRender: false, ...rest });
}

function animateHero() {
  gsap.timeline({ delay: 0.1, defaults: { ease: "power3.out" } })
    .from(select("hero-badge"), { opacity: 0, y: 10, duration: 0.45, ease: "power2.out" }, 0)
    .from(selectAll("hero-line"), { opacity: 0, yPercent: 110, duration: 0.78, stagger: 0.055, ease: "power4.out" }, 0.08)
    .from(select("hero-subtitle"), { opacity: 0, y: 16, duration: 0.6 }, 0.34)
    .from(select("hero-actions").children, { opacity: 0, y: 18, duration: 0.6, stagger: 0.08 }, 0.44)
    .from(select("showcase-links"), { opacity: 0, y: 16, duration: 0.55 }, 0.52)
    .from(select("showcase-entry"), { opacity: 0, y: 60, duration: 0.78 }, 0.56);
}

function animateNavigation() {
  const nav = select("nav");
  const canvas = document.querySelector("[data-light-canvas]");
  const finale = select("finale");
  const update = (scroller) => {
    const light = canvas.getBoundingClientRect().top <= 64 && finale.getBoundingClientRect().top > 64;
    nav.dataset.navTheme = light ? "light" : "dark";
    nav.dataset.navHidden = String(window.scrollY > window.innerHeight * 0.85 && scroller.direction === 1);
  };

  const observer = ScrollTrigger.create({ start: 0, end: "max", onUpdate: update, onRefresh: update });
  update(observer);
  nav.dataset.navHidden = "false";

  return () => {
    delete nav.dataset.navTheme;
    delete nav.dataset.navHidden;
  };
}

function animateFeatures() {
  const bento = select("bento");
  gsap.timeline({ scrollTrigger: { trigger: bento.parentElement, start: "top 85%", once: true } })
    .add(enter(select("section-intro"), { y: 12 }), 0)
    .add(enter(bento, { y: 28 }), 0.08)
    .add(enter(selectAll("bento-cell"), { y: 12, stagger: 0.06 }), 0.23);

  for (const card of selectAll("feature-card")) {
    enter(card, { y: 30, duration: 0.75, scrollTrigger: { trigger: card, start: "top 82%", once: true } });
    const visual = select("feature-visual", card);
    const get = (name) => select(name, visual);
    const all = (name) => selectAll(name, visual);
    const timeline = gsap.timeline({
      defaults: { ease: "power3.out" },
      scrollTrigger: { trigger: visual, start: "top 68%", once: true },
    });
    if (get("receipt-row")) {
      const counts = all("receipt-count");
      gsap.set(counts, { autoAlpha: 0 });
      all("receipt-row").forEach((row, index) => {
        const at = index * 0.16;
        timeline.add(enter(row, { y: 10, duration: 0.45 }), at)
          .set(counts[index], { autoAlpha: 1 }, at + 0.18);
        if (index) timeline.set(counts[index - 1], { autoAlpha: 0 }, at + 0.18);
        if (index === counts.length - 1) timeline.from(counts[index], { scale: 0.8, ease: "back.out(1.7)", duration: 0.3 }, at + 0.18);
      });
    } else if (get("review-row")) {
      gsap.set(all("review-old"), { autoAlpha: 1 });
      gsap.set([...all("review-new"), get("review-summary-new")], { autoAlpha: 0 });
      gsap.set(get("review-summary-old"), { autoAlpha: 1 });
      all("review-row").forEach((row, index) => {
        const at = 0.35 + index * 0.14;
        timeline.fromTo(select("review-strike", row), { scaleX: 0 }, { scaleX: 1, duration: 0.25 }, at)
          .to(select("review-old", row), { scale: 0.85, autoAlpha: 0, duration: 0.18 }, at)
          .fromTo(select("review-new", row), { scale: 0.75 }, { autoAlpha: 1, scale: 1, duration: 0.35, ease: "back.out(1.7)" }, at + 0.16);
      });
      timeline.to(get("review-summary-old"), { autoAlpha: 0, duration: 0.15 })
        .to(get("review-summary-new"), { autoAlpha: 1, duration: 0.2 }, "<");
    } else if (get("chart-bar")) {
      timeline.from(all("chart-bar"), { scaleY: 0, duration: 0.55, stagger: 0.055 })
        .from(get("chart-average"), { scaleX: 0, duration: 0.45 }, 0.3)
        .from(get("chart-tooltip"), { scale: 0.75, y: 8, opacity: 0, duration: 0.4, ease: "back.out(2)" }, 0.82);
    } else {
      timeline.from(get("phone"), { y: 38, opacity: 0, duration: 0.8 })
        .from(all("phone-row"), { y: 12, opacity: 0, duration: 0.45, stagger: 0.1 }, 0.3);
    }
  }
}

function animateWorkflow() {
  const comparison = select("comparison");
  const path = select("comparison-branch", comparison);
  const length = path.getTotalLength();
  gsap.timeline({ scrollTrigger: { trigger: comparison, start: "top 80%", once: true } })
    .add(enter([select("workflow-intro"), select("comparison-start")]), 0)
    .fromTo(path, { strokeDasharray: length, strokeDashoffset: length }, { strokeDashoffset: 0, duration: 0.6, ease: "power2.inOut" }, 0.3)
    .add(enter(selectAll("comparison-card"), { y: 28, stagger: 0.12 }), 0.64);

  const steps = select("workflow-steps");
  enter(steps.children, { y: 16, stagger: 0.08, scrollTrigger: { trigger: steps, start: "top 82%", once: true } });

  const workspace = select("workspace");
  enter(workspace.children, { y: 18, stagger: 0.08, scrollTrigger: { trigger: workspace, start: "top 75%", once: true } });
  gsap.timeline({ scrollTrigger: { trigger: workspace, start: "top 58%", once: true } })
    .from(selectAll("workspace-step"), { opacity: 0, y: 8, stagger: 0.3, duration: 0.4 }, 0.25)
    .from(selectAll("workspace-swatch"), { opacity: 0, scale: 0.75, stagger: 0.08, duration: 0.3, ease: "back.out(2)" }, 0.95);
}

function animateFinale() {
  const scene = select("finale");
  const dome = select("finale-dome");
  const top = select("finale-top");
  const bottom = select("finale-bottom");
  const curtain = select("finale-curtain");
  const backstop = select("finale-backstop");
  scene.dataset.pinnedFinale = "";
  gsap.set(dome, { xPercent: -50, yPercent: 72, scale: 0.85 });
  gsap.set(curtain, { yPercent: -105 });
  gsap.set(bottom, { opacity: 0.14, filter: "blur(18px)", scale: 0.96 });

  gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: { trigger: scene, start: "top top", end: "+=220%", pin: true, scrub: 0.8, anticipatePin: 1, invalidateOnRefresh: true },
  })
    .to(dome, { yPercent: -12, scale: 1.45, duration: 0.42 }, 0)
    .to(bottom, { opacity: 1, filter: "blur(0px)", scale: 1, duration: 0.34, ease: "power1.out" }, 0.04)
    .to(select("finale-flare"), { opacity: 1, duration: 0.18 }, 0.28)
    .to(top, { opacity: 0, filter: "blur(16px)", scale: 0.95, y: -14, duration: 0.24, ease: "power1.in" }, 0.5)
    .to(curtain, { yPercent: -15, duration: 0.34 }, 0.52)
    .to(bottom, { y: -28, duration: 0.28, ease: "power1.inOut" }, 0.54)
    .to(dome, { yPercent: 70, opacity: 0.3, duration: 0.24 }, 0.76)
    .to(backstop, { opacity: 1, duration: 0.2 }, 0.8);

  return () => delete scene.dataset.pinnedFinale;
}

export default function LandingMotion() {
  useGSAP(() => {
    const media = gsap.matchMedia();

    media.add("(prefers-reduced-motion: no-preference)", (context) => {
      animateHero();
      animateFeatures();
      animateWorkflow();
      const reveal = context.add(null, (batch) => enter(batch, { y: 16, stagger: 0.075 }));
      ScrollTrigger.batch("[data-faq-item], [data-anim='quote']", {
        start: "top 88%", once: true, onEnter: reveal,
      });
    });

    media.add("(min-width: 768px) and (prefers-reduced-motion: no-preference)", () => {
      const frame = select("showcase-frame");
      gsap.fromTo(frame, { rotateX: 16, scale: 0.92, y: 20, transformOrigin: "50% 100%" }, {
        rotateX: 0, scale: 1, y: 0, ease: "none",
        scrollTrigger: { trigger: "#demo", start: "top 92%", end: "top 22%", scrub: true },
      });
      const cleanFinale = animateFinale();
      const cleanNavigation = animateNavigation();
      return () => { cleanFinale(); cleanNavigation(); };
    });

    return () => media.revert();
  }, []);

  return null;
}
