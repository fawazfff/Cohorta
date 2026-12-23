"use client";
import { useEffect, useState } from "react";

export function SiteEffects() {
  const [toast, setToast] = useState("");

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("motion-visible");
          observer.unobserve(entry.target);
        }
      }
    }, { threshold: 0.1, rootMargin: "0px 0px -36px 0px" });

    const selector = ".section-heading,.simple-steps article,.flynet-proof,.truth-strip,.home-cta,.panel,.step-row,.drop-ready,.stat-card,.commitment-row,.detail-main-card,.detail-side-card,.activity-row,.welcome-row,.content-section-head";
    const prepare = (root: ParentNode = document) => {
      root.querySelectorAll(selector).forEach((element, index) => {
        if (element.classList.contains("motion-ready")) return;
        element.classList.add("motion-ready");
        if (index % 4 === 1) element.classList.add("motion-from-left");
        if (index % 4 === 2) element.classList.add("motion-from-right");
        if (index % 4 === 3) element.classList.add("motion-scale");
        observer.observe(element);
      });
    };

    prepare();
    requestAnimationFrame(() => document.body.classList.add("motion-booted"));

    const pointerDown = (event: PointerEvent) => {
      if (reducedMotion.matches || !(event.target instanceof Element)) return;
      const target = event.target.closest("button,a,summary,[role='button']");
      if (!target) return;
      const ripple = document.createElement("span");
      ripple.className = "tap-ripple";
      ripple.style.left = `${event.clientX}px`;
      ripple.style.top = `${event.clientY}px`;
      document.body.appendChild(ripple);
      window.setTimeout(() => ripple.remove(), 520);
    };

    const pointerMove = (event: PointerEvent) => {
      const stage = document.querySelector<HTMLElement>(".hero-stage");
      if (!stage || reducedMotion.matches) return;
      const rect = stage.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return;
      stage.style.setProperty("--mx", ((event.clientX - rect.left) / rect.width - 0.5).toFixed(3));
      stage.style.setProperty("--my", ((event.clientY - rect.top) / rect.height - 0.5).toFixed(3));
    };

    const internalNav = (event: MouseEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !(event.target instanceof Element) || reducedMotion.matches) return;
      const anchor = event.target.closest("a");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      const url = new URL(anchor.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
      event.preventDefault();
      document.body.classList.add("page-leaving");
      window.setTimeout(() => { location.href = url.href; }, 260);
    };

    const mutation = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of Array.from(record.addedNodes)) {
          if (node instanceof Element) prepare(node);
        }
      }
    });
    mutation.observe(document.body, { childList: true, subtree: true });

    const onToast = (event: Event) => {
      const message = (event as CustomEvent<string>).detail;
      if (typeof message !== "string" || !message) return;
      setToast(message);
      window.setTimeout(() => setToast(""), 2400);
    };

    document.addEventListener("pointerdown", pointerDown);
    document.addEventListener("pointermove", pointerMove, { passive: true });
    document.addEventListener("click", internalNav);
    window.addEventListener("cohorta:toast", onToast);
    return () => {
      document.removeEventListener("pointerdown", pointerDown);
      document.removeEventListener("pointermove", pointerMove);
      document.removeEventListener("click", internalNav);
      window.removeEventListener("cohorta:toast", onToast);
      mutation.disconnect();
      observer.disconnect();
    };
  }, []);

  return <><div className="page-curtain" aria-hidden="true"><span>Cohorta</span></div>{toast ? <div className="delight-toast" role="status">{toast}</div> : null}</>;
}
