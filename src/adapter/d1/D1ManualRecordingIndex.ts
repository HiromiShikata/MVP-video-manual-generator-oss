import type { ManualRecordingIndex } from "../../usecase/manual/manualPorts";
import type { D1Like } from "./D1Like";

type RecordingIdRow = {
	recording_id: string;
};

export class D1ManualRecordingIndex implements ManualRecordingIndex {
	constructor(private readonly db: D1Like) {}

	async listRecordingIdsByWorkId(input: { workId: string }): Promise<string[]> {
		const result = await this.db
			.prepare(
				"SELECT recording_id FROM work_occurrences WHERE work_id = ? GROUP BY recording_id ORDER BY MIN(start_offset_seconds) ASC",
			)
			.bind(input.workId)
			.all<RecordingIdRow>();
		return result.results.map((row) => row.recording_id);
	}
}
