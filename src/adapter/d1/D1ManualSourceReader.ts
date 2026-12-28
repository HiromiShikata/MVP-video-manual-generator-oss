import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { RecordingId } from "../../domain/shared/ids";
import type {
	ManualSource,
	ManualSourceReader,
} from "../../usecase/manual/manualPorts";
import type { D1Like } from "./D1Like";

type SharingMessageRow = {
	speaker: "user" | "ai";
	message_text: string;
	spoken_at: string;
};

type WorkOccurrenceRow = {
	recording_id: string;
	start_offset_seconds: number;
	end_offset_seconds: number;
};

export class D1ManualSourceReader implements ManualSourceReader {
	constructor(private readonly db: D1Like) {}

	async readManualSource(input: { workId: string }): Promise<ManualSource> {
		const messages = await this.db
			.prepare(
				"SELECT sharing_messages.speaker, sharing_messages.message_text, sharing_messages.spoken_at FROM sharing_messages INNER JOIN work_sharing_sessions ON work_sharing_sessions.work_sharing_session_id = sharing_messages.work_sharing_session_id INNER JOIN work_sharing_requests ON work_sharing_requests.work_sharing_request_id = work_sharing_sessions.work_sharing_request_id WHERE work_sharing_requests.work_id = ? ORDER BY sharing_messages.spoken_at ASC",
			)
			.bind(input.workId)
			.all<SharingMessageRow>();
		const occurrences = await this.db
			.prepare(
				"SELECT recording_id, start_offset_seconds, end_offset_seconds FROM work_occurrences WHERE work_id = ? ORDER BY start_offset_seconds ASC",
			)
			.bind(input.workId)
			.all<WorkOccurrenceRow>();
		return {
			messages: messages.results.map((row) => ({
				speaker: row.speaker,
				messageText: row.message_text,
				spokenAt: row.spoken_at as UtcIso8601,
			})),
			occurrences: occurrences.results.map((row) => ({
				recordingId: row.recording_id as RecordingId,
				startOffsetSeconds: row.start_offset_seconds,
				endOffsetSeconds: row.end_offset_seconds,
			})),
		};
	}
}
