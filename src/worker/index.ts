import { D1AuditLogEntryRepository } from "../adapter/d1/D1AuditLogEntryRepository";
import { D1OrganizationRepository } from "../adapter/d1/D1OrganizationRepository";
import { D1PositionRepository } from "../adapter/d1/D1PositionRepository";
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
import { handleAuditLogRequest } from "../adapter/endpoint/auditLog/auditLogEndpoint";
import { handleManualRequest } from "../adapter/endpoint/manual/manualEndpoint";
import { handleRecordingRequest } from "../adapter/endpoint/recording/recordingEndpoint";
import { handleWorkListRequest } from "../adapter/endpoint/workList/workListEndpoint";
import { OpenAiGptLiveGateway } from "../adapter/openai/OpenAiGptLiveGateway";
import { OpenAiSharingTextReplyWriter } from "../adapter/openai/OpenAiSharingTextReplyWriter";
import { createD1RecordingRepository } from "../adapter/repository/D1RecordingRepository";
import { createR2RecordingCaptureStorage } from "../adapter/storage/R2RecordingCaptureStorage";
import { createR2RecordingSegmentStorage } from "../adapter/storage/R2RecordingSegmentStorage";
import { handleRequest } from "../application/handleRequest";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import type { RecordingId } from "../domain/shared/ids";
import { consumeDailyOperation } from "../domain/usage/consumeDailyOperation";
import {
	AUDIT_LOG_FEATURE_FLAG,
	MANUAL_FEATURE_FLAG,
	RECORDING_FEATURE_FLAG,
	WORK_LIST_FEATURE_FLAG,
	WORK_SHARING_FEATURE_FLAG,
} from "../featureFlags";
import { recordDataChangeAuditLog } from "./auditLogRecording";
import { runDailyWorkAnalysis } from "./dailyWorkAnalysis";
import type { WorkerEnvironment } from "./environment";
import { isFeatureFlagEnabled, parseFeatureFlags } from "./featureFlags";
import { createManualEndpointDependencies } from "./manualEndpointDependencies";
import { createSharingEndManualGeneration } from "./sharingEndManualGeneration";
import { handleSharingRoute } from "./sharingRoutes";

const worker = {
	async fetch(
		request: Request,
		environment: WorkerEnvironment,
		ctx?: { waitUntil(promise: Promise<unknown>): void },
	): Promise<Response> {
		const requestUrl = new URL(request.url);
		const featureFlags = parseFeatureFlags(environment.FEATURE_FLAGS);
		const auditLogEnabled = isFeatureFlagEnabled(
			featureFlags,
			AUDIT_LOG_FEATURE_FLAG,
		);
		const recordResponse = async (
			response: Response,
			allowSessionRoutes = false,
		): Promise<Response> => {
			if (!auditLogEnabled || environment.DB === undefined) return response;
			try {
				await recordDataChangeAuditLog({
					request,
					response,
					viewer: await (
						environment.viewerResolver ?? createD1ViewerResolver(environment.DB)
					)(request),
					auditLogEntryRepository: new D1AuditLogEntryRepository(
						environment.DB,
					),
					now: () => new Date().toISOString() as UtcIso8601,
					auditLogEntryIdOf: () => crypto.randomUUID(),
					allowSessionRoutes,
				});
			} catch (error) {
				console.error(error);
			}
			return response;
		};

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
			const auditLogResponse = auditLogEnabled
				? await handleAuditLogRequest(request, {
						viewerResolver:
							environment.viewerResolver ??
							createD1ViewerResolver(environment.DB),
						roleRepository: new D1RoleRepository(environment.DB),
						auditLogEntryRepository: new D1AuditLogEntryRepository(
							environment.DB,
						),
						userDirectory:
							environment.userDirectory ?? new D1UserDirectory(environment.DB),
					})
				: null;
			if (auditLogResponse !== null) return recordResponse(auditLogResponse);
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
			if (workListResponse !== null) return recordResponse(workListResponse);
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
			if (response !== null) return recordResponse(response);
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
			if (sharingRouteResponse !== null)
				return recordResponse(sharingRouteResponse);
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
			if (manualResponse !== null) return recordResponse(manualResponse);
		}

		if (!requestUrl.pathname.startsWith("/api/")) {
			if (request.method === "GET" && environment.ASSETS !== undefined)
				return environment.ASSETS.fetch(request);
			return new Response(null, { status: 404 });
		}

		if (environment.DB === undefined)
			return new Response(null, { status: 404 });
		if (
			requestUrl.pathname.startsWith("/api/audit-logs") &&
			!isFeatureFlagEnabled(featureFlags, AUDIT_LOG_FEATURE_FLAG)
		)
			return Response.json({ error: "notFound" }, { status: 404 });
		if (
			requestUrl.pathname.startsWith("/api/work-sharing-") &&
			!isFeatureFlagEnabled(featureFlags, WORK_SHARING_FEATURE_FLAG)
		)
			return Response.json({ error: "notFound" }, { status: 404 });
		if (
			requestUrl.pathname.startsWith("/api/recordings") &&
			!isFeatureFlagEnabled(featureFlags, RECORDING_FEATURE_FLAG)
		)
			return Response.json({ error: "notFound" }, { status: 404 });
		if (
			requestUrl.pathname.startsWith("/api/manual") &&
			!isFeatureFlagEnabled(featureFlags, MANUAL_FEATURE_FLAG)
		)
			return Response.json({ error: "notFound" }, { status: 404 });
		const response = await handleRequest(request, {
			userRepository: new D1UserRepository(environment.DB),
			sessionRepository: new D1SessionRepository(environment.DB),
			usageCountRepository: new D1UsageCountRepository(environment.DB),
			organizationRepository: new D1OrganizationRepository(environment.DB),
			positionRepository: new D1PositionRepository(environment.DB),
			roleRepository: new D1RoleRepository(environment.DB),
			tenantRepository: new D1TenantRepository(environment.DB),
			now: () => new Date().toISOString() as UtcIso8601,
			auditLogEntryRepository: auditLogEnabled
				? new D1AuditLogEntryRepository(environment.DB)
				: undefined,
		});
		return recordResponse(response);
	},
	async scheduled(
		controller: { scheduledTime: number },
		environment: WorkerEnvironment,
	): Promise<void> {
		await runDailyWorkAnalysis(environment, controller.scheduledTime);
	},
};

export default worker;
