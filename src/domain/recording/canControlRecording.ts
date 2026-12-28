import type { User } from "../user/User";
import type { Recording } from "./Recording";

export interface RecordingControlInput {
	viewer: User;
	recording: Recording;
}

export const canControlRecording = ({
	viewer,
	recording,
}: RecordingControlInput): boolean =>
	viewer.accountStatus === "active" &&
	viewer.userId === recording.recorderUserId;
