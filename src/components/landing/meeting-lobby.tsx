"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Video,
  Link2,
  UserRound,
  LockKeyhole,
  Plus,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { fetchWithTimeout } from "@/lib/client/fetch-with-timeout";
import { parseApiError } from "@/lib/api/errors";
import { useStoredDisplayName } from "@/lib/client/use-stored-display-name";
import { DISPLAY_NAME_STORAGE_KEY } from "@/lib/constants";
import {
  createMeetingSchema,
  displayNameSchema,
  parseJoinInput,
  roomNameSchema,
  type MeetingAccessMode,
} from "@/lib/validation/meeting";
import { cn } from "@/lib/utils/cn";

type Tab = "create" | "join";
type FieldErrors = Record<string, string[]>;

export function MeetingLobby({
  initialTab,
  configured,
  authConfigured,
  signedIn,
  accountName,
}: {
  initialTab: Tab;
  configured: boolean;
  authConfigured: boolean;
  signedIn: boolean;
  accountName: string | null;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<Tab>(initialTab);

  const [title, setTitle] = React.useState("");
  const storedName = useStoredDisplayName();
  const [hostDraft, setHostDraft] = React.useState<string | null>(null);
  const [roomInput, setRoomInput] = React.useState("");
  const [participantDraft, setParticipantDraft] = React.useState<string | null>(
    null,
  );
  const [accessMode, setAccessMode] = React.useState<MeetingAccessMode>("open");
  const [waitingRoomEnabled, setWaitingRoomEnabled] = React.useState(true);

  const hostName = hostDraft ?? (storedName || accountName || "");
  const participantName = participantDraft ?? (storedName || accountName || "");
  const createBlocked = !configured || (authConfigured && !signedIn);

  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [errorCode, setErrorCode] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});

  function switchTab(next: Tab) {
    setTab(next);
    setError(null);
    setErrorCode(null);
    setFieldErrors({});
  }

  function clearFieldError(field: string) {
    setFieldErrors((current) => {
      if (!(field in current)) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (createBlocked || submitting) return;

    setError(null);
    setErrorCode(null);
    setFieldErrors({});

    const parsed = createMeetingSchema.safeParse({
      title,
      hostName,
      accessMode: authConfigured ? accessMode : "open",
      waitingRoomEnabled: authConfigured ? waitingRoomEnabled : false,
    });
    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors as FieldErrors);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetchWithTimeout("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (!response.ok) {
        const failure = await parseApiError(response);
        setFieldErrors(failure.fieldErrors);
        setError(failure.message);
        setErrorCode(failure.code);
        return;
      }

      const data = (await response.json()) as {
        roomName?: unknown;
        joinPath?: unknown;
      };

      if (
        typeof data.roomName !== "string" ||
        !roomNameSchema.safeParse(data.roomName).success ||
        data.joinPath !== `/meeting/${data.roomName}`
      ) {
        setError(
          "The server returned an unexpected response. Please try again.",
        );
        return;
      }

      try {
        window.sessionStorage.setItem(
          DISPLAY_NAME_STORAGE_KEY,
          parsed.data.hostName,
        );
      } catch {
        // Non-fatal.
      }

      router.push(`/meeting/${data.roomName}`);
    } catch {
      setError(
        "We couldn't reach the server. Check your connection and try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJoin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!configured || submitting) return;

    setError(null);
    setErrorCode(null);
    setFieldErrors({});

    const target = parseJoinInput(roomInput);
    if (target.kind === "invalid") {
      setError(
        "That invite code doesn't look right. Use the 6-character code from the host or paste the full invite link.",
      );
      return;
    }

    const nameResult = displayNameSchema.safeParse(participantName);
    if (!nameResult.success) {
      setFieldErrors({
        participantName: nameResult.error.issues.map((issue) => issue.message),
      });
      return;
    }

    try {
      window.sessionStorage.setItem(DISPLAY_NAME_STORAGE_KEY, nameResult.data);
    } catch {
      // Non-fatal.
    }

    setSubmitting(true);
    try {
      if (target.kind === "room") {
        router.push(`/meeting/${target.roomName}`);
        return;
      }

      const response = await fetchWithTimeout("/api/meetings/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode: target.inviteCode }),
      });

      if (!response.ok) {
        const failure = await parseApiError(response);
        setError(failure.message);
        setErrorCode(failure.code);
        return;
      }

      const data = (await response.json()) as { roomName?: unknown };
      const resolvedRoom = roomNameSchema.safeParse(
        typeof data.roomName === "string" ? data.roomName : "",
      );

      if (!resolvedRoom.success) {
        setError(
          "The server returned an unexpected response. Please try again.",
        );
        return;
      }

      router.push(`/meeting/${resolvedRoom.data}`);
    } catch {
      setError(
        "We couldn't reach the server. Check your connection and try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="lobby rounded-[24px] border border-ink-950/10 bg-white p-5 sm:p-8">
      <div
        role="group"
        aria-label="Meeting options"
        className="grid grid-cols-2 gap-1 rounded-[14px] bg-[#f3f2ee] p-1"
      >
        <TabButton
          active={tab === "join"}
          disabled={submitting}
          onClick={() => switchTab("join")}
          icon={Video}
          label="Join meeting"
        />
        <TabButton
          active={tab === "create"}
          disabled={submitting}
          onClick={() => switchTab("create")}
          icon={Plus}
          label="Create meeting"
        />
      </div>
      {!configured && (
        <p role="status" className="mt-4 text-sm text-ink-500">
          Live meetings are unavailable.{" "}
          <a href="#setup" className="font-medium underline">
            View setup
          </a>
        </p>
      )}
      {authConfigured && !signedIn && tab === "create" ? (
        <div className="py-9 text-center">
          <LockKeyhole className="mx-auto size-6 text-accent" aria-hidden />
          <h2 className="mt-4 font-display text-2xl">Sign in to host</h2>
          <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-ink-500">
            Choose who can enter, approve guests and manage your meetings.
          </p>
          <Link
            href="/login?next=%2F%3Fhost%3D1%23meeting"
            className="mt-6 flex h-12 items-center justify-center gap-2 rounded-xl bg-ink-950 text-sm font-medium text-white hover:bg-ink-700"
          >
            Sign in <ArrowRight size={16} />
          </Link>
          <Link
            href="/signup?next=%2F%3Fhost%3D1%23meeting"
            className="mt-4 inline-block text-sm font-medium underline underline-offset-4"
          >
            Create an account
          </Link>
        </div>
      ) : (
        <>
          {error ? (
            <Alert tone="error" className="mt-4">
              {error}
              {errorCode === "AUTH_REQUIRED" ? (
                <>
                  {" "}
                  <Link
                    href="/login?next=%2F%23meeting"
                    className="font-semibold underline underline-offset-2"
                  >
                    Sign in
                  </Link>
                </>
              ) : null}
            </Alert>
          ) : null}

          <div className="mt-6">
            {tab === "create" ? (
              <form
                onSubmit={handleCreate}
                className="flex flex-col gap-5"
                noValidate
              >
                <div>
                  <FieldLabel htmlFor="host-name">Your name</FieldLabel>
                  <Input
                    id="host-name"
                    name="hostName"
                    value={hostName}
                    onChange={(event) => {
                      setHostDraft(event.target.value);
                      clearFieldError("hostName");
                    }}
                    placeholder="e.g. Amara Okafor"
                    autoComplete="name"
                    maxLength={40}
                    disabled={createBlocked || submitting}
                    aria-invalid={Boolean(fieldErrors.hostName)}
                    aria-describedby={
                      fieldErrors.hostName ? "host-name-error" : undefined
                    }
                  />
                  <FieldError
                    id="host-name-error"
                    messages={fieldErrors.hostName}
                  />
                </div>

                <div>
                  <FieldLabel htmlFor="meeting-title">Meeting title</FieldLabel>
                  <Input
                    id="meeting-title"
                    name="title"
                    value={title}
                    onChange={(event) => {
                      setTitle(event.target.value);
                      clearFieldError("title");
                    }}
                    placeholder="e.g. Weekly product sync"
                    maxLength={80}
                    disabled={createBlocked || submitting}
                    aria-invalid={Boolean(fieldErrors.title)}
                    aria-describedby={
                      fieldErrors.title ? "meeting-title-error" : undefined
                    }
                  />
                  <FieldError
                    id="meeting-title-error"
                    messages={fieldErrors.title}
                  />
                </div>

                {authConfigured && signedIn ? (
                  <div>
                    <FieldLabel htmlFor="meeting-access">
                      Who can join?
                    </FieldLabel>
                    <Select
                      id="meeting-access"
                      name="accessMode"
                      value={accessMode}
                      onChange={(event) =>
                        setAccessMode(event.target.value as MeetingAccessMode)
                      }
                      disabled={submitting}
                    >
                      <option value="open">Anyone with the link</option>
                      <option value="authenticated">
                        Signed-in users only
                      </option>
                    </Select>
                  </div>
                ) : null}

                {authConfigured && signedIn ? (
                  <div>
                    <FieldLabel htmlFor="meeting-waiting-room">
                      Waiting room
                    </FieldLabel>
                    <Select
                      id="meeting-waiting-room"
                      name="waitingRoomEnabled"
                      value={waitingRoomEnabled ? "on" : "off"}
                      onChange={(event) =>
                        setWaitingRoomEnabled(event.target.value === "on")
                      }
                      disabled={submitting}
                    >
                      <option value="on">On — host approval</option>
                      <option value="off">Off — join directly</option>
                    </Select>
                  </div>
                ) : null}

                <Button
                  type="submit"
                  size="lg"
                  className="mt-2 h-13 w-full rounded-xl font-semibold"
                  loading={submitting}
                  disabled={createBlocked}
                >
                  {submitting ? "Creating meeting" : "Create meeting"}
                  {!submitting ? (
                    <ArrowRight className="size-4" aria-hidden="true" />
                  ) : null}
                </Button>
              </form>
            ) : (
              <form
                onSubmit={handleJoin}
                className="flex flex-col gap-5"
                noValidate
              >
                <div>
                  <FieldLabel htmlFor="room-code">
                    Meeting link or code
                  </FieldLabel>
                  <div className="relative">
                    <Link2
                      className="pointer-events-none absolute left-4 top-1/2 size-[17px] -translate-y-1/2 text-ink-400"
                      aria-hidden
                    />
                    <Input
                      className="pl-11"
                      id="room-code"
                      name="roomInput"
                      value={roomInput}
                      onChange={(event) => setRoomInput(event.target.value)}
                      placeholder="Link or 6-character code"
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      disabled={!configured || submitting}
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel htmlFor="participant-name">Your name</FieldLabel>
                  <div className="relative">
                    <UserRound
                      className="pointer-events-none absolute left-4 top-1/2 size-[17px] -translate-y-1/2 text-ink-400"
                      aria-hidden
                    />
                    <Input
                      className="pl-11"
                      id="participant-name"
                      name="participantName"
                      value={participantName}
                      onChange={(event) => {
                        setParticipantDraft(event.target.value);
                        clearFieldError("participantName");
                      }}
                      placeholder="Enter your name"
                      autoComplete="name"
                      maxLength={40}
                      disabled={!configured || submitting}
                      aria-invalid={Boolean(fieldErrors.participantName)}
                      aria-describedby={
                        fieldErrors.participantName
                          ? "participant-name-error"
                          : undefined
                      }
                    />
                  </div>
                  <FieldError
                    id="participant-name-error"
                    messages={fieldErrors.participantName}
                  />
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="mt-2 h-13 w-full rounded-xl font-semibold"
                  loading={submitting}
                  disabled={!configured}
                >
                  {submitting ? "Opening meeting" : "Join meeting"}
                  {!submitting ? (
                    <ArrowRight className="size-4" aria-hidden="true" />
                  ) : null}
                </Button>
              </form>
            )}
          </div>
          <p className="mt-5 flex items-center justify-center gap-2 text-center text-xs text-ink-500">
            <LockKeyhole className="size-3.5 shrink-0" aria-hidden />
            Check your camera and mic before joining
          </p>
        </>
      )}
    </div>
  );
}

function TabButton({
  active,
  disabled,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  disabled: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[11px] px-0 text-[11px] font-semibold transition-colors min-[370px]:text-xs sm:text-sm",
        active
          ? "bg-white text-ink-950 shadow-sm"
          : "text-ink-500 hover:text-ink-800",
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {label}
    </button>
  );
}

function FieldError({ id, messages }: { id: string; messages?: string[] }) {
  if (!messages || messages.length === 0) return null;

  return (
    <p
      role="alert"
      id={id}
      className="mt-1.5 text-xs font-medium text-danger-600"
    >
      {messages[0]}
    </p>
  );
}
