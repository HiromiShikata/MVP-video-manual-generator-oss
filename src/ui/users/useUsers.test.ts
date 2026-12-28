import { describe, expect, it } from "vitest";
import { mapUsersToRows } from "./useUsers";

describe("mapUsersToRows", () => {
	it("maps API user additions to a UserRow", () => {
		expect(
			mapUsersToRows([
				{
					displayName: "Alice",
					loginEmail: "alice@example.com",
					organizationNames: ["Sales"],
					positionNames: ["Manager"],
					roleName: "Owner",
					todayUsageCount: 7,
					accountStatus: "active",
				},
			]),
		).toEqual([
			{
				displayName: "Alice",
				loginEmail: "alice@example.com",
				organizationNames: ["Sales"],
				positionNames: ["Manager"],
				roleName: "Owner",
				todayUsageCount: 7,
				accountStatus: "active",
			},
		]);
	});
});
