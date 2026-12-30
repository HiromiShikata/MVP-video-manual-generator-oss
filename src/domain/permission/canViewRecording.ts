import type { Position } from "../position/Position";
import { canOutrankPosition } from "../position/Position";
import type { Role } from "../role/Role";
import type { User } from "../user/User";

export interface RecordingVisibilityInput {
	viewer: User;
	recorder: User;
	positions: Position[];
	roles: Role[];
}

export const canViewRecording = ({
	viewer,
	recorder,
	positions,
	roles,
}: RecordingVisibilityInput): boolean => {
	if (viewer.accountStatus !== "active") return false;
	if (viewer.userId === recorder.userId) return true;
	if (
		viewer.userOrganizations.some((viewerOrganization) =>
			recorder.userOrganizationPositions.some(
				(recorderPosition) =>
					recorderPosition.organizationId === viewerOrganization.organizationId,
			),
		)
	)
		return true;

	const hasHigherPositionInSharedOrganization =
		viewer.userOrganizationPositions.some((viewerPositionAssignment) =>
			recorder.userOrganizationPositions.some((recorderPositionAssignment) => {
				if (
					viewerPositionAssignment.organizationId !==
					recorderPositionAssignment.organizationId
				)
					return false;

				const viewerPosition = positions.find(
					(position) =>
						position.positionId === viewerPositionAssignment.positionId,
				);
				const recorderPosition = positions.find(
					(position) =>
						position.positionId === recorderPositionAssignment.positionId,
				);
				if (viewerPosition === undefined || recorderPosition === undefined)
					return false;

				return canOutrankPosition(viewerPosition, recorderPosition);
			}),
		);
	if (hasHigherPositionInSharedOrganization) return true;

	return roles.some(
		(role) =>
			role.roleId !== undefined &&
			viewer.roleIds.includes(role.roleId) &&
			((role.roleKind === "superUser" && role.tenantId === null) ||
				(role.permissionCodes.includes("viewAcrossOrganizations") &&
					role.tenantId === viewer.tenantId &&
					role.tenantId === recorder.tenantId)),
	);
};
