"use client";

import * as React from "react";
import {
  LiveKitRoom,
  RoomAudioRenderer,
} from "@livekit/components-react";
import {
  MediaDeviceFailure,
  type DisconnectReason,
} from "livekit-client";
import { ConnectingScreen } from "./connecting-screen";
import { MeetingRoom } from "./meeting-room";
import type { MeetingPreferences, MeetingSession } from "./types";

export function MeetingStage({
  session,
  preferences,
  startupMediaWarning,
  onDisconnected,
  onConnectionFailed,
}: {
  session: MeetingSession;
  preferences: MeetingPreferences;
  startupMediaWarning?: string | null;
  onDisconnected: (reason?: DisconnectReason) => void;
  onConnectionFailed: (message: string) => void;
}) {
  const connectedRef = React.useRef(false);
  const [connected, setConnected] = React.useState(false);
  const [connectionError, setConnectionError] = React.useState<string | null>(
    null,
  );
  const [mediaWarning, setMediaWarning] = React.useState<string | null>(
    startupMediaWarning ?? null,
  );

  const handleMediaFailure = React.useCallback(
    (failure?: MediaDeviceFailure, kind?: MediaDeviceKind) => {
      // Screen-share capture failures (including dismissing the native picker)
      // are emitted without a device kind. They are handled by the screen-share
      // controls/dialog and must not be reported as camera or microphone
      // problems here.
      if (kind !== "audioinput" && kind !== "videoinput") return;

      const device = kind === "audioinput" ? "Microphone" : "Camera";

      switch (failure) {
        case MediaDeviceFailure.PermissionDenied:
          setMediaWarning(
            `${device} access was blocked. You can still listen, use chat and screen share. Allow access in your browser's site settings to publish.`,
          );
          break;
        case MediaDeviceFailure.NotFound:
          setMediaWarning(
            `${device} wasn't found on this device. Check that it is connected, or join to listen and chat.`,
          );
          break;
        case MediaDeviceFailure.DeviceInUse:
          setMediaWarning(
            `${device} is being used by another app. Close the other app, then use the device controls to try again.`,
          );
          break;
        default:
          setMediaWarning(
            `We couldn't start ${device.toLowerCase()}. Check your browser permissions, then use the device controls to try again.`,
          );
      }
    },
    [],
  );

  return (
    <LiveKitRoom
      token={session.token}
      serverUrl={session.serverUrl}
      connect
      audio={preferences.mic}
      video={preferences.camera}
      options={{
        adaptiveStream: true,
        dynacast: true,
        stopLocalTrackOnUnpublish: true,
      }}
      onConnected={() => {
        connectedRef.current = true;
        setConnected(true);
      }}
      onDisconnected={(reason) => {
        if (connectedRef.current) {
          onDisconnected(reason);
        } else {
          onConnectionFailed(
            "The connection closed before the meeting was ready. Check your network and try again.",
          );
        }
      }}
      onError={() => {
        if (!connectedRef.current) {
          setConnectionError(
            "We couldn't establish the real-time media connection. Check your network, then try again.",
          );
        }
      }}
      onMediaDeviceFailure={handleMediaFailure}
    >
      <RoomAudioRenderer />

      {connected ? (
        <MeetingRoom
          title={session.title}
          roomName={session.roomName}
          inviteCode={session.inviteCode}
          isHost={session.isHost}
          isLocked={session.isLocked}
          waitingRoomEnabled={session.waitingRoomEnabled}
          mediaWarning={mediaWarning}
          onDismissMediaWarning={() => setMediaWarning(null)}
        />
      ) : (
        <ConnectingScreen
          title={session.title}
          error={connectionError}
          onExit={() =>
            onConnectionFailed(
              connectionError ??
                "The connection attempt was cancelled. You can try joining again.",
            )
          }
        />
      )}
    </LiveKitRoom>
  );
}
