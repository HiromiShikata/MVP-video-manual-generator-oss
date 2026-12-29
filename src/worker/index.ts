import { D1OrganizationRepository } from "../adapter/d1/D1OrganizationRepository";
import { D1PositionRepository } from "../adapter/d1/D1PositionRepository";
import { D1RoleRepository } from "../adapter/d1/D1RoleRepository";
import { D1SessionRepository } from "../adapter/d1/D1SessionRepository";
import { D1SharingMessageRepository } from "../adapter/d1/D1SharingMessageRepository";
import { createD1TenantContractRepository } from "../adapter/d1/D1TenantContractRepository";
import { createD1TenantDataDeleter } from "../adapter/d1/D1TenantDataDeleter";
import { D1TenantRepository } from "../adapter/d1/D1TenantRepository";
import { D1UsageCountRepository } from "../adapter/d1/D1UsageCountRepository";
import { D1UserDirectory } from "../adapter/d1/D1UserDirectory";
import { D1UserRepository } from "../adapter/d1/D1UserRepository";
import { createD1ViewerResolver } from "../adapter/d1/D1ViewerResolver";
import { D1WorkListRepository } from "../adapter/d1/D1WorkListRepository";
import { D1WorkSharingRequestDetailReader } from "../adapter/d1/D1WorkSharingRequestDetailReader";
import { D1WorkSharingRequestRepository } from "../adapter/d1/D1WorkSharingRequestRepository";
import { D1WorkSharingSessionRepository } from "../adapter/d1/D1WorkSharingSessionRepository";
import { handleManualRequest } from "../adapter/endpoint/manual/manualEndpoint";
import { handleRecordingRequest } from "../adapter/endpoint/recording/recordingEndpoint";
import { handleWorkListRequest } from "../adapter/endpoint/workList/workListEndpoint";
import { OpenAiGptLiveGateway } from "../adapter/openai/OpenAiGptLiveGateway";
import { OpenAiSharingTextReplyWriter } from "../adapter/openai/OpenAiSharingTextReplyWriter";
import {
	type R2ListLike,
	listR2ObjectsByPrefix,
} from "../adapter/r2/listR2ObjectsByPrefix";
import { createD1RecordingRepository } from "../adapter/repository/D1RecordingRepository";
import { createR2RecordingCaptureStorage } from "../adapter/storage/R2RecordingCaptureStorage";
import { createR2RecordingSegmentStorage } from "../adapter/storage/R2RecordingSegmentStorage";
import { handleRequest } from "../application/handleRequest";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import type { RecordingId, TenantId } from "../domain/shared/ids";
import { consumeDailyOperation } from "../domain/usage/consumeDailyOperation";
import {
	MANUAL_FEATURE_FLAG,
	RECORDING_FEATURE_FLAG,
	WORK_LIST_FEATURE_FLAG,
	WORK_SHARING_FEATURE_FLAG,
} from "../featureFlags";
import { runDailyTenantContractDeletion } from "./dailyTenantContractDeletion";
import { runDailyWorkAnalysis } from "./dailyWorkAnalysis";
import type { WorkerEnvironment } from "./environment";
import { isFeatureFlagEnabled, parseFeatureFlags } from "./featureFlags";
import { createManualEndpointDependencies } from "./manualEndpointDependencies";
import { createSharingEndManualGeneration } from "./sharingEndManualGeneration";
import { handleSharingRoute } from "./sharingRoutes";

