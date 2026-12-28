import { canViewRecording } from "../permission/canViewRecording";
import type { Recording } from "../recording/Recording";
import type { User } from "../user/User";
import type { RecordingRepository, UserDirectory } from "./ports";

export const recordingList = async (
	deps: {
		recordingRepository: RecordingRepository;
		userDirectory: Omit<
			UserDirectory,
			"listPositionsByTenantId" | "listRolesByTenantId" | "listSuperUserRoles"
		> & {
			listPositionsByTenantId(tenantId: User["tenantId"]): Promise<unknown[]>;
			listRolesByTenantId(tenantId: User["tenantId"]): Promise<unknown[]>;
			listSuperUserRoles(): Promise<unknown[]>;
		};
	},
	viewer: User,
): Promise<Recording[]> => {
	const [positions, tenantRoles, superUserRoles] = await Promise.all([
		deps.userDirectory.listPositionsByTenantId(viewer.tenantId),
		deps.userDirectory.listRolesByTenantId(viewer.tenantId),
		deps.userDirectory.listSuperUserRoles(),
	]);
	const typedPositions = positions as Awaited<
		ReturnType<UserDirectory["listPositionsByTenantId"]>
	>;
	const typedRoles = [
		...(tenantRoles as Awaited<
			ReturnType<UserDirectory["listRolesByTenantId"]>
		>),
		...(superUserRoles as Awaited<
			ReturnType<UserDirectory["listSuperUserRoles"]>
		>),
	];
	const isSuperUser = typedRoles.some(
		(role) =>
			role.roleKind === "superUser" &&
			role.roleId !== undefined &&
			viewer.roleIds.includes(role.roleId),
	);
	const tenantUsers = isSuperUser
		? []
		: await deps.userDirectory.listUsersByTenantId(viewer.tenantId);
	const candidateUserIds = tenantUsers.map((user) => user.userId);
	if (!isSuperUser && !candidateUserIds.includes(viewer.userId))
		candidateUserIds.push(viewer.userId);
	const recordings = isSuperUser
		? await deps.recordingRepository.listAllRecordings()
		: (
				await Promise.all(
					Array.from(
						{ length: Math.ceil(candidateUserIds.length / 100) },
						(_, index) =>
							deps.recordingRepository.listRecordingsByRecorderUserIds(
								candidateUserIds.slice(index * 100, (index + 1) * 100),
							),
					),
				)
			).flat();
	const usersById = new Map(tenantUsers.map((user) => [user.userId, user]));
	const visible: Recording[] = [];
	for (const recording of recordings) {
		const recorder =
			usersById.get(recording.recorderUserId) ??
			(isSuperUser ? { ...viewer, userId: recording.recorderUserId } : null);
		if (
			recorder !== null &&
			canViewRecording({
				viewer,
				recorder,
				positions: typedPositions,
				roles: typedRoles,
			})
		)
			visible.push(recording);
	}
	return visible;
};
