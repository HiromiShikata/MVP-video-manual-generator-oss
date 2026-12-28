import { describe, expect, it } from "vitest";
import type { OrganizationId, PositionId, UserId } from "../shared/ids";
import type { UserOrganizationPosition } from "./UserOrganizationPosition";

describe("UserOrganizationPosition", () => {
	it("keeps the user, organization, and position identity fields", () => {
		const userOrganizationPosition: UserOrganizationPosition = {
			userId: "user-1" as UserId,
			organizationId: "organization-1" as OrganizationId,
			positionId: "position-1" as PositionId,
		};

		expect(userOrganizationPosition).toEqual({
			userId: "user-1",
			organizationId: "organization-1",
			positionId: "position-1",
		});
	});
});
