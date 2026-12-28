"use client";
import * as React from "react";
import {
  StreamVideoClient,
  CallingState,
  OwnCapability,
  hasAudio,
  hasVideo,
  hasScreenShare,
  hasScreenShareAudio,
  type Call,
  type StreamVideoParticipant,
} from "@stream-io/video-client";
import { ConnectionState, DisconnectReason } from "livekit-client";
import { CALL_TYPE, streamIdentity } from "@/lib/stream/identity";
import { MAX_CHAT_MESSAGE_LENGTH } from "@/lib/constants";
import {
  MEETING_MODERATION_TOPIC,
  MICROPHONE_MODERATION_ATTRIBUTE,
  encodeMeetingModerationMessage,
} from "@/lib/meetings/moderation";
import { RoomView } from "./meeting-room";
import { MediaTile } from "./video-tile";
import { gridColumns } from "./video-grid";
import { ConnectingScreen } from "./connecting-screen";
import type {
  RoomMember,
  RoomMessage,
  MeetingPreferences,
  MeetingSession,
  MediaControls,
} from "./types";

type Props = {
  session: MeetingSession;
  preferences: MeetingPreferences;
  startupMediaWarning?: string | null;
  onDisconnected: (reason?: DisconnectReason) => void;
  onConnectionFailed: (message: string) => void;
};

export default function StreamStage(props: Props) {
  const [{ session, preferences, onDisconnected, onConnectionFailed }] =
    React.useState(props);
  const [call, setCall] = React.useState<Call>();
  const [warning, setWarning] = React.useState(
    props.startupMediaWarning ?? null,
  );
  const [state, setState] = React.useState(CallingState.JOINING);
  React.useEffect(() => {
    let disposed = false;
    const id = session.streamId!;
    let initial = true;
    const client = new StreamVideoClient({
      apiKey: process.env.NEXT_PUBLIC_STREAM_API_KEY!,
      options: { logLevel: "error" },
    });
    const active = client.call(CALL_TYPE, session.roomName);
    const sub = active.state.callingState$.subscribe((s) => {
      if (disposed) return;
      setState(s);
      if (s === CallingState.LEFT || s === CallingState.RECONNECTING_FAILED)
        onDisconnected(
          s === CallingState.LEFT ? undefined : DisconnectReason.SIGNAL_CLOSE,
        );
    });
    const shutdown = async () => {
      await active.leave().catch(() => {});
      await client.disconnectUser().catch(() => {});
    };
    const connect = async () => {
      await client.connectUser({ id }, async () => {
        if (initial) {
          initial = false;
          return session.token;
        }
        const r = await fetch("/api/token/refresh", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ roomName: session.roomName, streamId: id }),
          signal: AbortSignal.timeout(12000),
        });
        if (!r.ok) throw Error("Fresh admission required");
        return (await r.json()).token;
      });
      if (disposed) return;
      await active.join({ create: false });
      if (disposed) return;
      setCall(active);
      const tasks = [];
      if (preferences.camera) tasks.push(active.camera.enable());
      if (
        preferences.mic &&
        active.state.ownCapabilities.includes(OwnCapability.SEND_AUDIO)
      )
        tasks.push(active.microphone.enable());
      if (
        (await Promise.allSettled(tasks)).some(
          (t) => t.status === "rejected",
        ) &&
        !disposed
      )
        setWarning(
          "A device couldn't start. Check permissions and try the controls below.",
        );
    };
    // Defer one tick so development Strict Mode cannot start two connections.
    const timer = setTimeout(
      () =>
        void connect()
          .catch(() => {
            if (!disposed)
              onConnectionFailed(
                "Stream couldn't join this meeting. Check your connection and request entry again.",
              );
          })
          .finally(() => {
            if (disposed) void shutdown();
          }),
      0,
    );
    return () => {
      disposed = true;
      clearTimeout(timer);
      sub.unsubscribe();
      void shutdown();
    };
  }, [session, preferences, onDisconnected, onConnectionFailed]);
  if (!call)
    return (
      <ConnectingScreen
        title={session.title}
        onExit={() => onConnectionFailed("Connection cancelled.")}
      />
    );
  return (
    <Connected
      session={session}
      call={call}
      state={state}
      warning={warning}
      dismiss={() => setWarning(null)}
      leave={() => onDisconnected(DisconnectReason.CLIENT_INITIATED)}
    />
  );
}

