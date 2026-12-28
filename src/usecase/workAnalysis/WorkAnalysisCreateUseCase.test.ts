import { describe, expect, it } from "vitest";
import type { Recording } from "../../domain/recording/Recording";
import {
	type WorkAnalysisCreateInput,
	WorkAnalysisCreateUseCase,
} from "./WorkAnalysisCreateUseCase";
import type {
	ExtractedWork,
	ExtractionRecording,
	RecordingAnalysisFailure,
	RecordingFrame,
	RecordingScreenReading,
	RecordingSegmentAudio,
	WorkAnalysisSnapshot,
} from "./workAnalysisPorts";

const recording = (
	recordingId: string,
	recorderUserId: string,
	startedAt: string,
	durationSeconds: number,
): Recording => ({
	recordingId: recordingId as Recording["recordingId"],
	recorderUserId: recorderUserId as Recording["recorderUserId"],
	startedAt,
	recordingStatus: "saved",
	stoppedAt: new Date(
		Date.parse(startedAt) + durationSeconds * 1000,
	).toISOString(),
});

const segmentsFor = (recordingId: string): RecordingSegmentAudio[] => [
	{
		recordingId,
		segmentSequenceNumber: 1,
		audioBytes: new Uint8Array([1]),
		audioMimeType: "audio/webm",
	},
];

const framesFor = (recordingId: string): RecordingFrame[] => [
	{
		recordingId,
		offsetSeconds: 30,
		imageBytes: new Uint8Array([2, 3]),
		imageMimeType: "image/png",
	},
];

const threeDayRecordings: Recording[] = [
	recording("r1", "userA", "2026-12-20T01:00:00Z", 3600),
	recording("r2", "userB", "2026-12-21T01:00:00Z", 3600),
	recording("r3", "userA", "2026-12-22T01:00:00Z", 3600),
];

const fourDayRecordings: Recording[] = [
	recording("r4", "userA", "2026-12-19T01:00:00Z", 3600),
	...threeDayRecordings,
];

const extractedWorks: ExtractedWork[] = [
	{
		workName: "経費精算",
		occurrences: [
			{ recordingId: "r1", startOffsetSeconds: 0, endOffsetSeconds: 600 },
			{ recordingId: "r3", startOffsetSeconds: 0, endOffsetSeconds: 300 },
		],
	},
	{
		workName: "請求書発行",
		occurrences: [
			{ recordingId: "r2", startOffsetSeconds: 0, endOffsetSeconds: 1200 },
		],
	},
];

const framesById: Record<string, RecordingFrame[]> = Object.fromEntries(
	threeDayRecordings.map((item) => [
		item.recordingId,
		framesFor(item.recordingId),
	]),
);

const createInput = (
	overrides: Partial<WorkAnalysisCreateInput> = {},
): WorkAnalysisCreateInput => ({
	tenantId: "tenantA",
	workAnalysisId: "wa-1",
	analyzedAt: "2026-12-23T20:00:00Z",
	previousDayJstCalendarDate: "2026-12-22",
	recordings: threeDayRecordings,
	...overrides,
});

