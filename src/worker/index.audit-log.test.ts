import { describe, expect, it, vi } from "vitest";
import type { AuditLogEntry } from "../domain/auditLog/AuditLogEntry";
import type { TenantId, UserId } from "../domain/shared/ids";
import worker from "./index";

const savedEntries = vi.hoisted(() => [] as AuditLogEntry[]);
const applicationRequest = vi.hoisted(() => vi.fn());
const auditLogRequest = vi.hoisted(() => vi.fn().mockResolvedValue(null));
const workListRequest = vi.hoisted(() => vi.fn().mockResolvedValue(null));
const recordingRequest = vi.hoisted(() => vi.fn().mockResolvedValue(null));
const auditRepository = vi.hoisted(() => ({
	saveAuditLogEntry: vi.fn(async (entry: AuditLogEntry) => {
		savedEntries.push(entry);
	}),
	listAuditLogEntries: vi.fn(),
	listAuditLogOperations: vi.fn(),
}));

vi.mock("../application/handleRequest", () => ({
	handleRequest: applicationRequest,
}));
vi.mock("../adapter/d1/D1AuditLogEntryRepository", () => ({
	D1AuditLogEntryRepository: class {
		saveAuditLogEntry(entry: AuditLogEntry) {
			return auditRepository.saveAuditLogEntry(entry);
		}
	},
}));
vi.mock("../adapter/endpoint/auditLog/auditLogEndpoint", () => ({
	handleAuditLogRequest: auditLogRequest,
}));
vi.mock("../adapter/endpoint/workList/workListEndpoint", () => ({
	handleWorkListRequest: workListRequest,
}));
vi.mock("../adapter/endpoint/recording/recordingEndpoint", () => ({
	handleRecordingRequest: recordingRequest,
}));

const user = {
	userId: "user-1" as UserId,
	tenantId: "tenant-1" as TenantId,
	roleIds: [],
	displayName: "Owner",
	loginEmail: "owner@example.com",
	userOrganizationPositions: [],
	accountStatus: "active",
};

const requestFor = (method: string, body?: unknown) =>
	new Request("https://example.test/api/sessions", {
		method,
		...(body === undefined ? {} : { body: JSON.stringify(body) }),
		headers: {
			...(body === undefined ? {} : { "content-type": "application/json" }),
			"cf-connecting-ip": "198.51.100.2",
		},
	});

describe("worker audit-log session recording", () => {
	it.each([
		{
			label: "successful sign-in",
			method: "POST",
			body: { loginEmail: user.loginEmail, password: "correct-password" },
			responseStatus: 201,
			viewer: null,
			expectedEntry: {
				tenantId: user.tenantId,
				actorUserId: user.userId,
				operation: "POST /api/sessions",
				result: "succeeded",
				clientIpAddress: "198.51.100.2",
			},
		},
		{
			label: "failed sign-in for a known user",
			method: "POST",
			body: { loginEmail: user.loginEmail, password: "wrong-password" },
			responseStatus: 401,
			viewer: null,
			expectedEntry: {
				tenantId: user.tenantId,
				actorUserId: user.userId,
				operation: "POST /api/sessions",
				result: "failed",
			},
		},
		{
			label: "failed sign-in for an unknown user",
			method: "POST",
			body: { loginEmail: "unknown@example.com", password: "wrong-password" },
			responseStatus: 401,
			viewer: null,
			expectedEntry: {
				tenantId: null,
				actorUserId: null,
				operation: "POST /api/sessions",
				result: "failed",
			},
		},
		{
			label: "sign-out",
			method: "DELETE",
			responseStatus: 204,
			viewer: user,
			expectedEntry: {
				tenantId: user.tenantId,
				actorUserId: user.userId,
				operation: "DELETE /api/sessions",
				result: "succeeded",
			},
		},
	])(
		"records exactly one entry for $label when audit-log is enabled",
		async ({ method, body, responseStatus, viewer, expectedEntry }) => {
			savedEntries.length = 0;
			auditRepository.saveAuditLogEntry.mockClear();
			applicationRequest.mockImplementationOnce(
				async (
					request: Request,
					dependencies: { auditLogEntryRepository?: typeof auditRepository },
				) => {
					if (method === "POST") {
						const requestBody = (await request.clone().json()) as {
							loginEmail: string;
						};
						const knownUser = requestBody.loginEmail === user.loginEmail;
						await dependencies.auditLogEntryRepository?.saveAuditLogEntry({
							auditLogEntryId: "entry-1",
							tenantId: knownUser ? user.tenantId : null,
							actorUserId: knownUser ? user.userId : null,
							operation: "POST /api/sessions",
							targetKind: null,
							targetId: null,
							result: responseStatus === 201 ? "succeeded" : "failed",
							occurredAt: "2026-12-29T00:00:00Z" as never,
							clientIpAddress: "198.51.100.2",
						});
					}
					if (method === "DELETE" && viewer !== null) {
						await dependencies.auditLogEntryRepository?.saveAuditLogEntry({
							auditLogEntryId: "entry-1",
							tenantId: viewer.tenantId,
							actorUserId: viewer.userId,
							operation: "DELETE /api/sessions",
							targetKind: null,
							targetId: null,
							result: "succeeded",
							occurredAt: "2026-12-29T00:00:00Z" as never,
							clientIpAddress: "198.51.100.2",
						});
					}
					return new Response(null, { status: responseStatus });
				},
			);
			const request = requestFor(method, body);
			const response = await worker.fetch(request, {
				DB: {} as never,
				FEATURE_FLAGS: "audit-log",
				viewerResolver: async () => viewer,
			} as never);

			expect(response.status).toBe(responseStatus);
			expect(savedEntries).toHaveLength(1);
			expect(savedEntries[0]).toEqual(expect.objectContaining(expectedEntry));
		},
	);

	it.each([
		{
			label: "successful sign-in",
			method: "POST",
			body: { loginEmail: user.loginEmail, password: "correct-password" },
			responseStatus: 201,
			viewer: null,
		},
		{
			label: "failed sign-in",
			method: "POST",
			body: { loginEmail: user.loginEmail, password: "wrong-password" },
			responseStatus: 401,
			viewer: null,
		},
		{
			label: "unknown-user sign-in",
			method: "POST",
			body: { loginEmail: "unknown@example.com", password: "wrong-password" },
			responseStatus: 401,
			viewer: null,
		},
		{
			label: "sign-out",
			method: "DELETE",
			body: undefined,
			responseStatus: 204,
			viewer: user,
		},
	])(
		"does not record $label when audit-log is disabled",
		async ({ method, body, responseStatus, viewer }) => {
			savedEntries.length = 0;
			applicationRequest.mockImplementationOnce(
				async () => new Response(null, { status: responseStatus }),
			);
			const response = await worker.fetch(requestFor(method, body), {
				DB: {} as never,
				FEATURE_FLAGS: "",
				viewerResolver: async () => viewer,
			} as never);

			expect(response.status).toBe(responseStatus);
			expect(savedEntries).toHaveLength(0);
		},
	);
});
