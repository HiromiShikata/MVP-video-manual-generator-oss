import type { D1Database } from "../adapter/d1/D1Database";
import { D1ManualGenerationFailureRepository } from "../adapter/d1/D1ManualGenerationFailureRepository";
import { D1ManualLookup } from "../adapter/d1/D1ManualLookup";
import { D1ManualRecordingIndex } from "../adapter/d1/D1ManualRecordingIndex";
import { D1ManualRepository } from "../adapter/d1/D1ManualRepository";
import { D1ManualSourceReader } from "../adapter/d1/D1ManualSourceReader";
import { D1ManualSummaryRepository } from "../adapter/d1/D1ManualSummaryRepository";
import { createD1ManualVoiceOwnerReader } from "../adapter/d1/D1ManualVoiceOwnerReader";
import { D1UsageCountRepository } from "../adapter/d1/D1UsageCountRepository";
import type { ManualEndpointDependencies } from "../adapter/endpoint/manual/manualEndpoint";
import {
	OpenAiManualStepWriter,
	openAiManualStepModel,
} from "../adapter/openai/OpenAiManualStepWriter";
import { OpenAiRecordingSegmentTranscriber } from "../adapter/openai/OpenAiRecordingSegmentTranscriber";
import { createR2ManualDocumentStore } from "../adapter/r2/R2ManualDocumentStore";
import { createD1RecordingRepository } from "../adapter/repository/D1RecordingRepository";
import { createR2ManualVideoStorage } from "../adapter/storage/R2ManualVideoStorage";
import { createR2RecordingAudioSource } from "../adapter/storage/R2RecordingAudioSource";
import { createR2RecordingFrameReader } from "../adapter/storage/R2RecordingFrameReader";
import type { ManualId } from "../domain/shared/ids";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import { consumeDailyOperation } from "../domain/usage/consumeDailyOperation";
import type { User } from "../domain/user/User";
import type { ManualGenerateResult } from "../usecase/manual/manualGenerate";
import { manualGenerate } from "../usecase/manual/manualGenerate";
import {
	type ManualGenerationRunInput,
	manualGenerationRun,
} from "../usecase/manual/manualGenerationRun";

export type ManualGenerationRunner = (
	input: ManualGenerationRunInput,
) => Promise<ManualGenerateResult>;

export const createManualGenerationRunner = (input: {
	database: D1Database;
	recordingsBucket: unknown;
	openAiApiKey: string | undefined;
	now: () => UtcIso8601;
	stepScenesEnabled?: boolean;
}): ManualGenerationRunner => {
	const usageCountRepository = new D1UsageCountRepository(input.database);
	const manualRepository = new D1ManualRepository(input.database);
	const manualDocumentStore = createR2ManualDocumentStore(
		input.recordingsBucket,
	);
	const generate = manualGenerate({
		sourceReader: new D1ManualSourceReader(input.database),
		stepWriter: new OpenAiManualStepWriter({
			apiKey: input.openAiApiKey ?? "",
			model: openAiManualStepModel,
			fetch: (url, init) => fetch(url, init),
			stepScenesEnabled: input.stepScenesEnabled,
		}),
		manualRepository,
		documentStore: manualDocumentStore,
		frameSource: createR2RecordingFrameReader(input.recordingsBucket),
		recordingSegmentSource: createD1RecordingRepository(input.database),
		recordingAudioSource: createR2RecordingAudioSource(input.recordingsBucket),
		recordingSegmentTranscriber: new OpenAiRecordingSegmentTranscriber({
			apiKey: input.openAiApiKey ?? "",
			model: "gpt-transcribe",
			fetchFunction: (url, init) => fetch(url, init),
		}),
		logError: (message) => console.error(message),
		stepScenesEnabled: input.stepScenesEnabled,
		consumeDailyOperation: (operationInput) =>
			consumeDailyOperation({ usageCountRepository, ...operationInput }),
		manualIdGenerator: {
			generateManualId: () => crypto.randomUUID() as ManualId,
		},
		clock: { now: input.now },
	});
	const run = manualGenerationRun({
		generate,
		failureRepository: new D1ManualGenerationFailureRepository(input.database),
		failureIdGenerator: () => crypto.randomUUID(),
		clock: { now: input.now },
		logError: (message) => console.error(message),
	});
	return async (runInput) => {
		if (input.openAiApiKey === undefined)
			throw new Error("OPENAI_API_KEY is not configured");
		return run(runInput);
	};
};

export const createManualEndpointDependencies = (input: {
	database: D1Database;
	recordingsBucket: unknown;
	openAiApiKey: string | undefined;
	viewerResolver: (request: Request) => Promise<User | null>;
	now: () => UtcIso8601;
	runInBackground: (task: Promise<unknown>) => void;
	featureFlags: ReadonlySet<string>;
	stepScenesEnabled?: boolean;
}): ManualEndpointDependencies => {
	const usageCountRepository = new D1UsageCountRepository(input.database);
	const manualRepository = new D1ManualRepository(input.database);
	const manualDocumentStore = createR2ManualDocumentStore(
		input.recordingsBucket,
	);
	const manualVideoStorage = createR2ManualVideoStorage(input.recordingsBucket);
	const manualClock = { now: input.now };
	const runManualGeneration = createManualGenerationRunner(input);
	return {
		viewerResolver: input.viewerResolver,
		manualRepository,
		manualLookup: new D1ManualLookup(input.database),
		featureFlags: input.featureFlags,
		manualDocumentStore,
		manualVideoStore: manualVideoStorage,
		manualVideoReader: manualVideoStorage,
		manualSummaryRepository: new D1ManualSummaryRepository(input.database),
		manualRecordingIndex: new D1ManualRecordingIndex(input.database),
		consumeDailyOperation: (operationInput) =>
			consumeDailyOperation({ usageCountRepository, ...operationInput }),
		manualGenerate: runManualGeneration,
		manualGenerationFailureRepository: new D1ManualGenerationFailureRepository(
			input.database,
		),
		runInBackground: input.runInBackground,
		manualClock,
		manualVoiceOwnerReader: createD1ManualVoiceOwnerReader(input.database),
		recordingFrameReader: createR2RecordingFrameReader(input.recordingsBucket),
	};
};
