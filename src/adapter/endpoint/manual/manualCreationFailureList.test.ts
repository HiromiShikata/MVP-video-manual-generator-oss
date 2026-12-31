import { describe, expect, it, vi } from "vitest";
import type { TenantId, UserId } from "../../../domain/shared/ids";
import type { User } from "../../../domain/user/User";
import { MANUAL_REGENERATION_FAILURE_FEATURE_FLAG } from "../../../featureFlags";
import type { ManualEndpointDependencies } from "./manualEndpoint";
import { handleManualRequest } from "./manualEndpoint";

const viewer: User = {
	userId: "user-1" as UserId,
	tenantId: "tenant-1" as TenantId,
	displayName: "Viewer",
	loginEmail: "viewer@example.test",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
};

const failures = [
	{ workId: "work-1", workName: "経費精算", reason: "unexpectedError" },
];

const createDependencies = (input: {
	flags: string[];
	currentViewer: User | null;
}) => {
	const listManualCreationFailuresByTenantId = vi.fn(async () => failures);
	const viewerResolver = vi.fn(async () => input.currentViewer);
	return {
		listManualCreationFailuresByTenantId,
		viewerResolver,
		dependencies: {
			viewerResolver,
			featureFlags: new Set(input.flags),
			manualGenerationFailureRepository: {
				listManualCreationFailuresByTenantId,
			},
		} as unknown as ManualEndpointDependencies,
	};
};

const request = () =>
	new Request("https://app.test/api/manual-creation-failures");

describe("GET /api/manual-creation-failures", () => {
	it("returns the failures of the viewer tenant when the flag is on", async () => {
		const { dependencies, listManualCreationFailuresByTenantId } =
			createDependencies({
				flags: [MANUAL_REGENERATION_FAILURE_FEATURE_FLAG],
				currentViewer: viewer,
			});

		const response = await handleManualRequest(request(), dependencies);

		expect(response?.status).toBe(200);
		await expect(response?.json()).resolves.toEqual(failures);
		expect(listManualCreationFailuresByTenantId).toHaveBeenCalledWith({
			tenantId: "tenant-1",
		});
	});

	it("is not handled when the flag is off", async () => {
		const { dependencies, viewerResolver } = createDependencies({
			flags: [],
			currentViewer: viewer,
		});

		await expect(
			handleManualRequest(request(), dependencies),
		).resolves.toBeNull();
		expect(viewerResolver).not.toHaveBeenCalled();
	});

	it("rejects a signed-out request", async () => {
		const { dependencies } = createDependencies({
			flags: [MANUAL_REGENERATION_FAILURE_FEATURE_FLAG],
			currentViewer: null,
		});

		const response = await handleManualRequest(request(), dependencies);

		expect(response?.status).toBe(401);
	});
});
