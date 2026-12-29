import { describe, expect, it } from "vitest";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { D1Like } from "./D1Like";
import { D1WorkSharingRequestRepository } from "./D1WorkSharingRequestRepository";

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
const domain: WorkSharingRequest = {
	workSharingRequestId: "request-1",
	recipientUserId: "recipient",
	workId: "work-1",
	deliveredAt: "2026-12-23T09:00:00Z",
	estimatedRequiredMinutes: 10,
	requestStatus: "shared",
};
const row = {
	work_sharing_request_id: "request-1",
	recipient_user_id: "recipient",
	work_id: "work-1",
	delivered_at: "2026-12-23T09:00:00Z",
	estimated_required_minutes: 10,
	request_status: "shared",
};
describe("D1WorkSharingRequestRepository", () => {
	it("maps rows and returns null when missing", async () => {
		const db = new FakeD1();
		const repo = new D1WorkSharingRequestRepository(db);
		db.rows = [row];
		expect(
			await repo.findWorkSharingRequestById({
				workSharingRequestId: "request-1",
			}),
		).toEqual(domain);
		db.rows = [];
		expect(
			await repo.findWorkSharingRequestById({
				workSharingRequestId: "missing",
			}),
		).toBeNull();
		expect(db.calls[0].query).toContain("work_sharing_requests");
		expect(db.calls[0].values).toEqual(["request-1"]);
	});
	it("binds save values in domain order", async () => {
		const db = new FakeD1();
		await new D1WorkSharingRequestRepository(db).saveWorkSharingRequest(domain);
		expect(db.calls[0].values).toEqual([
			"request-1",
			"recipient",
			"work-1",
			"2026-12-23T09:00:00Z",
			10,
			"shared",
		]);
		expect(db.calls[0].query).toContain("INSERT");
	});
});
