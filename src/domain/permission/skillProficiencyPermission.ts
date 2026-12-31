import {
	canViewManual,
	type ManualVisibilityInput,
} from "../manual/canViewManual";
import type { Position } from "../position/Position";
import type { PermissionCode, Role } from "../role/Role";
import type { User } from "../user/User";
import { canViewRecording } from "./canViewRecording";

const hasPermissionCode = (
	viewer: User,
	roles: Role[],
	permissionCode: PermissionCode,
): boolean =>
	viewer.accountStatus === "active" &&
	roles.some(
		(role) =>
			role.roleId !== undefined &&
			viewer.roleIds.includes(role.roleId) &&
			(role.tenantId === null || role.tenantId === viewer.tenantId) &&
			role.permissionCodes.includes(permissionCode),
	);

export const canViewSkillProficiencyOf = ({
	viewer,
	target,
	positions,
	roles,
}: {
	viewer: User;
	target: User;
	positions: Position[];
	roles: Role[];
}): boolean =>
	viewer.accountStatus === "active" &&
	viewer.tenantId === target.tenantId &&
	canViewRecording({ viewer, recorder: target, positions, roles });

export const canViewSkillOrganization = ({
	viewer,
	organizationId,
	people,
	positions,
	roles,
}: {
	viewer: User;
	organizationId: string;
	people: User[];
	positions: Position[];
	roles: Role[];
}): boolean =>
	viewer.userOrganizations?.some(
		(membership) => membership.organizationId === organizationId,
	) === true ||
	viewer.userOrganizationPositions.some(
		(position) => position.organizationId === organizationId,
	) ||
	people.some(
		(person) =>
			person.userId !== viewer.userId &&
			canViewSkillProficiencyOf({
				viewer,
				target: {
					...person,
					userOrganizationPositions: person.userOrganizationPositions.filter(
						(position) => position.organizationId === organizationId,
					),
					userOrganizations: (person.userOrganizations ?? []).filter(
						(membership) => membership.organizationId === organizationId,
					),
				},
				positions,
				roles,
			}),
	);

export const canRegisterSkill = ({
	viewer,
	roles,
}: {
	viewer: User;
	roles: Role[];
}): boolean => hasPermissionCode(viewer, roles, "manageProficiency");

export const canConfirmSkillAssessment = ({
	viewer,
	assessedUser,
	positions,
	roles,
}: {
	viewer: User;
	assessedUser: User;
	positions: Position[];
	roles: Role[];
}): boolean =>
	viewer.userId !== assessedUser.userId &&
	hasPermissionCode(viewer, roles, "manageProficiency") &&
	canViewSkillProficiencyOf({ viewer, target: assessedUser, positions, roles });

export const canRequestSkillSharing = ({
	viewer,
	recipient,
	positions,
	roles,
}: {
	viewer: User;
	recipient: User;
	positions: Position[];
	roles: Role[];
}): boolean =>
	viewer.userId !== recipient.userId &&
	hasPermissionCode(viewer, roles, "manageProficiency") &&
	canViewSkillProficiencyOf({ viewer, target: recipient, positions, roles });

export const canExportProficiency = ({
	viewer,
	roles,
}: {
	viewer: User;
	roles: Role[];
}): boolean => hasPermissionCode(viewer, roles, "exportProficiency");

export const canAnswerManualQuestion = ({
	viewer,
	roles,
	sharerUserIds,
}: {
	viewer: User;
	roles: Role[];
	sharerUserIds: readonly string[];
}): boolean =>
	viewer.accountStatus === "active" &&
	(sharerUserIds.includes(viewer.userId) ||
		hasPermissionCode(viewer, roles, "manageProficiency"));

export const canAskManualQuestion = ({
	viewer,
	manualTenantId,
}: ManualVisibilityInput): boolean => canViewManual({ viewer, manualTenantId });
