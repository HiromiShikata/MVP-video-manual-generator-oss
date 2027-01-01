import { describe, expect, it, vi } from "vitest";
import type { Manual } from "../../domain/manual/Manual";
import type { ManualVersion } from "../../domain/manual/ManualVersion";
import type { ManualId, RecordingId, UserId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type {
	CountOperationResult,
	UsageCount,
} from "../../domain/usage/UsageCount";
import type {
	RecordingAudioSource,
	RecordingFrame,
	RecordingSegmentAudio,
	RecordingSegmentTranscriber,
} from "../workAnalysis/workAnalysisPorts";
import {
	type ManualGenerateDependencies,
	manualGenerate,
} from "./manualGenerate";
import type {
	ConsumeDailyOperation,
	ManualSource,
	ManualStepDraft,
} from "./manualPorts";
import type { ManualFrame } from "./manualStepFrames";

type ManualSourceWithFrames = ManualSource & { frames?: ManualFrame[] };

const frameAt = (
	recordingId: RecordingId,
	offsetSeconds: number,
): RecordingFrame => ({
	recordingId,
	offsetSeconds,
	imageBytes: new Uint8Array([1, 2, 3]),
	imageMimeType: "image/png",
});

const USER_ID = "user-1" as UserId;
const WORK_ID = "work-1";
const RECORDING_ID = "recording-1" as RecordingId;
const OTHER_RECORDING_ID = "recording-2" as RecordingId;
const NOW = "2026-12-23T01:00:00.000Z" as UtcIso8601;
const NEW_MANUAL_ID = "manual-new" as ManualId;
const EXISTING_MANUAL_ID = "manual-existing" as ManualId;

const request = { workId: WORK_ID, requestedByUserId: USER_ID };

const existingManual: Manual = {
	manualId: EXISTING_MANUAL_ID,
	workId: WORK_ID,
	voiceReuseAllowed: false,
};

const existingVersion: ManualVersion = {
	manualId: EXISTING_MANUAL_ID,
	manualVersionNumber: 1,
	createdAt: NOW,
	artifactKinds: [],
};

const validSource: ManualSource = {
	messages: [{ speaker: "user", messageText: "Open the menu", spokenAt: NOW }],
	occurrences: [
		{ recordingId: RECORDING_ID, startOffsetSeconds: 10, endOffsetSeconds: 20 },
	],
};

const defaultStep = {
	instruction: "Open the menu",
	sceneRecordingId: RECORDING_ID,
	sceneRecordingOffsetSeconds: 15,
};

const createDraft = (
	step: ManualStepDraft["steps"][number],
): ManualStepDraft => ({
	prerequisites: ["Signed in"],
	completionCriteria: "The menu is open",
	steps: [step],
});

const countedUsage: UsageCount = {
	userId: USER_ID,
	usageDayJst: "2026-12-23",
	countedOperationCount: 1,
	dailyLimit: 10,
};

const countedResult: CountOperationResult = {
	status: "counted",
	usageCount: countedUsage,
};

const limitReachedResult: CountOperationResult = {
	status: "limitReached",
	usageCount: { ...countedUsage, countedOperationCount: 10 },
};

type FakeOptions = {
	stepScenesEnabled?: boolean;
	source?: ManualSource;
	draft?: ManualStepDraft;
	drafts?: ManualStepDraft[];
	existingManual?: Manual | null;
	existingVersions?: ManualVersion[];
	consumeResult?: CountOperationResult;
	saveManualVersionError?: Error;
	recordingFrames?: RecordingFrame[];
	recordingSegments?: {
		segmentSequenceNumber: number;
		segmentByteSize: number;
		receivedAt: string;
		durationSeconds?: number;
	}[];
	recordingAudioSegments?: RecordingSegmentAudio[];
	transcriptionErrors?: number[];
	unreadableFrameOffsets?: number[];
	audioReadError?: boolean;
};

const createFakes = (options: FakeOptions = {}) => {
	const writes: string[] = [];
	const savedDocuments: unknown[] = [];
	const stepWriterCalls: ManualSourceWithFrames[] = [];
	const frameOffsetReads: RecordingId[] = [];
	const frameReads: number[] = [];
	const segmentListReads: RecordingId[] = [];
	const audioReads: RecordingId[] = [];
	const audioSequenceReads: (number[] | undefined)[] = [];
	const recordingFrames = options.recordingFrames ?? [
		frameAt(RECORDING_ID, 10),
		frameAt(RECORDING_ID, 15),
		frameAt(RECORDING_ID, 20),
	];
	const recordingSegments = options.recordingSegments ?? [
		{
			segmentSequenceNumber: 1,
			segmentByteSize: 1,
			receivedAt: NOW,
			durationSeconds: 10,
		},
		{
			segmentSequenceNumber: 2,
			segmentByteSize: 1,
			receivedAt: NOW,
			durationSeconds: 10,
		},
		{
			segmentSequenceNumber: 3,
			segmentByteSize: 1,
			receivedAt: NOW,
			durationSeconds: 10,
		},
	];
	const recordingAudioSegments =
		options.recordingAudioSegments ??
		recordingSegments.map((segment) => ({
			recordingId: RECORDING_ID,
			segmentSequenceNumber: segment.segmentSequenceNumber,
			audioBytes: new Uint8Array([segment.segmentSequenceNumber]),
			audioMimeType: "audio/webm",
		}));
	const drafts = [...(options.drafts ?? [])];
	const consumeDailyOperation = vi.fn<ConsumeDailyOperation>(
		async () => options.consumeResult ?? countedResult,
	);
	const transcribeRecordingSegment = vi.fn<
		RecordingSegmentTranscriber["transcribeRecordingSegment"]
	>(async (segment) => {
		if (options.transcriptionErrors?.includes(segment.segmentSequenceNumber)) {
			throw new Error(
				`transcription failed for ${segment.segmentSequenceNumber}`,
			);
		}
		return `transcript-${segment.segmentSequenceNumber}`;
	});
	const logError = vi.fn<(message: string) => void>();
	const dependencies: ManualGenerateDependencies = {
		sourceReader: {
			readManualSource: async () => options.source ?? validSource,
		},
		stepWriter: {
			writeManualStepDraft: async (input) => {
				stepWriterCalls.push(input);
				return drafts.shift() ?? options.draft ?? createDraft(defaultStep);
			},
		},
		manualRepository: {
			findManualByWorkId: async () => options.existingManual ?? null,
			saveManual: async () => {
				writes.push("saveManual");
			},
			listManualVersionsByManualId: async () => options.existingVersions ?? [],
			saveManualVersion: async () => {
				writes.push("saveManualVersion");
				if (options.saveManualVersionError !== undefined) {
					throw options.saveManualVersionError;
				}
			},
			listManualFeedbacksByVersion: async () => [],
			saveManualFeedback: async () => {},
			listVideoEditInstructionsByVersion: async () => [],
			saveVideoEditInstruction: async () => {},
			updateVoiceReuseAllowed: async () => {},
		},
		documentStore: {
			saveManualDocument: async ({ document }) => {
				writes.push("saveManualDocument");
				savedDocuments.push(document);
			},
			findManualDocument: async () => null,
		},
		frameSource: {
			listRecordingFrameOffsets: async ({
				recordingId,
			}: {
				recordingId: RecordingId;
			}) => {
				frameOffsetReads.push(recordingId);
				return recordingFrames
					.filter((frame) => frame.recordingId === recordingId)
					.map((frame) => frame.offsetSeconds);
			},
			readRecordingFrame: async ({
				recordingId,
				offsetSeconds,
			}: {
				recordingId: RecordingId;
				offsetSeconds: number;
			}) => {
				frameReads.push(offsetSeconds);
				if (options.unreadableFrameOffsets?.includes(offsetSeconds))
					return null;
				return (
					recordingFrames.find(
						(frame) =>
							frame.recordingId === recordingId &&
							frame.offsetSeconds === offsetSeconds,
					)?.imageBytes ?? null
				);
			},
		},
		recordingSegmentSource: {
			listSegments: async (recordingId: RecordingId) => {
				segmentListReads.push(recordingId);
				return recordingSegments;
			},
		},
		recordingAudioSource: {
			readRecordingSegments: async (
				recordingId: string,
				segmentSequenceNumbers?: number[],
			) => {
				audioReads.push(recordingId as RecordingId);
				audioSequenceReads.push(segmentSequenceNumbers);
				if (options.audioReadError === true) {
					throw new Error("audio store unavailable");
				}
				return segmentSequenceNumbers === undefined
					? recordingAudioSegments
					: recordingAudioSegments.filter((segment) =>
							segmentSequenceNumbers.includes(segment.segmentSequenceNumber),
						);
			},
		} satisfies RecordingAudioSource,
		recordingSegmentTranscriber: { transcribeRecordingSegment },
		logError,
		consumeDailyOperation,
		manualIdGenerator: { generateManualId: () => NEW_MANUAL_ID },
		clock: { now: () => NOW },
		...(options.stepScenesEnabled === undefined
			? {}
			: { stepScenesEnabled: options.stepScenesEnabled }),
	} as ManualGenerateDependencies & { stepScenesEnabled?: boolean };
	return {
		dependencies,
		writes,
		frameReads,
		frameOffsetReads,
		segmentListReads,
		audioReads,
		consumeDailyOperation,
		stepWriterCalls,
		savedDocuments,
		audioSequenceReads,
		transcribeRecordingSegment,
		logError,
	};
};

describe("manualGenerate", () => {
	describe("daily operation limit", () => {
		it("does not consume a daily operation on a first generation", async () => {
			const { dependencies, consumeDailyOperation } = createFakes({
				existingManual: null,
			});

			await manualGenerate(dependencies)(request);

			expect(consumeDailyOperation).not.toHaveBeenCalled();
		});

		it("consumes one regenerateManual operation at the clock time on a regeneration", async () => {
			const { dependencies, consumeDailyOperation } = createFakes({
				existingManual,
				existingVersions: [existingVersion],
			});

			await manualGenerate(dependencies)(request);

			expect(consumeDailyOperation).toHaveBeenCalledTimes(1);
			expect(consumeDailyOperation).toHaveBeenCalledWith({
				userId: USER_ID,
				operation: "regenerateManual",
				occurredAt: NOW,
			});
		});

		it("returns dailyLimitReached and writes nothing when the limit is reached", async () => {
			const { dependencies, writes } = createFakes({
				existingManual,
				existingVersions: [existingVersion],
				consumeResult: limitReachedResult,
			});

			const result = await manualGenerate(dependencies)(request);

			expect(result).toEqual({ status: "error", reason: "dailyLimitReached" });
			expect(writes).toEqual([]);
		});

		it("does not transcribe any segment when the limit is reached", async () => {
			const { dependencies, transcribeRecordingSegment } = createFakes({
				existingManual,
				existingVersions: [existingVersion],
				consumeResult: limitReachedResult,
			});

			await manualGenerate(dependencies)(request);

			expect(transcribeRecordingSegment).not.toHaveBeenCalled();
		});

		it("does not transcribe any segment when createOnly skips an existing manual", async () => {
			const { dependencies, transcribeRecordingSegment, writes } = createFakes({
				existingManual,
				existingVersions: [existingVersion],
			});

			const result = await manualGenerate(dependencies)({
				...request,
				createOnly: true,
			});

			expect(result).toEqual({ status: "skipped", reason: "manualExists" });
			expect(writes).toEqual([]);
			expect(transcribeRecordingSegment).not.toHaveBeenCalled();
		});

		it("returns the next version number when the regeneration is counted", async () => {
			const { dependencies } = createFakes({
				existingManual,
				existingVersions: [existingVersion],
				consumeResult: countedResult,
			});

			const result = await manualGenerate(dependencies)(request);

			expect(result).toMatchObject({
				status: "ok",
				manualVersionNumber: 2,
			});
		});
	});

	describe("write order", () => {
		it("writes the manual, then the version, then the document on a first generation", async () => {
			const { dependencies, writes } = createFakes({ existingManual: null });

			const result = await manualGenerate(dependencies)(request);

			expect(result).toMatchObject({ status: "ok", manualVersionNumber: 1 });
			expect(writes).toEqual([
				"saveManual",
				"saveManualVersion",
				"saveManualDocument",
			]);
		});

		it("does not save the manual again on a regeneration", async () => {
			const { dependencies, writes } = createFakes({
				existingManual,
				existingVersions: [existingVersion],
			});

			await manualGenerate(dependencies)(request);

			expect(writes).toEqual(["saveManualVersion", "saveManualDocument"]);
		});
	});

	describe("version save failure", () => {
		it.each([
			{
				label: "first generation",
				existingManual: null,
				existingVersions: [],
			},
			{
				label: "regeneration",
				existingManual,
				existingVersions: [existingVersion],
			},
		])(
			"does not write the document and propagates the error when saving the version fails on a $label",
			async ({ existingManual: manual, existingVersions }) => {
				const versionError = new Error("version write failed");
				const { dependencies, writes } = createFakes({
					existingManual: manual,
					existingVersions,
					saveManualVersionError: versionError,
				});

				await expect(manualGenerate(dependencies)(request)).rejects.toBe(
					versionError,
				);
				expect(writes).not.toContain("saveManualDocument");
			},
		);
	});

	describe("step occurrence check", () => {
		const stepDraft = (steps: ManualStepDraft["steps"]): ManualStepDraft => ({
			prerequisites: ["Signed in"],
			completionCriteria: "The menu is open",
			steps,
		});
		const openStep = {
			heading: "Open the menu",
			instruction: "Open the menu",
			sceneRecordingId: RECORDING_ID,
			sceneRecordingOffsetSeconds: 15,
		};
		const selectStep = {
			heading: "Select the item",
			instruction: "Select the item",
			sceneRecordingId: RECORDING_ID,
			sceneRecordingOffsetSeconds: 15,
		};
		const confirmStep = {
			heading: "Confirm",
			instruction: "Confirm",
			sceneRecordingId: RECORDING_ID,
			sceneRecordingOffsetSeconds: 20,
		};
		const noFrameStep = {
			heading: "Confirm",
			instruction: "Confirm",
			sceneRecordingId: null,
			sceneRecordingOffsetSeconds: null,
		};

		it("merges adjacent steps that still share a frame after the retry into one step", async () => {
			const { dependencies, savedDocuments, stepWriterCalls } = createFakes({
				recordingFrames: [frameAt(RECORDING_ID, 15), frameAt(RECORDING_ID, 20)],
				drafts: [
					stepDraft([openStep, selectStep, confirmStep]),
					stepDraft([openStep, selectStep, confirmStep]),
				],
				stepScenesEnabled: true,
			});

			const result = await manualGenerate(dependencies)(request);

			expect(result).toMatchObject({ status: "ok" });
			expect(stepWriterCalls).toHaveLength(2);
			expect(savedDocuments[0]).toMatchObject({
				steps: [
					{
						stepNumber: 1,
						heading: "Open the menu・Select the item",
						instruction: "Open the menu\nSelect the item",
						sceneRecordingId: RECORDING_ID,
						sceneRecordingOffsetSeconds: 15,
					},
					{
						stepNumber: 2,
						heading: "Confirm",
						instruction: "Confirm",
						sceneRecordingId: RECORDING_ID,
						sceneRecordingOffsetSeconds: 20,
					},
				],
			});
		});

		it.each([
			{
				label: "two adjacent blank headings sharing a frame",
				steps: [
					{ ...openStep, heading: "" },
					{ ...selectStep, heading: "" },
				],
			},
			{
				label: "a blank heading merged with a non-blank heading",
				steps: [{ ...openStep, heading: "" }, selectStep],
			},
			{
				label: "a list-number-only heading merged with a non-blank heading",
				steps: [{ ...openStep, heading: "1." }, selectStep],
			},
			{
				label: "a leading frameless blank heading merged with a framed step",
				steps: [{ ...noFrameStep, heading: "" }, openStep],
			},
		])("fails with emptyHeading for $label", async ({ steps }) => {
			const { dependencies, writes, savedDocuments, stepWriterCalls } =
				createFakes({
					recordingFrames: [
						frameAt(RECORDING_ID, 15),
						frameAt(RECORDING_ID, 20),
					],
					drafts: [stepDraft(steps), stepDraft(steps)],
					stepScenesEnabled: true,
				});

			await expect(manualGenerate(dependencies)(request)).resolves.toEqual({
				status: "error",
				reason: "document_emptyHeading",
			});
			expect(stepWriterCalls).toHaveLength(2);
			expect(writes).toEqual([]);
			expect(savedDocuments).toEqual([]);
		});

		it("does not move a merged-away step to an unused frame of the recording", async () => {
			const { dependencies, savedDocuments } = createFakes({
				recordingFrames: [frameAt(RECORDING_ID, 15), frameAt(RECORDING_ID, 20)],
				drafts: [
					stepDraft([openStep, selectStep]),
					stepDraft([openStep, selectStep]),
				],
				stepScenesEnabled: true,
			});

			await manualGenerate(dependencies)(request);

			expect(savedDocuments[0]).toMatchObject({
				steps: [{ sceneRecordingOffsetSeconds: 15 }],
			});
		});

		it("keeps a non-adjacent duplicate frame as an independent frameless step", async () => {
			const { dependencies, writes, savedDocuments, stepWriterCalls } =
				createFakes({
					recordingFrames: [
						frameAt(RECORDING_ID, 15),
						frameAt(RECORDING_ID, 20),
					],
					drafts: [
						stepDraft([openStep, confirmStep, selectStep]),
						stepDraft([openStep, confirmStep, selectStep]),
					],
					stepScenesEnabled: true,
				});

			const result = await manualGenerate(dependencies)(request);
			expect(result).toMatchObject({ status: "ok" });
			expect(stepWriterCalls).toHaveLength(2);
			expect(writes).toEqual([
				"saveManual",
				"saveManualVersion",
				"saveManualDocument",
			]);
			expect(savedDocuments[0]).toMatchObject({
				steps: [
					{
						stepNumber: 1,
						heading: "Open the menu",
						sceneRecordingOffsetSeconds: 15,
					},
					{
						stepNumber: 2,
						heading: "Confirm",
						sceneRecordingOffsetSeconds: 20,
					},
					{
						stepNumber: 3,
						heading: "Select the item",
						instruction: "Select the item",
						sceneRecordingId: null,
						sceneRecordingOffsetSeconds: null,
					},
				],
			});
		});

		it("keeps a frameless step after an image as an independent step", async () => {
			const { dependencies, writes, savedDocuments, stepWriterCalls } =
				createFakes({
					recordingFrames: [
						frameAt(RECORDING_ID, 15),
						frameAt(RECORDING_ID, 20),
					],
					drafts: [
						stepDraft([openStep, noFrameStep, confirmStep]),
						stepDraft([openStep, noFrameStep, confirmStep]),
					],
					stepScenesEnabled: true,
				});

			const result = await manualGenerate(dependencies)(request);

			expect(result).toMatchObject({ status: "ok" });
			expect(stepWriterCalls).toHaveLength(2);
			expect(writes).toEqual([
				"saveManual",
				"saveManualVersion",
				"saveManualDocument",
			]);
			expect(savedDocuments[0]).toMatchObject({
				steps: [
					{
						stepNumber: 1,
						heading: "Open the menu",
						instruction: "Open the menu",
						sceneRecordingId: RECORDING_ID,
						sceneRecordingOffsetSeconds: 15,
					},
					{
						stepNumber: 2,
						heading: "Confirm",
						instruction: "Confirm",
						sceneRecordingId: null,
						sceneRecordingOffsetSeconds: null,
					},
					{
						stepNumber: 3,
						heading: "Confirm",
						sceneRecordingId: RECORDING_ID,
						sceneRecordingOffsetSeconds: 20,
					},
				],
			});
		});

		it("keeps several consecutive frameless steps independently", async () => {
			const secondNoFrameStep = {
				...noFrameStep,
				heading: "Explain",
				instruction: "Explain",
			};
			const { dependencies, savedDocuments } = createFakes({
				recordingFrames: [frameAt(RECORDING_ID, 15), frameAt(RECORDING_ID, 20)],
				drafts: [
					stepDraft([openStep, noFrameStep, secondNoFrameStep, confirmStep]),
					stepDraft([openStep, noFrameStep, secondNoFrameStep, confirmStep]),
				],
				stepScenesEnabled: true,
			});

			await manualGenerate(dependencies)(request);

			expect(savedDocuments[0]).toMatchObject({
				steps: [
					{
						stepNumber: 1,
						heading: "Open the menu",
						instruction: "Open the menu",
						sceneRecordingId: RECORDING_ID,
						sceneRecordingOffsetSeconds: 15,
					},
					{
						stepNumber: 2,
						heading: "Confirm",
						instruction: "Confirm",
						sceneRecordingId: null,
						sceneRecordingOffsetSeconds: null,
					},
					{
						stepNumber: 3,
						heading: "Explain",
						instruction: "Explain",
						sceneRecordingId: null,
						sceneRecordingOffsetSeconds: null,
					},
					{ stepNumber: 4, sceneRecordingOffsetSeconds: 20 },
				],
			});
		});

		it("keeps a frameless step at the start independently", async () => {
			const startNoFrameStep = {
				...noFrameStep,
				heading: "Explain",
				instruction: "Explain",
			};
			const { dependencies, savedDocuments } = createFakes({
				recordingFrames: [frameAt(RECORDING_ID, 15)],
				drafts: [
					stepDraft([startNoFrameStep, openStep]),
					stepDraft([startNoFrameStep, openStep]),
				],
				stepScenesEnabled: true,
			});

			const result = await manualGenerate(dependencies)(request);

			expect(result).toMatchObject({ status: "ok" });
			expect(savedDocuments[0]).toMatchObject({
				steps: [
					{
						stepNumber: 1,
						heading: "Explain",
						instruction: "Explain",
						sceneRecordingId: null,
						sceneRecordingOffsetSeconds: null,
					},
					{
						stepNumber: 2,
						heading: "Open the menu",
						instruction: "Open the menu",
						sceneRecordingId: RECORDING_ID,
						sceneRecordingOffsetSeconds: 15,
					},
				],
			});
		});

		it("does not repeat a frame after an intervening frameless step", async () => {
			const repeatedFrameStep = {
				...selectStep,
				heading: "Select",
				instruction: "Select",
			};
			const { dependencies, savedDocuments } = createFakes({
				recordingFrames: [frameAt(RECORDING_ID, 15)],
				drafts: [
					stepDraft([openStep, noFrameStep, repeatedFrameStep]),
					stepDraft([openStep, noFrameStep, repeatedFrameStep]),
				],
				stepScenesEnabled: true,
			});

			const result = await manualGenerate(dependencies)(request);

			expect(result).toMatchObject({ status: "ok" });
			expect(savedDocuments[0]).toMatchObject({
				steps: [
					{
						stepNumber: 1,
						heading: "Open the menu",
						instruction: "Open the menu",
						sceneRecordingId: RECORDING_ID,
						sceneRecordingOffsetSeconds: 15,
					},
					{
						stepNumber: 2,
						heading: "Confirm",
						instruction: "Confirm",
						sceneRecordingId: null,
						sceneRecordingOffsetSeconds: null,
					},
					{
						stepNumber: 3,
						heading: "Select",
						instruction: "Select",
						sceneRecordingId: null,
						sceneRecordingOffsetSeconds: null,
					},
				],
			});
		});

		it("keeps an unselectable step independent after the one retry", async () => {
			const rejectedStep = { ...defaultStep, sceneRecordingOffsetSeconds: 21 };
			const { dependencies, savedDocuments, stepWriterCalls } = createFakes({
				recordingFrames: [frameAt(RECORDING_ID, 15), frameAt(RECORDING_ID, 20)],
				drafts: [
					createDraft(rejectedStep),
					stepDraft([openStep, noFrameStep, confirmStep]),
				],
				stepScenesEnabled: true,
			});

			const result = await manualGenerate(dependencies)(request);

			expect(result).toMatchObject({ status: "ok" });
			expect(stepWriterCalls).toHaveLength(2);
			expect(savedDocuments[0]).toMatchObject({
				steps: [
					{
						stepNumber: 1,
						heading: "Open the menu",
						sceneRecordingId: RECORDING_ID,
					},
					{
						stepNumber: 2,
						heading: "Confirm",
						instruction: "Confirm",
						sceneRecordingId: null,
						sceneRecordingOffsetSeconds: null,
					},
					{
						stepNumber: 3,
						heading: "Confirm",
						sceneRecordingOffsetSeconds: 20,
					},
				],
			});
		});

		it("keeps a non-adjacent duplicate frameless after the one retry", async () => {
			const rejectedStep = { ...defaultStep, sceneRecordingOffsetSeconds: 21 };
			const repeatedFrameStep = { ...selectStep, instruction: "Select" };
			const { dependencies, savedDocuments, stepWriterCalls } = createFakes({
				recordingFrames: [frameAt(RECORDING_ID, 15), frameAt(RECORDING_ID, 20)],
				drafts: [
					createDraft(rejectedStep),
					stepDraft([openStep, confirmStep, repeatedFrameStep]),
				],
				stepScenesEnabled: true,
			});

			const result = await manualGenerate(dependencies)(request);

			expect(result).toMatchObject({ status: "ok" });
			expect(stepWriterCalls).toHaveLength(2);
			expect(savedDocuments[0]).toMatchObject({
				steps: [
					{ stepNumber: 1, sceneRecordingOffsetSeconds: 15 },
					{ stepNumber: 2, sceneRecordingOffsetSeconds: 20 },
					{
						stepNumber: 3,
						heading: "Select the item",
						instruction: "Select",
						sceneRecordingId: null,
						sceneRecordingOffsetSeconds: null,
					},
				],
			});
		});

		it("logs an unreadable frame with its recording and offset, and generates from the readable frames", async () => {
			const { dependencies, savedDocuments, logError } = createFakes({
				recordingFrames: [
					frameAt(RECORDING_ID, 0),
					frameAt(RECORDING_ID, 60),
					frameAt(RECORDING_ID, 120),
				],
				unreadableFrameOffsets: [60],
				source: {
					...validSource,
					occurrences: [
						{
							recordingId: RECORDING_ID,
							startOffsetSeconds: 0,
							endOffsetSeconds: 180,
						},
					],
				},
				drafts: [
					stepDraft([
						{ ...openStep, sceneRecordingOffsetSeconds: 0 },
						{ ...confirmStep, sceneRecordingOffsetSeconds: 120 },
					]),
				],
				stepScenesEnabled: true,
			});

			await expect(
				manualGenerate(dependencies)(request),
			).resolves.toMatchObject({ status: "ok" });
			expect(logError).toHaveBeenCalledWith(
				expect.stringContaining(`${RECORDING_ID} at offset 60`),
			);
			expect(
				(
					savedDocuments[0] as {
						steps: { sceneRecordingOffsetSeconds: number }[];
					}
				).steps.map((step) => step.sceneRecordingOffsetSeconds),
			).toEqual([0, 120]);
		});

		it("fails with noRecordingFrames when every frame is unreadable", async () => {
			const { dependencies, logError, writes } = createFakes({
				recordingFrames: [frameAt(RECORDING_ID, 15)],
				unreadableFrameOffsets: [15],
				stepScenesEnabled: true,
			});

			await expect(manualGenerate(dependencies)(request)).resolves.toEqual({
				status: "error",
				reason: "noRecordingFrames",
			});
			expect(logError).toHaveBeenCalledWith(
				expect.stringContaining(`${RECORDING_ID} at offset 15`),
			);
			expect(writes).toEqual([]);
		});

		it("fails with stepWithoutFrame and saves nothing when no step keeps a frame after the retry", async () => {
			const { dependencies, writes, stepWriterCalls } = createFakes({
				recordingFrames: [frameAt(RECORDING_ID, 15)],
				drafts: [stepDraft([noFrameStep]), stepDraft([noFrameStep])],
				stepScenesEnabled: true,
			});

			await expect(manualGenerate(dependencies)(request)).resolves.toEqual({
				status: "error",
				reason: "stepWithoutFrame",
			});
			expect(stepWriterCalls).toHaveLength(2);
			expect(writes).toEqual([]);
		});

		it("saves a manual from still frames 60 seconds apart, with one step for each frame and every step on a frame", async () => {
			const { dependencies, savedDocuments, stepWriterCalls } = createFakes({
				recordingFrames: [
					frameAt(RECORDING_ID, 0),
					frameAt(RECORDING_ID, 60),
					frameAt(RECORDING_ID, 120),
				],
				source: {
					...validSource,
					occurrences: [
						{
							recordingId: RECORDING_ID,
							startOffsetSeconds: 0,
							endOffsetSeconds: 180,
						},
					],
				},
				drafts: [
					stepDraft([
						{ ...openStep, sceneRecordingOffsetSeconds: 0 },
						{ ...selectStep, sceneRecordingOffsetSeconds: 0 },
						{ ...confirmStep, sceneRecordingOffsetSeconds: 60 },
						{
							...confirmStep,
							heading: "Save",
							instruction: "Save",
							sceneRecordingOffsetSeconds: 120,
						},
					]),
					stepDraft([
						{ ...openStep, sceneRecordingOffsetSeconds: 0 },
						{ ...selectStep, sceneRecordingOffsetSeconds: 0 },
						{ ...confirmStep, sceneRecordingOffsetSeconds: 60 },
						{
							...confirmStep,
							heading: "Save",
							instruction: "Save",
							sceneRecordingOffsetSeconds: 120,
						},
					]),
				],
				stepScenesEnabled: true,
			});

			const result = await manualGenerate(dependencies)(request);

			expect(result).toMatchObject({ status: "ok" });
			expect(stepWriterCalls).toHaveLength(2);
			expect(savedDocuments[0]).toMatchObject({
				steps: [
					{ stepNumber: 1, sceneRecordingOffsetSeconds: 0 },
					{ stepNumber: 2, sceneRecordingOffsetSeconds: 60 },
					{ stepNumber: 3, sceneRecordingOffsetSeconds: 120 },
				],
			});
			const savedSteps = (
				savedDocuments[0] as { steps: { sceneRecordingId: unknown }[] }
			).steps;
			expect(
				savedSteps.every((step) => step.sceneRecordingId === RECORDING_ID),
			).toBe(true);
		});

		it("retries later steps that share a frame with an earlier step and accepts a second draft without shared frames", async () => {
			const firstStep = { ...defaultStep, instruction: "Open the menu" };
			const laterDuplicateStep = {
				...defaultStep,
				instruction: "Select the menu item",
			};
			const duplicateDraft = createDraft(firstStep);
			duplicateDraft.steps.push(laterDuplicateStep);
			const retriedDraft = createDraft(firstStep);
			retriedDraft.steps.push({
				...laterDuplicateStep,
				sceneRecordingOffsetSeconds: 20,
			});
			const { dependencies, stepWriterCalls } = createFakes({
				drafts: [duplicateDraft, retriedDraft],
				stepScenesEnabled: true,
			});

			const result = await manualGenerate(dependencies)(request);

			expect(result).toMatchObject({ status: "ok", manualVersionNumber: 1 });
			expect(stepWriterCalls).toHaveLength(2);
			expect(stepWriterCalls[1]?.rejectedSteps).toEqual([laterDuplicateStep]);
		});

		it("validates and saves only the retried draft after a blank heading triggers a frame retry", async () => {
			const firstDraft = stepDraft([{ ...openStep, heading: "" }, selectStep]);
			const retriedDraft = stepDraft([
				openStep,
				{ ...selectStep, sceneRecordingOffsetSeconds: 20 },
			]);
			const { dependencies, savedDocuments, stepWriterCalls } = createFakes({
				recordingFrames: [frameAt(RECORDING_ID, 15), frameAt(RECORDING_ID, 20)],
				drafts: [firstDraft, retriedDraft],
				stepScenesEnabled: true,
			});

			const result = await manualGenerate(dependencies)(request);

			expect(result).toMatchObject({ status: "ok" });
			expect(stepWriterCalls).toHaveLength(2);
			expect(savedDocuments[0]).toMatchObject({
				steps: [
					{ stepNumber: 1, heading: "Open the menu" },
					{ stepNumber: 2, heading: "Select the item" },
				],
			});
		});

		it("does not retry when supplied-frame steps do not share a frame", async () => {
			const firstStep = { ...defaultStep, sceneRecordingOffsetSeconds: 10 };
			const secondStep = { ...defaultStep, sceneRecordingOffsetSeconds: 15 };
			const draft = createDraft(firstStep);
			draft.steps.push(secondStep);
			const { dependencies, stepWriterCalls } = createFakes({
				draft,
				stepScenesEnabled: true,
			});

			const result = await manualGenerate(dependencies)(request);

			expect(result).toMatchObject({ status: "ok", manualVersionNumber: 1 });
			expect(stepWriterCalls).toHaveLength(1);
		});

		it("does not check shared frames when step scenes are disabled", async () => {
			const firstStep = { ...defaultStep, instruction: "Open the menu" };
			const laterDuplicateStep = {
				...defaultStep,
				instruction: "Select the menu item",
			};
			const draft = createDraft(firstStep);
			draft.steps.push(laterDuplicateStep);
			const { dependencies, stepWriterCalls } = createFakes({
				draft,
				stepScenesEnabled: false,
			});

			const result = await manualGenerate(dependencies)(request);

			expect(result).toMatchObject({ status: "ok", manualVersionNumber: 1 });
			expect(stepWriterCalls).toHaveLength(1);
		});

		it.each([true, false])(
			"re-asks once with the rejected steps and accepts a corrected draft with step scenes %s",
			async (stepScenesEnabled) => {
				const rejectedStep = {
					...defaultStep,
					sceneRecordingOffsetSeconds: 21,
				};
				const { dependencies, writes, stepWriterCalls, consumeDailyOperation } =
					createFakes({
						existingManual,
						existingVersions: [existingVersion],
						drafts: [createDraft(rejectedStep), createDraft(defaultStep)],
						stepScenesEnabled,
					});

				const result = await manualGenerate(dependencies)(request);

				expect(result).toMatchObject({ status: "ok", manualVersionNumber: 2 });
				expect(stepWriterCalls).toHaveLength(2);
				expect(stepWriterCalls[0]).not.toHaveProperty("rejectedSteps");
				expect(stepWriterCalls[1]).toMatchObject({
					messages: validSource.messages,
					occurrences: validSource.occurrences,
					feedbackTexts: [],
					rejectedSteps: [rejectedStep],
				});
				expect(writes).toEqual(["saveManualVersion", "saveManualDocument"]);
				expect(consumeDailyOperation).toHaveBeenCalledTimes(1);
			},
		);

		it.each([true, false])(
			"handles an unplaceable retried step with step scenes %s",
			async (stepScenesEnabled) => {
				const rejectedStep = {
					...defaultStep,
					sceneRecordingOffsetSeconds: 21,
				};
				const { dependencies, writes, savedDocuments, stepWriterCalls } =
					createFakes({
						drafts: [createDraft(rejectedStep), createDraft(rejectedStep)],
						stepScenesEnabled,
					});

				const result = await manualGenerate(dependencies)(request);
				expect(stepWriterCalls).toHaveLength(2);
				expect(stepWriterCalls[1]).toMatchObject({
					rejectedSteps: [rejectedStep],
				});
				if (stepScenesEnabled) {
					expect(result).toEqual({
						status: "error",
						reason: "stepWithoutFrame",
					});
					expect(writes).toEqual([]);
					expect(savedDocuments).toEqual([]);
				} else {
					expect(result).toEqual({
						status: "error",
						reason: "stepOutsideOccurrence",
					});
					expect(writes).toEqual([]);
				}
			},
		);

		it("saves a frameless step when its recording is not an occurrence", async () => {
			const framelessStep = {
				...defaultStep,
				instruction: "Use the unavailable recording",
				sceneRecordingId: OTHER_RECORDING_ID,
			};
			const framedStep = {
				...defaultStep,
				instruction: "Open the menu at the captured frame",
				sceneRecordingOffsetSeconds: 15,
			};
			const { dependencies, writes, savedDocuments } = createFakes({
				draft: {
					...createDraft(framelessStep),
					steps: [framelessStep, framedStep],
				},
				stepScenesEnabled: true,
			});

			const result = await manualGenerate(dependencies)(request);

			expect(result).toMatchObject({ status: "ok", manualVersionNumber: 1 });
			expect(savedDocuments[0]).toMatchObject({
				steps: [
					{
						instruction: framelessStep.instruction,
						sceneRecordingId: null,
						sceneRecordingOffsetSeconds: null,
					},
					{
						instruction: framedStep.instruction,
						sceneRecordingId: RECORDING_ID,
						sceneRecordingOffsetSeconds: framedStep.sceneRecordingOffsetSeconds,
					},
				],
			});
			expect(writes).toEqual([
				"saveManual",
				"saveManualVersion",
				"saveManualDocument",
			]);
		});

		it.each([{ offset: -1 }, { offset: 9.999 }, { offset: 20.001 }])(
			"saves a frameless step when its offset is $offset",
			async ({ offset }) => {
				const framelessStep = {
					...defaultStep,
					instruction: `Use the unavailable frame at ${offset}`,
					sceneRecordingOffsetSeconds: offset,
				};
				const framedStep = {
					...defaultStep,
					instruction: "Open the menu at the captured frame",
				};
				const { dependencies, writes, savedDocuments } = createFakes({
					draft: {
						...createDraft(framelessStep),
						steps: [framelessStep, framedStep],
					},
					stepScenesEnabled: true,
				});

				const result = await manualGenerate(dependencies)(request);

				expect(result).toMatchObject({ status: "ok", manualVersionNumber: 1 });
				expect(savedDocuments[0]).toMatchObject({
					steps: [
						{
							instruction: framelessStep.instruction,
							sceneRecordingId: null,
							sceneRecordingOffsetSeconds: null,
						},
						{
							instruction: framedStep.instruction,
							sceneRecordingId: RECORDING_ID,
							sceneRecordingOffsetSeconds:
								framedStep.sceneRecordingOffsetSeconds,
						},
					],
				});
				expect(writes).toEqual([
					"saveManual",
					"saveManualVersion",
					"saveManualDocument",
				]);
			},
		);

		it.each([{ offset: 10 }, { offset: 20 }])(
			"accepts a step offset of $offset on an occurrence boundary",
			async ({ offset }) => {
				const { dependencies, writes } = createFakes({
					draft: (() => {
						const draft = createDraft({
							...defaultStep,
							sceneRecordingOffsetSeconds: offset,
						});
						draft.steps.push(defaultStep);
						return draft;
					})(),
				});

				const result = await manualGenerate(dependencies)(request);

				expect(result).toMatchObject({ status: "ok", manualVersionNumber: 1 });
				expect(writes).toEqual([
					"saveManual",
					"saveManualVersion",
					"saveManualDocument",
				]);
			},
		);
	});

	describe("source and draft validation", () => {
		it.each([
			{
				label: "no source messages",
				source: { messages: [], occurrences: validSource.occurrences },
				draft: createDraft(defaultStep),
				reason: "noSourceMessages",
			},
			{
				label: "no occurrences",
				source: { messages: validSource.messages, occurrences: [] },
				draft: createDraft(defaultStep),
				reason: "noOccurrences",
			},
			{
				label: "an empty instruction",
				source: validSource,
				draft: createDraft({ ...defaultStep, instruction: "" }),
				reason: "document_emptyInstruction",
			},
		])(
			"returns $reason and writes nothing for $label",
			async ({ source, draft, reason }) => {
				const { dependencies, writes } = createFakes({ source, draft });

				const result = await manualGenerate(dependencies)(request);

				expect(result).toEqual({ status: "error", reason });
				expect(writes).toEqual([]);
			},
		);
	});

	describe("recording transcripts", () => {
		it("reads and transcribes only segments overlapping a work occurrence", async () => {
			const { dependencies, audioSequenceReads, transcribeRecordingSegment } =
				createFakes({
					stepScenesEnabled: true,
					source: {
						...validSource,
						occurrences: [
							{
								recordingId: RECORDING_ID,
								startOffsetSeconds: 10.1,
								endOffsetSeconds: 19.9,
							},
						],
					},
				});

			await manualGenerate(dependencies)(request);

			expect(audioSequenceReads).toEqual([[2]]);
			expect(transcribeRecordingSegment).toHaveBeenCalledTimes(1);
			expect(transcribeRecordingSegment).toHaveBeenCalledWith(
				expect.objectContaining({ segmentSequenceNumber: 2 }),
			);
		});

		it.each([1, 2, 3])(
			"rejects with the recording id and failed sequence when segment %s transcription throws",
			async (failedSequenceNumber) => {
				const { dependencies, writes, transcribeRecordingSegment } =
					createFakes({
						stepScenesEnabled: true,
						transcriptionErrors: [failedSequenceNumber],
						source: {
							...validSource,
							occurrences: [
								{
									recordingId: RECORDING_ID,
									startOffsetSeconds: 5,
									endOffsetSeconds: 25,
								},
							],
						},
					});

				const error = await manualGenerate(dependencies)(request).catch(
					(error: unknown) => error,
				);

				expect(error).toBeInstanceOf(Error);
				expect((error as Error).message).toContain(RECORDING_ID);
				expect((error as Error).message).toContain(
					`segment ${failedSequenceNumber}`,
				);
				expect(
					transcribeRecordingSegment.mock.calls.map(
						([segment]) => segment.segmentSequenceNumber,
					),
				).toEqual([1, 2, 3]);
				expect(writes).toEqual([]);
			},
		);

		it("passes transcripts for overlapping segments to the step writer", async () => {
			const { dependencies, stepWriterCalls } = createFakes({
				stepScenesEnabled: true,
				source: {
					...validSource,
					occurrences: [
						{
							recordingId: RECORDING_ID,
							startOffsetSeconds: 5,
							endOffsetSeconds: 25,
						},
					],
				},
			});

			await manualGenerate(dependencies)(request);

			expect(stepWriterCalls[0]?.transcripts).toEqual([
				{
					recordingId: RECORDING_ID,
					startOffsetSeconds: 0,
					endOffsetSeconds: 10,
					text: "transcript-1",
				},
				{
					recordingId: RECORDING_ID,
					startOffsetSeconds: 10,
					endOffsetSeconds: 20,
					text: "transcript-2",
				},
				{
					recordingId: RECORDING_ID,
					startOffsetSeconds: 20,
					endOffsetSeconds: 30,
					text: "transcript-3",
				},
			]);
		});

		it("rejects generation and names the failed segment when a transcript fails", async () => {
			const { dependencies, writes, transcribeRecordingSegment } = createFakes({
				stepScenesEnabled: true,
				transcriptionErrors: [2],
			});

			const error = await manualGenerate(dependencies)(request).catch(
				(error: unknown) => error,
			);

			expect(error).toBeInstanceOf(Error);
			expect((error as Error).message).toContain(
				`recording ${RECORDING_ID}, segment 2`,
			);
			expect(transcribeRecordingSegment).toHaveBeenCalledWith(
				expect.objectContaining({ segmentSequenceNumber: 2 }),
			);
			expect(writes).toEqual([]);
		});

		it("rejects generation and names every overlapping segment when audio cannot be read", async () => {
			const {
				dependencies,
				transcribeRecordingSegment,
				writes,
				audioSequenceReads,
			} = createFakes({
				stepScenesEnabled: true,
				audioReadError: true,
				source: {
					...validSource,
					occurrences: [
						{
							recordingId: RECORDING_ID,
							startOffsetSeconds: 5,
							endOffsetSeconds: 25,
						},
					],
				},
			});

			const error = await manualGenerate(dependencies)(request).catch(
				(error: unknown) => error,
			);

			expect(error).toBeInstanceOf(Error);
			for (const segmentSequenceNumber of [1, 2, 3]) {
				expect((error as Error).message).toContain(
					`recording ${RECORDING_ID}, segment ${segmentSequenceNumber}`,
				);
			}
			expect(transcribeRecordingSegment).not.toHaveBeenCalled();
			expect(audioSequenceReads).toEqual([[1, 2, 3]]);
			expect(writes).toEqual([]);
		});

		it("rejects generation and names missing audio after transcribing the other segments", async () => {
			const { dependencies, transcribeRecordingSegment, writes } = createFakes({
				stepScenesEnabled: true,
				recordingAudioSegments: [
					{
						recordingId: RECORDING_ID,
						segmentSequenceNumber: 1,
						audioBytes: new Uint8Array([1]),
						audioMimeType: "audio/webm",
					},
					{
						recordingId: RECORDING_ID,
						segmentSequenceNumber: 3,
						audioBytes: new Uint8Array([3]),
						audioMimeType: "audio/webm",
					},
				],
				source: {
					...validSource,
					occurrences: [
						{
							recordingId: RECORDING_ID,
							startOffsetSeconds: 5,
							endOffsetSeconds: 25,
						},
					],
				},
			});

			const error = await manualGenerate(dependencies)(request).catch(
				(error: unknown) => error,
			);

			expect(error).toBeInstanceOf(Error);
			expect((error as Error).message).toContain(
				`recording ${RECORDING_ID}, segment 2`,
			);
			expect(
				transcribeRecordingSegment.mock.calls.map(
					([segment]) => segment.segmentSequenceNumber,
				),
			).toEqual([1, 3]);
			expect(writes).toEqual([]);
		});

		it("does not transcribe segments after a segment without duration", async () => {
			const { dependencies, transcribeRecordingSegment } = createFakes({
				stepScenesEnabled: true,
				source: {
					...validSource,
					occurrences: [
						{
							recordingId: RECORDING_ID,
							startOffsetSeconds: 0,
							endOffsetSeconds: 40,
						},
					],
				},
				recordingSegments: [
					{
						segmentSequenceNumber: 1,
						segmentByteSize: 1,
						receivedAt: NOW,
						durationSeconds: 10,
					},
					{
						segmentSequenceNumber: 2,
						segmentByteSize: 1,
						receivedAt: NOW,
					},
					{
						segmentSequenceNumber: 3,
						segmentByteSize: 1,
						receivedAt: NOW,
						durationSeconds: 10,
					},
				],
			});

			await manualGenerate(dependencies)(request);

			expect(transcribeRecordingSegment).toHaveBeenCalledTimes(1);
			expect(transcribeRecordingSegment).toHaveBeenCalledWith(
				expect.objectContaining({ segmentSequenceNumber: 1 }),
			);
		});

		it("builds the manual from the recordings that have frames when another recording has none", async () => {
			const otherRecordingId = "recording-2" as RecordingId;
			const { dependencies, stepWriterCalls } = createFakes({
				stepScenesEnabled: true,
				source: {
					...validSource,
					occurrences: [
						{
							recordingId: RECORDING_ID,
							startOffsetSeconds: 0,
							endOffsetSeconds: 40,
						},
						{
							recordingId: otherRecordingId,
							startOffsetSeconds: 0,
							endOffsetSeconds: 40,
						},
					],
				},
				recordingFrames: [frameAt(RECORDING_ID, 10)],
			});

			const result = await manualGenerate(dependencies)(request);

			expect(result).not.toEqual({
				status: "error",
				reason: "noRecordingFrames",
			});
			expect(stepWriterCalls).not.toHaveLength(0);
		});

		it("does not consume the daily count when no recording has a frame", async () => {
			const { dependencies, consumeDailyOperation } = createFakes({
				stepScenesEnabled: true,
				existingManual,
				existingVersions: [existingVersion],
				recordingFrames: [],
			});

			await expect(manualGenerate(dependencies)(request)).resolves.toEqual({
				status: "error",
				reason: "noRecordingFrames",
			});
			expect(consumeDailyOperation).not.toHaveBeenCalled();
		});

		it("does not transcribe when a recording has no usable frame", async () => {
			const { dependencies, transcribeRecordingSegment } = createFakes({
				stepScenesEnabled: true,
				recordingFrames: [],
			});

			await expect(manualGenerate(dependencies)(request)).resolves.toEqual({
				status: "error",
				reason: "noRecordingFrames",
			});
			expect(transcribeRecordingSegment).not.toHaveBeenCalled();
		});

		it("passes no transcripts when no segment overlaps", async () => {
			const { dependencies, stepWriterCalls } = createFakes({
				stepScenesEnabled: true,
				source: {
					...validSource,
					occurrences: [
						{
							recordingId: RECORDING_ID,
							startOffsetSeconds: 30,
							endOffsetSeconds: 40,
						},
					],
				},
				recordingFrames: [frameAt(RECORDING_ID, 30)],
				draft: createDraft({ ...defaultStep, sceneRecordingOffsetSeconds: 30 }),
			});

			await manualGenerate(dependencies)(request);

			expect(stepWriterCalls[0]?.transcripts).toEqual([]);
		});
	});
});

describe("manualGenerate step scene frames", () => {
	const scenesFrames = [frameAt(RECORDING_ID, 12), frameAt(RECORDING_ID, 18)];

	it.each([{ offset: 12 }, { offset: 18 }])(
		"accepts a step whose offset $offset equals a supplied frame offset",
		async ({ offset }) => {
			const { dependencies, writes } = createFakes({
				stepScenesEnabled: true,
				recordingFrames: scenesFrames,
				draft: createDraft({
					...defaultStep,
					sceneRecordingOffsetSeconds: offset,
				}),
			});

			const result = await manualGenerate(dependencies)(request);

			expect(result).toMatchObject({ status: "ok", manualVersionNumber: 1 });
			expect(writes).toEqual([
				"saveManual",
				"saveManualVersion",
				"saveManualDocument",
			]);
		},
	);

	it("re-asks once with the rejected step when its offset has no supplied frame, then accepts the corrected draft", async () => {
		const rejectedStep = { ...defaultStep, sceneRecordingOffsetSeconds: 15 };
		const correctedStep = { ...defaultStep, sceneRecordingOffsetSeconds: 12 };
		const { dependencies, writes, stepWriterCalls } = createFakes({
			stepScenesEnabled: true,
			recordingFrames: scenesFrames,
			drafts: [createDraft(rejectedStep), createDraft(correctedStep)],
		});

		const result = await manualGenerate(dependencies)(request);

		expect(result).toMatchObject({ status: "ok", manualVersionNumber: 1 });
		expect(stepWriterCalls).toHaveLength(2);
		expect(stepWriterCalls[1]).toMatchObject({
			rejectedSteps: [rejectedStep],
		});
		expect(writes).toEqual([
			"saveManual",
			"saveManualVersion",
			"saveManualDocument",
		]);
	});

	it("saves the retry with a frameless step when its frame was not supplied", async () => {
		const rejectedStep = {
			...defaultStep,
			instruction: "Use the unavailable frame",
			sceneRecordingOffsetSeconds: 15,
		};
		const framedStep = {
			...defaultStep,
			instruction: "Open the menu at the supplied frame",
			sceneRecordingOffsetSeconds: 12,
		};
		const { dependencies, writes, savedDocuments, stepWriterCalls } =
			createFakes({
				stepScenesEnabled: true,
				recordingFrames: scenesFrames,
				drafts: [
					createDraft(rejectedStep),
					{ ...createDraft(rejectedStep), steps: [rejectedStep, framedStep] },
				],
			});

		const result = await manualGenerate(dependencies)(request);

		expect(result).toMatchObject({ status: "ok", manualVersionNumber: 1 });
		expect(stepWriterCalls).toHaveLength(2);
		expect(savedDocuments[0]).toMatchObject({
			steps: [
				{
					instruction: rejectedStep.instruction,
					sceneRecordingId: null,
					sceneRecordingOffsetSeconds: null,
				},
				{
					instruction: framedStep.instruction,
					sceneRecordingId: RECORDING_ID,
					sceneRecordingOffsetSeconds: framedStep.sceneRecordingOffsetSeconds,
				},
			],
		});
		expect(writes).toEqual([
			"saveManual",
			"saveManualVersion",
			"saveManualDocument",
		]);
	});

	it("saves some unplaceable steps frameless after the retry", async () => {
		const framedStep = {
			...defaultStep,
			heading: "Open the menu",
			sceneRecordingOffsetSeconds: 12,
		};
		const unsuppliedFrameStep = {
			...defaultStep,
			heading: "Type the value",
			sceneRecordingOffsetSeconds: 15,
		};
		const outsideOccurrenceStep = {
			...defaultStep,
			heading: "Submit the form",
			sceneRecordingOffsetSeconds: 25,
		};
		const draft = createDraft(framedStep);
		draft.steps.push(unsuppliedFrameStep, outsideOccurrenceStep);
		const { dependencies, savedDocuments, writes } = createFakes({
			stepScenesEnabled: true,
			recordingFrames: [
				frameAt(RECORDING_ID, 12),
				frameAt(RECORDING_ID, 18),
				frameAt(RECORDING_ID, 25),
			],
			drafts: [draft, draft],
		});

		const result = await manualGenerate(dependencies)(request);

		expect(result).toMatchObject({ status: "ok", manualVersionNumber: 1 });
		expect(savedDocuments[0]).toMatchObject({
			steps: [
				{
					heading: "Open the menu",
					instruction: defaultStep.instruction,
					sceneRecordingId: RECORDING_ID,
					sceneRecordingOffsetSeconds: 12,
				},
				{
					heading: "Type the value",
					instruction: defaultStep.instruction,
					sceneRecordingId: null,
					sceneRecordingOffsetSeconds: null,
				},
				{
					heading: "Submit the form",
					instruction: defaultStep.instruction,
					sceneRecordingId: null,
					sceneRecordingOffsetSeconds: null,
				},
			],
		});
		expect(writes).toEqual([
			"saveManual",
			"saveManualVersion",
			"saveManualDocument",
		]);
	});

	it("returns stepWithoutFrame and saves nothing when every step is unplaceable", async () => {
		const firstStep = {
			...defaultStep,
			heading: "Type the value",
			sceneRecordingOffsetSeconds: 15,
		};
		const secondStep = {
			...defaultStep,
			heading: "Submit the form",
			sceneRecordingId: OTHER_RECORDING_ID,
			sceneRecordingOffsetSeconds: 25,
		};
		const draft = createDraft(firstStep);
		draft.steps.push(secondStep);
		const { dependencies, savedDocuments, writes } = createFakes({
			stepScenesEnabled: true,
			recordingFrames: scenesFrames,
			drafts: [draft, draft],
		});

		await expect(manualGenerate(dependencies)(request)).resolves.toEqual({
			status: "error",
			reason: "stepWithoutFrame",
		});
		expect(savedDocuments).toEqual([]);
		expect(writes).toEqual([]);
	});

	it("reads image bytes only for the frames the step writer receives", async () => {
		const longRecordingFrames = Array.from({ length: 200 }, (_, index) =>
			frameAt(RECORDING_ID, index + 1),
		);
		const { dependencies, stepWriterCalls, frameReads } = createFakes({
			stepScenesEnabled: true,
			recordingFrames: longRecordingFrames,
			source: {
				...validSource,
				occurrences: [
					{
						recordingId: RECORDING_ID,
						startOffsetSeconds: 1,
						endOffsetSeconds: 200,
					},
				],
			},
			draft: createDraft({ ...defaultStep, sceneRecordingOffsetSeconds: 1 }),
		});

		await manualGenerate(dependencies)(request);

		const givenFrames = stepWriterCalls[0]?.frames ?? [];
		expect(givenFrames).toHaveLength(60);
		expect([...frameReads].sort((a, b) => a - b)).toEqual(
			givenFrames.map((frame) => frame.offsetSeconds).sort((a, b) => a - b),
		);
	});

	it("gives the step writer only the frames inside the occurrence ranges", async () => {
		const { dependencies, stepWriterCalls } = createFakes({
			stepScenesEnabled: true,
			recordingFrames: [
				frameAt(RECORDING_ID, 5),
				frameAt(RECORDING_ID, 12),
				frameAt(RECORDING_ID, 18),
				frameAt(RECORDING_ID, 25),
				frameAt(OTHER_RECORDING_ID, 15),
			],
			draft: createDraft({ ...defaultStep, sceneRecordingOffsetSeconds: 12 }),
		});

		await manualGenerate(dependencies)(request);

		expect(
			stepWriterCalls[0]?.frames?.map((frame) => [
				frame.recordingId,
				frame.offsetSeconds,
			]),
		).toEqual([
			[RECORDING_ID, 12],
			[RECORDING_ID, 18],
		]);
	});

	it("uses the frame at exactly the step offset", async () => {
		const { dependencies, stepWriterCalls } = createFakes({
			stepScenesEnabled: true,
			recordingFrames: [frameAt(RECORDING_ID, 12), frameAt(RECORDING_ID, 18)],
			draft: createDraft({ ...defaultStep, sceneRecordingOffsetSeconds: 18 }),
		});

		await manualGenerate(dependencies)(request);

		expect(
			stepWriterCalls[0]?.frames?.some((frame) => frame.offsetSeconds === 18),
		).toBe(true);
	});

	it("fails with noRecordingFrames, after logging it, when the only listed recording frame cannot be read", async () => {
		const { dependencies, stepWriterCalls, logError } = createFakes({
			stepScenesEnabled: true,
			recordingFrames: [frameAt(RECORDING_ID, 15)],
		});
		dependencies.frameSource.readRecordingFrame = async () => null;

		await expect(manualGenerate(dependencies)(request)).resolves.toEqual({
			status: "error",
			reason: "noRecordingFrames",
		});
		expect(logError).toHaveBeenCalledWith(
			expect.stringContaining(`${RECORDING_ID} at offset 15`),
		);
		expect(stepWriterCalls).toHaveLength(0);
	});
});

describe("manualGenerate with manual-step-scenes disabled", () => {
	it("writes one draft without reading frames or transcripts", async () => {
		const {
			dependencies,
			stepWriterCalls,
			frameReads,
			frameOffsetReads,
			segmentListReads,
			audioReads,
			transcribeRecordingSegment,
		} = createFakes({
			stepScenesEnabled: false,
			draft: createDraft({
				...defaultStep,
				sceneRecordingOffsetSeconds: 999,
			}),
		});

		const result = await manualGenerate(dependencies)({
			...request,
			countRegeneration: false,
		});

		expect(result).toMatchObject({
			status: "error",
			reason: "stepOutsideOccurrence",
		});
		expect(stepWriterCalls).toHaveLength(2);
		expect(stepWriterCalls[0]).not.toHaveProperty("frames");
		expect(stepWriterCalls[0]).not.toHaveProperty("transcripts");
		expect(frameReads).toEqual([]);
		expect(frameOffsetReads).toEqual([]);
		expect(segmentListReads).toEqual([]);
		expect(audioReads).toEqual([]);
		expect(transcribeRecordingSegment).not.toHaveBeenCalled();
	});
});
