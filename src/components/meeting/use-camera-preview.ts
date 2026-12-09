"use client";

import * as React from "react";

export type CameraPreviewStatus =
  | "off"
  | "requesting"
  | "ready"
  | "denied"
  | "unavailable"
  | "insecure"
  | "error";

/**
 * Requests a local camera stream for the pre-join preview only. The stream is
 * always stopped on unmount, and LiveKit creates its own publish tracks after
 * the user joins. Microphone permission is requested by LiveKit on join.
 */
export function useCameraPreview(enabled: boolean) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  // Keep a direct reference to the preview stream. React detaches the video
  // element before unmount cleanup runs, so reading `videoRef.current` there
  // finds `null` and silently leaks a live camera track.
  const streamRef = React.useRef<MediaStream | null>(null);
  const [status, setStatus] = React.useState<CameraPreviewStatus>(
    enabled ? "requesting" : "off",
  );
  const [attempt, setAttempt] = React.useState(0);

  const retry = React.useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  React.useEffect(() => {
    let cancelled = false;

    function stopStream() {
      const stream = streamRef.current;
      streamRef.current = null;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      if (videoRef.current) videoRef.current.srcObject = null;
    }

    if (!enabled) {
      stopStream();
      return stopStream;
    }

    async function requestPreview() {
      if (!window.isSecureContext) {
        if (!cancelled) setStatus("insecure");
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) setStatus("unavailable");
        return;
      }

      if (!cancelled) setStatus("requesting");

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: "user",
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        setStatus("ready");
      } catch (error) {
        if (cancelled) return;
        stopStream();

        if (error instanceof DOMException) {
          if (
            error.name === "NotAllowedError" ||
            error.name === "SecurityError"
          ) {
            setStatus("denied");
            return;
          }
          if (
            error.name === "NotFoundError" ||
            error.name === "OverconstrainedError"
          ) {
            setStatus("unavailable");
            return;
          }
        }

        setStatus("error");
      }
    }

    void requestPreview();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [enabled, attempt]);

  return {
    videoRef,
    status: enabled ? status : ("off" as const),
    retry,
  };
}
