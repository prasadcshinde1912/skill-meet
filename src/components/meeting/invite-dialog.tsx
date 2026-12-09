"use client";

import { Copy, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

export function InviteDialog({
  open,
  onClose,
  inviteCode,
  roomName,
  inviteUrl,
  onCopyCode,
  onCopyLink,
}: {
  open: boolean;
  onClose: () => void;
  inviteCode: string | null;
  roomName: string;
  inviteUrl: string;
  onCopyCode: () => void;
  onCopyLink: () => void;
}) {
  // New rooms always have a short code. Legacy rooms fall back to the room
  // name until the database migration supplies one.
  const code = inviteCode ?? roomName;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Invite people"
      description="Share the invite link or code. It only works while this room is active."
    >
      <div className="space-y-4">
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-cream-400">
            Invite code
          </p>
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-3">
            <code className="min-w-0 flex-1 truncate font-mono text-lg font-semibold tracking-[0.22em] text-cream-50">
              {code}
            </code>
          </div>
          {inviteCode ? (
            <p className="mt-1.5 text-[11px] leading-relaxed text-cream-500">
              Six characters, no O, 0, I or 1. Case doesn&apos;t matter.
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <Button variant="brand" className="w-full" onClick={onCopyCode}>
            <Copy className="size-4" aria-hidden="true" />
            Copy invite code
          </Button>
          <Button
            variant="darkGhost"
            className="w-full"
            onClick={onCopyLink}
          >
            <Link2 className="size-4" aria-hidden="true" />
            Copy invite link
          </Button>
        </div>

        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-cream-400">
            Invite link
          </p>
          <p className="break-all rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 font-mono text-[11px] leading-relaxed text-cream-400">
            {inviteUrl}
          </p>
        </div>

        <p className="text-[11px] leading-relaxed text-cream-500">
          People can paste either one into Join meeting. Waiting-room approval,
          sign-in rules and a locked meeting still apply.
        </p>
      </div>
    </Modal>
  );
}
