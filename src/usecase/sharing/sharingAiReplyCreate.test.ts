import { describe, expect, it, vi } from "vitest";
import type { SharingMessage } from "../../domain/sharing/SharingMessage";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { WorkSharingSession } from "../../domain/sharing/WorkSharingSession";
import type { User } from "../../domain/user/User";
import { sharingAiReplyCreate } from "./sharingAiReplyCreate";
import type { SharingUseCaseDependencies } from "./sharingPorts";

const recipient = {
	userId: "recipient",
	tenantId: "tenant",
	displayName: "Recipient",
	loginEmail: "recipient@example.test",
	roleIds: [],
	userOrganizationPositions: [],
	accountStatus: "active",
} as unknown as User;

const chatSession: WorkSharingSession = {
	workSharingSessionId: "session-1",
	workSharingRequestId: "request-1",
	sharingMode: "chat",
	sharingMethod: "replayRecording",
	startedAt: "2026-12-23T10:00:00Z",
	endedAt: null,
};

const request: WorkSharingRequest = {
	workSharingRequestId: "request-1",
	recipientUserId: "recipient",
	workId: "work-monthly-profit",
	deliveredAt: "2026-12-21T06:00:00Z",
	estimatedRequiredMinutes: 25,
	requestStatus: "unanswered",
};

const conversation: SharingMessage[] = [
	{
		workSharingSessionId: "session-1",
		speaker: "user",
		messageText: "試算表を出力します。",
		spokenAt: "2026-12-23T10:01:00Z",
	},
];

const createDependencies = (overrides: {
	session?: WorkSharingSession | null;
	request?: WorkSharingRequest | null;
	writeReply?: SharingUseCaseDependencies["sharingTextReplyWriter"]["writeReply"];
}) => {
	const saved: SharingMessage[] = [];
	const writeReply =
		overrides.writeReply ??
		vi.fn(async () => "最初にどのファイルを開きますか？");
	const dependencies = {
		workSharingRequestRepository: {
			findWorkSharingRequestById: async () =>
				overrides.request === undefined ? request : overrides.request,
		},
		workSharingSessionRepository: {
			findWorkSharingSessionById: async () =>
				overrides.session === undefined ? chatSession : overrides.session,
		},
		sharingMessageRepository: {
			listSharingMessagesBySessionId: async () => conversation,
			saveSharingMessage: async (message: SharingMessage) => {
				saved.push(message);
			},
		},
		sharingTextReplyWriter: { writeReply },
		now: () => "2026-12-23T10:02:00Z",
	} as unknown as SharingUseCaseDependencies;
	return { dependencies, saved, writeReply };
};

describe("sharingAiReplyCreate", () => {
	it("writes the AI text reply from the request and conversation, and saves it as the AI speaker", async () => {
		const { dependencies, saved, writeReply } = createDependencies({});
		const result = await sharingAiReplyCreate(dependencies, {
			viewer: recipient,
			workSharingSessionId: "session-1",
		});
		expect(writeReply).toHaveBeenCalledWith({
			workSharingRequest: request,
			conversation,
		});
		expect(result).toEqual({
			status: "created",
			message: {
				workSharingSessionId: "session-1",
				speaker: "ai",
				messageText: "最初にどのファイルを開きますか？",
				spokenAt: "2026-12-23T10:02:00Z",
			},
		});
		expect(saved).toEqual([
			result.status === "created" ? result.message : null,
		]);
	});

	it.each([
		{
			name: "a voice session, which the AI speaks in itself",
			session: { ...chatSession, sharingMode: "voice" as const },
			request,
			expected: "notChatSession",
		},
		{
			name: "an ended session",
			session: { ...chatSession, endedAt: "2026-12-23T10:30:00Z" },
			request,
			expected: "sessionEnded",
		},
		{
			name: "a missing session",
			session: null,
			request,
			expected: "notFound",
		},
		{
			name: "a missing request",
			session: chatSession,
			request: null,
			expected: "notFound",
		},
		{
			name: "a viewer who is not the recipient",
			session: chatSession,
			request: { ...request, recipientUserId: "someone-else" },
			expected: "notRecipient",
		},
	])(
		"returns $expected for $name without writing a reply",
		async ({ session, request: requestOverride, expected }) => {
			const { dependencies, saved, writeReply } = createDependencies({
				session,
				request: requestOverride,
			});
			const result = await sharingAiReplyCreate(dependencies, {
				viewer: recipient,
				workSharingSessionId: "session-1",
			});
			expect(result.status).toBe(expected);
			expect(writeReply).not.toHaveBeenCalled();
			expect(saved).toEqual([]);
		},
	);

	it("propagates a writer failure instead of saving an empty reply", async () => {
		const { dependencies, saved } = createDependencies({
			writeReply: vi.fn(async () => {
				throw new Error("OpenAI text reply request failed with status 500");
			}),
		});
		await expect(
			sharingAiReplyCreate(dependencies, {
				viewer: recipient,
				workSharingSessionId: "session-1",
			}),
		).rejects.toThrow("OpenAI text reply request failed with status 500");
		expect(saved).toEqual([]);
	});
});
