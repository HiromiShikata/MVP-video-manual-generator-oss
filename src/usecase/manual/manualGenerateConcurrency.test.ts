import { describe, expect, it, vi } from "vitest";
import type { ManualVersion } from "../../domain/manual/ManualVersion";
import type { ManualId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { RecordingFrame } from "../workAnalysis/workAnalysisPorts";
import { manualGenerate } from "./manualGenerate";
import type { ManualSource, ManualStepDraft } from "./manualPorts";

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

const createFakes = (versionSaveFailuresBeforeSuccess: number) => {
	const stored: ManualVersion[] = [
		{
			manualId,
			manualVersionNumber: 1,
			createdAt: "2026-12-25T00:00:00Z" as UtcIso8601,
			artifactKinds: ["document"],
		},
	];
	let remainingFailures = versionSaveFailuresBeforeSuccess;
	let listCount = 0;
	const savedVersionNumbers: number[] = [];
	const consumed: string[] = [];
	return {
		savedVersionNumbers,
		consumed,
		get listCount() {
			return listCount;
		},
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
			stepWriter: { writeManualStepDraft: async () => draft },
			manualRepository: {
				findManualByWorkId: async () => ({
					manualId,
					workId: "work-1",
					voiceReuseAllowed: false,
				}),
				saveManual: async () => {},
				updateVoiceReuseAllowed: async () => {},
				listManualVersionsByManualId: async () => {
					listCount += 1;
					return [...stored];
				},
				saveManualVersion: async (version: ManualVersion) => {
					if (remainingFailures > 0) {
						remainingFailures -= 1;
						throw new Error("UNIQUE constraint failed: manual_versions");
					}
					stored.push(version);
					savedVersionNumbers.push(version.manualVersionNumber);
				},
				listManualFeedbacksByVersion: async () => [],
				saveManualFeedback: async () => {},
				listVideoEditInstructionsByVersion: async () => [],
				saveVideoEditInstruction: async () => {},
			},
			documentStore: {
				saveManualDocument: async () => {},
				findManualDocument: async () => null,
			},
			consumeDailyOperation: async (input: { operation: string }) => {
				consumed.push(input.operation);
				return { status: "counted", usageCount: {} as never } as never;
			},
			manualIdGenerator: { generateManualId: () => manualId },
			clock: { now: () => "2026-12-26T03:00:00Z" as UtcIso8601 },
		},
	};
};

describe("manualGenerate under concurrent version writes", () => {
	it("re-reads versions after a first-version collision when no manual existed", async () => {
		const fakes = createFakes(0);
		const concurrentVersions: ManualVersion[] = [];
		let firstSave = true;
		const repository = fakes.deps.manualRepository;
		const deps = {
			...fakes.deps,
			manualRepository: {
				...repository,
				findManualByWorkId: async () => null,
				listManualVersionsByManualId: async () => {
					concurrentVersions.push({
						manualId,
						manualVersionNumber: 1,
						createdAt: "2026-12-26T02:00:00Z" as UtcIso8601,
						artifactKinds: ["document"],
					});
					return [...concurrentVersions];
				},
				saveManualVersion: async (version: ManualVersion) => {
					if (firstSave) {
						firstSave = false;
						throw new Error("UNIQUE constraint failed: manual_versions");
					}
					return repository.saveManualVersion(version);
				},
			},
		};

		const result = await manualGenerate(deps)({
			workId: "work-1",
			requestedByUserId: "user-1" as never,
			countRegeneration: false,
		});

		expect(result).toEqual({
			status: "ok",
			manualId,
			manualVersionNumber: 2,
		});
		expect(fakes.savedVersionNumbers).toEqual([2]);
	});

	it.each([
		{
			name: "takes the next free version after a version collision",
			collisions: 1,
			expectedVersion: 2,
			expectedListCount: 2,
		},
		{
			name: "takes version 2 without a retry when there is no collision",
			collisions: 0,
			expectedVersion: 2,
			expectedListCount: 1,
		},
	])("$name", async ({ collisions, expectedVersion, expectedListCount }) => {
		const fakes = createFakes(collisions);
		const result = await manualGenerate(fakes.deps)({
			workId: "work-1",
			requestedByUserId: "user-1" as never,
			countRegeneration: false,
		});
		expect(result).toEqual({
			status: "ok",
			manualId,
			manualVersionNumber: expectedVersion,
		});
		expect(fakes.savedVersionNumbers).toEqual([expectedVersion]);
		expect(fakes.listCount).toBe(expectedListCount);
	});

	it("gives up after three failed version writes and reports the error", async () => {
		const fakes = createFakes(3);
		await expect(
			manualGenerate(fakes.deps)({
				workId: "work-1",
				requestedByUserId: "user-1" as never,
				countRegeneration: false,
			}),
		).rejects.toThrow("UNIQUE constraint failed");
		expect(fakes.listCount).toBe(3);
	});
});

describe("manualGenerate for sharing end on an existing manual", () => {
	it("does nothing and counts nothing when a manual already exists and createOnly is set", async () => {
		const fakes = createFakes(0);
		const result = await manualGenerate(fakes.deps)({
			workId: "work-1",
			requestedByUserId: "user-1" as never,
			countRegeneration: false,
			createOnly: true,
		});
		expect(result).toEqual({ status: "skipped", reason: "manualExists" });
		expect(fakes.savedVersionNumbers).toEqual([]);
		expect(fakes.consumed).toEqual([]);
	});
});

describe("manualGenerate when a concurrent sharing end creates the first manual", () => {
	it("continues into the manual row created by another run", async () => {
		const fakes = createFakes(0);
		let lookups = 0;
		const repository = fakes.deps.manualRepository;
		const deps = {
			...fakes.deps,
			manualRepository: {
				...repository,
				findManualByWorkId: async () => {
					lookups += 1;
					return lookups === 1
						? null
						: { manualId, workId: "work-1", voiceReuseAllowed: false };
				},
				saveManual: async () => {
					throw new Error("UNIQUE constraint failed: manuals.work_id");
				},
			},
		};
		const result = await manualGenerate(deps)({
			workId: "work-1",
			requestedByUserId: "user-1" as never,
			countRegeneration: false,
		});

		expect(result).toEqual({
			status: "ok",
			manualId,
			manualVersionNumber: 2,
		});
		expect(fakes.savedVersionNumbers).toEqual([2]);
		expect(fakes.consumed).toEqual([]);
	});

	it("skips instead of failing when the manual row was created by another run", async () => {
		const fakes = createFakes(0);
		let lookups = 0;
		const repository = fakes.deps.manualRepository;
		const deps = {
			...fakes.deps,
			manualRepository: {
				...repository,
				findManualByWorkId: async () => {
					lookups += 1;
					return lookups === 1
						? null
						: { manualId, workId: "work-1", voiceReuseAllowed: false };
				},
				saveManual: async () => {
					throw new Error("UNIQUE constraint failed: manuals.work_id");
				},
			},
		};
		const result = await manualGenerate(deps)({
			workId: "work-1",
			requestedByUserId: "user-1" as never,
			countRegeneration: false,
			createOnly: true,
		});
		expect(result).toEqual({ status: "skipped", reason: "manualExists" });
		expect(fakes.savedVersionNumbers).toEqual([]);
	});
});
