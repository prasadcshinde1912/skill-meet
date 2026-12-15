"use client";

import * as React from "react";

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

type WordGroup = {
  group: HTMLElement;
  words: HTMLElement[];
};

type Scene = {
  scene: HTMLElement;
  steps: HTMLElement[];
};

/**
 * A single, lightweight motion controller for the marketing page.
 *
 * - IntersectionObserver adds `.is-revealed` to `[data-reveal]` elements.
 * - A rAF-throttled scroll pass moves `[data-parallax]` decorations, lights up
 *   `[data-scroll-words]` headings word by word, applies subtle 3D depth to
 *   `[data-scroll-depth]` cards and drives `[data-scene]` pinned storytelling
 *   sections through CSS custom properties.
 *
 * It never intercepts wheel/touch input, never changes document height on the
 * fly and leaves native scrolling (including keyboard paging) completely
 * intact. If JavaScript fails or reduced motion is requested, every piece of
 * content stays visible and readable.
 */
export function ScrollExperience() {
  React.useEffect(() => {
    const root = document.documentElement;
    // The safety timeout in the root layout removes `js` after five seconds if
    // this controller never mounts. Re-adding it here keeps motion working on
    // slow connections and client-side navigations.
    root.classList.add("js");
    root.dataset.motionReady = "true";

    const revealElements = Array.from(
      document.querySelectorAll<HTMLElement>("[data-reveal]"),
    );
    const parallaxElements = Array.from(
      document.querySelectorAll<HTMLElement>("[data-parallax]"),
    );
    const depthElements = Array.from(
      document.querySelectorAll<HTMLElement>("[data-scroll-depth]"),
    );
    const wordGroups: WordGroup[] = Array.from(
      document.querySelectorAll<HTMLElement>("[data-scroll-words]"),
    ).map((group) => ({
      group,
      words: Array.from(
        group.querySelectorAll<HTMLElement>(".scroll-word"),
      ),
    }));
    const scenes: Scene[] = Array.from(
      document.querySelectorAll<HTMLElement>("[data-scene]"),
    ).map((scene) => ({
      scene,
      steps: Array.from(
        scene.querySelectorAll<HTMLElement>("[data-scene-step]"),
      ),
    }));

    const revealAll = () => {
      revealElements.forEach((element) =>
        element.classList.add("is-revealed"),
      );
      wordGroups.forEach(({ words }) => {
        words.forEach((word) => {
          word.style.setProperty("--wt", "1");
        });
      });
      depthElements.forEach((element) => {
        element.style.setProperty("--card-pos", "0");
      });
      scenes.forEach(({ scene, steps }) => {
        scene.style.setProperty("--scene-progress", "1");
        steps.forEach((step) => {
          step.style.setProperty("--step-progress", "1");
          step.dataset.active = "true";
        });
      });
    };

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motionQuery.matches;
    let cancelled = false;

    if (reduced) revealAll();

    let observer: IntersectionObserver | null = null;
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("is-revealed");
            observer?.unobserve(entry.target);
          });
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.06 },
      );

      revealElements.forEach((element) => observer?.observe(element));
    } else {
      revealAll();
    }

    let frame = 0;

    const update = () => {
      frame = 0;
      if (reduced) return;

      const viewportHeight = window.innerHeight || 1;

      parallaxElements.forEach((element) => {
        const amount = Number(element.dataset.parallax ?? "0");
        if (!Number.isFinite(amount) || amount === 0) return;

        const rect = element.getBoundingClientRect();
        if (rect.bottom < -240 || rect.top > viewportHeight + 240) return;

        const travel = clamp(
          (viewportHeight - rect.top) / (viewportHeight + rect.height),
          0,
          1,
        );
        const offset = (travel - 0.5) * amount;
        element.style.setProperty("--parallax-y", `${offset.toFixed(2)}px`);
      });

      // Scroll-linked word lighting: words illuminate sequentially as the
      // heading crosses the upper-middle band of the viewport.
      wordGroups.forEach(({ group, words }) => {
        if (words.length === 0) return;

        const rect = group.getBoundingClientRect();
        if (rect.bottom < -160 || rect.top > viewportHeight + 160) return;

        const start = viewportHeight * 0.9;
        const end = viewportHeight * 0.34;
        const progress = clamp(
          (start - rect.top) / Math.max(1, start - end),
          0,
          1,
        );
        const lit = progress * (words.length + 1.8);

        words.forEach((word, index) => {
          const local = clamp(lit - index, 0, 1);
          word.style.setProperty("--wt", local.toFixed(3));
        });
      });

      // Subtle 3D depth on cards as they travel through the viewport.
      depthElements.forEach((element) => {
        const rect = element.getBoundingClientRect();
        if (rect.bottom < -180 || rect.top > viewportHeight + 180) return;

        const center = rect.top + rect.height / 2;
        const position = clamp(
          (viewportHeight / 2 - center) / (viewportHeight * 0.55),
          -1,
          1,
        );
        element.style.setProperty("--card-pos", position.toFixed(3));
      });

      // Pinned storytelling scenes: section progress runs from 0 to 1 while
      // the sticky stage is pinned, and each step unfolds in sequence.
      scenes.forEach(({ scene, steps }) => {
        const rect = scene.getBoundingClientRect();
        const total = Math.max(1, rect.height - viewportHeight);
        const progress = clamp(-rect.top / total, 0, 1);
        scene.style.setProperty("--scene-progress", progress.toFixed(4));

        const count = steps.length;
        if (count === 0) return;

        const span = count > 1 ? 0.36 : 1;
        steps.forEach((step, index) => {
          const start =
            count > 1 ? (index / (count - 1)) * (1 - span) : 0;
          const local = clamp((progress - start) / span, 0, 1);
          step.style.setProperty("--step-progress", local.toFixed(4));
          step.dataset.active = local > 0.6 ? "true" : "false";
        });
      });
    };

    const requestUpdate = () => {
      if (frame || cancelled) return;
      frame = window.requestAnimationFrame(update);
    };

    const onMotionPreferenceChange = (event: MediaQueryListEvent) => {
      reduced = event.matches;
      if (reduced) {
        revealAll();
      } else {
        requestUpdate();
      }
    };

    update();
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);
    window.addEventListener("orientationchange", requestUpdate);
    motionQuery.addEventListener("change", onMotionPreferenceChange);

    // Fonts can change line wrapping/heights after first paint.
    document.fonts?.ready
      .then(() => {
        if (!cancelled) requestUpdate();
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      observer?.disconnect();
      window.removeEventListener("scroll", requestUpdate);
      window.removeEventListener("resize", requestUpdate);
      window.removeEventListener("orientationchange", requestUpdate);
      motionQuery.removeEventListener("change", onMotionPreferenceChange);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return null;
}
