import { describe, expect, it } from "vitest";
import type { WorkSharingSession } from "../../domain/sharing/WorkSharingSession";
import { WorkSharingRequestAlreadyHasSessionError } from "../../usecase/sharing/sharingPorts";
import type { D1Like } from "./D1Like";
import { D1WorkSharingSessionRepository } from "./D1WorkSharingSessionRepository";

class FakeD1 implements D1Like {
	calls: { query: string; values: unknown[]; method: string }[] = [];
	rows: Record<string, unknown>[] = [];
	runError: Error | null = null;
	prepare(query: string) {
		return {
			bind: (...values: unknown[]) => {
				const record = { query, values, method: "" };
				this.calls.push(record);
				return {
					run: async () => {
						record.method = "run";
						if (this.runError !== null) throw this.runError;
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
const domain: WorkSharingSession = {
	workSharingSessionId: "session-1",
	workSharingRequestId: "request-1",
	sharingMode: "voice",
	sharingMethod: "newScreenShare",
	startedAt: "2026-12-23T09:00:00Z",
	endedAt: null,
};
const row = {
	work_sharing_session_id: "session-1",
	work_sharing_request_id: "request-1",
	sharing_mode: "voice",
	sharing_method: "newScreenShare",
	started_at: "2026-12-23T09:00:00Z",
	ended_at: null,
};
describe("D1WorkSharingSessionRepository", () => {
	it("maps null and non-null endedAt and not-found", async () => {
		const db = new FakeD1();
		const repo = new D1WorkSharingSessionRepository(db);
		db.rows = [row];
		expect(
			await repo.findWorkSharingSessionById({
				workSharingSessionId: "session-1",
			}),
		).toEqual(domain);
		db.rows = [{ ...row, ended_at: "2026-12-23T10:00:00Z" }];
		expect(
			(
				await repo.findWorkSharingSessionById({
					workSharingSessionId: "session-1",
				})
			)?.endedAt,
		).toBe("2026-12-23T10:00:00Z");
		db.rows = [];
		expect(
			await repo.findWorkSharingSessionById({
				workSharingSessionId: "missing",
			}),
		).toBeNull();
	});
	it("finds a session by work sharing request id", async () => {
		const db = new FakeD1();
		const repo = new D1WorkSharingSessionRepository(db);
		db.rows = [row];
		expect(
			await repo.findWorkSharingSessionByWorkSharingRequestId({
				workSharingRequestId: "request-1",
			}),
		).toEqual(domain);
		expect(db.calls[0]).toMatchObject({
			query:
				"SELECT work_sharing_session_id, work_sharing_request_id, sharing_mode, sharing_method, started_at, ended_at FROM work_sharing_sessions WHERE work_sharing_request_id = ?",
			values: ["request-1"],
			method: "first",
		});
		db.rows = [];
		expect(
			await repo.findWorkSharingSessionByWorkSharingRequestId({
				workSharingRequestId: "missing",
			}),
		).toBeNull();
	});
	it("upserts a session and binds save values in order", async () => {
		const db = new FakeD1();
		await new D1WorkSharingSessionRepository(db).saveWorkSharingSession(domain);
		expect(db.calls[0].query).toContain("ON CONFLICT");
		expect(db.calls[0].query).not.toContain("OR REPLACE");
		expect(db.calls[0].values).toEqual([
			"session-1",
			"request-1",
			"voice",
			"newScreenShare",
			"2026-12-23T09:00:00Z",
			null,
		]);
	});
	it("maps a request conflict and rethrows other save errors", async () => {
		const cases = [
			{
				name: "request conflict",
				error: new Error(
					"UNIQUE constraint failed: work_sharing_sessions.work_sharing_request_id",
				),
				expected: WorkSharingRequestAlreadyHasSessionError,
			},
			{
				name: "other error",
				error: new Error("database unavailable"),
				expected: null,
			},
		] as const;
		for (const c of cases) {
			const db = new FakeD1();
			db.runError = c.error;
			const promise = new D1WorkSharingSessionRepository(
				db,
			).saveWorkSharingSession(domain);
			if (c.expected === null) await expect(promise).rejects.toBe(c.error);
			else await expect(promise).rejects.toBeInstanceOf(c.expected);
		}
	});
	it("deletes a session by id", async () => {
		const db = new FakeD1();
		await new D1WorkSharingSessionRepository(db).deleteWorkSharingSession({
			workSharingSessionId: "session-1",
		});
		expect(db.calls[0]).toMatchObject({
			query:
				"DELETE FROM work_sharing_sessions WHERE work_sharing_session_id = ?",
			values: ["session-1"],
		});
	});
});
