import { describe, expect, it } from "vitest";
import type { UtcIso8601 } from "../domain/shared/UtcIso8601";
import type { SharingMessage } from "../domain/sharing/SharingMessage";
import type { WorkSharingRequest } from "../domain/sharing/WorkSharingRequest";
import type { WorkSharingSession } from "../domain/sharing/WorkSharingSession";
import type { User } from "../domain/user/User";
import type { SharingUseCaseDependencies } from "../usecase/sharing/sharingPorts";
import { handleSharingRoute } from "./sharingRoutes";

const requestId = "work-1:worker-a:2026-12-24T00:00:00Z";
const encodedRequestId = encodeURIComponent(requestId);
const recipient: User = {
	userId: "worker-a" as User["userId"],
	tenantId: "tenant-a" as User["tenantId"],
	displayName: "Worker A",
	loginEmail: "worker-a@example.test",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
};
const otherViewer: User = {
	...recipient,
	userId: "worker-b" as User["userId"],
	displayName: "Worker B",
	loginEmail: "worker-b@example.test",
};

class InMemoryRequestRepository {
	constructor(private request: WorkSharingRequest) {}
	async findWorkSharingRequestById(input: { workSharingRequestId: string }) {
		return input.workSharingRequestId === this.request.workSharingRequestId
			? this.request
			: null;
	}
	async listWorkSharingRequestsByRecipientUserId(input: {
		recipientUserId: string;
	}) {
		return input.recipientUserId === this.request.recipientUserId
			? [this.request]
			: [];
	}
	async saveWorkSharingRequest(request: WorkSharingRequest) {
		this.request = request;
	}
}

class InMemorySessionRepository {
	private sessions = new Map<string, WorkSharingSession>();
	async findWorkSharingSessionById(input: { workSharingSessionId: string }) {
		return this.sessions.get(input.workSharingSessionId) ?? null;
	}
	async findWorkSharingSessionByWorkSharingRequestId(input: {
		workSharingRequestId: string;
	}) {
		return (
			[...this.sessions.values()].find(
				(session) =>
					session.workSharingRequestId === input.workSharingRequestId,
			) ?? null
		);
	}
	async saveWorkSharingSession(session: WorkSharingSession) {
		this.sessions.set(session.workSharingSessionId, session);
	}
	async deleteWorkSharingSession(input: { workSharingSessionId: string }) {
		this.sessions.delete(input.workSharingSessionId);
	}
}

class InMemoryMessageRepository {
	private messages: SharingMessage[] = [];
	async listSharingMessagesBySessionId(input: {
		workSharingSessionId: string;
	}) {
		return this.messages.filter(
			(message) => message.workSharingSessionId === input.workSharingSessionId,
		);
	}
	async saveSharingMessage(message: SharingMessage) {
		this.messages.push(message);
	}
}

const createDeps = () => {
	const workSharingRequestRepository = new InMemoryRequestRepository({
		workSharingRequestId: requestId,
		recipientUserId: recipient.userId,
		workId: "work-1",
		deliveredAt: "2026-12-24T00:00:00Z",
		estimatedRequiredMinutes: 30,
		requestStatus: "unanswered",
	});
	const workSharingSessionRepository = new InMemorySessionRepository();
	const sharingMessageRepository = new InMemoryMessageRepository();
	const deps: SharingUseCaseDependencies = {
		workSharingRequestRepository,
		workSharingRequestDetailReader: {
			readWorkSharingRequestDetail: async () => ({
				workStatistics: null,
				recordingClips: [],
			}),
		},
		workSharingSessionRepository,
		sharingMessageRepository,
		consumeDailyOperation: async () => ({
			status: "counted",
			usageCount: {
				userId: recipient.userId,
				usageDayJst: "2026-12-24",
				countedOperationCount: 1,
				dailyLimit: 10,
			},
		}),
		gptLiveGateway: { createConnection: async () => ({ answerSdp: "answer" }) },
		sharingTextReplyWriter: { writeReply: async () => "reply" },
		runInBackground: () => {},
		now: () => "2026-12-24T01:00:00Z" as UtcIso8601,
	};
	return deps;
};

const makeRequest = (path: string, method = "GET", body?: unknown) =>
	new Request(`https://example.test${path}`, {
		method,
		body: body === undefined ? undefined : JSON.stringify(body),
		headers:
			body === undefined ? undefined : { "content-type": "application/json" },
	});

const readResponse = async (response: Response) => ({
	status: response.status,
	body: await response.json(),
});

describe("sharing routes with encoded IDs and real use cases", () => {
	it("returns the same detail for encoded and unencoded request IDs", async () => {
		const plain = await readResponse(
			(await handleSharingRoute(
				makeRequest(`/api/work-sharing-requests/${requestId}`),
				createDeps(),
				async () => recipient,
			)) as Response,
		);
		const encoded = await readResponse(
			(await handleSharingRoute(
				makeRequest(`/api/work-sharing-requests/${encodedRequestId}`),
				createDeps(),
				async () => recipient,
			)) as Response,
		);
		expect(encoded).toEqual(plain);
	});

	it("refuses an encoded request ID to a different viewer", async () => {
		const result = await readResponse(
			(await handleSharingRoute(
				makeRequest(`/api/work-sharing-requests/${encodedRequestId}`),
				createDeps(),
				async () => otherViewer,
			)) as Response,
		);
		expect(result).toEqual({ status: 403, body: { error: "notRecipient" } });
	});

	it("opens, starts, and ends sharing through encoded request and session IDs", async () => {
		const deps = createDeps();
		const opened = await readResponse(
			(await handleSharingRoute(
				makeRequest(`/api/work-sharing-requests/${encodedRequestId}`),
				deps,
				async () => recipient,
			)) as Response,
		);
		expect(opened.status).toBe(200);
		expect(opened.body).toMatchObject({
			workSharingRequestId: requestId,
			requestStatus: "unanswered",
		});

		const started = await readResponse(
			(await handleSharingRoute(
				makeRequest(
					`/api/work-sharing-requests/${encodedRequestId}/sessions`,
					"POST",
					{ sharingMode: "voice", sharingMethod: "newScreenShare" },
				),
				deps,
				async () => recipient,
			)) as Response,
		);
		expect(started.status).toBe(201);
		expect(started.body).toMatchObject({
			workSharingRequestId: requestId,
			sharingMode: "voice",
			endedAt: null,
		});
		const sessionId = started.body.workSharingSessionId as string;
		const ended = await readResponse(
			(await handleSharingRoute(
				makeRequest(
					`/api/work-sharing-sessions/${encodeURIComponent(sessionId)}/end`,
					"POST",
				),
				deps,
				async () => recipient,
			)) as Response,
		);
		expect(ended.status).toBe(200);
		expect(ended.body).toMatchObject({
			workSharingSessionId: sessionId,
			workSharingRequestId: requestId,
			endedAt: "2026-12-24T01:00:00Z",
		});
	});
});
