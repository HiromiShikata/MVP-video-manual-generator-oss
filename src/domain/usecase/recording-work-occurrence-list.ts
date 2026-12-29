import { USER_EDIT_FEATURE_FLAG } from "../../featureFlags";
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
	featureFlags: ReadonlySet<string> = new Set(),
): Promise<RecordingWorkOccurrenceListOutcome> => {
	const visibilityViewer = featureFlags.has(USER_EDIT_FEATURE_FLAG)
		? viewer
		: { ...viewer, userOrganizations: [] };
	const recording =
		await deps.recordingRepository.findRecordingById(recordingId);
	if (recording === null) return { status: "error", reason: "notFound" };
	const recorder = await deps.userDirectory.findUserById(
		recording.recorderUserId,
	);
	if (recorder === null || recorder.userId !== recording.recorderUserId)
		return { status: "error", reason: "notFound" };
	const [positions, tenantRoles, superUserRoles] = await Promise.all([
		deps.userDirectory.listPositionsByTenantId(visibilityViewer.tenantId),
		deps.userDirectory.listRolesByTenantId(visibilityViewer.tenantId),
		deps.userDirectory.listSuperUserRoles(),
	]);
	if (
		!canViewRecording({
			viewer: visibilityViewer,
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
