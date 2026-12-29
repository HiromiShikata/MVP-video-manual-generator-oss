import type { UserId } from "../../domain/shared/ids";
import type { RequestRateLimiter } from "../../domain/shared/RequestRateLimiter";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { SharingMessage } from "../../domain/sharing/SharingMessage";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { WorkSharingRequestDetailReader } from "../../domain/sharing/WorkSharingRequestDetailReader";
import type { WorkSharingSession } from "../../domain/sharing/WorkSharingSession";
import type {
	CountedOperation,
	CountOperationResult,
} from "../../domain/usage/UsageCount";
import type { User } from "../../domain/user/User";

export class WorkSharingRequestAlreadyHasSessionError extends Error {
	constructor() {
		super("Work sharing request already has a session");
	}
}

export interface WorkSharingRequestRepository {
	findWorkSharingRequestById(input: {
		workSharingRequestId: string;
	}): Promise<WorkSharingRequest | null>;
	listWorkSharingRequestsByRecipientUserId(input: {
		recipientUserId: string;
	}): Promise<WorkSharingRequest[]>;
	saveWorkSharingRequest(request: WorkSharingRequest): Promise<void>;
}
export interface WorkSharingSessionRepository {
	findWorkSharingSessionById(input: {
		workSharingSessionId: string;
	}): Promise<WorkSharingSession | null>;
	findWorkSharingSessionByWorkSharingRequestId(input: {
		workSharingRequestId: string;
	}): Promise<WorkSharingSession | null>;
	saveWorkSharingSession(session: WorkSharingSession): Promise<void>;
	deleteWorkSharingSession(input: {
		workSharingSessionId: string;
	}): Promise<void>;
}
export interface SharingMessageRepository {
	listSharingMessagesBySessionId(input: {
		workSharingSessionId: string;
	}): Promise<SharingMessage[]>;
	saveSharingMessage(message: SharingMessage): Promise<void>;
}
export interface SharingTextReplyWriter {
	writeReply(input: {
		workSharingRequest: WorkSharingRequest;
		conversation: SharingMessage[];
	}): Promise<string>;
}
export type ConsumeDailyOperation = (input: {
	userId: UserId;
	operation: CountedOperation;
	occurredAt: UtcIso8601;
}) => Promise<CountOperationResult>;
export interface GptLiveGateway {
	createConnection(input: { offerSdp: string }): Promise<{ answerSdp: string }>;
}
export type SharingUseCaseDependencies = {
	workSharingRequestRepository: WorkSharingRequestRepository;
	workSharingRequestDetailReader: WorkSharingRequestDetailReader;
	workSharingSessionRepository: WorkSharingSessionRepository;
	sharingMessageRepository: SharingMessageRepository;
	consumeDailyOperation: ConsumeDailyOperation;
	gptLiveGateway: GptLiveGateway;
	sharingTextReplyWriter: SharingTextReplyWriter;
	runInBackground: (task: Promise<unknown>) => void;
	now: () => UtcIso8601;
	onWorkSharingSessionEnded?: (input: {
		workId: string;
		requestedByUserId: UserId;
	}) => Promise<unknown>;
	sharingMessageRateLimiter?: RequestRateLimiter;
};
export type SharingViewerInput = { viewer: User };
