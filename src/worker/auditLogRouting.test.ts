import { describe, expect, it, vi } from "vitest";
import worker from "./index";

const workListRequest = vi.hoisted(() => vi.fn().mockResolvedValue(null));
const recordingRequest = vi.hoisted(() => vi.fn().mockResolvedValue(null));
const manualRequest = vi.hoisted(() => vi.fn().mockResolvedValue(null));
const sharingRoute = vi.hoisted(() => vi.fn().mockResolvedValue(null));
const auditLogRequest = vi.hoisted(() => vi.fn().mockResolvedValue(null));
const applicationRequest = vi.hoisted(() => vi.fn().mockResolvedValue(null));
const recordDataChangeAuditLog = vi.hoisted(() =>
	vi.fn().mockResolvedValue(undefined),
);

vi.mock("../adapter/endpoint/workList/workListEndpoint", () => ({
	handleWorkListRequest: workListRequest,
}));
vi.mock("../adapter/endpoint/recording/recordingEndpoint", () => ({
	handleRecordingRequest: recordingRequest,
}));
vi.mock("../adapter/endpoint/manual/manualEndpoint", () => ({
	handleManualRequest: manualRequest,
}));
vi.mock("./manualEndpointDependencies", () => ({
	createManualEndpointDependencies: vi.fn(() => ({})),
}));
vi.mock("./sharingRoutes", () => ({ handleSharingRoute: sharingRoute }));
vi.mock("../adapter/endpoint/auditLog/auditLogEndpoint", () => ({
	handleAuditLogRequest: auditLogRequest,
}));
vi.mock("../application/handleRequest", () => ({
	handleRequest: applicationRequest,
}));
vi.mock("./auditLogRecording", () => ({ recordDataChangeAuditLog }));

describe("audit-log worker routing", () => {
	it.each([
		{
			label: "work list",
			path: "/api/works",
			flags: "audit-log,work-list",
			handler: workListRequest,
		},
		{
			label: "recording",
			path: "/api/recordings",
			flags: "audit-log,recording",
			handler: recordingRequest,
		},
		{
			label: "sharing",
			path: "/api/work-sharing-requests",
			flags: "audit-log,work-sharing",
			handler: sharingRoute,
		},
		{
			label: "manual",
			path: "/api/manuals",
			flags: "audit-log,manual",
			handler: manualRequest,
		},
	])(
		"records a data-changing request even when the $label route returns early",
		async ({ path, flags, handler }) => {
			workListRequest.mockReset().mockResolvedValue(null);
			recordingRequest.mockReset().mockResolvedValue(null);
			manualRequest.mockReset().mockResolvedValue(null);
			sharingRoute.mockReset().mockResolvedValue(null);
			auditLogRequest.mockReset().mockResolvedValue(null);
			applicationRequest
				.mockReset()
				.mockResolvedValue(Response.json({ ok: true }, { status: 201 }));
			recordDataChangeAuditLog.mockClear();
			handler.mockResolvedValue(Response.json({ ok: true }, { status: 201 }));

			const response = await worker.fetch(
				new Request(`https://example.test${path}`, { method: "POST" }),
				{
					DB: {} as never,
					RECORDINGS: {} as never,
					FEATURE_FLAGS: flags,
					viewerResolver: vi.fn().mockResolvedValue(null),
					userDirectory: {} as never,
				} as never,
			);

			expect(response.status).toBe(201);
			expect(recordDataChangeAuditLog).toHaveBeenCalledTimes(1);
		},
	);
});
