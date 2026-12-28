import { describe, expect, it } from "vitest";
import type { D1Like } from "./D1Like";
import { D1ManualRecordingIndex } from "./D1ManualRecordingIndex";

describe("D1ManualRecordingIndex", () => {
	it("returns recording ids in their source order", async () => {
		const database: D1Like = {
			prepare: () => ({
				bind: () => ({
					all: async <T>() => ({
						results: [
							{ recording_id: "recording-2" },
							{ recording_id: "recording-1" },
						] as T[],
					}),
					run: async () => ({}),
					first: async <T>() => null as T | null,
				}),
			}),
		};
		await expect(
			new D1ManualRecordingIndex(database).listRecordingIdsByWorkId({
				workId: "work-1",
			}),
		).resolves.toEqual(["recording-2", "recording-1"]);
	});
});
