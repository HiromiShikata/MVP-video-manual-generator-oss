import { describe, expect, it } from "vitest";
import { toUserEditForm } from "./toUserEditForm";

describe("toUserEditForm", () => {
	it("maps role, organization-position, and viewable organization assignments", () => {
		expect(
			toUserEditForm({
				userId: "user-1",
				displayName: "Alice",
				loginEmail: "alice@example.test",
				accountStatus: "active",
				roleIds: ["role-1"],
				userOrganizationPositions: [
					{ organizationId: "organization-1", positionId: "position-1" },
				],
				userOrganizations: [{ organizationId: "organization-2" }],
			}),
		).toEqual({
			userId: "user-1",
			accountStatus: "active",
			roleIds: ["role-1"],
			userOrganizationPositions: [
				{ organizationId: "organization-1", positionId: "position-1" },
			],
			userOrganizations: [{ organizationId: "organization-2" }],
		});
	});

	it("maps a missing viewable organization list to an empty list", () => {
		expect(
			toUserEditForm({
				userId: "user-2",
				displayName: "Bob",
				loginEmail: "bob@example.test",
				accountStatus: "stopped",
				roleIds: [],
				userOrganizationPositions: [],
			}),
		).toEqual({
			userId: "user-2",
			accountStatus: "stopped",
			roleIds: [],
			userOrganizationPositions: [],
			userOrganizations: [],
		});
	});
});
