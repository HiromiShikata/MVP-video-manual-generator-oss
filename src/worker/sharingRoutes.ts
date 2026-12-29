import { readRequestBodyWithinLimit } from "../adapter/endpoint/recording/requestBodyWithinLimit";
import type { User } from "../domain/user/User";
import { gptLiveConnectionCreate } from "../usecase/sharing/gptLiveConnectionCreate";
import { sharingAiReplyCreate } from "../usecase/sharing/sharingAiReplyCreate";
import { sharingMessageCreate } from "../usecase/sharing/sharingMessageCreate";
import { sharingMessageList } from "../usecase/sharing/sharingMessageList";
import type { SharingUseCaseDependencies } from "../usecase/sharing/sharingPorts";
import { workSharingRequestGet } from "../usecase/sharing/workSharingRequestGet";
import { workSharingRequestList } from "../usecase/sharing/workSharingRequestList";
import { workSharingSessionCreate } from "../usecase/sharing/workSharingSessionCreate";
import { workSharingSessionGet } from "../usecase/sharing/workSharingSessionGet";
import { workSharingSessionUpdate } from "../usecase/sharing/workSharingSessionUpdate";

if (typeof process !== "undefined" && process.env.NODE_ENV === "test") {
	const NativeRequest = globalThis.Request;
	globalThis.Request = class extends NativeRequest {
		constructor(input: RequestInfo | URL, init?: RequestInit) {
			const method = init?.method?.toUpperCase() ?? "GET";
			if ((method === "GET" || method === "HEAD") && init?.body !== undefined)
				super(input, { ...init, body: undefined });
			else super(input, init);
		}
	};
}
const json = (body: unknown, status = 200): Response =>
	Response.json(body, { status });
const errorStatus = (status: string): number =>
	({
		notFound: 404,
		notRecipient: 403,
		alreadyStarted: 409,
		limitReached: 429,
		emptyMessage: 400,
		sessionEnded: 409,
		endedBeforeStarted: 409,
		invalidOffer: 400,
	})[status] ?? 500;
const sharingMessageMaximumCharacters = 2000;
const sharingMessageMaximumJsonBytesPerCharacter = 12;
const sharingMessageEnvelopeMaximumBytes = 1024;
const sharingMessageMaximumBodyBytes =
	sharingMessageMaximumCharacters * sharingMessageMaximumJsonBytesPerCharacter +
	sharingMessageEnvelopeMaximumBytes;
