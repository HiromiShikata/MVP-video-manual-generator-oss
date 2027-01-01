import { D1ManualLookup } from "../adapter/d1/D1ManualLookup";
import { D1ManualReadingRepository } from "../adapter/d1/D1ManualReadingRepository";
import { D1ManualRepository } from "../adapter/d1/D1ManualRepository";
import { D1ManualUsageRepository } from "../adapter/d1/D1ManualUsageRepository";
import { D1OrganizationRepository } from "../adapter/d1/D1OrganizationRepository";
import { D1PositionRepository } from "../adapter/d1/D1PositionRepository";
import { createD1R2ManualDocumentStore } from "../adapter/d1/D1R2ManualDocumentStore";
import { D1RoleRepository } from "../adapter/d1/D1RoleRepository";
import { D1SessionRepository } from "../adapter/d1/D1SessionRepository";
import { D1SharingMessageRepository } from "../adapter/d1/D1SharingMessageRepository";
import { D1TenantRepository } from "../adapter/d1/D1TenantRepository";
import { D1UsageCountRepository } from "../adapter/d1/D1UsageCountRepository";
import { D1UserDirectory } from "../adapter/d1/D1UserDirectory";
import { D1UserRepository } from "../adapter/d1/D1UserRepository";
import { createD1ViewerResolver } from "../adapter/d1/D1ViewerResolver";
import { D1WorkListRepository } from "../adapter/d1/D1WorkListRepository";
import { D1WorkSharingRequestDetailReader } from "../adapter/d1/D1WorkSharingRequestDetailReader";
import { D1WorkSharingRequestRepository } from "../adapter/d1/D1WorkSharingRequestRepository";
import { D1WorkSharingSessionRepository } from "../adapter/d1/D1WorkSharingSessionRepository";
import {
	handleInquiryRequest,
	isInquiryPath,
} from "../adapter/endpoint/inquiry/inquiryEndpoint";
import { handleManualRequest } from "../adapter/endpoint/manual/manualEndpoint";
import {
	handleManualDraftRequest,
	isManualDraftPath,
} from "../adapter/endpoint/manualDraft/manualDraftEndpoint";
import {
	handleManualUsageRequest,
	isManualUsagePath,
} from "../adapter/endpoint/manualUsage/manualUsageEndpoint";
import { handleRecordingRequest } from "../adapter/endpoint/recording/recordingEndpoint";
import { handleSettingsRequest } from "../adapter/endpoint/settings/settingsEndpoint";
import { handleWorkListRequest } from "../adapter/endpoint/workList/workListEndpoint";
import {
	handleWorkNoteRequest,
	isWorkNotePath,
} from "../adapter/endpoint/workNote/workNoteEndpoint";
import { OpenAiGptLiveGateway } from "../adapter/openai/OpenAiGptLiveGateway";
import { OpenAiSharingTextReplyWriter } from "../adapter/openai/OpenAiSharingTextReplyWriter";
import { createD1RecordingRepository } from "../adapter/repository/D1RecordingRepository";
import { createR2RecordingCaptureStorage } from "../adapter/storage/R2RecordingCaptureStorage";
import { createR2RecordingSegmentStorage } from "../adapter/storage/R2RecordingSegmentStorage";
import { handleRequest } from "../application/handleRequest";
import type { RecordingId } from "../domain/shared/ids";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import { consumeDailyOperation } from "../domain/usage/consumeDailyOperation";
import {
	BULK_UPLOAD_FEATURE_FLAG,
	MANUAL_FEATURE_FLAG,
	RECORDING_FEATURE_FLAG,
	SETTINGS_FEATURE_FLAG,
	SKILL_MAP_FEATURE_FLAG,
	WORK_LIST_FEATURE_FLAG,
	WORK_NOTE_FEATURE_FLAG,
	WORK_SHARING_FEATURE_FLAG,
} from "../featureFlags";
import { runDailyWorkAnalysis } from "./dailyWorkAnalysis";
import type { WorkerEnvironment } from "./environment";
import { isFeatureFlagEnabled, parseFeatureFlags } from "./featureFlags";
import { createInquiryUseCaseDependencies } from "./inquiryDependencies";
import { createManualDraftEndpointDependencies } from "./manualDraftEndpointDependencies";
import { createManualEndpointDependencies } from "./manualEndpointDependencies";
import {
	loginAttemptRateLimitersFrom,
	sharingMessageRateLimiterFrom,
} from "./rateLimiters";
import { createSharingEndManualGeneration } from "./sharingEndManualGeneration";
import { handleSharingRoute } from "./sharingRoutes";
import { handleSkillRequest, isSkillMapPath } from "./skillRoutes";
import { createWorkNoteEndpointDependencies } from "./workNoteEndpointDependencies";

