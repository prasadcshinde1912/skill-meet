"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  DoorOpen,
  LockKeyhole,
  Plus,
  Radio,
  Sparkles,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldHint, FieldLabel, Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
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
  configured,
  authConfigured,
  signedIn,
  accountName,
}: {
  configured: boolean;
  authConfigured: boolean;
  signedIn: boolean;
  accountName: string | null;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<Tab>("create");

  const [title, setTitle] = React.useState("");
  const storedName = useStoredDisplayName();
  const [hostDraft, setHostDraft] = React.useState<string | null>(null);
  const [roomInput, setRoomInput] = React.useState("");
  const [participantDraft, setParticipantDraft] = React.useState<
    string | null
  >(null);
  const [accessMode, setAccessMode] =
    React.useState<MeetingAccessMode>("open");
  const [waitingRoomEnabled, setWaitingRoomEnabled] = React.useState(true);

  const hostName = hostDraft ?? (storedName || accountName || "");
  const participantName =
    participantDraft ?? (storedName || accountName || "");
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
      const response = await fetch("/api/rooms", {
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
        typeof data.joinPath !== "string"
      ) {
        setError("The server returned an unexpected response. Please try again.");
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

      router.push(data.joinPath);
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
      window.sessionStorage.setItem(
        DISPLAY_NAME_STORAGE_KEY,
        nameResult.data,
      );
    } catch {
      // Non-fatal.
    }

    setSubmitting(true);
    try {
      if (target.kind === "room") {
        router.push(`/meeting/${target.roomName}`);
        return;
      }

      const response = await fetch("/api/meetings/resolve", {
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
    <div className="relative">
      <div
        aria-hidden="true"
        className="absolute -inset-3 -z-10 rounded-[32px] bg-gradient-to-br from-brass-300/30 via-transparent to-sage-300/30 blur-xl"
      />

      <div className="relative overflow-hidden rounded-[26px] border border-ink-950/10 bg-cream-50/95 shadow-lift backdrop-blur">
        <div className="flex items-center justify-between gap-3 border-b border-ink-950/10 px-5 py-4 sm:gap-4 sm:px-6">
          <span className="inline-flex items-center gap-2 whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-500">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-sage-500 opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-sage-500" />
            </span>
            Your meeting
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-ink-950/10 bg-white/50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-500">
            <LockKeyhole className="size-3" aria-hidden="true" />
            Room-scoped
          </span>
        </div>

        <div className="px-5 pb-6 pt-5 sm:px-6">
          <div
            role="tablist"
            aria-label="Meeting options"
            className="grid grid-cols-2 gap-1 rounded-xl bg-ink-950/[0.05] p-1"
          >
            <TabButton
              active={tab === "create"}
              onClick={() => switchTab("create")}
              icon={Plus}
              label="Create meeting"
            />
            <TabButton
              active={tab === "join"}
              onClick={() => switchTab("join")}
              icon={DoorOpen}
              label="Join meeting"
            />
          </div>

          {!configured ? (
            <Alert
              tone="warning"
              title="LiveKit isn't connected yet"
              className="mt-4"
            >
              Add your LiveKit credentials to <code>.env.local</code> to create
              or join live meetings.{" "}
              <a href="#setup" className="font-semibold underline underline-offset-2">
                Setup steps
              </a>
            </Alert>
          ) : null}

          {authConfigured && !signedIn && tab === "create" ? (
            <Alert
              tone="info"
              title="Sign in to create a meeting"
              className="mt-4"
            >
              Guests can join open meetings, but creating one needs an account.{" "}
              <Link
                href="/login?next=%2F%23meeting"
                className="font-semibold underline underline-offset-2"
              >
                Sign in
              </Link>{" "}
              or{" "}
              <Link
                href="/signup?next=%2F%23meeting"
                className="font-semibold underline underline-offset-2"
              >
                create an account
              </Link>
              .
            </Alert>
          ) : null}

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

          <div className="mt-5">
            {tab === "create" ? (
              <form onSubmit={handleCreate} className="space-y-4" noValidate>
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
                    <FieldLabel htmlFor="meeting-access">Who can join?</FieldLabel>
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
                    <FieldHint>
                      Open meetings support guest access. Signed-in-only
                      meetings require a verified account to join.
                    </FieldHint>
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
                      <option value="on">
                        On — admit each participant
                      </option>
                      <option value="off">Off — let people join directly</option>
                    </Select>
                    <FieldHint>
                      You can admit, reject or remove participants from the
                      meeting once it starts. Lock the room at any time.
                    </FieldHint>
                  </div>
                ) : null}

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  loading={submitting}
                  disabled={createBlocked}
                >
                  {submitting ? "Creating meeting" : "Create meeting"}
                  {!submitting ? (
                    <ArrowRight className="size-4" aria-hidden="true" />
                  ) : null}
                </Button>

                <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-400">
                  <Sparkles className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                  You&apos;ll land in a pre-join screen to check your camera and
                  microphone before entering.
                </p>
              </form>
            ) : (
              <form onSubmit={handleJoin} className="space-y-4" noValidate>
                <div>
                  <FieldLabel htmlFor="room-code">
                    Meeting link or invite code
                  </FieldLabel>
                  <Input
                    id="room-code"
                    name="roomInput"
                    value={roomInput}
                    onChange={(event) => setRoomInput(event.target.value)}
                    placeholder="Paste an invite link or invite code"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    disabled={!configured || submitting}
                  />
                  <FieldHint>
                    Use the 6-character code (for example{" "}
                    <span className="font-medium text-ink-600">K7PX9Q</span>) or
                    paste the full invite link.
                  </FieldHint>
                </div>

                <div>
                  <FieldLabel htmlFor="participant-name">Your name</FieldLabel>
                  <Input
                    id="participant-name"
                    name="participantName"
                    value={participantName}
                    onChange={(event) => {
                      setParticipantDraft(event.target.value);
                      clearFieldError("participantName");
                    }}
                    placeholder="How should others see you?"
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
                  <FieldError
                    id="participant-name-error"
                    messages={fieldErrors.participantName}
                  />
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  loading={submitting}
                  disabled={!configured}
                >
                  {submitting ? "Opening meeting" : "Join meeting"}
                  {!submitting ? (
                    <ArrowRight className="size-4" aria-hidden="true" />
                  ) : null}
                </Button>

                <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-400">
                  <Radio className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                  {signedIn
                    ? "You're signed in. Open meetings also welcome guests."
                    : authConfigured
                      ? "You're joining as a guest. Open meetings don't require an account."
                      : "Demo mode uses guest access. Add Supabase credentials to enable accounts."}
                </p>
              </form>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-ink-950/10 pt-4 text-[11px] text-ink-400">
            <span>Powered by LiveKit WebRTC</span>
            <Link
              href="/#security"
              className="font-medium text-ink-500 underline decoration-ink-300 underline-offset-2 hover:text-ink-900"
            >
              What&apos;s secured today?
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-1 text-[12px] font-medium transition-all sm:px-0 sm:text-[13px]",
        active
          ? "bg-cream-50 text-ink-950 shadow-sm"
          : "text-ink-500 hover:text-ink-800",
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {label}
    </button>
  );
}

function FieldError({
  id,
  messages,
}: {
  id: string;
  messages?: string[];
}) {
  if (!messages || messages.length === 0) return null;

  return (
    <p id={id} className="mt-1.5 text-xs font-medium text-danger-600">
      {messages[0]}
    </p>
  );
}
