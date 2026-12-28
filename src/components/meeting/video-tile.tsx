"use client";

import { MicOff, MonitorUp } from "lucide-react";
import {
  VideoTrack,
  type TrackReference,
  type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import { getInitials } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

const avatarTones = [
  "bg-sage-500/20 text-sage-200",
  "bg-brass-400/20 text-brass-200",
  "bg-clay-500/15 text-clay-400",
  "bg-cream-300/15 text-cream-200",
];

function avatarTone(identity: string) {
  let hash = 0;
  for (let index = 0; index < identity.length; index += 1) {
    hash = (hash * 31 + identity.charCodeAt(index)) | 0;
  }
  return avatarTones[Math.abs(hash) % avatarTones.length]!;
}

function isTrackReference(
  reference: TrackReferenceOrPlaceholder,
): reference is TrackReference {
  return Boolean(reference.publication);
}

export function VideoTile({
  trackRef,
}: {
  trackRef: TrackReferenceOrPlaceholder;
}) {
  const participant = trackRef.participant;
  const isScreenShare = trackRef.source === Track.Source.ScreenShare;

  const publication = trackRef.publication;
  const isMuted = publication ? publication.isMuted : true;
  const showVideo = isTrackReference(trackRef) && (isScreenShare || !isMuted);
  return (
    <MediaTile
      participant={participant}
      isScreenShare={isScreenShare}
      video={
        showVideo && isTrackReference(trackRef) ? (
          <VideoTrack
            trackRef={trackRef}
            muted
            className={cn(
              "h-full w-full",
              isScreenShare ? "object-contain" : "object-cover",
            )}
          />
        ) : null
      }
    />
  );
}
export function MediaTile({
  participant,
  isScreenShare,
  video,
}: {
  participant: import("./types").RoomMember;
  isScreenShare: boolean;
  video: React.ReactNode;
}) {
  const isLocal = participant.isLocal;
  const name = participant.name || participant.identity;
  const isSpeaking = !isScreenShare && participant.isSpeaking;

  return (
    <div
      className={cn(
        "group relative [container-type:size] min-h-0 h-full w-full overflow-hidden rounded-xl border bg-ink-850 sm:rounded-2xl",
        isScreenShare ? "border-white/15" : "border-white/10",
        isSpeaking
          ? "border-brass-400 ring-2 ring-inset ring-brass-400"
          : "hover:border-white/20",
      )}
    >
      {video ? (
        video
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className={cn(
              "flex size-[min(54cqh,5rem)] items-center justify-center rounded-full text-lg font-medium ring-1 ring-inset ring-white/10 sm:text-2xl",
              avatarTone(participant.identity),
            )}
          >
            {getInitials(name)}
          </div>
        </div>
      )}

      {isScreenShare ? (
        <span className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-ink-950/70 px-2.5 py-1 text-[10px] font-medium text-cream-100 backdrop-blur sm:left-3 sm:top-3">
          <MonitorUp className="size-3" aria-hidden="true" />
          {isLocal ? "You are presenting" : `${name} is presenting`}
        </span>
      ) : null}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink-950/90 via-ink-950/40 to-transparent px-2.5 pb-2 pt-10 sm:px-3 sm:pb-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-[11px] font-medium text-cream-50 sm:text-xs">
            {name}
            {isLocal ? (
              <span className="ml-1.5 font-normal text-cream-400">(You)</span>
            ) : null}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {isSpeaking ? (
              <span
                className="size-2 animate-pulse-soft rounded-full bg-brass-400"
                aria-label="Speaking"
              />
            ) : null}
            {!isScreenShare && !participant.isMicrophoneEnabled ? (
              <span className="inline-flex size-5 items-center justify-center rounded-full bg-ink-950/60 text-danger-400">
                <MicOff className="size-3" aria-hidden="true" />
                <span className="sr-only">Microphone muted</span>
              </span>
            ) : null}
          </span>
        </div>
      </div>
    </div>
  );
}
