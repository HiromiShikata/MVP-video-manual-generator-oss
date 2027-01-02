import type { ManualDocument } from "../../domain/manual/createManualDocument";
import type { Manual } from "../../domain/manual/Manual";
import type { ManualFeedback } from "../../domain/manual/ManualFeedback";
import type { ManualVersion } from "../../domain/manual/ManualVersion";
import type { VideoEditInstruction } from "../../domain/manual/VideoEditInstruction";
import type {
	ManualId,
	RecordingId,
	TenantId,
	UserId,
} from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type {
	CountedOperation,
	CountOperationResult,
} from "../../domain/usage/UsageCount";
import type {
	RecordingAudioSource,
	RecordingSegmentTranscriber,
} from "../workAnalysis/workAnalysisPorts";
import type { ManualFrame } from "./manualStepFrames";

export type ManualSourceMessage = {
	speaker: "user" | "ai";
	messageText: string;
	spokenAt: UtcIso8601;
};

export type ManualSourceOccurrence = {
	recordingId: RecordingId;
	startOffsetSeconds: number;
	endOffsetSeconds: number;
};

export type ManualSourceTranscript = {
	recordingId: RecordingId;
	startOffsetSeconds: number;
	endOffsetSeconds: number;
	text: string;
};

export type ManualRecordingSegment = {
	segmentSequenceNumber: number;
	segmentByteSize: number;
	receivedAt: string;
	durationSeconds?: number;
};

export interface ManualRecordingFrameSource {
	listRecordingFrameOffsets(input: {
		recordingId: RecordingId;
	}): Promise<number[]>;
	readRecordingFrame(input: {
		recordingId: RecordingId;
		offsetSeconds: number;
	}): Promise<Uint8Array | null>;
}

export interface ManualRecordingSegmentSource {
	listSegments(recordingId: string): Promise<ManualRecordingSegment[]>;
}

export type { RecordingAudioSource, RecordingSegmentTranscriber };

export type ManualSource = {
	messages: ManualSourceMessage[];
	occurrences: ManualSourceOccurrence[];
	feedbackTexts?: string[];
	rejectedSteps?: ManualStepDraft["steps"];
	frames?: ManualFrame[];
	transcripts?: ManualSourceTranscript[];
};

export type ManualGenerationTrigger =
	"manualCreate" | "sharingEnd" | "feedback";

export type ManualGenerationFailure = {
	failureId: string;
	workId: string;
	trigger: ManualGenerationTrigger;
	reason: string;
	occurredAt: UtcIso8601;
};

export interface ManualGenerationFailureRepository {
	saveManualGenerationFailure(failure: ManualGenerationFailure): Promise<void>;
}

export interface ManualGenerationFailureLookup {
	findLatestManualGenerationFailureOccurredAt(input: {
		workId: string;
		trigger: ManualGenerationTrigger;
	}): Promise<UtcIso8601 | null>;
}

export type ManualCreationFailure = {
	workId: string;
	workName: string;
	reason: string;
};

export interface ManualCreationFailureListReader {
	listManualCreationFailuresByTenantId(input: {
		tenantId: TenantId;
	}): Promise<ManualCreationFailure[]>;
}

export type ManualStepDraft = {
	prerequisites: string[];
	completionCriteria: string;
	steps: {
		heading?: string;
		instruction: string;
		sceneRecordingId: RecordingId | null;
		sceneRecordingOffsetSeconds: number | null;
	}[];
};

export interface ManualSourceReader {
	readManualSource(input: { workId: string }): Promise<ManualSource>;
}

export interface ManualStepWriter {
	writeManualStepDraft(input: ManualSource): Promise<ManualStepDraft>;
}

export interface ManualRepository {
	findManualByWorkId(input: { workId: string }): Promise<Manual | null>;
	saveManual(manual: Manual): Promise<void>;
	updateVoiceReuseAllowed(input: {
		manualId: ManualId;
		voiceReuseAllowed: boolean;
	}): Promise<void>;
	listManualVersionsByManualId(input: {
		manualId: ManualId;
	}): Promise<ManualVersion[]>;
	listManualVersionsByTenantId?(input: {
		tenantId: TenantId;
	}): Promise<ManualVersion[]>;
	saveManualVersion(version: ManualVersion): Promise<void>;
	deleteManualVersion?(input: {
		manualId: ManualId;
		manualVersionNumber: number;
	}): Promise<void>;
	updateManualVersionArtifactKinds?(input: {
		manualId: ManualId;
		manualVersionNumber: number;
		artifactKinds: ("video" | "document")[];
	}): Promise<void>;
	listManualFeedbacksByVersion(input: {
		manualId: ManualId;
		manualVersionNumber: number;
	}): Promise<ManualFeedback[]>;
	saveManualFeedback(feedback: ManualFeedback): Promise<void>;
	listVideoEditInstructionsByVersion(input: {
		manualId: ManualId;
		manualVersionNumber: number;
	}): Promise<VideoEditInstruction[]>;
	saveVideoEditInstruction(instruction: VideoEditInstruction): Promise<void>;
}

export interface ManualLookup {
	findManualById(input: { manualId: ManualId }): Promise<Manual | null>;
	findManualTenantId(input: { manualId: ManualId }): Promise<TenantId | null>;
	findWorkTenantId?(input: { workId: string }): Promise<TenantId | null>;
	listManualsByTenantId?(input: { tenantId: TenantId }): Promise<Manual[]>;
}

export interface ManualDocumentStore {
	saveManualDocument(input: {
		manualId: ManualId;
		manualVersionNumber: number;
		document: ManualDocument;
	}): Promise<void>;
	findManualDocument(input: {
		manualId: ManualId;
		manualVersionNumber: number;
	}): Promise<ManualDocument | null>;
}

export interface ManualVideoStore {
	saveManualVideo(input: {
		manualId: string;
		manualVersionNumber: number;
		bytes: Uint8Array;
		voiceIncluded: boolean;
	}): Promise<void>;
}

export interface ManualIdGenerator {
	generateManualId(): ManualId;
}

export interface ManualClock {
	now(): UtcIso8601;
}

export type ConsumeDailyOperation = (input: {
	userId: UserId;
	operation: CountedOperation;
	occurredAt: UtcIso8601;
}) => Promise<CountOperationResult>;

export interface ManualVideoReader {
	readManualVideo(input: {
		manualId: string;
		manualVersionNumber: number;
		voiceAllowed: boolean;
	}): Promise<Uint8Array<ArrayBuffer> | null>;
}

export type ManualSummary = {
	manualId: string;
	workId: string;
	workName: string;
};

export interface ManualSummaryRepository {
	listManualSummariesByTenantId(input: {
		tenantId: TenantId;
	}): Promise<ManualSummary[]>;
}

export interface ManualRecordingIndex {
	listRecordingIdsByWorkId(input: { workId: string }): Promise<string[]>;
}