type TenantExportBucket = {
	get(key: string): Promise<{
		body: ReadableStream<Uint8Array> | null;
		text(): Promise<string>;
	} | null>;
} & R2ListLike;
const createTenantExportDependencies = (
	database: WorkerEnvironment["DB"],
	bucketBinding: unknown,
) => {
	if (database === undefined)
		throw new Error("Tenant export database binding is required");
	const bucket = bucketBinding as TenantExportBucket;
	const userRepository = new D1UserRepository(database);
	const organizationRepository = new D1OrganizationRepository(database);
	const positionRepository = new D1PositionRepository(database);
	const roleRepository = new D1RoleRepository(database);
	const objectIds = createD1TenantDataDeleter(database);
	return {
		userRepository: {
			listUsers: (input: { tenantId: string }) =>
				userRepository.listUsers({ tenantId: input.tenantId as TenantId }),
		},
		organizationRepository: {
			listOrganizations: (input: { tenantId: string }) =>
				organizationRepository.listOrganizations({
					tenantId: input.tenantId as TenantId,
				}),
		},
		positionRepository: {
			listPositions: (input: { tenantId: string }) =>
				positionRepository.listPositions({
					tenantId: input.tenantId as TenantId,
				}),
		},
		roleRepository: {
			listRoles: (input: { tenantId: string }) =>
				roleRepository.listRoles({ tenantId: input.tenantId as TenantId }),
		},
		workRepository: {
			listWorks: async (input: { tenantId: string }) =>
				(
					await database
						.prepare(
							"SELECT work_id AS workId, work_analysis_id AS workAnalysisId, work_name AS workName, daily_occurrence_count AS dailyOccurrenceCount, daily_time_spent_seconds AS dailyTimeSpentSeconds FROM works WHERE work_analysis_id IN (SELECT work_analysis_id FROM work_analyses WHERE tenant_id = ?)",
						)
						.bind(input.tenantId)
						.all<Record<string, unknown>>()
				).results,
		},
		manualRepository: {
			listManuals: async (input: { tenantId: string }) => {
				const manuals = (
					await database
						.prepare(
							"SELECT manual_id AS manualId, work_id AS workId, voice_reuse_allowed AS voiceReuseAllowed FROM manuals WHERE work_id IN (SELECT work_id FROM works WHERE work_analysis_id IN (SELECT work_analysis_id FROM work_analyses WHERE tenant_id = ?))",
						)
						.bind(input.tenantId)
						.all<Record<string, unknown>>()
				).results;
				return Promise.all(
					manuals.map(async (manual) => {
						const versions = (
							await database
								.prepare(
									"SELECT manual_version_number AS manualVersionNumber, created_at AS createdAt, artifact_kinds AS artifactKinds FROM manual_versions WHERE manual_id = ? ORDER BY manual_version_number ASC",
								)
								.bind(manual.manualId)
								.all<Record<string, unknown>>()
						).results;
						return {
							...manual,
							voiceReuseAllowed: manual.voiceReuseAllowed === 1,
							versions: await Promise.all(
								versions.map(async (version) => {
									const object = await bucket.get(
										`manuals/${manual.manualId}/versions/${version.manualVersionNumber}/document.json`,
									);
									return {
										...version,
										artifactKinds: JSON.parse(version.artifactKinds as string),
										document:
											object === null ? null : JSON.parse(await object.text()),
									};
								}),
							),
						};
					}),
				);
			},
		},
		objectStore: {
			listTenantObjects: async (tenantId: string) => {
				const ids = await objectIds.listTenantObjectIds(tenantId);
				const prefixes = [
					...ids.recordingIds.map((id) => `recordings/${id}/`),
					...ids.manualIds.map((id) => `manuals/${id}/versions/`),
				];
				const listed = (
					await Promise.all(
						prefixes.map(async (prefix) =>
							(
								await listR2ObjectsByPrefix(bucket, prefix)
							).map((key) => ({
								key,
							})),
						),
					)
				)
					.flat()
					.filter(
						(object) =>
							object.key.startsWith("recordings/") ||
							/\/edited[^/]*\.webm$/.test(object.key),
					);
				const objects: {
					key: string;
					object: { body: ReadableStream<Uint8Array> };
				}[] = [];
				for (const object of listed) {
					const value = await bucket.get(object.key);
					if (value === null || value.body === null)
						throw new Error(`Tenant export object is missing: ${object.key}`);
					objects.push({ key: object.key, object: { body: value.body } });
				}
				return objects;
			},
		},
	};
};

