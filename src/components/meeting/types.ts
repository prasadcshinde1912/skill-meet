export type MeetingSession = {
  token: string;
  serverUrl: string;
  streamId?: string;
  roomName: string;
  inviteCode: string | null;
  title: string;
  identity: string;
  participantName: string;
  accessMode: string;
  isHost: boolean;
  isLocked: boolean;
  waitingRoomEnabled: boolean;
};

export type MeetingPreferences = {
  camera: boolean;
  mic: boolean;
};

export type MeetingPanel = "people" | "chat";

export type WaitingParticipant = {
  id: string;
  displayName: string;
  createdAt: string;
};

export type WaitingRoomStatus =
  | "pending"
  | "admitted"
  | "rejected"
  | "expired"
  | "locked"
  | "ended"
  | "error";

export type WaitingCredentials = {
  requestId: string;
  requestSecret: string;
  participantName: string;
};

export type RoomMember = Pick<
  import("livekit-client").Participant,
  | "identity"
  | "isLocal"
  | "name"
  | "attributes"
  | "permissions"
  | "isCameraEnabled"
  | "isMicrophoneEnabled"
  | "isSpeaking"
>;
export type RoomMessage = {
  id: string;
  timestamp: number;
  message: string;
  from?: Pick<RoomMember, "identity" | "name" | "isLocal">;
};
export type MediaControls = Pick<
  import("livekit-client").LocalParticipant,
  "isMicrophoneEnabled" | "isCameraEnabled" | "isScreenShareEnabled"
> & {
  setMicrophoneEnabled(enabled: boolean): Promise<unknown>;
  setCameraEnabled(enabled: boolean): Promise<unknown>;
  setScreenShareEnabled(
    enabled: boolean,
    options?: import("livekit-client").ScreenShareCaptureOptions,
  ): Promise<unknown>;
};
