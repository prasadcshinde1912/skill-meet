import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { MeetingExperience } from "@/components/meeting/meeting-experience";
import { MeetingState } from "@/components/meeting/meeting-state";
import { authorizeRoomAccess } from "@/lib/auth/access";
import { getCurrentUser } from "@/lib/auth/session";
import { mediaConfigured } from "@/lib/meetings/video";
import { streamEnabled } from "@/lib/stream/server";
import { getMissingLiveKitEnv } from "@/lib/env";
import {
  findMeetingRoom,
  LiveKitNotConfiguredError,
  safeLiveKitErrorMessage,
  type MeetingRoomDetails,
} from "@/lib/meetings/video";
import { resolveInviteCode } from "@/lib/meetings/resolve";
import { inviteCodeSchema, roomNameSchema } from "@/lib/validation/meeting";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Meeting",
  robots: { index: false, follow: false },
};

type MeetingPageProps = {
  params: Promise<{ room: string }>;
};

export default async function MeetingPage({ params }: MeetingPageProps) {
  const { room } = await params;
  const rawRoom = (room ?? "").trim();

  // Convenience for guests who paste a short code into the URL directly. The
  // canonical invite link still uses the internal room name.
  const invite = inviteCodeSchema.safeParse(rawRoom);
  if (await checkRateLimit(await headers(), invite.success ? "resolve" : "page") !== 0) {
    return <MeetingState kind="error" />;
  }
  if (invite.success) {
    let resolvedRoom: string | null = null;
    try {
      resolvedRoom = await resolveInviteCode(invite.data);
    } catch {
      resolvedRoom = null;
    }
    if (resolvedRoom) {
      redirect(`/meeting/${resolvedRoom}`);
    }
    return <MeetingState kind="not-found" roomName={rawRoom} />;
  }

  const normalized = rawRoom.toLowerCase();
  const parsed = roomNameSchema.safeParse(normalized);

  if (!parsed.success) {
    return <MeetingState kind="not-found" roomName={normalized || undefined} />;
  }

  if (!mediaConfigured()) {
    return (
      <MeetingState
        kind="not-configured"
        roomName={parsed.data}
        missingEnv={streamEnabled()?["NEXT_PUBLIC_STREAM_API_KEY","STREAM_API_SECRET"]:getMissingLiveKitEnv()}
      />
    );
  }

  let details: MeetingRoomDetails | null = null;
  let failure: "not-configured" | "error" | null = null;

  try {
    details = await findMeetingRoom(parsed.data);
  } catch (error) {
    if (error instanceof LiveKitNotConfiguredError) {
      failure = "not-configured";
    } else {
      failure = "error";
      console.error(
        "[meeting] Failed to load room:",
        safeLiveKitErrorMessage(error),
      );
    }
  }

  if (failure === "not-configured") {
    return (
      <MeetingState
        kind="not-configured"
        roomName={parsed.data}
        missingEnv={streamEnabled()?["NEXT_PUBLIC_STREAM_API_KEY","STREAM_API_SECRET"]:getMissingLiveKitEnv()}
      />
    );
  }

  if (failure === "error") {
    return <MeetingState kind="error" roomName={parsed.data} />;
  }

  if (!details) {
    return <MeetingState kind="not-found" roomName={parsed.data} />;
  }

  // Meeting access is verified on the server before the pre-join screen is
  // rendered. The token API repeats this check before minting a JWT.
  const user = await getCurrentUser();
  const decision = await authorizeRoomAccess({ room: details, user });

  if (!decision.allowed) {
    return (
      <MeetingState
        kind={
          decision.reason === "auth-required"
            ? "sign-in-required"
            : "not-authorized"
        }
        roomName={details.name}
      />
    );
  }

  const isHost = decision.reason === "owner-access";

  // A locked meeting refuses new joins on the page as well as in the token
  // route. The host can still enter their own room while it is locked.
  if (details.isLocked && !isHost) {
    return <MeetingState kind="locked" roomName={details.name} />;
  }

  return (
    <MeetingExperience
      title={details.title}
      roomName={details.name}
      participantCount={details.numParticipants}
      isHost={isHost}
      isLocked={details.isLocked}
      waitingRoomEnabled={details.waitingRoomEnabled}
    />
  );
}
