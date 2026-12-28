import { describe, expect, it } from "vitest";
import type { TenantId } from "../../domain/shared/ids";
import { D1UserDirectory } from "./D1UserDirectory";
import { fakeD1Database } from "./fakeD1Database";

const roleRows = [
	{
		role_id: "role-super",
		tenant_id: null,
		role_kind: "superUser",
		role_name: "SuperAdmin",
		permission_codes: "[]",
	},
	{
		role_id: "role-owner",
		tenant_id: "tenant-1",
		role_kind: "tenantAdministrator",
		role_name: "Owner",
		permission_codes: "[]",
	},
];

describe("D1UserDirectory", () => {
	it.each([
		{
			label: "the superuser roles among every role",
			expectedRoleKinds: ["superUser"],
		},
	])("lists $label", async ({ expectedRoleKinds }) => {
		const directory = new D1UserDirectory(
			fakeD1Database({ "SELECT * FROM roles": roleRows }),
		);

		const roles = await directory.listSuperUserRoles();

		expect(roles.map((role) => role.roleKind)).toEqual(expectedRoleKinds);
	});

	it("lists the roles of a tenant with the superuser roles that apply to every tenant", async () => {
		const directory = new D1UserDirectory(
			fakeD1Database({
				"SELECT * FROM roles WHERE tenant_id = ? OR tenant_id IS NULL":
					roleRows,
			}),
		);

		const roles = await directory.listRolesByTenantId("tenant-1" as TenantId);

		expect(roles.map((role) => role.roleId)).toEqual([
			"role-super",
			"role-owner",
		]);
	});
});
