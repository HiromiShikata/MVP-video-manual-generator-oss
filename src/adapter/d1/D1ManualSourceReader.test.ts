import { describe, expect, it } from "vitest";
import type { D1Like } from "./D1Like";
import { D1ManualSourceReader } from "./D1ManualSourceReader";

describe("D1ManualSourceReader", () => {
	it("combines the conversation and recording ranges for a work", async () => {
		let queryNumber = 0;
		const database: D1Like = {
			prepare: () => ({
				bind: () => ({
					all: async <T>() => {
						queryNumber += 1;
						return queryNumber === 1
							? {
									results: [
										{
											speaker: "user",
											message_text: "Open the report",
											spoken_at: "2026-12-24T00:00:00Z",
										},
									] as T[],
								}
							: {
									results: [
										{
											recording_id: "recording-1",
											start_offset_seconds: 4,
											end_offset_seconds: 12,
										},
									] as T[],
								};
					},
					run: async () => ({}),
					first: async <T>() => null as T | null,
				}),
			}),
		};
		await expect(
			new D1ManualSourceReader(database).readManualSource({ workId: "work-1" }),
		).resolves.toEqual({
			messages: [
				{
					speaker: "user",
					messageText: "Open the report",
					spokenAt: "2026-12-24T00:00:00Z",
				},
			],
			occurrences: [
				{
					recordingId: "recording-1",
					startOffsetSeconds: 4,
					endOffsetSeconds: 12,
				},
			],
		});
	});
});
