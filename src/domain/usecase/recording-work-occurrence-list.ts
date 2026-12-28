import { canViewRecording } from "../permission/canViewRecording";
import type { RecordingId } from "../shared/ids";
import type { User } from "../user/User";
import type {
	RecordingRepository,
	RecordingWorkOccurrenceRepository,
	UserDirectory,
} from "./ports";

export type RecordingWorkOccurrenceListOutcome =
	| {
			status: "ok";
			occurrences: Awaited<
				ReturnType<RecordingWorkOccurrenceRepository["listByRecordingId"]>
			>;
	  }
	| { status: "error"; reason: "notFound" };

export const recordingWorkOccurrenceList = async (
	deps: {
		recordingRepository: RecordingRepository;
		workOccurrenceRepository: RecordingWorkOccurrenceRepository;
		userDirectory: UserDirectory;
	},
	viewer: User,
	recordingId: RecordingId,
): Promise<RecordingWorkOccurrenceListOutcome> => {
	const recording =
		await deps.recordingRepository.findRecordingById(recordingId);
	if (recording === null) return { status: "error", reason: "notFound" };
	const recorder = await deps.userDirectory.findUserById(
		recording.recorderUserId,
	);
	if (recorder === null || recorder.userId !== recording.recorderUserId)
		return { status: "error", reason: "notFound" };
	const [positions, tenantRoles, superUserRoles] = await Promise.all([
		deps.userDirectory.listPositionsByTenantId(viewer.tenantId),
		deps.userDirectory.listRolesByTenantId(viewer.tenantId),
		deps.userDirectory.listSuperUserRoles(),
	]);
	if (
		!canViewRecording({
			viewer,
			recorder,
			positions,
			roles: [...tenantRoles, ...superUserRoles],
		})
	)
		return { status: "error", reason: "notFound" };
	return {
		status: "ok",
		occurrences:
			await deps.workOccurrenceRepository.listByRecordingId(recordingId),
	};
};
