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
): Promise<RecordingGetOutcome> => {
	const recording =
		await deps.recordingRepository.findRecordingById(recordingId);
	if (recording == null) return { status: "error", reason: "notFound" };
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
	const roles = [...tenantRoles, ...superUserRoles];
	if (!canViewRecording({ viewer, recorder, positions, roles }))
		return { status: "error", reason: "notFound" };
	const segments = (
		await deps.recordingSegmentRepository.listSegments(recordingId)
	).sort((a, b) => a.segmentSequenceNumber - b.segmentSequenceNumber);
	return { status: "ok", recording, segments };
};
