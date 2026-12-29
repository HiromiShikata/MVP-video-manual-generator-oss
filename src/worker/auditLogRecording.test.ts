import { describe, expect, it, vi } from "vitest";
import type { AuditLogEntry } from "../domain/auditLog/AuditLogEntry";
import type { User } from "../domain/user/User";
import { recordDataChangeAuditLog } from "./auditLogRecording";

const viewer = {
	userId: "user-1",
	tenantId: "tenant-1",
	roleIds: [],
	displayName: "Owner",
	loginEmail: "owner@example.com",
	userOrganizationPositions: [],
	accountStatus: "active",
} as never;
const run = async (
	method: string,
	pathname: string,
	status = 201,
	currentViewer: User | null = viewer,
) => {
	const entries: AuditLogEntry[] = [];
	const response = new Response(null, { status });
	await recordDataChangeAuditLog({
		request: new Request(`https://example.test${pathname}`, {
			method,
			headers: { "cf-connecting-ip": "198.51.100.2" },
		}),
		response,
		viewer: currentViewer,
		auditLogEntryRepository: {
			saveAuditLogEntry: async (entry) => {
				entries.push(entry);
			},
			listAuditLogEntries: vi.fn(),
			listAuditLogOperations: vi.fn(),
		},
		now: () => "2026-12-28T00:00:00Z" as never,
		auditLogEntryIdOf: () => "entry-1",
	});
	return entries;
};

describe("recordDataChangeAuditLog", () => {
	it.each([
		["GET", "GET", "/api/users", 0, undefined],
		["HEAD", "HEAD", "/api/users", 0, undefined],
		["non-api", "POST", "/health", 0, undefined],
		["session", "POST", "/api/sessions", 0, undefined],
		["chunk", "PUT", "/api/recordings/r1/segments/2", 0, undefined],
		["audio chunk", "PUT", "/api/recordings/r1/audio/2", 0, undefined],
		["frame chunk", "PUT", "/api/recordings/r1/frames/2", 0, undefined],
		["recording start", "POST", "/api/recordings", 1, "POST /api/recordings"],
		[
			"recording stop",
			"POST",
			"/api/recordings/r1/stop",
			1,
			"POST /api/recordings/:id/stop",
		],
		["unauthenticated", "POST", "/api/users", 0, null, null],
		["failed response", "POST", "/api/users", 1, "POST /api/users"],
	])(
		"applies the %s rule",
		async (
			_label,
			method,
			path,
			count,
			expectedOperation,
			currentViewer: User | null = viewer,
		) => {
			const entries = await run(
				method,
				path,
				_label === "failed response" ? 400 : 201,
				currentViewer,
			);
			expect(entries).toHaveLength(count);
			if (count === 1)
				expect(entries[0]).toEqual(
					expect.objectContaining({
						auditLogEntryId: "entry-1",
						tenantId: "tenant-1",
						actorUserId: "user-1",
						operation: expectedOperation,
						result: _label === "failed response" ? "failed" : "succeeded",
						occurredAt: "2026-12-28T00:00:00Z",
						clientIpAddress: "198.51.100.2",
					}),
				);
		},
	);
	it("logs save failure and leaves the response unchanged", async () => {
		const error = new Error("save failed");
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		const response = new Response("original", { status: 418 });
		const repository = {
			saveAuditLogEntry: vi.fn().mockRejectedValue(error),
			listAuditLogEntries: vi.fn(),
			listAuditLogOperations: vi.fn(),
		};
		await expect(
			recordDataChangeAuditLog({
				request: new Request("https://example.test/api/users", {
					method: "POST",
				}),
				response,
				viewer,
				auditLogEntryRepository: repository,
				now: () => "2026-12-28T00:00:00Z" as never,
				auditLogEntryIdOf: () => "entry-1",
			}),
		).resolves.toBeUndefined();
		expect(consoleError).toHaveBeenCalledWith(error);
		expect(response.status).toBe(418);
		consoleError.mockRestore();
	});
});
