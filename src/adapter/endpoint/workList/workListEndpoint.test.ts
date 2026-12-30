import { describe, expect, it, vi } from "vitest";
import type {
	RecordingRepository,
	UserDirectory,
} from "@/domain/usecase/ports";
import type { User } from "@/domain/user/User";
import type { WorkListRepository } from "../../../usecase/workList/workListPorts";
import type { WorkListEndpointDependencies } from "./workListEndpoint";
import { handleWorkListRequest } from "./workListEndpoint";

const workListGet = vi.hoisted(() => vi.fn());
vi.mock("../../../usecase/workList/WorkListGetUseCase", () => ({
	WorkListGetUseCase: workListGet,
}));

const viewer: User = {
	userId: "user" as User["userId"],
	tenantId: "tenant" as User["tenantId"],
	displayName: "User",
	loginEmail: "user@example.test",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
};

const dependencies = (
	resolvedViewer: User | null = viewer,
): WorkListEndpointDependencies => {
	const workListRepository: WorkListRepository = {
		readLatestWorkAnalysis: async () => null,
		listManualStatusesByWorkName: async () => [],
	};
	const recordingRepository: RecordingRepository = {
		listRecordingsByRecorderUserIds: async () => [],
		listAllRecordings: async () => [],
		findRecordingById: async () => null,
		save: async () => undefined,
	};
	const userDirectory: UserDirectory = {
		findUserById: async () => null,
		listUsersByTenantId: async () => [],
		listPositionsByTenantId: async () => [],
		listRolesByTenantId: async () => [],
		listSuperUserRoles: async () => [],
	};
	return {
		viewerResolver: vi.fn().mockResolvedValue(resolvedViewer),
		workListRepository,
		recordingRepository,
		userDirectory,
	};
};

describe("handleWorkListRequest", () => {
	it("returns null for paths and methods outside the work list contract", async () => {
		expect(
			await handleWorkListRequest(
				new Request("https://example.test/other", { method: "GET" }),
				dependencies(),
			),
		).toBeNull();
		expect(
			await handleWorkListRequest(
				new Request("https://example.test/api/works", { method: "POST" }),
				dependencies(),
			),
		).toBeNull();
	});

	it("returns 401 when the viewer cannot be resolved", async () => {
		const response = await handleWorkListRequest(
			new Request("https://example.test/api/works", { method: "GET" }),
			dependencies(null),
		);

		expect(response?.status).toBe(401);
		expect(await response?.json()).toEqual({ error: "unauthenticated" });
	});

	it("maps forbidden and analyzed use-case results to the HTTP contract", async () => {
		const useCaseDependencies = dependencies();
		workListGet.mockReturnValueOnce(
			vi.fn().mockResolvedValue({ status: "forbidden" }),
		);
		workListGet.mockReturnValueOnce(
			vi.fn().mockResolvedValue({
				status: "analyzed",
				analyzedAt: "2026-12-23T09:00:00Z",
				analyzedRecordingDayCount: 3,
				recorderCount: 1,
				rows: [],
			}),
		);
		const request = new Request("https://example.test/api/works", {
			method: "GET",
		});
		const forbidden = await handleWorkListRequest(request, useCaseDependencies);

		expect(forbidden?.status).toBe(403);
		expect(await forbidden?.json()).toEqual({ error: "viewerNotActive" });
		const analyzed = await handleWorkListRequest(request, useCaseDependencies);

		expect(analyzed?.status).toBe(200);
		expect(await analyzed?.json()).toEqual({
			status: "analyzed",
			analyzedAt: "2026-12-23T09:00:00Z",
			analyzedRecordingDayCount: 3,
			recorderCount: 1,
			rows: [],
		});
	});
});
