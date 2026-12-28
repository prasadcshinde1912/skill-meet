"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import type { DisconnectReason } from "livekit-client";
import { parseApiError } from "@/lib/api/errors";
import {
  fetchWithTimeout,
  RequestTimeoutError,
} from "@/lib/client/fetch-with-timeout";
import { useStoredDisplayName } from "@/lib/client/use-stored-display-name";
import {
  clearWaitingCredentials,
  readWaitingCredentials,
  saveWaitingCredentials,
} from "@/lib/client/waiting-storage";
import { DISPLAY_NAME_STORAGE_KEY } from "@/lib/constants";
import { displayNameSchema } from "@/lib/validation/meeting";
import { describeDisconnectReason } from "./disconnect";
import { MeetingEnded } from "./meeting-ended";
import { requestMicrophoneAccess } from "./microphone";
import { PreJoin } from "./prejoin";
import { ConnectingScreen } from "./connecting-screen";
import { WaitingRoom } from "./waiting-room";
import type {
  MeetingSession,
  WaitingCredentials,
  WaitingRoomStatus,
} from "./types";

const StreamStage=dynamic(()=>import("./stream-stage"),{ssr:false,loading:()=> <ConnectingScreen title="Connecting" />});
const MeetingStage = dynamic(
  () => import("./meeting-stage").then((module) => module.MeetingStage),
  {
    ssr: false,
    loading: () => <ConnectingScreen />,
  },
);

type Phase = "prejoin" | "waiting" | "stage" | "left";

type WaitingResponse = {
  status?: unknown;
  participantName?: unknown;
  requestId?: unknown;
  requestSecret?: unknown;
};

// Every join/poll path has a deadline so a stalled request can never leave the
// guest on "Sending request to host" forever.
const TOKEN_REQUEST_TIMEOUT_MS = 15_000;
const WAITING_POLL_TIMEOUT_MS = 10_000;
const MICROPHONE_PERMISSION_TIMEOUT_MS = 12_000;

