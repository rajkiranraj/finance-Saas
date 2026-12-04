"use client";

import { usePathname } from "next/navigation";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export default function SmoothScrollProvider() {
  const pathname = usePathname();

  useGSAP(() => {
    if (!pathname) return;
    const footer = document.querySelector(".footer-monument");
    const main = document.getElementById("main-content");
    let frame;
    const refresh = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => ScrollTrigger.refresh());
    };
    const observer = new ResizeObserver(refresh);
    if (main) observer.observe(main);
    if (footer) observer.observe(footer);
    refresh();
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [pathname]);

  useGSAP(() => {
    const media = gsap.matchMedia();
    let mounted = true;
    const refresh = () => { if (mounted) ScrollTrigger.refresh(); };
    document.fonts.ready.then(refresh);
    window.addEventListener("load", refresh);
    if (document.readyState === "complete") refresh();

    const footer = document.querySelector(".footer-monument");
    if (footer) {
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: footer, start: "top 105%", end: "max", scrub: 0.8 },
        })
          .fromTo(footer.querySelector('[data-anim="footer-glow"]'),
            { opacity: 0.18, scale: 0.91, yPercent: 16 },
            { opacity: 1, scale: 1.08, yPercent: 0, duration: 0.87 }, 0)
          .fromTo(footer.querySelector('[data-anim="footer-mark"]'),
            { yPercent: 21, opacity: 0.17, scale: 0.96, filter: "blur(16px)" },
            { yPercent: 0, opacity: 1, scale: 1, filter: "blur(0px)", ease: "power1.out", duration: 0.74 }, 0.07);
      });
    }

    media.add("(min-width: 768px) and (pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
      const lenis = new Lenis({
        duration: 1.15,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        orientation: "vertical",
        gestureOrientation: "vertical",
        smoothWheel: true,
        wheelMultiplier: 0.95,
        autoRaf: false,
      });
      const unsubscribe = lenis.on("scroll", ScrollTrigger.update);
      const tick = (time) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      const followAnchor = (event) => {
        if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest("a[href]");
        if (!link || link.target || link.hasAttribute("download") || link.matches(".site-skip")) return;
        const url = new URL(link.href);
        if (!url.hash || url.origin !== location.origin || url.pathname !== location.pathname || url.search !== location.search) return;
        let id;
        try { id = decodeURIComponent(url.hash.slice(1)); } catch { return; }
        const target = document.getElementById(id);
        if (!target) return;
        event.preventDefault();
        if (location.hash !== url.hash) history.pushState(null, "", url.hash);
        lenis.scrollTo(target, {
          offset: -80 + (parseFloat(getComputedStyle(target).scrollMarginTop) || 0),
          duration: 1.2,
          onComplete: () => {
            if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
            target.focus({ preventScroll: true });
          },
        });
      };
      document.addEventListener("click", followAnchor, true);

      return () => {
        document.removeEventListener("click", followAnchor, true);
        gsap.ticker.remove(tick);
        gsap.ticker.lagSmoothing(500, 33);
        unsubscribe();
        lenis.destroy();
      };
    });

    return () => {
      mounted = false;
      window.removeEventListener("load", refresh);
      media.revert();
    };
  }, []);

  return null;
}
