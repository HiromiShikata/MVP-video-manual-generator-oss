import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { UserRegisteredWork } from "../../domain/work/UserRegisteredWork";

export interface UserRegisteredWorkWriter {
	saveUserRegisteredWork(input: {
		work: UserRegisteredWork;
		registeredAt: UtcIso8601;
	}): Promise<void>;
}

export interface WorkNoteTranscriber {
	transcribeWorkNoteAudio(input: {
		audioBytes: Uint8Array;
		audioMimeType: string;
	}): Promise<string>;
}