export function MeetingExperience({
  title: initialTitle,
  roomName,
  participantCount,
  isHost: initialIsHost,
  isLocked: initialIsLocked,
  waitingRoomEnabled: initialWaitingRoomEnabled,
}: {
  title: string;
  roomName: string;
  participantCount: number;
  isHost: boolean;
  isLocked: boolean;
  waitingRoomEnabled: boolean;
}) {
  const storedName = useStoredDisplayName();
  const [nameDraft, setNameDraft] = React.useState<string | null>(null);
  const name = nameDraft ?? storedName;

  const [cameraOn, setCameraOn] = React.useState(true);
  const [micOn, setMicOn] = React.useState(true);

  const [phase, setPhase] = React.useState<Phase>("prejoin");
  const [session, setSession] = React.useState<MeetingSession | null>(null);
  const [joining, setJoining] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [leftReason, setLeftReason] = React.useState<string | null>(null);
  // Explains why a guest joined muted when the microphone prompt did not settle
  // before the join deadline. Shown in the existing in-meeting media banner.
  const [startupMediaWarning, setStartupMediaWarning] = React.useState<
    string | null
  >(null);

  const [waiting, setWaiting] = React.useState<WaitingCredentials | null>(null);
  const [waitingStatus, setWaitingStatus] =
    React.useState<WaitingRoomStatus>("pending");
  const [waitingError, setWaitingError] = React.useState<string | null>(null);

  // Guards prevent a double click (or a retry click during an in-flight check)
  // from creating a second waiting-room request.
  const joinInFlight = React.useRef(false);
  const retryInFlight = React.useRef(false);
  const restoredWaiting = React.useRef(false);

  const handleDisconnected = React.useCallback(
    (reason?: DisconnectReason) => {
      setPhase("left");
      setSession(null);
      setLeftReason(describeDisconnectReason(reason));
    },
    [],
  );

  const handleConnectionFailed = React.useCallback((message: string) => {
    setSession(null);
    setPhase("prejoin");
    setJoining(false);
    setError(message);
  }, []);

  // A refresh or reconnect should resume the same request instead of inserting
  // another pending row for the host to review.
  React.useEffect(() => {
    if (initialIsHost || restoredWaiting.current) return;
    restoredWaiting.current = true;

    const stored = readWaitingCredentials(roomName);
    if (!stored) return;

    // Defer the state update out of the effect body (and out of hydration) so
    // the restored waiting room never causes a server/client mismatch.
    const timer = window.setTimeout(() => {
      setWaiting(stored);
      setWaitingStatus("pending");
      setWaitingError(null);
      setPhase("waiting");
    }, 0);

    return () => window.clearTimeout(timer);
  }, [initialIsHost, roomName]);

  /**
   * Ask the server for a room token. A 202 response means the meeting uses a
   * waiting room; the returning credentials are polled until the host decides.
   */
  const requestMeetingToken = React.useCallback(
    async (
      credentials?: WaitingCredentials,
    ): Promise<"joined" | "waiting" | "error"> => {
      const participantName = credentials?.participantName ?? name;
      const parsedName = displayNameSchema.safeParse(participantName);

      if (!parsedName.success) {
        const message =
          parsedName.error.issues[0]?.message ?? "Enter your display name.";
        if (credentials) {
          setWaitingStatus("error");
          setWaitingError(message);
        } else {
          setError(message);
        }
        return "error";
      }

      try {
        const response = await fetchWithTimeout(
          "/api/token",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              roomName,
              participantName: parsedName.data,
              ...(credentials
                ? {
                    waitingRequestId: credentials.requestId,
                    waitingRequestSecret: credentials.requestSecret,
                  }
                : {}),
            }),
          },
          TOKEN_REQUEST_TIMEOUT_MS,
        );

        if (response.status === 202) {
          const data = (await response.json()) as WaitingResponse;

          if (
            data.status === "waiting" &&
            typeof data.requestId === "string" &&
            typeof data.requestSecret === "string"
          ) {
            const nextWaiting = {
              requestId: data.requestId,
              requestSecret: data.requestSecret,
              participantName:
                typeof data.participantName === "string"
                  ? data.participantName
                  : parsedName.data,
            };
            saveWaitingCredentials(roomName, nextWaiting);
            try {
              window.sessionStorage.setItem(
                DISPLAY_NAME_STORAGE_KEY,
                nextWaiting.participantName,
              );
            } catch {
              // Non-fatal.
            }
            setWaiting(nextWaiting);
            setWaitingStatus("pending");
            setWaitingError(null);
            setPhase("waiting");
            return "waiting";
          }

          const message =
            "The server returned an unexpected waiting-room response. Try joining again.";
          if (credentials) {
            setWaitingStatus("error");
            setWaitingError(message);
          } else {
            setError(message);
          }
          return "error";
        }

        if (!response.ok) {
          const failure = await parseApiError(response);

          if (credentials) {
            if (failure.code === "WAITING_REJECTED") {
              setWaitingStatus("rejected");
              clearWaitingCredentials(roomName);
            } else if (
              failure.code === "WAITING_REQUEST_EXPIRED" ||
              failure.code === "WAITING_REQUEST_INVALID"
            ) {
              setWaitingStatus("expired");
              clearWaitingCredentials(roomName);
            } else if (failure.code === "MEETING_LOCKED") {
              setWaitingStatus("locked");
            } else {
              setWaitingStatus("error");
            }
            setWaitingError(failure.message);
          } else {
            setError(failure.message);
          }
          return "error";
        }

        const data = (await response.json()) as Partial<MeetingSession>;

        if (
          typeof data.token !== "string" ||
          (typeof data.streamId !== "string" && typeof data.serverUrl !== "string") ||
          typeof data.roomName !== "string" ||
          typeof data.identity !== "string"
        ) {
          const message =
            "The server returned an unexpected response. Please try again.";
          if (credentials) {
            setWaitingStatus("error");
            setWaitingError(message);
          } else {
            setError(message);
          }
          return "error";
        }

        try {
          window.sessionStorage.setItem(
            DISPLAY_NAME_STORAGE_KEY,
            parsedName.data,
          );
        } catch {
          // Non-fatal.
        }

        setSession({
          token: data.token,
          serverUrl: data.serverUrl??"",streamId:data.streamId,
          roomName: data.roomName,
          inviteCode:
            typeof data.inviteCode === "string" ? data.inviteCode : null,
          title: typeof data.title === "string" ? data.title : initialTitle,
          identity: data.identity,
          participantName:
            typeof data.participantName === "string"
              ? data.participantName
              : parsedName.data,
          accessMode:
            typeof data.accessMode === "string" ? data.accessMode : "unknown",
          isHost: data.isHost === true,
          isLocked: data.isLocked === true,
          waitingRoomEnabled: data.waitingRoomEnabled === true,
        });
        clearWaitingCredentials(roomName);
        setWaiting(null);
        setWaitingError(null);
        setPhase("stage");
        return "joined";
      } catch (error) {
        const message =
          error instanceof RequestTimeoutError
            ? "The server took too long to respond. Check your connection and try again."
            : "We couldn't reach the server. Check your connection and try again.";
        if (credentials) {
          setWaitingStatus("error");
          setWaitingError(message);
        } else {
          setError(message);
        }
        return "error";
      }
    },
    [initialTitle, name, roomName],
  );

  async function handleJoin() {
    if (joinInFlight.current) return;

    const parsed = displayNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter your display name.");
      return;
    }

    // Returning to pre-join or refreshing must reuse the same pending request
    // for this participant instead of queueing a second one with the host.
    const existing = readWaitingCredentials(roomName);
    if (existing && existing.participantName === parsed.data) {
      setWaiting(existing);
      setWaitingStatus("pending");
      setWaitingError(null);
      setError(null);
      setPhase("waiting");
      return;
    }
    if (existing) clearWaitingCredentials(roomName);

    joinInFlight.current = true;
    setNameDraft(parsed.data);
    setJoining(true);
    setError(null);
    setWaitingError(null);
    setStartupMediaWarning(null);

    try {
      // Browsers only expose getUserMedia in a secure context (HTTPS or
      // localhost). When the meeting is opened over plain HTTP on a LAN
      // address the camera and microphone cannot be captured at all, so the
      // participant joins with devices off instead of being blocked.
      const secureMedia = window.isSecureContext;
      if (!secureMedia && cameraOn) setCameraOn(false);

      // Ask for microphone permission while the join click still counts as a
      // user gesture. Guests in particular may otherwise have their capture
      // request ignored after the async token/waiting-room step.
      if (micOn) {
        const microphone = await requestMicrophoneAccess(
          MICROPHONE_PERMISSION_TIMEOUT_MS,
        );
        if (!microphone.ok) {
          setMicOn(false);

          // A microphone that is unavailable (insecure origin, denied
          // permission, no device, busy device or an unanswered prompt) must
          // never block the meeting. Continue muted and explain why in the
          // in-meeting media banner; the microphone control can be retried
          // once the problem is resolved.
          setStartupMediaWarning(`${microphone.message} You joined muted.`);
        }
      } else if (!secureMedia && cameraOn) {
        setStartupMediaWarning(
          "Camera and microphone need a secure connection (HTTPS or localhost). You joined with your devices off.",
        );
      }

      await requestMeetingToken();
    } finally {
      joinInFlight.current = false;
      setJoining(false);
    }
  }

  // Poll the waiting-room request while the participant waits for the host.
  React.useEffect(() => {
    if (phase !== "waiting" || !waiting) return;

    let cancelled = false;
    let finishing = false;
    let timer: number | undefined;

    const schedule = () => {
      if (cancelled) return;
      timer = window.setTimeout(() => {
        void poll();
      }, 3000);
    };

    async function poll() {
      try {
        const response = await fetchWithTimeout(
          "/api/waiting/status",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              roomName,
              requestId: waiting!.requestId,
              requestSecret: waiting!.requestSecret,
            }),
          },
          WAITING_POLL_TIMEOUT_MS,
        );

        if (cancelled) return;

        if (!response.ok) {
          const failure = await parseApiError(response);
          if (failure.status === 404) {
            clearWaitingCredentials(roomName);
            setWaitingStatus(
              failure.code === "MEETING_NOT_FOUND" ? "ended" : "expired",
            );
            setWaitingError(failure.message);
            return;
          }
          setWaitingStatus("error");
          setWaitingError(failure.message);
          schedule();
          return;
        }

        const data = (await response.json()) as {
          status?: unknown;
          isLocked?: unknown;
        };
        if (cancelled) return;

        const status = typeof data.status === "string" ? data.status : "";

        if (status === "pending") {
          setWaitingStatus("pending");
          setWaitingError(null);
          schedule();
          return;
        }

        if (status === "locked") {
          setWaitingStatus("locked");
          setWaitingError(null);
          schedule();
          return;
        }

        if (status === "admitted" || status === "not-required") {
          setWaitingStatus("admitted");
          setWaitingError(null);
          if (!finishing) {
            finishing = true;
            await requestMeetingToken(waiting!);
          }
          return;
        }

        if (status === "rejected") {
          clearWaitingCredentials(roomName);
          setWaitingStatus("rejected");
          setWaitingError(
            "The host didn't admit this request. Ask the host to let you in, then try again.",
          );
          return;
        }

        if (status === "expired" || status === "cancelled") {
          clearWaitingCredentials(roomName);
          setWaitingStatus("expired");
          setWaitingError(
            "Your waiting-room request expired. Try joining again.",
          );
          return;
        }

        setWaitingStatus("error");
        setWaitingError(
          "We couldn't check your waiting-room request. Try again in a moment.",
        );
        schedule();
      } catch (error) {
        if (cancelled) return;
        setWaitingStatus("error");
        setWaitingError(
          error instanceof RequestTimeoutError
            ? "The waiting-room check timed out. We'll keep trying."
            : "We couldn't reach the server. Check your connection — we'll keep trying.",
        );
        schedule();
      }
    }

    void poll();

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [phase, roomName, waiting, requestMeetingToken]);

  async function handleRetryWaiting() {
    if (retryInFlight.current) return;
    retryInFlight.current = true;

    try {
      if (!waiting) {
        setPhase("prejoin");
        return;
      }

      if (waitingStatus === "rejected" || waitingStatus === "expired") {
        // A rejected or expired request cannot be redeemed again. Start a
        // fresh request with the same display name.
        clearWaitingCredentials(roomName);
        setWaitingStatus("pending");
        setWaitingError(null);
        const result = await requestMeetingToken();
        if (result === "error") {
          setWaitingStatus("error");
          setWaitingError(
            "We couldn't send a fresh request. Check your connection and try again.",
          );
        }
        return;
      }

      setWaitingStatus("pending");
      setWaitingError(null);

      if (waitingStatus === "error") {
        await requestMeetingToken(waiting);
        return;
      }

      // Locked / admitted states recover through the regular poll. Trigger an
      // immediate check instead of waiting for the next interval.
      try {
        const response = await fetchWithTimeout(
          "/api/waiting/status",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              roomName,
              requestId: waiting.requestId,
              requestSecret: waiting.requestSecret,
            }),
          },
          WAITING_POLL_TIMEOUT_MS,
        );
        if (!response.ok) {
          const failure = await parseApiError(response);
          if (failure.status === 404) clearWaitingCredentials(roomName);
          setWaitingStatus(
            failure.status === 404
              ? failure.code === "MEETING_NOT_FOUND"
                ? "ended"
                : "expired"
              : "error",
          );
          setWaitingError(failure.message);
        }
      } catch (error) {
        setWaitingStatus("error");
        setWaitingError(
          error instanceof RequestTimeoutError
            ? "The waiting-room check timed out. Try again."
            : "We couldn't reach the server. Try again.",
        );
      }
    } finally {
      retryInFlight.current = false;
    }
  }

  function handleCancelWaiting() {
    // Keep the credentials so joining again resumes the same request. The
    // server has no unauthenticated cancel endpoint, and creating a fresh row
    // here would duplicate the host's queue.
    setWaiting(null);
    setWaitingError(null);
    setWaitingStatus("pending");
    setError(null);
    setPhase("prejoin");
  }

  if (phase === "stage" && session) {
    const Stage=session.streamId?StreamStage:MeetingStage;
    return (
      <Stage
        session={session}
        preferences={{ camera: cameraOn, mic: micOn }}
        startupMediaWarning={startupMediaWarning}
        onDisconnected={handleDisconnected}
        onConnectionFailed={handleConnectionFailed}
      />
    );
  }

  if (phase === "waiting" && waiting) {
    return (
      <WaitingRoom
        title={initialTitle}
        roomName={roomName}
        participantName={waiting.participantName}
        status={waitingStatus}
        error={waitingError}
        onRetry={handleRetryWaiting}
        onCancel={handleCancelWaiting}
      />
    );
  }

  if (phase === "left") {
    return (
      <MeetingEnded
        title={session?.title ?? initialTitle}
        reason={leftReason}
        onRejoin={() => {
          setLeftReason(null);
          setError(null);
          setPhase("prejoin");
        }}
      />
    );
  }

  return (
    <PreJoin
      title={initialTitle}
      roomName={roomName}
      participantCount={participantCount}
      name={name}
      onNameChange={setNameDraft}
      cameraOn={cameraOn}
      micOn={micOn}
      onToggleCamera={() => setCameraOn((value) => !value)}
      onToggleMic={() => setMicOn((value) => !value)}
      onJoin={handleJoin}
      joining={joining}
      error={error}
      isHost={initialIsHost}
      waitingRoomEnabled={initialWaitingRoomEnabled}
      isLocked={initialIsLocked}
    />
  );
}
