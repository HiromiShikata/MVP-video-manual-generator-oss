import { USER_EDIT_FEATURE_FLAG } from "../../featureFlags";
import { canViewRecording } from "../permission/canViewRecording";
import type { Recording } from "../recording/Recording";
import type { RecordingSegment } from "../recording/RecordingSegment";
import type { RecordingId } from "../shared/ids";
import type { User } from "../user/User";
import type {
	RecordingRepository,
	RecordingSegmentRepository,
	UserDirectory,
} from "./ports";

export type RecordingGetOutcome =
	| { status: "ok"; recording: Recording; segments: RecordingSegment[] }
	| { status: "error"; reason: "notFound" };

export const recordingGet = async (
	deps: {
		recordingRepository: RecordingRepository;
		recordingSegmentRepository: RecordingSegmentRepository;
		userDirectory: UserDirectory;
	},
	viewer: User,
	recordingId: RecordingId,
	featureFlags: ReadonlySet<string> = new Set(),
): Promise<RecordingGetOutcome> => {
	const visibilityViewer = featureFlags.has(USER_EDIT_FEATURE_FLAG)
		? viewer
		: { ...viewer, userOrganizations: [] };
	const recording =
		await deps.recordingRepository.findRecordingById(recordingId);
	if (recording == null) return { status: "error", reason: "notFound" };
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
	const roles = [...tenantRoles, ...superUserRoles];
	if (
		!canViewRecording({ viewer: visibilityViewer, recorder, positions, roles })
	)
		return { status: "error", reason: "notFound" };
	const segments = (
		await deps.recordingSegmentRepository.listSegments(recordingId)
	).sort((a, b) => a.segmentSequenceNumber - b.segmentSequenceNumber);
	return { status: "ok", recording, segments };
};