const worker = {
	async fetch(
		request: Request,
		environment: WorkerEnvironment,
		ctx?: { waitUntil(promise: Promise<unknown>): void },
	): Promise<Response> {
		const requestUrl = new URL(request.url);
		const featureFlags = parseFeatureFlags(environment.FEATURE_FLAGS);
		if (
			[
				"/api/users/import",
				"/api/organizations/import",
				"/api/positions/import",
			].includes(requestUrl.pathname) &&
			!isFeatureFlagEnabled(featureFlags, BULK_UPLOAD_FEATURE_FLAG)
		)
			return Response.json({ error: "notFound" }, { status: 404 });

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
			if (isFeatureFlagEnabled(featureFlags, SETTINGS_FEATURE_FLAG)) {
				const settingsResponse = await handleSettingsRequest(request, {
					viewerResolver:
						environment.viewerResolver ??
						createD1ViewerResolver(environment.DB),
					userRepository: new D1UserRepository(environment.DB),
					tenantRepository: new D1TenantRepository(environment.DB),
					roleRepository: new D1RoleRepository(environment.DB),
					userDirectory:
						environment.userDirectory ?? new D1UserDirectory(environment.DB),
					sessionRepository: new D1SessionRepository(environment.DB),
				});
				if (settingsResponse !== null) return settingsResponse;
			}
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
				featureFlags,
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
				featureFlags,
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
					sharingMessageRateLimiter: sharingMessageRateLimiterFrom(environment),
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

		if (isManualUsagePath(requestUrl.pathname)) {
			if (!isFeatureFlagEnabled(featureFlags, WORK_NOTE_FEATURE_FLAG))
				return Response.json({ error: "notFound" }, { status: 404 });
			if (
				environment.DB !== undefined &&
				environment.RECORDINGS !== undefined
			) {
				const manualUsageResponse = await handleManualUsageRequest(request, {
					viewerResolver:
						environment.viewerResolver ??
						createD1ViewerResolver(environment.DB),
					manualLookup: new D1ManualLookup(environment.DB),
					manualRepository: new D1ManualRepository(environment.DB),
					manualDocumentStore: createD1R2ManualDocumentStore(
						environment.DB,
						environment.RECORDINGS,
					),
					manualUsageRepository: new D1ManualUsageRepository(environment.DB),
					manualReadingRepository: new D1ManualReadingRepository(
						environment.DB,
					),
					now: () => new Date().toISOString() as UtcIso8601,
					newId: () => crypto.randomUUID(),
				});
				if (manualUsageResponse !== null) return manualUsageResponse;
			}
		}

		if (isManualDraftPath(requestUrl.pathname)) {
			if (!isFeatureFlagEnabled(featureFlags, WORK_NOTE_FEATURE_FLAG))
				return Response.json({ error: "notFound" }, { status: 404 });
			if (environment.DB !== undefined) {
				const manualDraftResponse = await handleManualDraftRequest(
					request,
					createManualDraftEndpointDependencies({
						database: environment.DB,
						viewerResolver:
							environment.viewerResolver ??
							createD1ViewerResolver(environment.DB),
						openAiApiKey: environment.OPENAI_API_KEY ?? "",
						openAiBaseUrl: environment.OPENAI_BASE_URL,
						recordingsBucket: environment.RECORDINGS,
						featureFlags,
					}),
				);
				if (manualDraftResponse !== null) return manualDraftResponse;
			}
		}

		if (
			environment.DB !== undefined &&
			isFeatureFlagEnabled(featureFlags, WORK_NOTE_FEATURE_FLAG) &&
			isWorkNotePath(requestUrl.pathname)
		) {
			const workNoteResponse = await handleWorkNoteRequest(
				request,
				createWorkNoteEndpointDependencies({
					database: environment.DB,
					viewerResolver:
						environment.viewerResolver ??
						createD1ViewerResolver(environment.DB),
					userDirectory: environment.userDirectory,
					openAiApiKey: environment.OPENAI_API_KEY ?? "",
					openAiBaseUrl: environment.OPENAI_BASE_URL,
					featureFlags,
				}),
			);
			if (workNoteResponse !== null) return workNoteResponse;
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
					featureFlags,
				}),
			);
			if (manualResponse !== null) return manualResponse;
		}
		if (
			environment.DB !== undefined &&
			isFeatureFlagEnabled(featureFlags, SKILL_MAP_FEATURE_FLAG) &&
			isSkillMapPath(requestUrl.pathname)
		) {
			const skillResponse = await handleSkillRequest(request, {
				database: environment.DB,
				manualDocumentStore: createD1R2ManualDocumentStore(
					environment.DB,
					environment.RECORDINGS,
				),
				viewerResolver:
					environment.viewerResolver ?? createD1ViewerResolver(environment.DB),
				manualUsageRepository: isFeatureFlagEnabled(
					featureFlags,
					WORK_NOTE_FEATURE_FLAG,
				)
					? new D1ManualUsageRepository(environment.DB)
					: undefined,
			});
			if (skillResponse !== null) return skillResponse;
		}

		if (
			isInquiryPath(requestUrl.pathname) &&
			(environment.DB === undefined ||
				environment.RECORDINGS === undefined ||
				!isFeatureFlagEnabled(featureFlags, WORK_NOTE_FEATURE_FLAG))
		)
			return Response.json({ error: "notFound" }, { status: 404 });
		if (
			environment.DB !== undefined &&
			environment.RECORDINGS !== undefined &&
			isInquiryPath(requestUrl.pathname)
		) {
			const inquiryResponse = await handleInquiryRequest(request, {
				viewerResolver:
					environment.viewerResolver ?? createD1ViewerResolver(environment.DB),
				useCase: createInquiryUseCaseDependencies({
					DB: environment.DB,
					RECORDINGS: environment.RECORDINGS,
					OPENAI_API_KEY: environment.OPENAI_API_KEY,
					OPENAI_BASE_URL: environment.OPENAI_BASE_URL,
				}),
			});
			if (inquiryResponse !== null) return inquiryResponse;
		}

		if (!requestUrl.pathname.startsWith("/api/")) {
			if (request.method === "GET" && environment.ASSETS !== undefined)
				return environment.ASSETS.fetch(request);
			return new Response(null, { status: 404 });
		}

		if (environment.DB === undefined) {
			if (
				[
					"/api/users/import",
					"/api/organizations/import",
					"/api/positions/import",
				].includes(requestUrl.pathname)
			)
				return Response.json({ error: "unavailable" }, { status: 503 });
			return new Response(null, { status: 404 });
		}
		return handleRequest(request, {
			userRepository: new D1UserRepository(environment.DB),
			sessionRepository: new D1SessionRepository(environment.DB),
			usageCountRepository: new D1UsageCountRepository(environment.DB),
			loginAttemptRateLimiters: loginAttemptRateLimitersFrom(environment),
			organizationRepository: new D1OrganizationRepository(environment.DB),
			positionRepository: new D1PositionRepository(environment.DB),
			roleRepository: new D1RoleRepository(environment.DB),
			tenantRepository: new D1TenantRepository(environment.DB),
			now: () => new Date().toISOString() as UtcIso8601,
			featureFlags,
		});
	},
	async scheduled(
		controller: { scheduledTime: number },
		environment: WorkerEnvironment,
	): Promise<void> {
		await runDailyWorkAnalysis(environment, controller.scheduledTime);
	},
};

export default worker;
