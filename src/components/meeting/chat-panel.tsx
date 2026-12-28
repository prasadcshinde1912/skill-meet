"use client";

import * as React from "react";
import { Loader2, MessageSquareText, SendHorizontal } from "lucide-react";
import type { RoomMessage } from "./types";
import { MAX_CHAT_MESSAGE_LENGTH } from "@/lib/constants";
import { formatClockTime, getInitials } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

export function ChatPanel({
  local = false,
  messages,
  onSend,
  isSending,
}: {
  local?: boolean;
  messages: RoomMessage[];
  onSend: (message: string) => Promise<unknown>;
  isSending: boolean;
}) {
  const [draft, setDraft] = React.useState("");
  const [sendError, setSendError] = React.useState<string | null>(null);
  const scrollRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages.length]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || isSending) return;

    setDraft("");
    setSendError(null);

    try {
      await onSend(text);
    } catch {
      setDraft(text);
      setSendError(
        "That message didn't send. Check your connection and retry.",
      );
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3.5 py-4 scrollbar-slim"
        aria-live="polite"
        aria-label="Chat messages"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-5 text-center">
            <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-white/[0.05] text-cream-400 ring-1 ring-inset ring-white/10">
              <MessageSquareText className="size-5" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-medium text-cream-200">
              Start the conversation
            </p>
            <p className="mt-1 max-w-[15rem] text-xs leading-relaxed text-cream-500">
              {local
                ? "Send yourself a test message."
                : "Say hello or share a link with everyone in the room."}
            </p>
          </div>
        ) : (
          messages.map((message) => {
            const isOwn = local || Boolean(message.from?.isLocal);
            const senderName = local
              ? "You"
              : message.from?.name || message.from?.identity || "Guest";

            return (
              <div
                key={message.id}
                className={cn("flex gap-2", isOwn && "flex-row-reverse")}
              >
                <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-[10px] font-semibold text-cream-200 ring-1 ring-inset ring-white/10">
                  {getInitials(senderName)}
                </span>
                <div
                  className={cn(
                    "min-w-0 max-w-[82%]",
                    isOwn ? "items-end text-right" : "items-start",
                  )}
                >
                  <div
                    className={cn(
                      "mb-1 flex items-center gap-2 text-[10px] text-cream-500",
                      isOwn && "justify-end",
                    )}
                  >
                    <span className="truncate font-medium text-cream-400">
                      {isOwn ? "You" : senderName}
                    </span>
                    <span>{formatClockTime(message.timestamp)}</span>
                  </div>
                  <div
                    className={cn(
                      "whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-left text-[13px] leading-relaxed",
                      isOwn
                        ? "rounded-tr-sm bg-brass-400/20 text-cream-50 ring-1 ring-inset ring-brass-400/20"
                        : "rounded-tl-sm bg-white/[0.06] text-cream-100 ring-1 ring-inset ring-white/[0.06]",
                    )}
                  >
                    {message.message}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="shrink-0 border-t border-white/10 p-4">
        {sendError ? (
          <p className="mb-2 text-[11px] text-danger-400" role="alert">
            {sendError}
          </p>
        ) : null}

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <label htmlFor="chat-message" className="sr-only">
            {local ? "Test message" : "Message everyone"}
          </label>
          <input
            id="chat-message"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={local ? "Type a test message…" : "Message everyone…"}
            maxLength={MAX_CHAT_MESSAGE_LENGTH}
            autoComplete="off"
            className="h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-base text-cream-50 outline-none transition-colors placeholder:text-cream-500 focus:border-brass-400/50 focus:bg-white/[0.08] sm:text-[13px]"
          />
          <button
            type="submit"
            disabled={!draft.trim() || isSending}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brass-400 text-ink-950 transition-colors hover:bg-brass-300 disabled:pointer-events-none disabled:opacity-40"
            aria-label="Send message"
          >
            {isSending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <SendHorizontal className="size-4" aria-hidden="true" />
            )}
          </button>
        </form>

        <p className="mt-2 text-[11px] leading-relaxed text-cream-400">
          {local
            ? "Test messages disappear when you leave this page."
            : "Chat is live. Messages are not saved after the meeting."}
        </p>
      </div>
    </div>
  );
}
