import type { Position } from "../position/Position";
import type { Recording } from "../recording/Recording";
import type { RecordingSegment } from "../recording/RecordingSegment";
import type { Role } from "../role/Role";
import type { RecordingId, TenantId, UserId } from "../shared/ids";
import type { User } from "../user/User";
import type { WorkOccurrence } from "../work/WorkOccurrence";

export class RecordingAlreadyActiveError extends Error {
	constructor() {
		super("the recorder already has an active recording");
		this.name = "RecordingAlreadyActiveError";
	}
}

export interface RecordingRepository {
	/** Throws RecordingAlreadyActiveError when a new active recording would be the user's second. */
	save(recording: Recording): Promise<void>;
	findRecordingById(recordingId: RecordingId): Promise<Recording | null>;
	listRecordingsByRecorderUserIds(
		recorderUserIds: UserId[],
		options?: { includeMetadata?: boolean },
	): Promise<Recording[]>;
	listAllRecordings(): Promise<Recording[]>;
}

export interface RecordingSegmentRepository {
	listSegments(recordingId: RecordingId): Promise<RecordingSegment[]>;
	saveSegment(
		recordingId: RecordingId,
		segment: RecordingSegment,
	): Promise<void>;
}

export type RecordingWorkOccurrence = WorkOccurrence & { workName: string };

export interface RecordingWorkOccurrenceRepository {
	listByRecordingId(
		recordingId: RecordingId,
	): Promise<RecordingWorkOccurrence[]>;
	listWorkOccurrencesByRecordingId(
		recordingId: RecordingId,
	): Promise<RecordingWorkOccurrence[]>;
}

export interface RecordingSegmentStorage {
	putSegmentBytes(
		recordingId: RecordingId,
		segmentSequenceNumber: number,
		bytes: Uint8Array,
	): Promise<void>;
	getSegmentBytes(
		recordingId: RecordingId,
		segmentSequenceNumber: number,
	): Promise<Uint8Array | null>;
}

export interface UserDirectory {
	findUserById(userId: UserId): Promise<User | null>;
	listUsersByTenantId(tenantId: TenantId): Promise<User[]>;
	listPositionsByTenantId(tenantId: TenantId): Promise<Position[]>;
	listRolesByTenantId(tenantId: TenantId): Promise<Role[]>;
	/** Superuser roles are not tied to a tenant (tenantId null) and apply to every tenant. */
	listSuperUserRoles(): Promise<Role[]>;
}

export type Clock = () => Date;
export type IdGenerator = () => RecordingId;
