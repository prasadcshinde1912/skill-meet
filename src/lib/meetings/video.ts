import "server-only";
import * as live from "@/lib/livekit/server";
import { getLiveKitConfig } from "@/lib/env";
import {
  streamEnabled,
  streamConfigured,
  createStreamRoom,
  findStreamRoom,
  streamParticipants,
  controlStream,
} from "@/lib/stream/server";

export {
  createAvailableInviteCode,
  createRoomName,
  LiveKitNotConfiguredError,
  safeLiveKitErrorMessage,
  type MeetingRoomDetails,
} from "@/lib/livekit/server";
export const mediaConfigured = () =>
  streamEnabled() ? streamConfigured() : !!getLiveKitConfig();
export const findMeetingRoom = (name: string) =>
  streamEnabled() ? findStreamRoom(name) : live.findMeetingRoom(name);
export const createMeetingRoom = (
  input: Parameters<typeof live.createMeetingRoom>[0],
) =>
  streamEnabled() ? createStreamRoom(input) : live.createMeetingRoom(input);
export const listRoomParticipantStates = async (name: string) =>
  streamEnabled()
    ? streamParticipants(name)
    : live.listRoomParticipantStates(name);
export const muteParticipantMicrophone = async (name: string, id: string) =>
  streamEnabled()
    ? controlStream(name, id, "mute")
    : live.muteParticipantMicrophone(name, id);
export const requestParticipantUnmute = async (
  name: string,
  id: string,
  by: string,
) =>
  streamEnabled()
    ? controlStream(name, id, "unmute")
    : live.requestParticipantUnmute(name, id, by);
export const removeRoomParticipant = async (name: string, id: string) =>
  streamEnabled()
    ? controlStream(name, id, "remove")
    : live.removeRoomParticipant(name, id);
