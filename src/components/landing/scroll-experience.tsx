"use client";

import { useLayoutEffect } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

export function ScrollExperience() {
  useLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const enter = {
        duration: 0.72,
        stagger: 0.085,
        ease: "power3.out",
        clearProps: "transform,opacity",
      };
      gsap.from("h1 .scroll-word", { ...enter, yPercent: 110 });
      gsap.from("[data-entrance]", { ...enter, y: 14, opacity: 0 });
      gsap.from(".lobby", { ...enter, y: 20, opacity: 0.6 });
      gsap.to("[data-parallax]", {
        yPercent: 9,
        ease: "none",
        scrollTrigger: {
          trigger: ".hero",
          start: "top top",
          end: "bottom top",
          scrub: 0.4,
        },
      });
      document
        .querySelectorAll("h2:has(.scroll-word), [data-stagger]")
        .forEach((section) => {
          const words = section.querySelectorAll(".scroll-word");
          gsap.from(words.length ? words : section.children, {
            ...enter,
            ...(words.length ? { yPercent: 110 } : { y: 22, opacity: 0 }),
            scrollTrigger: { trigger: section, start: "top 90%", once: true },
          });
        });
      gsap.from("#local-preview", {
        y: 32,
        opacity: 0.35,
        ease: "power1.out",
        scrollTrigger: {
          trigger: "#local-preview",
          start: "top bottom",
          end: "top 65%",
          scrub: 0.3,
        },
      });
      // Form errors and switching to hosting can change the story's offset.
      const observer = new ResizeObserver(() => ScrollTrigger.refresh());
      const lobby = document.querySelector(".lobby");
      if (lobby) observer.observe(lobby);
      return () => observer.disconnect();
    });
    return () => mm.revert();
  }, []);
  return null;
}
