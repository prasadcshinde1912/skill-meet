export type MeetingSession = {
  token: string;
  serverUrl: string;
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