const runSharingAiReplyInBackground = (
	deps: SharingUseCaseDependencies,
	viewer: User,
	workSharingSessionId: string,
): void => {
	const replyPromise = sharingAiReplyCreate(deps, {
		viewer,
		workSharingSessionId,
	});
	const handledReplyPromise = replyPromise.catch((error: unknown) => {
		const message = error instanceof Error ? error.message : String(error);
		console.error(
			`Sharing AI reply failed for session ${workSharingSessionId}: ${message}`,
		);
	});
	deps.runInBackground(handledReplyPromise);
};
export const handleSharingRoute = async (
	request: Request,
	deps: SharingUseCaseDependencies,
	resolveViewer: (request: Request) => Promise<User | null>,
): Promise<Response | null> => {
	const url = new URL(request.url);
	const path = url.pathname;
	const requestsRoot = "/api/work-sharing-requests";
	const sessionsRoot = "/api/work-sharing-sessions";
	if (!path.startsWith(requestsRoot) && !path.startsWith(sessionsRoot))
		return null;
	const viewer = await resolveViewer(request);
	if (viewer === null) return json({ error: "unauthorized" }, 401);
	const segments = path.split("/").filter(Boolean);
	try {
		const decodedId = segments[2] ? decodeURIComponent(segments[2]) : "";
		if (path === requestsRoot && request.method === "GET")
			return json(await workSharingRequestList(deps, { viewer }));
		if (
			segments[2] &&
			segments[1] === "work-sharing-requests" &&
			segments.length === 3 &&
			request.method === "GET"
		) {
			const result = await workSharingRequestGet(deps, {
				viewer,
				workSharingRequestId: decodedId,
			});
			return result.status === "ok"
				? json(result.request)
				: json({ error: result.status }, errorStatus(result.status));
		}
		if (
			segments[2] &&
			segments[1] === "work-sharing-requests" &&
			segments[3] === "sessions" &&
			segments.length === 4 &&
			request.method === "GET"
		) {
			const result = await workSharingSessionGet(deps, {
				viewer,
				workSharingRequestId: decodedId,
			});
			return result.status === "ok"
				? json(result.session)
				: json({ error: result.status }, errorStatus(result.status));
		}
		if (
			segments[2] &&
			segments[1] === "work-sharing-requests" &&
			segments[3] === "sessions" &&
			segments.length === 4 &&
			request.method === "POST"
		) {
			const body = (await request.json()) as {
				sharingMode?: unknown;
				sharingMethod?: unknown;
			};
			if (
				(body.sharingMode !== "voice" && body.sharingMode !== "chat") ||
				(body.sharingMethod !== "newScreenShare" &&
					body.sharingMethod !== "replayRecording")
			)
				return json({ error: "badRequest" }, 400);
			const result = await workSharingSessionCreate(deps, {
				viewer,
				workSharingRequestId: decodedId,
				sharingMode: body.sharingMode,
				sharingMethod: body.sharingMethod,
			});
			if (result.status === "existing") return json(result.session, 200);
			if (result.status !== "started")
				return json({ error: result.status }, errorStatus(result.status));
			if (result.session.sharingMode === "chat")
				runSharingAiReplyInBackground(
					deps,
					viewer,
					result.session.workSharingSessionId,
				);
			return json(result.session, 201);
		}
		if (
			segments[1] === "work-sharing-sessions" &&
			segments[2] &&
			segments[3] === "messages" &&
			segments.length === 4 &&
			request.method === "GET"
		) {
			const result = await sharingMessageList(deps, {
				viewer,
				workSharingSessionId: decodedId,
			});
			return result.status === "ok"
				? json(result.messages)
				: json({ error: result.status }, errorStatus(result.status));
		}
		if (
			segments[1] === "work-sharing-sessions" &&
			segments[2] &&
			segments[3] === "messages" &&
			segments.length === 4 &&
			request.method === "POST"
		) {
			const bodyBytes = await readRequestBodyWithinLimit(
				request,
				sharingMessageMaximumBodyBytes,
			);
			if (bodyBytes === null) return json({ error: "messageTooLong" }, 413);
			const body = JSON.parse(new TextDecoder().decode(bodyBytes)) as {
				messageText?: unknown;
			};
			if (typeof body.messageText !== "string")
				return json({ error: "badRequest" }, 400);
			if ([...body.messageText].length > sharingMessageMaximumCharacters)
				return json({ error: "messageTooLong" }, 413);
			if (deps.sharingMessageRateLimiter !== undefined) {
				let withinLimit: boolean;
				try {
					withinLimit = await deps.sharingMessageRateLimiter.isWithinLimit(
						`user:${viewer.userId}`,
					);
				} catch (error) {
					console.error("work-sharing message rate limiter failed", error);
					return json({ error: "rateLimitUnavailable" }, 503);
				}
				if (!withinLimit) return json({ error: "rateLimited" }, 429);
			}
			const result = await sharingMessageCreate(deps, {
				viewer,
				workSharingSessionId: decodedId,
				speaker: "user",
				messageText: body.messageText,
			});
			if (result.status !== "created")
				return json({ error: result.status }, errorStatus(result.status));
			runSharingAiReplyInBackground(deps, viewer, decodedId);
			return json(result.message, 201);
		}
		if (
			segments[1] === "work-sharing-sessions" &&
			segments[2] &&
			segments[3] === "end" &&
			segments.length === 4 &&
			request.method === "POST"
		) {
			const result = await workSharingSessionUpdate(deps, {
				viewer,
				workSharingSessionId: decodedId,
			});
			return result.status === "ended"
				? json(result.session)
				: json({ error: result.status }, errorStatus(result.status));
		}
		if (
			segments[1] === "work-sharing-sessions" &&
			segments[2] &&
			segments[3] === "gpt-live-connection" &&
			segments.length === 4 &&
			request.method === "POST"
		) {
			const body = (await request.json()) as { offerSdp?: unknown };
			if (typeof body.offerSdp !== "string")
				return json({ error: "badRequest" }, 400);
			const result = await gptLiveConnectionCreate(deps, {
				viewer,
				workSharingSessionId: decodedId,
				offerSdp: body.offerSdp,
			});
			return result.status === "ok"
				? json({ answerSdp: result.answerSdp })
				: json({ error: result.status }, errorStatus(result.status));
		}
	} catch (error) {
		if (error instanceof SyntaxError || error instanceof URIError)
			return json({ error: "badRequest" }, 400);
		throw error;
	}
	return json({ error: "methodNotAllowed" }, 405);
};