const buildDependencies = (
	options: {
		extractedWorks?: ExtractedWork[];
		failingRecordingIds?: string[];
		failingSegmentListRecordingIds?: string[];
		failingScreenReadingRecordingIds?: string[];
		failingFrameReadRecordingIds?: string[];
		failingRecordingAnalysisFailureSaveIds?: string[];
		recordingFrames?: RecordingFrame[];
		recordingFramesById?: Record<string, RecordingFrame[]>;
		savedRecordingAnalysisFailures?: RecordingAnalysisFailure[];
	} = {},
) => {
	const savedSnapshots: WorkAnalysisSnapshot[] = [];
	const savedRecordingAnalysisFailures =
		options.savedRecordingAnalysisFailures ?? [];
	const transcribedSegments: string[] = [];
	const extractionInputs: { recordings: ExtractionRecording[] }[] = [];
	const recordingFrameReads: string[] = [];
	const screenReadingInputs: RecordingFrame[][] = [];
	const failures = options.failingRecordingIds ?? [];
	const segmentListFailures = options.failingSegmentListRecordingIds ?? [];
	const screenReadingFailures = options.failingScreenReadingRecordingIds ?? [];
	const frameReadFailures = options.failingFrameReadRecordingIds ?? [];
	const failureSaveFailures =
		options.failingRecordingAnalysisFailureSaveIds ?? [];
	return {
		savedSnapshots,
		savedRecordingAnalysisFailures,
		transcribedSegments,
		extractionInputs,
		recordingFrameReads,
		screenReadingInputs,
		dependencies: {
			recordingAudioSource: {
				readRecordingSegments: async (recordingId: string) => {
					if (segmentListFailures.includes(recordingId))
						throw new Error(`reading segments failed for ${recordingId}`);
					return segmentsFor(recordingId);
				},
			},
			recordingSegmentTranscriber: {
				transcribeRecordingSegment: async (segment: RecordingSegmentAudio) => {
					if (failures.includes(segment.recordingId))
						throw new Error(`transcription failed for ${segment.recordingId}`);
					transcribedSegments.push(segment.recordingId);
					return `transcript of ${segment.recordingId}`;
				},
			},
			recordingFrameSource: {
				readRecordingFrames: async (recordingId: string) => {
					recordingFrameReads.push(recordingId);
					if (frameReadFailures.includes(recordingId))
						throw new Error(`frame reading failed for ${recordingId}`);
					return (
						options.recordingFramesById?.[recordingId] ??
						options.recordingFrames ??
						[]
					);
				},
			},
			recordingScreenReader: {
				readRecordingScreens: async (frames: RecordingFrame[]) => {
					screenReadingInputs.push(frames);
					if (screenReadingFailures.includes(frames[0].recordingId))
						throw new Error(
							`screen reading failed for ${frames[0].recordingId}`,
						);
					return frames.map(
						(frame): RecordingScreenReading => ({
							offsetSeconds: frame.offsetSeconds,
							screenDescription: `screen at ${frame.offsetSeconds}`,
						}),
					);
				},
			},
			workExtractor: {
				extractWorks: async (input: { recordings: ExtractionRecording[] }) => {
					extractionInputs.push(input);
					return options.extractedWorks ?? extractedWorks;
				},
			},
			workAnalysisRepository: {
				saveWorkAnalysisSnapshot: async (snapshot: WorkAnalysisSnapshot) => {
					savedSnapshots.push(snapshot);
				},
			},
			recordingAnalysisFailureRepository: {
				saveRecordingAnalysisFailure: async (
					failure: RecordingAnalysisFailure,
				) => {
					if (failureSaveFailures.includes(failure.recordingId))
						throw new Error(`saving failure failed for ${failure.recordingId}`);
					savedRecordingAnalysisFailures.push(failure);
				},
			},
		},
	};
};

const recordingFailureCases = [
	{
		caseName: "a segment transcription fails",
		options: { failingRecordingIds: ["r2"] },
		expectedReasonText: "transcription failed for r2",
	},
	{
		caseName: "reading the segments of a recording fails",
		options: { failingSegmentListRecordingIds: ["r2"] },
		expectedReasonText: "reading segments failed for r2",
	},
	{
		caseName: "a screen reading fails",
		options: {
			failingScreenReadingRecordingIds: ["r2"],
			recordingFramesById: framesById,
		},
		expectedReasonText: "screen reading failed for r2",
	},
	{
		caseName: "a frame reading fails",
		options: { failingFrameReadRecordingIds: ["r2"] },
		expectedReasonText: "frame reading failed for r2",
	},
];

const allRecordingsFailCases = [
	{
		caseName: "screen reading fails for every recording",
		options: {
			failingScreenReadingRecordingIds: ["r1", "r2", "r3"],
			recordingFramesById: framesById,
		},
		expectedFailures: [
			{ recordingId: "r1", reasonText: "screen reading failed for r1" },
			{ recordingId: "r2", reasonText: "screen reading failed for r2" },
			{ recordingId: "r3", reasonText: "screen reading failed for r3" },
		],
	},
	{
		caseName: "frame reading fails for every recording",
		options: { failingFrameReadRecordingIds: ["r1", "r2", "r3"] },
		expectedFailures: [
			{ recordingId: "r1", reasonText: "frame reading failed for r1" },
			{ recordingId: "r2", reasonText: "frame reading failed for r2" },
			{ recordingId: "r3", reasonText: "frame reading failed for r3" },
		],
	},
	{
		caseName:
			"transcription, screen reading and frame reading each fail for one recording",
		options: {
			failingRecordingIds: ["r1"],
			failingScreenReadingRecordingIds: ["r2"],
			failingFrameReadRecordingIds: ["r3"],
			recordingFramesById: framesById,
		},
		expectedFailures: [
			{ recordingId: "r1", reasonText: "transcription failed for r1" },
			{ recordingId: "r2", reasonText: "screen reading failed for r2" },
			{ recordingId: "r3", reasonText: "frame reading failed for r3" },
		],
	},
	{
		caseName: "screen reading and frame reading fail across all recordings",
		options: {
			failingScreenReadingRecordingIds: ["r1"],
			failingFrameReadRecordingIds: ["r2", "r3"],
			recordingFramesById: framesById,
		},
		expectedFailures: [
			{ recordingId: "r1", reasonText: "screen reading failed for r1" },
			{ recordingId: "r2", reasonText: "frame reading failed for r2" },
			{ recordingId: "r3", reasonText: "frame reading failed for r3" },
		],
	},
];

