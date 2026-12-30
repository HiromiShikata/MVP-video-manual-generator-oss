import { describe, expect, it } from "vitest";
import type { Position } from "../position/Position";
import type { PermissionCode, Role } from "../role/Role";
import type { PositionId, RoleId, TenantId, UserId } from "../shared/ids";
import type { User } from "../user/User";
import {
	canAnswerManualQuestion,
	canAskManualQuestion,
	canConfirmSkillAssessment,
	canExportProficiency,
	canRegisterSkill,
	canRequestSkillSharing,
	canViewSkillProficiencyOf,
} from "./skillProficiencyPermission";

const tenantId = "tenant-1" as TenantId;

const roleWith = (
	roleId: string,
	permissionCodes: PermissionCode[],
	roleTenantId: TenantId | null = tenantId,
): Role => ({
	roleId: roleId as RoleId,
	roleKind: "tenantDefined",
	tenantId: roleTenantId,
	roleName: roleId,
	permissionCodes,
});

const managerRole = roleWith("manager-role", [
	"manageProficiency",
	"exportProficiency",
]);
const exporterRole = roleWith("exporter-role", ["exportProficiency"]);
const plainRole = roleWith("plain-role", ["shareKnowledge"]);
const superUserRole: Role = {
	roleId: "super-user-role" as RoleId,
	roleKind: "superUser",
	tenantId: null,
	roleName: "SuperAdmin",
	permissionCodes: [
		"manageProficiency",
		"exportProficiency",
		"viewAcrossOrganizations",
	],
};
const roles = [managerRole, exporterRole, plainRole, superUserRole];

const seniorPosition: Position = {
	positionId: "senior" as PositionId,
	tenantId,
	positionRank: 2,
};
const juniorPosition: Position = {
	positionId: "junior" as PositionId,
	tenantId,
	positionRank: 1,
};
const positions = [seniorPosition, juniorPosition];

const user = (
	userId: string,
	roleId: string,
	positionId: string | null,
	overrides: Partial<User> = {},
): User => ({
	userId: userId as UserId,
	tenantId,
	displayName: userId,
	loginEmail: `${userId}@example.com`,
	roleIds: [roleId as RoleId],
	userOrganizations: [],
	userOrganizationPositions:
		positionId === null
			? []
			: [
					{
						userId: userId as UserId,
						organizationId: "org-1",
						positionId: positionId as PositionId,
					},
				],
	accountStatus: "active",
	...overrides,
});

const manager = user("manager", "manager-role", "senior");
const exporter = user("exporter", "exporter-role", null);
const plain = user("plain", "plain-role", "senior");
const staff = user("staff", "plain-role", "junior");
const otherCompanyManager = user("other", "manager-role", "senior", {
	tenantId: "tenant-2" as TenantId,
});
const stoppedManager = user("stopped", "manager-role", "senior", {
	accountStatus: "stopped",
});
const outsideBranch = user("outside", "plain-role", null);
const superAdmin = user("super", "super-user-role", null);
const otherCompanySuperAdmin = user("other-super", "super-user-role", null, {
	tenantId: "tenant-2" as TenantId,
});
const otherCompanyStaff = user("outsider", "plain-role", "junior", {
	tenantId: "tenant-2" as TenantId,
});

describe("skill proficiency permissions", () => {
	it.each([
		{
			title: "manager can register a skill",
			check: () => canRegisterSkill({ viewer: manager, roles }),
			expected: true,
		},
		{
			title: "exporter cannot register a skill",
			check: () => canRegisterSkill({ viewer: exporter, roles }),
			expected: false,
		},
		{
			title: "stopped manager cannot register a skill",
			check: () => canRegisterSkill({ viewer: stoppedManager, roles }),
			expected: false,
		},
		{
			title: "manager can export",
			check: () => canExportProficiency({ viewer: manager, roles }),
			expected: true,
		},
		{
			title: "exporter can export",
			check: () => canExportProficiency({ viewer: exporter, roles }),
			expected: true,
		},
		{
			title: "plain role cannot export",
			check: () => canExportProficiency({ viewer: plain, roles }),
			expected: false,
		},
		{
			title: "manager can confirm the level of a person in range",
			check: () =>
				canConfirmSkillAssessment({
					viewer: manager,
					assessedUser: staff,
					positions,
					roles,
				}),
			expected: true,
		},
		{
			title: "nobody can confirm their own level",
			check: () =>
				canConfirmSkillAssessment({
					viewer: manager,
					assessedUser: manager,
					positions,
					roles,
				}),
			expected: false,
		},
		{
			title: "manager cannot confirm a person outside the visible range",
			check: () =>
				canConfirmSkillAssessment({
					viewer: manager,
					assessedUser: outsideBranch,
					positions,
					roles,
				}),
			expected: false,
		},
		{
			title: "manager of another company cannot confirm a person here",
			check: () =>
				canConfirmSkillAssessment({
					viewer: otherCompanyManager,
					assessedUser: staff,
					positions,
					roles,
				}),
			expected: false,
		},
		{
			title: "SuperAdmin of another company cannot see a person here",
			check: () =>
				canViewSkillProficiencyOf({
					viewer: otherCompanySuperAdmin,
					target: staff,
					positions,
					roles,
				}),
			expected: false,
		},
		{
			title: "SuperAdmin in the same company may see every person there",
			check: () =>
				canViewSkillProficiencyOf({
					viewer: superAdmin,
					target: outsideBranch,
					positions,
					roles,
				}),
			expected: true,
		},
		{
			title: "a person of another company is outside the visible range",
			check: () =>
				canViewSkillProficiencyOf({
					viewer: manager,
					target: otherCompanyStaff,
					positions,
					roles,
				}),
			expected: false,
		},
		{
			title: "manager can request sharing from a person in range",
			check: () =>
				canRequestSkillSharing({
					viewer: manager,
					recipient: staff,
					positions,
					roles,
				}),
			expected: true,
		},
		{
			title: "manager cannot request sharing from themselves",
			check: () =>
				canRequestSkillSharing({
					viewer: manager,
					recipient: manager,
					positions,
					roles,
				}),
			expected: false,
		},
		{
			title: "plain role cannot request sharing",
			check: () =>
				canRequestSkillSharing({
					viewer: plain,
					recipient: staff,
					positions,
					roles,
				}),
			expected: false,
		},
		{
			title: "a person who shared the work can answer its manual question",
			check: () =>
				canAnswerManualQuestion({
					viewer: staff,
					roles,
					sharerUserIds: ["staff"],
				}),
			expected: true,
		},
		{
			title: "a person who did not share cannot answer a manual question",
			check: () =>
				canAnswerManualQuestion({
					viewer: plain,
					roles,
					sharerUserIds: ["staff"],
				}),
			expected: false,
		},
		{
			title: "a manager can answer a manual question without having shared",
			check: () =>
				canAnswerManualQuestion({
					viewer: manager,
					roles,
					sharerUserIds: [],
				}),
			expected: true,
		},
	])("$title", ({ check, expected }) => {
		expect(check()).toEqual(expected);
	});

	it.each([
		{
			title: "an active viewer of the manual's tenant can ask a question",
			viewer: manager,
			expected: true,
		},
		{
			title: "an inactive viewer of the manual's tenant cannot ask a question",
			viewer: stoppedManager,
			expected: false,
		},
		{
			title: "an active viewer of another tenant cannot ask a question",
			viewer: otherCompanyManager,
			expected: false,
		},
	])("$title", ({ viewer, expected }) => {
		expect(canAskManualQuestion({ viewer, manualTenantId: tenantId })).toEqual(
			expected,
		);
	});
});
