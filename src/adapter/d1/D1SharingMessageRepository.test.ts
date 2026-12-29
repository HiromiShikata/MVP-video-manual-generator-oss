import { describe, expect, it } from "vitest";
import type { SharingMessage } from "../../domain/sharing/SharingMessage";
import type { D1Like } from "./D1Like";
import { D1SharingMessageRepository } from "./D1SharingMessageRepository";

class FakeD1 implements D1Like {
	calls: { query: string; values: unknown[]; method: string }[] = [];
	rows: Record<string, unknown>[] = [];
	prepare(query: string) {
		return {
			bind: (...values: unknown[]) => {
				const record = { query, values, method: "" };
				this.calls.push(record);
				return {
					run: async () => {
						record.method = "run";
						return {};
					},
					all: async <T>() => {
						record.method = "all";
						return { results: this.rows as T[] };
					},
					first: async <T>() => {
						record.method = "first";
						return (this.rows[0] as T | null) ?? null;
					},
				};
			},
		};
	}
}
const domain: SharingMessage = {
	workSharingSessionId: "session-1",
	speaker: "user",
	messageText: "hello",
	spokenAt: "2026-12-23T10:00:00Z",
};
const row = {
	work_sharing_session_id: "session-1",
	speaker: "user",
	message_text: "hello",
	spoken_at: "2026-12-23T10:00:00Z",
};
describe("D1SharingMessageRepository", () => {
	it("maps rows and binds save order", async () => {
		const db = new FakeD1();
		const repo = new D1SharingMessageRepository(db);
		db.rows = [row];
		expect(
			await repo.listSharingMessagesBySessionId({
				workSharingSessionId: "session-1",
			}),
		).toEqual([domain]);
		expect(db.calls[0].values).toEqual(["session-1"]);
		await repo.saveSharingMessage(domain);
		expect(db.calls[1].values).toEqual([
			"session-1",
			"user",
			"hello",
			"2026-12-23T10:00:00Z",
		]);
	});
});
