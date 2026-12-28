import type { UserId } from "../../domain/shared/ids";
import type { D1Like } from "./D1Like";

export type ManualVoiceOwnerReader = {
	findVoiceOwnerUserId(input: { manualId: string }): Promise<UserId | null>;
};

export const createD1ManualVoiceOwnerReader = (
	database: D1Like,
): ManualVoiceOwnerReader => ({
	findVoiceOwnerUserId: async ({ manualId }) => {
		const row = await database
			.prepare(
				"SELECT recordings.recorder_user_id FROM manuals JOIN work_occurrences ON work_occurrences.work_id = manuals.work_id JOIN recordings ON recordings.recording_id = work_occurrences.recording_id WHERE manuals.manual_id = ? ORDER BY work_occurrences.start_offset_seconds ASC, recordings.started_at ASC LIMIT 1",
			)
			.bind(manualId)
			.first<{ recorder_user_id: string }>();
		return row === null ? null : (row.recorder_user_id as UserId);
	},
});