const worker = {
	async fetch(
		request: Request,
		environment: WorkerEnvironment,
		ctx?: { waitUntil(promise: Promise<unknown>): void },
	): Promise<Response> {
		const requestUrl = new URL(request.url);
		const featureFlags = parseFeatureFlags(environment.FEATURE_FLAGS);

		if (request.method === "GET" && requestUrl.pathname === "/api/health")
			return Response.json({ status: "ok" });
		if (
			request.method === "GET" &&
			requestUrl.pathname === "/api/feature-flags"
		)
			return Response.json({
				enabledFeatureFlags: [...featureFlags],
			});
		if (
			request.method === "GET" &&
			requestUrl.pathname === "/api/works" &&
			!isFeatureFlagEnabled(
				parseFeatureFlags(environment.FEATURE_FLAGS),
				WORK_LIST_FEATURE_FLAG,
			)
		)
			return Response.json({ error: "notFound" }, { status: 404 });
		if (environment.DB !== undefined) {
			const recordingRepository = createD1RecordingRepository(environment.DB);
			const viewerResolver =
				environment.viewerResolver ?? createD1ViewerResolver(environment.DB);
			const userDirectory =
				environment.userDirectory ?? new D1UserDirectory(environment.DB);
			const workListResponse = await handleWorkListRequest(request, {
				viewerResolver,
				workListRepository: new D1WorkListRepository(environment.DB),
				recordingRepository,
				userDirectory,
			});
			if (workListResponse !== null) return workListResponse;
		}
		if (
			isFeatureFlagEnabled(featureFlags, RECORDING_FEATURE_FLAG) &&
			environment.DB !== undefined &&
			environment.RECORDINGS !== undefined
		) {
			const recordingRepository = createD1RecordingRepository(environment.DB);
			const response = await handleRecordingRequest(request, {
				viewerResolver:
					environment.viewerResolver ?? createD1ViewerResolver(environment.DB),
				recordingRepository,
				recordingSegmentRepository: recordingRepository,
				workOccurrenceRepository: recordingRepository,
				recordingSegmentStorage: createR2RecordingSegmentStorage(
					environment.RECORDINGS,
				),
				recordingCaptureStorage: createR2RecordingCaptureStorage(
					environment.RECORDINGS,
				),
				userDirectory:
					environment.userDirectory ?? new D1UserDirectory(environment.DB),
				clock: () => new Date(),
				idGenerator: () => crypto.randomUUID() as RecordingId,
			});
			if (response !== null) return response;
		}
		if (
			environment.DB !== undefined &&
			isFeatureFlagEnabled(
				parseFeatureFlags(environment.FEATURE_FLAGS),
				WORK_SHARING_FEATURE_FLAG,
			) &&
			(requestUrl.pathname.startsWith("/api/work-sharing-requests") ||
				requestUrl.pathname.startsWith("/api/work-sharing-sessions"))
		) {
			const viewerResolver =
				environment.viewerResolver ?? createD1ViewerResolver(environment.DB);
			const usageCountRepository = new D1UsageCountRepository(environment.DB);
			const sharingRouteResponse = await handleSharingRoute(
				request,
				{
					workSharingRequestRepository: new D1WorkSharingRequestRepository(
						environment.DB,
					),
					workSharingRequestDetailReader: new D1WorkSharingRequestDetailReader(
						environment.DB,
					),
					workSharingSessionRepository: new D1WorkSharingSessionRepository(
						environment.DB,
					),
					sharingMessageRepository: new D1SharingMessageRepository(
						environment.DB,
					),
					consumeDailyOperation: (input) =>
						consumeDailyOperation({ usageCountRepository, ...input }),
					gptLiveGateway: new OpenAiGptLiveGateway({
						apiKey: environment.OPENAI_API_KEY ?? "",
					}),
					sharingTextReplyWriter: new OpenAiSharingTextReplyWriter({
						apiKey: environment.OPENAI_API_KEY ?? "",
						baseUrl: environment.OPENAI_BASE_URL,
					}),
					runInBackground: (task) => {
						if (ctx !== undefined) ctx.waitUntil(task);
						else void task;
					},
					now: () => new Date().toISOString() as UtcIso8601,
					onWorkSharingSessionEnded: isFeatureFlagEnabled(
						featureFlags,
						MANUAL_FEATURE_FLAG,
					)
						? createSharingEndManualGeneration(environment)
						: undefined,
				},
				viewerResolver,
			);
			if (sharingRouteResponse !== null) return sharingRouteResponse;
		}

		if (
			isFeatureFlagEnabled(featureFlags, MANUAL_FEATURE_FLAG) &&
			environment.DB !== undefined &&
			environment.RECORDINGS !== undefined
		) {
			const manualResponse = await handleManualRequest(
				request,
				createManualEndpointDependencies({
					database: environment.DB,
					recordingsBucket: environment.RECORDINGS,
					openAiApiKey: environment.OPENAI_API_KEY,
					viewerResolver:
						environment.viewerResolver ??
						createD1ViewerResolver(environment.DB),
					now: () => new Date().toISOString() as UtcIso8601,
					runInBackground: (task) => {
						if (ctx !== undefined) ctx.waitUntil(task);
						else void task;
					},
				}),
			);
			if (manualResponse !== null) return manualResponse;
		}

		if (!requestUrl.pathname.startsWith("/api/")) {
			if (request.method === "GET" && environment.ASSETS !== undefined)
				return environment.ASSETS.fetch(request);
			return new Response(null, { status: 404 });
		}

		if (environment.DB === undefined)
			return new Response(null, { status: 404 });
		const tenantContractEnabled = isFeatureFlagEnabled(
			featureFlags,
			"tenant-contract",
		);
		const tenantExportDependencies =
			tenantContractEnabled && environment.RECORDINGS !== undefined
				? createTenantExportDependencies(environment.DB, environment.RECORDINGS)
				: undefined;
		return handleRequest(request, {
			userRepository: new D1UserRepository(environment.DB),
			sessionRepository: new D1SessionRepository(environment.DB),
			usageCountRepository: new D1UsageCountRepository(environment.DB),
			organizationRepository: new D1OrganizationRepository(environment.DB),
			positionRepository: new D1PositionRepository(environment.DB),
			roleRepository: new D1RoleRepository(environment.DB),
			tenantRepository: new D1TenantRepository(environment.DB),
			now: () => new Date().toISOString() as UtcIso8601,
			contractRepository: tenantContractEnabled
				? createD1TenantContractRepository(environment.DB)
				: undefined,
			FEATURE_FLAGS: environment.FEATURE_FLAGS,
			tenantExportDependencies,
		});
	},
	async scheduled(
		controller: { scheduledTime: number },
		environment: WorkerEnvironment,
	): Promise<void> {
		await runDailyWorkAnalysis(environment, controller.scheduledTime);
		await runDailyTenantContractDeletion(environment, controller.scheduledTime);
	},
};

export default worker;
