import type { SharingMessage } from "../../domain/sharing/SharingMessage";
import type { SharingMessageRepository } from "../../usecase/sharing/sharingPorts";
import type { D1Like } from "./D1Like";

type SharingMessageRow = {
	work_sharing_session_id: string;
	speaker: SharingMessage["speaker"];
	message_text: string;
	spoken_at: string;
};
const map = (row: SharingMessageRow): SharingMessage => ({
	workSharingSessionId: row.work_sharing_session_id,
	speaker: row.speaker,
	messageText: row.message_text,
	spokenAt: row.spoken_at,
});
export class D1SharingMessageRepository implements SharingMessageRepository {
	constructor(private readonly db: D1Like) {}
	async listSharingMessagesBySessionId(input: {
		workSharingSessionId: string;
	}): Promise<SharingMessage[]> {
		const result = await this.db
			.prepare(
				"SELECT work_sharing_session_id, speaker, message_text, spoken_at FROM sharing_messages WHERE work_sharing_session_id = ? ORDER BY spoken_at ASC",
			)
			.bind(input.workSharingSessionId)
			.all<SharingMessageRow>();
		return result.results.map(map);
	}
	async saveSharingMessage(message: SharingMessage): Promise<void> {
		await this.db
			.prepare(
				"INSERT INTO sharing_messages (work_sharing_session_id, speaker, message_text, spoken_at) VALUES (?, ?, ?, ?)",
			)
			.bind(
				message.workSharingSessionId,
				message.speaker,
				message.messageText,
				message.spokenAt,
			)
			.run();
	}
}
