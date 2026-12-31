import { describe, expect, it } from "vitest";
import type { TenantId } from "../shared/ids";
import type { Role } from "./Role";
import {
	canCreateRoleWithPermissions,
	canGrantRole,
	type RoleGrantCaller,
	roleGrantCallerFrom,
} from "./RoleGrant";

const tenant = "tenant-1" as TenantId;

const owner: Role = {
	roleId: "owner",
	roleKind: "tenantAdministrator",
	tenantId: tenant,
	roleName: "Owner",
	permissionCodes: ["shareKnowledge", "registerUser"],
};
const superUser: Role = {
	roleId: "super",
	roleKind: "superUser",
	tenantId: null,
	roleName: "SuperAdmin",
	permissionCodes: [
		"shareKnowledge",
		"registerUser",
		"viewAcrossOrganizations",
	],
};
const registrar: Role = {
	roleId: "registrar",
	roleKind: "tenantDefined",
	tenantId: tenant,
	roleName: "Registrar",
	permissionCodes: ["registerUser"],
};
const viewer: Role = {
	roleId: "viewer",
	roleKind: "tenantDefined",
	tenantId: tenant,
	roleName: "Viewer",
	permissionCodes: ["viewAcrossOrganizations"],
};
const tenantDefinedWithOwnPermissions: Role = {
	roleId: "reviewer",
	roleKind: "tenantDefined",
	tenantId: tenant,
	roleName: "Reviewer",
	permissionCodes: ["registerUser"],
};

const callers: { label: string; caller: RoleGrantCaller }[] = [
	{ label: "Owner", caller: roleGrantCallerFrom([owner]) },
	{ label: "registrar only", caller: roleGrantCallerFrom([registrar]) },
	{ label: "SuperAdmin", caller: roleGrantCallerFrom([superUser]) },
];

describe("canGrantRole", () => {
	it.each([
		{ caller: "Owner", role: owner, expected: true },
		{ caller: "Owner", role: viewer, expected: true },
		{ caller: "Owner", role: superUser, expected: false },
		{ caller: "registrar only", role: owner, expected: false },
		{ caller: "registrar only", role: registrar, expected: true },
		{
			caller: "registrar only",
			role: tenantDefinedWithOwnPermissions,
			expected: true,
		},
		{ caller: "registrar only", role: viewer, expected: false },
		{ caller: "registrar only", role: superUser, expected: false },
		{ caller: "SuperAdmin", role: owner, expected: true },
		{ caller: "SuperAdmin", role: viewer, expected: true },
		{ caller: "SuperAdmin", role: superUser, expected: true },
	])(
		"lets $caller grant $role.roleName: $expected",
		({ caller, role, expected }) => {
			const found = callers.find((candidate) => candidate.label === caller);
			expect(found).toBeDefined();
			expect(canGrantRole(found?.caller as RoleGrantCaller, role)).toBe(
				expected,
			);
		},
	);
});

describe("canCreateRoleWithPermissions", () => {
	it.each([
		{
			caller: "Owner",
			permissionCodes: ["viewAcrossOrganizations"] as const,
			expected: true,
		},
		{
			caller: "registrar only",
			permissionCodes: ["registerUser"] as const,
			expected: true,
		},
		{
			caller: "registrar only",
			permissionCodes: ["viewAcrossOrganizations"] as const,
			expected: false,
		},
		{
			caller: "registrar only",
			permissionCodes: ["shareKnowledge", "registerUser"] as const,
			expected: false,
		},
		{ caller: "registrar only", permissionCodes: [] as const, expected: true },
		{
			caller: "SuperAdmin",
			permissionCodes: ["viewAcrossOrganizations"] as const,
			expected: true,
		},
	])(
		"lets $caller create a role with $permissionCodes: $expected",
		({ caller, permissionCodes, expected }) => {
			const found = callers.find((candidate) => candidate.label === caller);
			expect(
				canCreateRoleWithPermissions(
					found?.caller as RoleGrantCaller,
					permissionCodes,
				),
			).toBe(expected);
		},
	);
});
