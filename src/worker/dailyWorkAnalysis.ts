import { D1RecordingAnalysisFailureRepository } from "../adapter/d1/D1RecordingAnalysisFailureRepository";
import { D1SkillRepository } from "../adapter/d1/D1SkillRepository";
import { D1TenantRepository } from "../adapter/d1/D1TenantRepository";
import { D1UserDirectory } from "../adapter/d1/D1UserDirectory";
import { D1WorkAnalysisRepository } from "../adapter/d1/D1WorkAnalysisRepository";
import { D1WorkAnalysisWorkReader } from "../adapter/d1/D1WorkAnalysisWorkReader";
import { OpenAiRecordingScreenReader } from "../adapter/openai/OpenAiRecordingScreenReader";
import { OpenAiRecordingSegmentTranscriber } from "../adapter/openai/OpenAiRecordingSegmentTranscriber";
import { OpenAiWorkExtractor } from "../adapter/openai/OpenAiWorkExtractor";
import { createD1RecordingRepository } from "../adapter/repository/D1RecordingRepository";
import { createR2RecordingAudioSource } from "../adapter/storage/R2RecordingAudioSource";
import { createR2RecordingFrameSource } from "../adapter/storage/R2RecordingFrameSource";
import type { TenantId } from "../domain/shared/ids";
import { parseUtcIso8601 } from "../domain/shared/UtcIso8601";
import { SKILL_MAP_FEATURE_FLAG } from "../featureFlags";
import { createSkillWorkAutoLinkUseCase } from "../usecase/skill/SkillWorkAutoLinkUseCase";
import { WorkAnalysisCreateForTenantsUseCase } from "../usecase/workAnalysis/WorkAnalysisCreateForTenantsUseCase";
import { WorkAnalysisCreateUseCase } from "../usecase/workAnalysis/WorkAnalysisCreateUseCase";
import type { WorkerEnvironment } from "./environment";
import { isFeatureFlagEnabled, parseFeatureFlags } from "./featureFlags";

export const runDailyWorkAnalysis = async (
	environment: WorkerEnvironment,
	scheduledTime: number,
): Promise<void> => {
	if (environment.DB === undefined) throw new Error("DB binding is required");
	if (environment.RECORDINGS === undefined)
		throw new Error("RECORDINGS binding is required");
	if (environment.OPENAI_API_KEY === undefined)
		throw new Error("OPENAI_API_KEY binding is required");
	const database = environment.DB;
	const workAnalysisWorkReader = new D1WorkAnalysisWorkReader(database);

	const recordingRepository = createD1RecordingRepository(database);
	const userDirectory =
		environment.userDirectory ?? new D1UserDirectory(database);
	const audioSource = createR2RecordingAudioSource(environment.RECORDINGS);
	const frameSource = createR2RecordingFrameSource(environment.RECORDINGS);
	const fetchOpenAi = globalThis.fetch.bind(globalThis);
	const createWorkAnalysisForTenant = WorkAnalysisCreateUseCase({
		recordingAudioSource: audioSource,
		recordingSegmentTranscriber: new OpenAiRecordingSegmentTranscriber({
			apiKey: environment.OPENAI_API_KEY,
			model: "gpt-transcribe",
			fetchFunction: fetchOpenAi,
		}),
		recordingFrameSource: frameSource,
		recordingScreenReader: new OpenAiRecordingScreenReader({
			apiKey: environment.OPENAI_API_KEY,
			fetch: fetchOpenAi,
		}),
		workExtractor: new OpenAiWorkExtractor({
			apiKey: environment.OPENAI_API_KEY,
			fetch: fetchOpenAi,
		}),
		workAnalysisRepository: new D1WorkAnalysisRepository(database),
		recordingAnalysisFailureRepository:
			new D1RecordingAnalysisFailureRepository(database),
	});
	const runForTenants = WorkAnalysisCreateForTenantsUseCase({
		listTenantIds: async () =>
			(await new D1TenantRepository(database).listTenants()).map(
				(tenant) => tenant.tenantId,
			),
		createWorkAnalysisForTenant: async ({
			tenantId,
			workAnalysisId,
			analyzedAt,
			previousDayJstCalendarDate,
		}) => {
			const users = await userDirectory.listUsersByTenantId(
				tenantId as TenantId,
			);
			const recordings =
				await recordingRepository.listRecordingsByRecorderUserIds(
					users.map((user) => user.userId),
					{ includeMetadata: false },
				);
			const result = await createWorkAnalysisForTenant({
				tenantId,
				workAnalysisId,
				analyzedAt,
				previousDayJstCalendarDate,
				recordings,
			});
			if (
				isFeatureFlagEnabled(
					parseFeatureFlags(environment.FEATURE_FLAGS),
					SKILL_MAP_FEATURE_FLAG,
				) &&
				result.status === "created"
			) {
				try {
					await createSkillWorkAutoLinkUseCase({
						skillRepository: new D1SkillRepository(database),
						workAnalysisWorkReader,
						now: () => {
							const now = parseUtcIso8601(
								new Date(scheduledTime).toISOString(),
							);
							if (now === null) throw new Error("invalid scheduled time");
							return now;
						},
						newId: () => crypto.randomUUID(),
					})({
						tenantId: tenantId as TenantId,
						workAnalysisId: result.workAnalysis.workAnalysisId,
					});
				} catch (error) {
					console.error(error);
					throw error;
				}
			}
			return result;
		},
	});
	await runForTenants({
		scheduledAt: new Date(scheduledTime).toISOString(),
		newWorkAnalysisId: () => crypto.randomUUID(),
	});
};
