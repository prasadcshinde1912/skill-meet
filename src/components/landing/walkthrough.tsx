"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Camera, MessageSquare, MonitorUp, Square } from "lucide-react";
import type { ReceivedChatMessage } from "@livekit/components-react";
import { ChatPanel } from "@/components/meeting/chat-panel";
import { useCameraPreview } from "@/components/meeting/use-camera-preview";
import { ScrollWords } from "./scroll-words";

const steps = [
  [
    Camera,
    "Check your camera",
    "Find your framing before you join. Your preview stays on this device.",
  ],
  [
    MonitorUp,
    "Share your screen",
    "Pick a tab, window or display to preview what others would see.",
  ],
  [
    MessageSquare,
    "Chat alongside video",
    "Try a message here. In a call, the whole room can read it.",
  ],
] as const;

export function Walkthrough() {
  const root = useRef<HTMLElement>(null);
  const manual = useRef(false);
  const [step, setStep] = useState(0);
  const [messages, setMessages] = useState<ReceivedChatMessage[]>([]);
  const [visible, setVisible] = useState(true);

  useLayoutEffect(() => {
    const element = root.current!;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) manual.current = false;
      setVisible(entry.isIntersecting);
    });
    const preview = element.querySelector("#local-preview")!;
    observer.observe(preview);
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add(
      "(min-width: 1024px) and (min-height: 720px) and (prefers-reduced-motion: no-preference)",
      () => {
        const scene = element.querySelector<HTMLElement>(".story-inner")!;
        element.dataset.motion = "true";
        gsap.fromTo(
          element.querySelector(".story-progress"),
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: "none",
            scrollTrigger: {
              trigger: element,
              start: "top 84px",
              end: () => "+=" + (element.offsetHeight - scene.offsetHeight),
              scrub: true,
              onUpdate: ({ progress }) => {
                if (!manual.current)
                  setStep(Math.round(progress * (steps.length - 1)));
              },
            },
          },
        );
        return () => {
          delete element.dataset.motion;
        };
      },
    );
    return () => {
      observer.disconnect();
      mm.revert();
    };
  }, []);

  return (
    <section
      id="how-it-works"
      ref={root}
      className="story bg-ink-950 text-cream-50"
    >
      <div className="story-inner spread grid items-center gap-10 py-16 lg:grid-cols-[.9fr_1.1fr] lg:gap-20">
        <div id="features">
          <p className="eyebrow text-brass-400">How it works</p>
          <h2 className="headline mt-5 mb-9 text-[clamp(2.75rem,5vw,4.7rem)]">
            <ScrollWords text="Try the room." />
          </h2>
          <div className="border-b border-white/15" data-stagger>
            {steps.map(([Icon, label, description], i) => (
              <button
                type="button"
                key={label}
                onClick={() => {
                  manual.current = true;
                  setStep(i);
                }}
                aria-pressed={i === step}
                aria-controls="local-preview"
                className="flex w-full items-start gap-4 border-t border-white/15 py-4 text-left text-cream-400 hover:text-white aria-pressed:text-white"
              >
                <Icon
                  size={20}
                  aria-hidden
                  className={`mt-1 shrink-0 ${i === step ? "text-brass-400" : ""}`}
                />
                <span className="text-lg font-medium tracking-tight">
                  {label}
                  <span className="mt-1 block text-sm leading-relaxed font-normal tracking-normal text-cream-400">
                    {description}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
        <div
          id="local-preview"
          onFocusCapture={() => {
            manual.current = true;
          }}
          onPointerDown={() => {
            manual.current = true;
          }}
          className="relative flex h-[24rem] min-w-0 flex-col overflow-hidden rounded-3xl border border-white/15 bg-ink-900 sm:h-[28rem]"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4 text-xs text-cream-300">
            <span className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-brass-400" />
              Local preview
            </span>
            Only you can see this
          </div>
          {step === 2 ? (
            <ChatPanel
              local
              messages={messages}
              isSending={false}
              onSend={async (message) => {
                const entry = {
                  message,
                  timestamp: Date.now(),
                  id: String(Date.now()),
                };
                setMessages((previous) => [...previous.slice(-49), entry]);
              }}
            />
          ) : (
            visible && <MediaCheck key={step} screen={step === 1} />
          )}
          <div
            aria-hidden
            className="story-progress absolute inset-x-0 bottom-0 h-0.5 origin-left bg-brass-400"
          />
        </div>
      </div>
    </section>
  );
}

function MediaCheck({ screen }: { screen: boolean }) {
  const [enabled, setEnabled] = useState(false);
  const { videoRef, status, retry } = useCameraPreview(enabled, screen);
  const active = status === "ready" || status === "requesting";
  const Icon = screen ? MonitorUp : Camera;
  return (
    <div className="relative flex flex-1 animate-fade-in flex-col items-center justify-center gap-5 bg-ink-850 p-5">
      <video
        ref={videoRef}
        muted
        playsInline
        autoPlay
        className={`absolute inset-0 size-full ${screen ? "object-contain" : "-scale-x-100 object-cover"}`}
      />
      {status !== "ready" && (
        <Icon
          className="relative size-16 text-cream-400"
          strokeWidth={1.2}
          aria-hidden
        />
      )}
      {!active && enabled && (
        <p role="status" className="relative text-center text-sm">
          Preview stopped. Check your browser support and permissions to try
          again.
        </p>
      )}
      <button
        type="button"
        className="absolute bottom-7 inline-flex h-11 items-center gap-2 rounded-full bg-cream-50 px-5 text-sm font-medium text-ink-950 hover:bg-cream-200"
        onClick={() => (enabled && !active ? retry() : setEnabled(!enabled))}
      >
        {active ? (
          <>
            <Square size={14} /> Stop preview
          </>
        ) : enabled ? (
          "Try again"
        ) : screen ? (
          "Choose a screen"
        ) : (
          "Turn on camera"
        )}
      </button>
    </div>
  );
}
