import { D1OperatorErrorDigestRepository } from "../adapter/d1/D1OperatorErrorDigestRepository";
import { D1OrganizationRepository } from "../adapter/d1/D1OrganizationRepository";
import { D1PasswordResetRepository } from "../adapter/d1/D1PasswordResetRepository";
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
import { handleManualRequest } from "../adapter/endpoint/manual/manualEndpoint";
import { handleRecordingRequest } from "../adapter/endpoint/recording/recordingEndpoint";
import { handleWorkListRequest } from "../adapter/endpoint/workList/workListEndpoint";
import { createMailSenderFromEnvironment } from "../adapter/mail/AmazonSesMailSender";
import { OpenAiGptLiveGateway } from "../adapter/openai/OpenAiGptLiveGateway";
import { OpenAiSharingTextReplyWriter } from "../adapter/openai/OpenAiSharingTextReplyWriter";
import { createD1RecordingRepository } from "../adapter/repository/D1RecordingRepository";
import { createR2RecordingCaptureStorage } from "../adapter/storage/R2RecordingCaptureStorage";
import { createR2RecordingSegmentStorage } from "../adapter/storage/R2RecordingSegmentStorage";
import { handleRequest } from "../application/handleRequest";
import {
	handlePasswordResetConfirmRoute,
	handlePasswordResetRequestRoute,
} from "../application/passwordResetRoutes";
import { hashPassword } from "../domain/account/passwordHashing";
import {
	createPasswordResetToken,
	hashEmailAddress,
	hashOneTimeToken,
} from "../domain/passwordReset/passwordResetTokens";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import type { RecordingId } from "../domain/shared/ids";
import { consumeDailyOperation } from "../domain/usage/consumeDailyOperation";
import {
	ERROR_NOTIFICATION_FEATURE_FLAG,
	MANUAL_FEATURE_FLAG,
	PASSWORD_RESET_FEATURE_FLAG,
	RECORDING_FEATURE_FLAG,
	WORK_LIST_FEATURE_FLAG,
	WORK_SHARING_FEATURE_FLAG,
} from "../featureFlags";
import { sendOperatorErrorDigests } from "../usecase/operatorNotification/OperatorErrorDigestSendUseCase";
import { reportOperatorError } from "../usecase/operatorNotification/OperatorErrorReportUseCase";
import { confirmPasswordReset } from "../usecase/passwordReset/PasswordResetConfirmUseCase";
import { requestPasswordReset } from "../usecase/passwordReset/PasswordResetRequestUseCase";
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
		const reportWorkerError =
			environment.DB === undefined
				? undefined
				: (input: Parameters<typeof reportOperatorError>[1]) =>
						reportOperatorError(
							{
								digestRepository: new D1OperatorErrorDigestRepository(
									environment.DB as never,
								),
								errorNotificationEnabled: isFeatureFlagEnabled(
									featureFlags,
									ERROR_NOTIFICATION_FEATURE_FLAG,
								),
								logError: (message) => console.error(message),
							},
							input,
						);
		if (
			requestUrl.pathname === "/api/password-reset-requests" &&
			request.method === "POST" &&
			!isFeatureFlagEnabled(featureFlags, PASSWORD_RESET_FEATURE_FLAG)
		) {
			return handlePasswordResetRequestRoute(request, {
				passwordResetEnabled: false,
				requestPasswordReset: async () => undefined,
				confirmPasswordReset: async () => ({ kind: "invalid-or-expired" }),
			});
		}
		if (
			requestUrl.pathname === "/api/password-resets" &&
			request.method === "POST" &&
			!isFeatureFlagEnabled(featureFlags, PASSWORD_RESET_FEATURE_FLAG)
		) {
			return handlePasswordResetConfirmRoute(request, {
				passwordResetEnabled: false,
				requestPasswordReset: async () => undefined,
				confirmPasswordReset: async () => ({ kind: "invalid-or-expired" }),
			});
		}
		if (
			environment.DB !== undefined &&
			isFeatureFlagEnabled(featureFlags, PASSWORD_RESET_FEATURE_FLAG) &&
			requestUrl.pathname === "/api/password-reset-requests" &&
			request.method === "POST"
		) {
			const mailSender = createMailSenderFromEnvironment(environment);
			const digestRepository = new D1OperatorErrorDigestRepository(
				environment.DB as never,
			);
			const report = (input: Parameters<typeof reportOperatorError>[1]) =>
				reportOperatorError(
					{
						digestRepository,
						errorNotificationEnabled: isFeatureFlagEnabled(
							featureFlags,
							ERROR_NOTIFICATION_FEATURE_FLAG,
						),
						logError: (message) => console.error(message),
					},
					input,
				);
			const passwordRepository = new D1PasswordResetRepository(
				environment.DB as never,
			);
			return handlePasswordResetRequestRoute(request, {
				passwordResetEnabled: true,
				requestPasswordReset: (input) =>
					requestPasswordReset(
						{
							findCredentialByLoginEmail: (email) =>
								new D1UserRepository(
									environment.DB as never,
								).findCredentialByLoginEmail(email),
							passwordResetRepository: passwordRepository,
							mailSender,
							reportOperatorError: (input) => report({ ...input }),
							now: () => new Date(),
							runInBackground: (task) => {
								if (ctx) ctx.waitUntil(task);
								else void task;
							},
							createToken: createPasswordResetToken,
							hashToken: hashOneTimeToken,
							hashEmail: hashEmailAddress,
							resetBaseUrl: requestUrl.origin,
						},
						input,
					),
				confirmPasswordReset: async () => ({ kind: "invalid-or-expired" }),
			});
		}
		if (
			environment.DB !== undefined &&
			isFeatureFlagEnabled(featureFlags, PASSWORD_RESET_FEATURE_FLAG) &&
			requestUrl.pathname === "/api/password-resets" &&
			request.method === "POST"
		) {
			const passwordRepository = new D1PasswordResetRepository(
				environment.DB as never,
			);
			return handlePasswordResetConfirmRoute(request, {
				passwordResetEnabled: true,
				requestPasswordReset: async () => undefined,
				confirmPasswordReset: (input) =>
					confirmPasswordReset(
						{
							passwordResetRepository: passwordRepository,
							hashToken: hashOneTimeToken,
							hashPassword,
							now: () => new Date(),
						},
						input,
					),
			});
		}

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
					reportOperatorError: reportWorkerError as never,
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
					reportOperatorError: reportWorkerError as never,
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
		return handleRequest(request, {
			userRepository: new D1UserRepository(environment.DB),
			sessionRepository: new D1SessionRepository(environment.DB),
			usageCountRepository: new D1UsageCountRepository(environment.DB),
			organizationRepository: new D1OrganizationRepository(environment.DB),
			positionRepository: new D1PositionRepository(environment.DB),
			roleRepository: new D1RoleRepository(environment.DB),
			tenantRepository: new D1TenantRepository(environment.DB),
			now: () => new Date().toISOString() as UtcIso8601,
		});
	},
	async scheduled(
		controller: { scheduledTime: number },
		environment: WorkerEnvironment,
	): Promise<void> {
		await runDailyWorkAnalysis(environment, controller.scheduledTime);
		if (
			environment.DB !== undefined &&
			isFeatureFlagEnabled(
				parseFeatureFlags(environment.FEATURE_FLAGS),
				ERROR_NOTIFICATION_FEATURE_FLAG,
			)
		)
			await sendOperatorErrorDigests({
				digestRepository: new D1OperatorErrorDigestRepository(
					environment.DB as never,
				),
				mailSender: createMailSenderFromEnvironment(environment),
				operatorAddress: environment.OPERATOR_NOTIFICATION_ADDRESS,
				today: new Date(),
				logError: (message) => console.error(message),
			});
	},
};

export default worker;