const worksWithoutRecording2: ExtractedWork[] = [
	{
		workName: "経費精算",
		occurrences: [
			{ recordingId: "r1", startOffsetSeconds: 0, endOffsetSeconds: 600 },
			{ recordingId: "r3", startOffsetSeconds: 0, endOffsetSeconds: 300 },
		],
	},
];

const worksWithoutRecording3: ExtractedWork[] = [
	{
		workName: "経費精算",
		occurrences: [
			{ recordingId: "r1", startOffsetSeconds: 0, endOffsetSeconds: 600 },
		],
	},
];

describe("createWorkAnalysis", () => {
	it.each([
		{
			caseName: "no recordings",
			recordings: [],
			recordingDayCount: 0,
		},
		{
			caseName: "recordings on only two distinct days",
			recordings: threeDayRecordings.slice(0, 2),
			recordingDayCount: 2,
		},
	])(
		"skips the analysis for $caseName and saves nothing",
		async ({ recordings, recordingDayCount }) => {
			const { dependencies, savedSnapshots } = buildDependencies();

			const result = await WorkAnalysisCreateUseCase(dependencies)(
				createInput({ recordings }),
			);

			expect(result).toEqual({
				status: "skipped",
				reason: "notEnoughRecordingDays",
				recordingDayCount,
			});
			expect(savedSnapshots).toEqual([]);
		},
	);

	it("creates the work list and one sharing request per previous-day recorder", async () => {
		const { dependencies, savedSnapshots } = buildDependencies();

		const result = await WorkAnalysisCreateUseCase(dependencies)(createInput());

		expect(result).toEqual({
			status: "created",
			workAnalysis: {
				workAnalysisId: "wa-1",
				tenantId: "tenantA",
				analyzedAt: "2026-12-23T20:00:00Z",
				analyzedRecordingDayCount: 3,
			},
			sharingRequestCount: 1,
		});
		const [snapshot] = savedSnapshots;
		expect(snapshot.works.map((work) => work.workName)).toEqual([
			"経費精算",
			"請求書発行",
		]);
		expect(snapshot.occurrences).toHaveLength(3);
		expect(snapshot.sharingRequests).toEqual([
			{
				workSharingRequestId: "wa-1:work:1:userA:2026-12-23T20:00:00Z",
				recipientUserId: "userA",
				workId: "wa-1:work:1",
				deliveredAt: "2026-12-23T20:00:00Z",
				estimatedRequiredMinutes: 5,
				requestStatus: "unanswered",
			},
		]);
	});

	it("ignores a zero-length recording in every analysis input and outcome", async () => {
		const zeroLengthRecording = recording(
			"r0",
			"userZero",
			"2026-12-22T02:00:00Z",
			0,
		);
		const {
			dependencies,
			savedSnapshots,
			transcribedSegments,
			extractionInputs,
			recordingFrameReads,
			screenReadingInputs,
		} = buildDependencies();

		const result = await WorkAnalysisCreateUseCase(dependencies)(
			createInput({ recordings: [zeroLengthRecording, ...threeDayRecordings] }),
		);

		expect(result).toEqual({
			status: "created",
			workAnalysis: {
				workAnalysisId: "wa-1",
				tenantId: "tenantA",
				analyzedAt: "2026-12-23T20:00:00Z",
				analyzedRecordingDayCount: 3,
			},
			sharingRequestCount: 1,
		});
		expect(transcribedSegments).toEqual(["r1", "r2", "r3"]);
		expect(extractionInputs).toEqual([
			{
				recordings: [
					{
						recordingId: "r1",
						durationSeconds: 3600,
						transcriptText: "transcript of r1",
						screenReadings: [],
					},
					{
						recordingId: "r2",
						durationSeconds: 3600,
						transcriptText: "transcript of r2",
						screenReadings: [],
					},
					{
						recordingId: "r3",
						durationSeconds: 3600,
						transcriptText: "transcript of r3",
						screenReadings: [],
					},
				],
			},
		]);
		expect(recordingFrameReads).toEqual(["r1", "r2", "r3"]);
		expect(screenReadingInputs).toEqual([]);
		const [snapshot] = savedSnapshots;
		expect(
			snapshot.workUserStatistics.map((statistic) => statistic.workerUserId),
		).not.toContain("userZero");
		expect(
			snapshot.sharingRequests.map((request) => request.recipientUserId),
		).toEqual(["userA"]);
	});

	it("keeps the per-worker share so that each worker's own time is the base", async () => {
		const { dependencies, savedSnapshots } = buildDependencies();

		await WorkAnalysisCreateUseCase(dependencies)(createInput());

		const sharesByWorkerAndWork = savedSnapshots[0].workUserStatistics.map(
			(statistic) => [
				statistic.workerUserId,
				statistic.workId,
				statistic.workingTimeSharePercent,
			],
		);
		expect(sharesByWorkerAndWork).toContainEqual([
			"userA",
			"wa-1:work:1",
			12.5,
		]);
		expect(sharesByWorkerAndWork).toContainEqual([
			"userB",
			"wa-1:work:2",
			33.33333333333333,
		]);
	});

	it("reads frames and passes screen readings and duration to the extractor", async () => {
		const recordingFramesById = Object.fromEntries(
			threeDayRecordings.map((item) => [
				item.recordingId,
				framesFor(item.recordingId),
			]),
		);
		const {
			dependencies,
			extractionInputs,
			recordingFrameReads,
			screenReadingInputs,
		} = buildDependencies({ recordingFramesById });

		await WorkAnalysisCreateUseCase(dependencies)(createInput());

		expect(screenReadingInputs).toEqual([
			recordingFramesById.r1,
			recordingFramesById.r2,
			recordingFramesById.r3,
		]);
		expect(recordingFrameReads).toEqual(["r1", "r2", "r3"]);
		expect(extractionInputs[0].recordings).toEqual(
			threeDayRecordings.map((item) => ({
				recordingId: item.recordingId,
				durationSeconds: 3600,
				transcriptText: `transcript of ${item.recordingId}`,
				screenReadings: [
					{ offsetSeconds: 30, screenDescription: "screen at 30" },
				],
			})),
		);
	});

	it("attempts every recording's screen reading, saves the other recordings, and rejects when screen reading fails for one", async () => {
		const {
			dependencies,
			savedSnapshots,
			savedRecordingAnalysisFailures,
			screenReadingInputs,
		} = buildDependencies({
			recordingFramesById: framesById,
			failingScreenReadingRecordingIds: ["r2"],
			extractedWorks: worksWithoutRecording2,
		});

		const failure = await WorkAnalysisCreateUseCase(dependencies)(
			createInput({ recordings: fourDayRecordings }),
		).catch((error: unknown) => error);

		expect(screenReadingInputs.map((frames) => frames[0].recordingId)).toEqual([
			"r1",
			"r2",
			"r3",
		]);
		expect(failure).toBeInstanceOf(AggregateError);
		expect((failure as AggregateError).errors).toEqual([
			expect.objectContaining({
				message: expect.stringContaining("screen reading failed for r2"),
			}),
		]);
		expect(savedSnapshots).toHaveLength(1);
		const [snapshot] = savedSnapshots;
		expect(
			snapshot.occurrences.map((occurrence) => occurrence.recordingId),
		).toEqual(["r1", "r3"]);
		expect(savedRecordingAnalysisFailures).toMatchObject([
			{
				tenantId: "tenantA",
				workAnalysisId: "wa-1",
				recordingId: "r2",
				reason: expect.stringContaining("screen reading failed for r2"),
			},
		]);
	});

	it("reports an invalid recording start time without saving", async () => {
		const { dependencies, savedSnapshots } = buildDependencies();

		const result = await WorkAnalysisCreateUseCase(dependencies)(
			createInput({
				recordings: [
					{ ...threeDayRecordings[0], startedAt: "not-a-time" },
					...threeDayRecordings.slice(1),
				],
			}),
		);

		expect(result).toEqual({ status: "error", reason: "invalidRecordingTime" });
		expect(savedSnapshots).toEqual([]);
	});

	it("rejects an occurrence that refers to a recording outside the analysis", async () => {
		const { dependencies, savedSnapshots } = buildDependencies({
			extractedWorks: [
				{
					workName: "経費精算",
					occurrences: [
						{
							recordingId: "unknown",
							startOffsetSeconds: 0,
							endOffsetSeconds: 60,
						},
					],
				},
			],
		});

		const result = await WorkAnalysisCreateUseCase(dependencies)(createInput());

		expect(result).toEqual({
			status: "error",
			reason: "invalidOccurrenceRange",
		});
		expect(savedSnapshots).toEqual([]);
	});

	it.each(recordingFailureCases)(
		"saves the works of the other recordings and rejects when $caseName",
		async ({ options }) => {
			const { dependencies, savedSnapshots, extractionInputs } =
				buildDependencies({
					...options,
					extractedWorks: worksWithoutRecording2,
				});

			const failure = await WorkAnalysisCreateUseCase(dependencies)(
				createInput({ recordings: fourDayRecordings }),
			).catch((error: unknown) => error);

			expect(failure).toBeInstanceOf(AggregateError);
			expect((failure as AggregateError).errors).toHaveLength(1);
			expect(
				extractionInputs.map((input) =>
					input.recordings.map((recording) => recording.recordingId),
				),
			).toEqual([["r4", "r1", "r3"]]);
			expect(savedSnapshots).toHaveLength(1);
			const [snapshot] = savedSnapshots;
			expect(snapshot.works.map((work) => work.workName)).toEqual(["経費精算"]);
			expect(
				snapshot.occurrences.map((occurrence) => occurrence.recordingId),
			).toEqual(["r1", "r3"]);
		},
	);

	it.each([
		{
			caseName: "transcription fails",
			options: { failingRecordingIds: ["r2"] },
			reasonText: "transcription failed for r2",
		},
		{
			caseName: "screen reading fails",
			options: {
				failingScreenReadingRecordingIds: ["r2"],
				recordingFramesById: framesById,
			},
			reasonText: "screen reading failed for r2",
		},
		{
			caseName: "frame reading fails",
			options: { failingFrameReadRecordingIds: ["r2"] },
			reasonText: "frame reading failed for r2",
		},
	])(
		"propagates one failed recording after saving successful recordings when $caseName",
		async ({ options, reasonText }) => {
			const { dependencies, savedSnapshots } = buildDependencies({
				...options,
				extractedWorks: worksWithoutRecording2,
			});

			const failure = await WorkAnalysisCreateUseCase(dependencies)(
				createInput({ recordings: fourDayRecordings }),
			).catch((error: unknown) => error);

			expect(savedSnapshots).toHaveLength(1);
			expect(savedSnapshots[0].occurrences).toEqual([
				expect.objectContaining({ recordingId: "r1" }),
				expect.objectContaining({ recordingId: "r3" }),
			]);
			expect(failure).toBeInstanceOf(AggregateError);
			expect((failure as AggregateError).errors).toEqual([
				expect.objectContaining({
					message: expect.stringContaining(reasonText),
				}),
			]);
		},
	);

	it("propagates every failed recording after saving the successful recordings", async () => {
		const { dependencies, savedSnapshots } = buildDependencies({
			failingRecordingIds: ["r1"],
			failingScreenReadingRecordingIds: ["r2"],
			recordingFramesById: framesById,
			extractedWorks: worksWithoutRecording3,
		});

		const failure = await WorkAnalysisCreateUseCase(dependencies)(
			createInput({ recordings: fourDayRecordings }),
		).catch((error: unknown) => error);

		expect(savedSnapshots).toHaveLength(1);
		expect(failure).toBeInstanceOf(AggregateError);
		expect((failure as AggregateError).errors).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ message: "transcription failed for r1" }),
				expect.objectContaining({ message: "screen reading failed for r2" }),
			]),
		);
		expect((failure as AggregateError).errors).toHaveLength(2);
	});

	it.each(recordingFailureCases)(
		"records the failed recording with its tenant, analysis and error when $caseName",
		async ({ options, expectedReasonText }) => {
			const { dependencies, savedRecordingAnalysisFailures } =
				buildDependencies({
					...options,
					extractedWorks: worksWithoutRecording2,
				});

			const failure = await WorkAnalysisCreateUseCase(dependencies)(
				createInput(),
			).catch((error: unknown) => error);

			expect(failure).toBeInstanceOf(AggregateError);
			expect((failure as AggregateError).errors).toEqual([
				expect.objectContaining({
					message: expect.stringContaining(expectedReasonText),
				}),
			]);
			expect(savedRecordingAnalysisFailures).toMatchObject([
				{
					tenantId: "tenantA",
					workAnalysisId: "wa-1",
					recordingId: "r2",
					reason: expect.stringContaining(expectedReasonText),
				},
			]);
		},
	);

	it.each(recordingFailureCases)(
		"attempts a failed recording again on the next run when $caseName",
		async ({ options }) => {
			const savedRecordingAnalysisFailures: RecordingAnalysisFailure[] = [];
			const firstRun = buildDependencies({
				...options,
				extractedWorks: worksWithoutRecording2,
				savedRecordingAnalysisFailures,
			});
			const firstFailure = await WorkAnalysisCreateUseCase(
				firstRun.dependencies,
			)(createInput()).catch((error: unknown) => error);

			expect(firstFailure).toBeInstanceOf(AggregateError);
			expect((firstFailure as AggregateError).errors).toHaveLength(1);

			const nextRun = buildDependencies({ savedRecordingAnalysisFailures });
			const result = await WorkAnalysisCreateUseCase(nextRun.dependencies)(
				createInput({ workAnalysisId: "wa-2" }),
			);

			expect(result).toMatchObject({ status: "created" });
			expect(nextRun.transcribedSegments).toContain("r2");
			const [nextSnapshot] = nextRun.savedSnapshots;
			expect(
				nextSnapshot.occurrences.map((occurrence) => occurrence.recordingId),
			).toContain("r2");
		},
	);

	it("records every failed recording and saves no snapshot when every recording fails", async () => {
		const { dependencies, savedSnapshots, savedRecordingAnalysisFailures } =
			buildDependencies({ failingRecordingIds: ["r1", "r2", "r3"] });

		const outcome = await WorkAnalysisCreateUseCase(dependencies)(
			createInput(),
		).then(
			(value) => value,
			(error: unknown) => error,
		);

		expect(outcome).not.toMatchObject({ status: "created" });
		expect(savedSnapshots).toEqual([]);
		expect(savedRecordingAnalysisFailures).toMatchObject([
			{
				tenantId: "tenantA",
				workAnalysisId: "wa-1",
				recordingId: "r1",
				reason: expect.stringContaining("transcription failed for r1"),
			},
			{
				tenantId: "tenantA",
				workAnalysisId: "wa-1",
				recordingId: "r2",
				reason: expect.stringContaining("transcription failed for r2"),
			},
			{
				tenantId: "tenantA",
				workAnalysisId: "wa-1",
				recordingId: "r3",
				reason: expect.stringContaining("transcription failed for r3"),
			},
		]);
	});

	it.each(allRecordingsFailCases)(
		"throws, saves nothing, and records every failure when $caseName",
		async ({ options, expectedFailures }) => {
			const { dependencies, savedSnapshots, savedRecordingAnalysisFailures } =
				buildDependencies(options);

			await expect(
				WorkAnalysisCreateUseCase(dependencies)(createInput()),
			).rejects.toBeInstanceOf(Error);

			expect(savedSnapshots).toEqual([]);
			expect(savedRecordingAnalysisFailures).toHaveLength(
				expectedFailures.length,
			);
			expect(savedRecordingAnalysisFailures).toEqual(
				expect.arrayContaining(
					expectedFailures.map((failure) =>
						expect.objectContaining({
							tenantId: "tenantA",
							workAnalysisId: "wa-1",
							recordingId: failure.recordingId,
							reason: expect.stringContaining(failure.reasonText),
						}),
					),
				),
			);
		},
	);

	it("throws every recording failure and every failure-save error when every recording fails and a failure save also fails", async () => {
		const { dependencies, savedSnapshots } = buildDependencies({
			failingRecordingIds: ["r1", "r2", "r3"],
			failingRecordingAnalysisFailureSaveIds: ["r1", "r2", "r3"],
		});

		const failure = await WorkAnalysisCreateUseCase(dependencies)(
			createInput(),
		).catch((error: unknown) => error);

		expect(savedSnapshots).toEqual([]);
		expect(failure).toBeInstanceOf(AggregateError);
		expect((failure as AggregateError).errors).toEqual([
			expect.objectContaining({ message: "transcription failed for r1" }),
			expect.objectContaining({ message: "transcription failed for r2" }),
			expect.objectContaining({ message: "transcription failed for r3" }),
			expect.objectContaining({ message: "saving failure failed for r1" }),
			expect.objectContaining({ message: "saving failure failed for r2" }),
			expect.objectContaining({ message: "saving failure failed for r3" }),
		]);
	});

	it("excludes a failed recording on a day of its own from the analyzed day count and the worker's working time", async () => {
		const { dependencies, savedSnapshots } = buildDependencies({
			failingRecordingIds: ["r2"],
			extractedWorks: worksWithoutRecording2,
		});

		const failure = await WorkAnalysisCreateUseCase(dependencies)(
			createInput({ recordings: fourDayRecordings }),
		).catch((error: unknown) => error);

		expect(failure).toBeInstanceOf(AggregateError);
		expect((failure as AggregateError).errors).toEqual([
			expect.objectContaining({
				message: expect.stringContaining("transcription failed for r2"),
			}),
		]);
		const [snapshot] = savedSnapshots;
		expect(snapshot.workAnalysis.analyzedRecordingDayCount).toBe(3);
		expect(
			snapshot.workUserStatistics.map((statistic) => statistic.workerUserId),
		).toEqual(["userA"]);
		expect(snapshot.workUserStatistics[0]).toMatchObject({
			workId: "wa-1:work:1",
			workerUserId: "userA",
			dailyOccurrenceCount: 2 / 3,
			dailyTimeSpentSeconds: 300,
		});
		expect(snapshot.workUserStatistics[0].workingTimeSharePercent).toBeCloseTo(
			8.33,
			2,
		);
	});

	it("plans no sharing request for a worker whose only previous-day recording failed", async () => {
		const { dependencies, savedSnapshots } = buildDependencies({
			failingRecordingIds: ["r3"],
			extractedWorks: worksWithoutRecording3,
		});

		const failure = await WorkAnalysisCreateUseCase(dependencies)(
			createInput({ recordings: fourDayRecordings }),
		).catch((error: unknown) => error);

		expect(failure).toBeInstanceOf(AggregateError);
		expect((failure as AggregateError).errors).toEqual([
			expect.objectContaining({
				message: expect.stringContaining("transcription failed for r3"),
			}),
		]);
		const [snapshot] = savedSnapshots;
		expect(snapshot.sharingRequests).toEqual([]);
	});

	it("analyses the other recordings, saves their works, and still throws when saving a recording failure throws", async () => {
		const { dependencies, savedSnapshots, transcribedSegments } =
			buildDependencies({
				failingRecordingIds: ["r2"],
				failingRecordingAnalysisFailureSaveIds: ["r2"],
				extractedWorks: worksWithoutRecording2,
			});

		await expect(
			WorkAnalysisCreateUseCase(dependencies)(
				createInput({ recordings: fourDayRecordings }),
			),
		).rejects.toBeInstanceOf(Error);

		expect(transcribedSegments).toEqual(["r4", "r1", "r3"]);
		expect(savedSnapshots).toHaveLength(1);
		const [snapshot] = savedSnapshots;
		expect(snapshot.works.map((work) => work.workName)).toEqual(["経費精算"]);
		expect(
			snapshot.occurrences.map((occurrence) => occurrence.recordingId),
		).toEqual(["r1", "r3"]);
	});

	it("throws when a failure save fails even if the remaining recordings span too few days", async () => {
		const { dependencies, savedSnapshots } = buildDependencies({
			failingRecordingIds: ["r2"],
			failingRecordingAnalysisFailureSaveIds: ["r2"],
			extractedWorks: worksWithoutRecording2,
		});

		await expect(
			WorkAnalysisCreateUseCase(dependencies)(createInput()),
		).rejects.toBeInstanceOf(Error);

		expect(savedSnapshots).toHaveLength(1);
	});

	it("keeps analysing the remaining recordings and saves them when a failed recording leaves fewer than three days", async () => {
		const { dependencies, savedSnapshots } = buildDependencies({
			failingRecordingIds: ["r2"],
			extractedWorks: worksWithoutRecording2,
		});

		const failure = await WorkAnalysisCreateUseCase(dependencies)(
			createInput(),
		).catch((error: unknown) => error);

		expect(failure).toBeInstanceOf(AggregateError);
		expect((failure as AggregateError).errors).toEqual([
			expect.objectContaining({ message: "transcription failed for r2" }),
		]);
		expect(savedSnapshots).toHaveLength(1);
		expect(savedSnapshots[0].workAnalysis.analyzedRecordingDayCount).toBe(2);
	});

	it("keeps the success path unchanged: every recording saved and no failure recorded", async () => {
		const { dependencies, savedSnapshots, savedRecordingAnalysisFailures } =
			buildDependencies();

		const result = await WorkAnalysisCreateUseCase(dependencies)(createInput());

		expect(result).toEqual({
			status: "created",
			workAnalysis: {
				workAnalysisId: "wa-1",
				tenantId: "tenantA",
				analyzedAt: "2026-12-23T20:00:00Z",
				analyzedRecordingDayCount: 3,
			},
			sharingRequestCount: 1,
		});
		expect(savedSnapshots).toHaveLength(1);
		const [snapshot] = savedSnapshots;
		expect(snapshot.works.map((work) => work.workName)).toEqual([
			"経費精算",
			"請求書発行",
		]);
		expect(snapshot.occurrences).toHaveLength(3);
		expect(savedRecordingAnalysisFailures).toEqual([]);
	});

	it.each([
		{
			caseName: "an occurrence that ends at its start",
			startOffsetSeconds: 600,
			endOffsetSeconds: 600,
		},
		{
			caseName: "an occurrence that ends before it starts",
			startOffsetSeconds: 600,
			endOffsetSeconds: 300,
		},
		{
			caseName: "an occurrence that starts before the recording",
			startOffsetSeconds: -1,
			endOffsetSeconds: 60,
		},
	])(
		"rejects $caseName with an invalid occurrence range and saves nothing",
		async ({ startOffsetSeconds, endOffsetSeconds }) => {
			const { dependencies, savedSnapshots } = buildDependencies({
				extractedWorks: [
					{
						workName: "経費精算",
						occurrences: [
							{
								recordingId: "r1",
								startOffsetSeconds,
								endOffsetSeconds,
							},
						],
					},
				],
			});

			const result = await WorkAnalysisCreateUseCase(dependencies)(
				createInput(),
			);

			expect(result).toEqual({
				status: "error",
				reason: "invalidOccurrenceRange",
			});
			expect(savedSnapshots).toEqual([]);
		},
	);

	it("ignores zero-length recordings when counting recording days", async () => {
		const { dependencies, savedSnapshots } = buildDependencies();

		const result = await WorkAnalysisCreateUseCase(dependencies)(
			createInput({
				recordings: [
					recording("r1", "userA", "2026-12-20T01:00:00Z", 0),
					recording("r2", "userB", "2026-12-21T01:00:00Z", 3600),
					recording("r3", "userA", "2026-12-22T01:00:00Z", 0),
				],
			}),
		);

		expect(result).toEqual({
			status: "skipped",
			reason: "notEnoughRecordingDays",
			recordingDayCount: 1,
		});
		expect(savedSnapshots).toEqual([]);
	});

	it("reports a stop time that is not a real calendar instant and saves nothing", async () => {
		const { dependencies, savedSnapshots } = buildDependencies();

		const result = await WorkAnalysisCreateUseCase(dependencies)(
			createInput({
				recordings: [
					{ ...threeDayRecordings[0], stoppedAt: "2027-02-30T01:00:00Z" },
					...threeDayRecordings.slice(1),
				],
			}),
		);

		expect(result).toEqual({ status: "error", reason: "invalidRecordingTime" });
		expect(savedSnapshots).toEqual([]);
	});

	it("reports an infinite end offset as an invalid occurrence range and saves nothing", async () => {
		const { dependencies, savedSnapshots } = buildDependencies({
			extractedWorks: [
				{
					workName: "経費精算",
					occurrences: [
						{
							recordingId: "r3",
							startOffsetSeconds: 0,
							endOffsetSeconds: Number.POSITIVE_INFINITY,
						},
					],
				},
			],
		});

		const result = await WorkAnalysisCreateUseCase(dependencies)(createInput());

		expect(result).toEqual({
			status: "error",
			reason: "invalidOccurrenceRange",
		});
		expect(savedSnapshots).toEqual([]);
	});

	it("rejects an occurrence that ends after its recording duration", async () => {
		const { dependencies, savedSnapshots } = buildDependencies({
			extractedWorks: [
				{
					workName: "経費精算",
					occurrences: [
						{
							recordingId: "r1",
							startOffsetSeconds: 0,
							endOffsetSeconds: 3601,
						},
					],
				},
			],
		});

		const result = await WorkAnalysisCreateUseCase(dependencies)(createInput());

		expect(result).toEqual({
			status: "error",
			reason: "invalidOccurrenceRange",
		});
		expect(savedSnapshots).toEqual([]);
	});

	it("throws the collected recording failure together with the error reason when an early error return saves nothing", async () => {
		const { dependencies, savedSnapshots } = buildDependencies({
			failingRecordingIds: ["r2"],
			extractedWorks: [
				{
					workName: "経費精算",
					occurrences: [
						{
							recordingId: "r1",
							startOffsetSeconds: 0,
							endOffsetSeconds: 3601,
						},
					],
				},
			],
		});

		const failure = await WorkAnalysisCreateUseCase(dependencies)(
			createInput({ recordings: fourDayRecordings }),
		).catch((error: unknown) => error);

		expect(savedSnapshots).toEqual([]);
		expect(failure).toBeInstanceOf(AggregateError);
		expect((failure as AggregateError).errors).toEqual([
			expect.objectContaining({ message: "transcription failed for r2" }),
			expect.objectContaining({
				message: expect.stringContaining("invalidOccurrenceRange"),
			}),
		]);
	});

	it("reports sharing request creation failure and saves nothing", async () => {
		const { dependencies, savedSnapshots } = buildDependencies({
			extractedWorks: [
				{
					workName: "経費精算",
					occurrences: [
						{
							recordingId: "r3",
							startOffsetSeconds: 0,
							endOffsetSeconds: Number.MAX_VALUE,
						},
						{
							recordingId: "r3",
							startOffsetSeconds: 0,
							endOffsetSeconds: Number.MAX_VALUE,
						},
					],
				},
			],
		});

		const failure = await WorkAnalysisCreateUseCase(dependencies)(
			createInput(),
		).catch((error: unknown) => error);

		expect(failure).toBeInstanceOf(AggregateError);
		expect((failure as AggregateError).message).toBe(
			"sharing request creation failed",
		);
		expect((failure as AggregateError).errors).toEqual([
			"nonPositiveEstimatedMinutes",
		]);
		expect(savedSnapshots).toEqual([]);
	});
});
