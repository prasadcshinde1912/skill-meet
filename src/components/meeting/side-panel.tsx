"use client";

import * as React from "react";
import { MessagesSquare, Users, X } from "lucide-react";
import type { RoomMessage } from "./types";
import type { RoomMember } from "./types";
import { cn } from "@/lib/utils/cn";
import { ChatPanel } from "./chat-panel";
import { ParticipantsPanel } from "./participants-panel";
import type { MeetingPanel, WaitingParticipant } from "./types";

export function SidePanel({
  active,
  onSelect,
  onClose,
  participants,
  roomName,
  inviteCode,
  onCopyInviteLink,
  onCopyInviteCode,
  messages,
  onSend,
  isSending,
  unreadCount,
  isHost,
  isLocked,
  waitingRoomEnabled,
  waitingRoomStatus,
  waitingRequests,
  waitingAction,
  moderationPending,
  muteAllPending,
  onMuteParticipant,
  onRequestUnmute,
  onMuteAll,
  onAdmitWaiting,
  onRejectWaiting,
  onRemoveParticipant,
}: {
  active: MeetingPanel;
  onSelect: (panel: MeetingPanel) => void;
  onClose: () => void;
  participants: RoomMember[];
  roomName: string;
  inviteCode: string | null;
  onCopyInviteLink: () => void;
  onCopyInviteCode: () => void;
  messages: RoomMessage[];
  onSend: (message: string) => Promise<unknown>;
  isSending: boolean;
  unreadCount: number;
  isHost: boolean;
  isLocked: boolean;
  waitingRoomEnabled: boolean;
  waitingRoomStatus: string;
  waitingRequests: WaitingParticipant[];
  waitingAction: { id: string; action: "admit" | "reject" } | null;
  moderationPending: {
    identity: string;
    action: "mute" | "request-unmute";
  } | null;
  muteAllPending: boolean;
  onMuteParticipant: (identity: string, name: string) => void;
  onRequestUnmute: (identity: string, name: string) => void;
  onMuteAll: () => void;
  onAdmitWaiting: (requestId: string) => void;
  onRejectWaiting: (requestId: string) => void;
  onRemoveParticipant: (identity: string, name: string) => void;
}) {
  const panel = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const previous = document.activeElement;
    panel.current
      ?.querySelector<HTMLButtonElement>("[aria-pressed=true]")
      ?.focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);

  return (
    <div
      ref={panel}
      className="flex h-full min-h-0 flex-col bg-ink-900"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
        if (
          event.key !== "Tab" ||
          window.matchMedia("(min-width: 1024px)").matches
        )
          return;
        const controls = event.currentTarget.querySelectorAll<HTMLElement>(
          "button:enabled, input:enabled",
        );
        const first = controls[0],
          last = controls[controls.length - 1];
        if (event.target === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }}
    >
      <div className="flex shrink-0 items-center gap-1.5 border-b border-white/10 p-2.5">
        <div role="group" aria-label="Room panel" className="flex flex-1 gap-1">
          <PanelTab
            active={active === "people"}
            onClick={() => onSelect("people")}
            icon={Users}
            label="People"
            badge={participants.length}
          />
          <PanelTab
            active={active === "chat"}
            onClick={() => onSelect("chat")}
            icon={MessagesSquare}
            label="Chat"
            badge={active === "chat" ? 0 : unreadCount}
          />
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-cream-400 transition-colors hover:bg-white/10 hover:text-cream-100"
          aria-label="Close panel"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      {active === "people" ? (
        <ParticipantsPanel
          participants={participants}
          roomName={roomName}
          inviteCode={inviteCode}
          onCopyInviteLink={onCopyInviteLink}
          onCopyInviteCode={onCopyInviteCode}
          isHost={isHost}
          isLocked={isLocked}
          waitingRoomEnabled={waitingRoomEnabled}
          waitingRoomStatus={waitingRoomStatus}
          waitingRequests={waitingRequests}
          waitingAction={waitingAction}
          moderationPending={moderationPending}
          muteAllPending={muteAllPending}
          onMuteParticipant={onMuteParticipant}
          onRequestUnmute={onRequestUnmute}
          onMuteAll={onMuteAll}
          onAdmitWaiting={onAdmitWaiting}
          onRejectWaiting={onRejectWaiting}
          onRemoveParticipant={onRemoveParticipant}
        />
      ) : (
        <ChatPanel messages={messages} onSend={onSend} isSending={isSending} />
      )}
    </div>
  );
}

function PanelTab({
  active,
  onClick,
  icon: Icon,
  label,
  badge,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  badge: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-[12px] font-medium transition-colors",
        active
          ? "bg-white/10 text-white"
          : "text-cream-400 hover:bg-white/[0.04] hover:text-cream-100",
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
      {badge > 0 ? (
        <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-brass-400 px-1 text-[10px] font-semibold text-ink-950">
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </button>
  );
}
