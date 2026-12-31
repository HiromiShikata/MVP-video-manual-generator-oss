import { describe, expect, it, vi } from "vitest";
import type { ManualFeedback } from "../../domain/manual/ManualFeedback";
import type { ManualVersion } from "../../domain/manual/ManualVersion";
import type { ManualId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { RecordingFrame } from "../workAnalysis/workAnalysisPorts";
import { manualGenerate } from "./manualGenerate";
import type {
	ManualDocumentStore,
	ManualRepository,
	ManualSource,
	ManualStepDraft,
} from "./manualPorts";

const manualId = "manual-1" as ManualId;
const source: ManualSource = {
	messages: [
		{
			speaker: "user",
			messageText: "入金明細を取り込みます",
			spokenAt: "2026-12-26T01:00:00Z" as UtcIso8601,
		},
	],
	occurrences: [
		{
			recordingId: "recording-1" as never,
			startOffsetSeconds: 0,
			endOffsetSeconds: 100,
		},
	],
};
const draft: ManualStepDraft = {
	prerequisites: ["ログインする"],
	completionCriteria: "完了",
	steps: [
		{
			instruction: "明細の取込を押す",
			sceneRecordingId: "recording-1" as never,
			sceneRecordingOffsetSeconds: 10,
		},
	],
};

const defaultRecordingFrames: RecordingFrame[] = [
	{
		recordingId: "recording-1",
		offsetSeconds: 10,
		imageBytes: new Uint8Array([1, 2, 3]),
		imageMimeType: "image/png",
	},
];

const createFakes = (
	feedbacks: ManualFeedback[],
	existingVersions: ManualVersion[] = [
		{
			manualId,
			manualVersionNumber: 1,
			createdAt: "2026-12-25T00:00:00Z" as UtcIso8601,
			artifactKinds: ["document"],
		},
	],
) => {
	const consumed: string[] = [];
	const stepWriterInputs: ManualSource[] = [];
	const savedVersions: ManualVersion[] = [];
	const manualRepository: ManualRepository = {
		findManualByWorkId: async () => ({
			manualId,
			workId: "work-1",
			voiceReuseAllowed: false,
		}),
		saveManual: async () => {},
		updateVoiceReuseAllowed: async () => {},
		listManualVersionsByManualId: async () => existingVersions,
		saveManualVersion: async (version) => {
			savedVersions.push(version);
		},
		listManualFeedbacksByVersion: async ({ manualVersionNumber }) =>
			feedbacks.filter(
				(feedback) => feedback.manualVersionNumber === manualVersionNumber,
			),
		saveManualFeedback: async () => {},
		listVideoEditInstructionsByVersion: async () => [],
		saveVideoEditInstruction: async () => {},
	};
	const documentStore: ManualDocumentStore = {
		saveManualDocument: async () => {},
		findManualDocument: async () => null,
	};
	return {
		consumed,
		stepWriterInputs,
		savedVersions,
		deps: {
			stepScenesEnabled: true,
			sourceReader: { readManualSource: async () => source },
			frameSource: {
				listRecordingFrameOffsets: async () =>
					defaultRecordingFrames.map((frame) => frame.offsetSeconds),
				readRecordingFrame: async ({
					offsetSeconds,
				}: {
					offsetSeconds: number;
				}) =>
					defaultRecordingFrames.find(
						(frame) => frame.offsetSeconds === offsetSeconds,
					)?.imageBytes ?? null,
			},
			recordingSegmentSource: {
				listSegments: async () => [
					{
						segmentSequenceNumber: 1,
						segmentByteSize: 1,
						receivedAt: "2026-12-26T01:00:00Z",
						durationSeconds: 100,
					},
				],
			},
			recordingAudioSource: {
				readRecordingSegments: async () => [
					{
						recordingId: "recording-1",
						segmentSequenceNumber: 1,
						audioBytes: new Uint8Array([1]),
						audioMimeType: "audio/webm",
					},
				],
			},
			recordingSegmentTranscriber: {
				transcribeRecordingSegment: async () => "transcript",
			},
			logError: vi.fn(),
			stepWriter: {
				writeManualStepDraft: async (input: ManualSource) => {
					stepWriterInputs.push(input);
					return draft;
				},
			},
			manualRepository,
			documentStore,
			consumeDailyOperation: async (input: { operation: string }) => {
				consumed.push(input.operation);
				return { status: "counted" as const, usageCount: 1 } as never;
			},
			manualIdGenerator: { generateManualId: () => manualId },
			clock: { now: () => "2026-12-26T03:00:00Z" as UtcIso8601 },
		},
	};
};

const feedbackOnVersionOne: ManualFeedback = {
	manualId,
	manualVersionNumber: 1,
	authorUserId: "user-1",
	submittedAt: "2026-12-26T02:00:00Z",
	feedbackText: "振込名義の列を黒塗りにしてください",
};

const feedbackOnVersionTwo: ManualFeedback = {
	manualId,
	manualVersionNumber: 2,
	authorUserId: "user-1",
	submittedAt: "2026-12-26T02:30:00Z",
	feedbackText: "完了条件に確認手順を追加してください",
};

describe("manualGenerate with feedback", () => {
	it("passes the feedback of the given version to the step writer and creates version 2", async () => {
		const fakes = createFakes([feedbackOnVersionOne]);
		const result = await manualGenerate(fakes.deps)({
			workId: "work-1",
			requestedByUserId: "user-1" as never,
			countRegeneration: false,
			feedbackManualVersionNumber: 1,
		});
		expect(result).toEqual({
			status: "ok",
			manualId,
			manualVersionNumber: 2,
		});
		expect(fakes.stepWriterInputs[0]?.feedbackTexts).toEqual([
			"振込名義の列を黒塗りにしてください",
		]);
	});

	it("keeps feedback from every earlier version when regenerating a later version", async () => {
		const fakes = createFakes(
			[feedbackOnVersionOne, feedbackOnVersionTwo],
			[
				{
					manualId,
					manualVersionNumber: 2,
					createdAt: "2026-12-26T01:30:00Z" as UtcIso8601,
					artifactKinds: ["document"],
				},
				{
					manualId,
					manualVersionNumber: 1,
					createdAt: "2026-12-25T00:00:00Z" as UtcIso8601,
					artifactKinds: ["document"],
				},
			],
		);
		await manualGenerate(fakes.deps)({
			workId: "work-1",
			requestedByUserId: "user-1" as never,
			countRegeneration: false,
			feedbackManualVersionNumber: 2,
		});
		expect(fakes.stepWriterInputs[0]?.feedbackTexts).toEqual([
			"振込名義の列を黒塗りにしてください",
			"完了条件に確認手順を追加してください",
		]);
	});

	it("does not consume a daily operation when countRegeneration is false", async () => {
		const fakes = createFakes([feedbackOnVersionOne]);
		await manualGenerate(fakes.deps)({
			workId: "work-1",
			requestedByUserId: "user-1" as never,
			countRegeneration: false,
			feedbackManualVersionNumber: 1,
		});
		expect(fakes.consumed).toEqual([]);
	});

	it("still consumes regenerateManual by default when a manual already exists", async () => {
		const fakes = createFakes([]);
		await manualGenerate(fakes.deps)({
			workId: "work-1",
			requestedByUserId: "user-1" as never,
		});
		expect(fakes.consumed).toEqual(["regenerateManual"]);
	});
});