function Video({
  call,
  id,
  screen,
}: {
  call: Call;
  id: string;
  screen: boolean;
}) {
  const ref = React.useRef<HTMLVideoElement>(null);
  React.useEffect(
    () =>
      call.bindVideoElement(
        ref.current!,
        id,
        screen ? "screenShareTrack" : "videoTrack",
      ),
    [call, id, screen],
  );
  return (
    <video
      ref={ref}
      muted
      playsInline
      autoPlay
      className={screen ? "size-full object-contain" : "size-full object-cover"}
    />
  );
}
function Audio({
  call,
  id,
  screen,
}: {
  call: Call;
  id: string;
  screen: boolean;
}) {
  const ref = React.useRef<HTMLAudioElement>(null);
  React.useEffect(
    () =>
      call.bindAudioElement(
        ref.current!,
        id,
        screen ? "screenShareAudioTrack" : "audioTrack",
      ),
    [call, id, screen],
  );
  return <audio ref={ref} autoPlay />;
}
function Connected({
  call,
  session,
  state,
  warning,
  dismiss,
  leave,
}: {
  call: Call;
  session: MeetingSession;
  state: CallingState;
  warning: string | null;
  dismiss: () => void;
  leave: () => void;
}) {
  const [people, setPeople] = React.useState<StreamVideoParticipant[]>([]);
  const [messages, setMessages] = React.useState<RoomMessage[]>([]);
  const [muted, setMuted] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [, render] = React.useReducer((n) => n + 1, 0);
  const append = React.useCallback(
    (m: RoomMessage) => setMessages((prev) => [...prev.slice(-499), m]),
    [],
  );
  React.useEffect(() => {
    const subscriptions = [
      call.state.participants$.subscribe(setPeople),
      call.state.ownCapabilities$.subscribe((c) =>
        setMuted(!c.includes(OwnCapability.SEND_AUDIO)),
      ),
      ...[call.camera, call.microphone, call.screenShare].map((device) =>
        device.state.status$.subscribe(() => render()),
      ),
    ];
    const off = call.on("custom", (e) => {
      const message = e.custom?.text;
      if (
        e.custom?.type !== "meet-chat" ||
        e.user.id === session.streamId ||
        typeof message !== "string" ||
        !message.trim() ||
        message.length > MAX_CHAT_MESSAGE_LENGTH
      )
        return;
      append({
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        message,
        from: { identity: e.user.id, name: e.user.name, isLocal: false },
      });
    });
    return () => {
      off();
      subscriptions.forEach((s) => s.unsubscribe());
    };
  }, [append, call, session]);
  const subscribe = React.useCallback(
    (
      handler: Parameters<typeof RoomView>[0]["subscribe"] extends (
        h: infer H,
      ) => unknown
        ? H
        : never,
    ) =>
      call.on("custom", (e) => {
        if (
          e.user.id !== call.state.createdBy?.id ||
          e.custom?.target !== session.streamId ||
          e.custom?.type !== "unmute-request"
        )
          return;
        handler(
          encodeMeetingModerationMessage({
            type: "unmute-request",
            roomName: session.roomName,
            requestedBy: "The host",
            at: Date.now(),
          }),
          undefined,
          undefined,
          MEETING_MODERATION_TOPIC,
        );
      }),
    [call, session],
  );
  const local: MediaControls = {
    get isCameraEnabled() {
      return call.camera.state.status === "enabled";
    },
    get isMicrophoneEnabled() {
      return call.microphone.state.status === "enabled";
    },
    get isScreenShareEnabled() {
      return call.screenShare.state.status === "enabled";
    },
    setCameraEnabled: (v) => (v ? call.camera.enable() : call.camera.disable()),
    setMicrophoneEnabled: (v) =>
      v ? call.microphone.enable() : call.microphone.disable(),
    async setScreenShareEnabled(v, o) {
      if (!v) return call.screenShare.disable();
      if (o?.audio) call.screenShare.enableScreenShareAudio();
      else await call.screenShare.disableScreenShareAudio();
      call.screenShare.setDefaultConstraints(o as DisplayMediaStreamOptions);
      await call.screenShare.enable();
      return call.screenShare.state.status === "enabled";
    },
  };
  const participants = people.map((p): RoomMember => ({
    identity: streamIdentity(p.userId),
    name: p.name || "Guest",
    isLocal: !!p.isLocalParticipant,
    isSpeaking: p.isSpeaking,
    isCameraEnabled: hasVideo(p),
    isMicrophoneEnabled: hasAudio(p),
    attributes:
      p.isLocalParticipant && muted
        ? { [MICROPHONE_MODERATION_ATTRIBUTE]: "muted" }
        : {},
    permissions: undefined,
  }));
  const screens = people.filter(hasScreenShare);
  const tile = (p: StreamVideoParticipant, screen: boolean) => (
    <MediaTile
      key={p.sessionId}
      participant={participants[people.indexOf(p)]}
      isScreenShare={screen}
      video={
        screen || hasVideo(p) ? (
          <Video call={call} id={p.sessionId} screen={screen} />
        ) : null
      }
    />
  );
  const grid = (
    <>
      {people
        .filter((p) => !p.isLocalParticipant)
        .map((p) => (
          <React.Fragment key={p.sessionId}>
            <Audio call={call} id={p.sessionId} screen={false} />
            {hasScreenShareAudio(p) && (
              <Audio call={call} id={p.sessionId} screen />
            )}
          </React.Fragment>
        ))}
      {screens.length > 0 && (
        <div
          className={
            "grid min-h-0 flex-1 gap-2 overflow-auto " +
            gridColumns(screens.length)
          }
        >
          {screens.map((p) => tile(p, true))}
        </div>
      )}
      <div
        className={
          screens.length
            ? "mt-2 flex h-24 shrink-0 gap-2 overflow-x-auto"
            : "grid min-h-0 flex-1 auto-rows-[minmax(7rem,1fr)] gap-2 overflow-y-auto sm:gap-3 " +
              gridColumns(people.length)
        }
      >
        {people.map((p) => (
          <div
            key={p.sessionId}
            className={
              screens.length ? "aspect-video shrink-0" : "min-h-0 min-w-0"
            }
          >
            {tile(p, false)}
          </div>
        ))}
      </div>
    </>
  );
  const send = async (message: string) => {
    setSending(true);
    try {
      await call.sendCustomEvent({ type: "meet-chat", text: message });
      append({
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        message,
        from: {
          identity: session.identity,
          name: session.participantName,
          isLocal: true,
        },
      });
    } finally {
      setSending(false);
    }
  };
  return (
    <RoomView
      title={session.title}
      roomName={session.roomName}
      inviteCode={session.inviteCode}
      isHost={session.isHost}
      isLocked={session.isLocked}
      waitingRoomEnabled={session.waitingRoomEnabled}
      mediaWarning={warning}
      onDismissMediaWarning={dismiss}
      participants={participants}
      connectionState={
        state === CallingState.JOINED
          ? ConnectionState.Connected
          : ConnectionState.Reconnecting
      }
      chat={{ chatMessages: messages, send, isSending: sending }}
      local={local}
      subscribe={subscribe}
      disconnect={leave}
      grid={grid}
    />
  );
}
