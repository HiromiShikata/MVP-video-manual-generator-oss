import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { Work } from "../../domain/work/Work";
import type { WorkOccurrence } from "../../domain/work/WorkOccurrence";
import type { WorkUserStatistics } from "../../domain/workAnalysis/computeWorkUserStatistics";
import type { WorkAnalysis } from "../../domain/workAnalysis/WorkAnalysis";

export interface RecordingSegmentAudio {
	recordingId: string;
	segmentSequenceNumber: number;
	audioBytes: Uint8Array;
	audioMimeType: string;
}

export interface RecordingAudioSource {
	readRecordingSegments(
		recordingId: string,
		segmentSequenceNumbers?: number[],
	): Promise<RecordingSegmentAudio[]>;
}

export interface RecordingSegmentTranscriber {
	transcribeRecordingSegment(segment: RecordingSegmentAudio): Promise<string>;
}

export interface RecordingFrame {
	recordingId: string;
	offsetSeconds: number;
	imageBytes: Uint8Array;
	imageMimeType: string;
}

export interface RecordingFrameSource {
	readRecordingFrames(recordingId: string): Promise<RecordingFrame[]>;
}

export interface RecordingScreenReading {
	offsetSeconds: number;
	screenDescription: string;
}

export interface RecordingScreenReader {
	readRecordingScreens(
		frames: RecordingFrame[],
	): Promise<RecordingScreenReading[]>;
}

export interface ExtractionRecording {
	recordingId: string;
	durationSeconds: number;
	transcriptText: string;
	screenReadings: RecordingScreenReading[];
}

export interface ExtractedWorkOccurrence {
	recordingId: string;
	startOffsetSeconds: number;
	endOffsetSeconds: number;
}

export interface ExtractedWork {
	workName: string;
	occurrences: ExtractedWorkOccurrence[];
}

export interface WorkExtractor {
	extractWorks(input: {
		recordings: ExtractionRecording[];
	}): Promise<ExtractedWork[]>;
}

export interface WorkAnalysisSnapshot {
	workAnalysis: WorkAnalysis;
	works: Work[];
	occurrences: WorkOccurrence[];
	workUserStatistics: WorkUserStatistics[];
	sharingRequests: WorkSharingRequest[];
}

export interface WorkAnalysisRepository {
	saveWorkAnalysisSnapshot(snapshot: WorkAnalysisSnapshot): Promise<void>;
}

export interface RecordingAnalysisFailure {
	tenantId: string;
	workAnalysisId: string;
	recordingId: string;
	reason: string;
}

export interface RecordingAnalysisFailureRepository {
	saveRecordingAnalysisFailure(
		failure: RecordingAnalysisFailure,
	): Promise<void>;
}
