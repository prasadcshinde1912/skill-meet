"use client";

import { useTracks } from "@livekit/components-react";
import { Track } from "livekit-client";
import { cn } from "@/lib/utils/cn";
import { VideoTile } from "./video-tile";

export function gridColumns(count: number): string {
  if (count <= 1) return "grid-cols-1";
  if (count === 2) return "grid-cols-1 sm:grid-cols-2";
  if (count <= 4) return "grid-cols-2";
  if (count <= 6) return "grid-cols-2 lg:grid-cols-3";
  if (count <= 9) return "grid-cols-2 sm:grid-cols-3";
  return "grid-cols-2 sm:grid-cols-3 xl:grid-cols-4";
}

export function VideoGrid() {
  const cameraTracks = useTracks([
    { source: Track.Source.Camera, withPlaceholder: true },
  ]);
  const screenTracks = useTracks([
    { source: Track.Source.ScreenShare, withPlaceholder: false },
  ]);

  const orderedCameras = [...cameraTracks].sort((first, second) => {
    const localDelta =
      Number(second.participant.isLocal) - Number(first.participant.isLocal);
    if (localDelta !== 0) return localDelta;
    return (
      Number(second.participant.isSpeaking) -
      Number(first.participant.isSpeaking)
    );
  });

  if (!screenTracks.length && !orderedCameras.length) {
    return (
      <p role="status" className="m-auto text-sm text-cream-300">
        Setting up your view…
      </p>
    );
  }

  if (screenTracks.length > 0) {
    const screens = screenTracks.slice(0, 4);
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-3">
        <div
          className={cn(
            "grid auto-rows-[minmax(7rem,1fr)] min-h-0 flex-1 gap-2 overflow-y-auto scrollbar-slim sm:gap-3",
            screens.length > 1 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1",
          )}
        >
          {screens.map((trackRef) => (
            <VideoTile
              key={`screen-${trackRef.participant.identity}`}
              trackRef={trackRef}
            />
          ))}
        </div>

        <div className="flex h-20 shrink-0 gap-2 overflow-x-auto pb-0.5 sm:h-28 sm:gap-3 scrollbar-slim">
          {orderedCameras.map((trackRef) => (
            <div
              key={`camera-${trackRef.participant.identity}`}
              className="aspect-video h-full shrink-0"
            >
              <VideoTile trackRef={trackRef} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "grid auto-rows-[minmax(7rem,1fr)] min-h-0 flex-1 gap-2 overflow-y-auto scrollbar-slim sm:gap-3",
        gridColumns(orderedCameras.length),
        orderedCameras.length === 1 && "mx-auto w-full max-w-5xl",
      )}
    >
      {orderedCameras.map((trackRef) => (
        <div
          key={`camera-${trackRef.participant.identity}`}
          className="min-h-0 min-w-0"
        >
          <VideoTile trackRef={trackRef} />
        </div>
      ))}
    </div>
  );
}
