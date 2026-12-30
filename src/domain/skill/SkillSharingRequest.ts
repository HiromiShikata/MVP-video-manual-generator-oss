import { canRequestSkillSharing } from "../permission/skillProficiencyPermission";
import type { Position } from "../position/Position";
import type { Role } from "../role/Role";
import type { SkillId, SkillSharingRequestId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { User } from "../user/User";

export interface SkillSharingRequest {
	skillSharingRequestId: SkillSharingRequestId;
	skillId: SkillId;
	requesterUserId: UserId;
	recipientUserId: UserId;
	requestedAt: UtcIso8601;
	requestStatus: "unanswered" | "answered";
}

export interface SkillSharingRequestCreationInput {
	skillSharingRequestId: SkillSharingRequestId;
	skillId: SkillId;
	requester: User;
	recipient: User;
	positions: Position[];
	roles: Role[];
	requestedAt: UtcIso8601;
	existingSkillSharingRequests: SkillSharingRequest[];
}

export type SkillSharingRequestCreationResult =
	| { status: "ok"; request: SkillSharingRequest }
	| {
			status: "error";
			reason: "notAllowed" | "duplicateUnansweredRequest";
	  };

export const createSkillSharingRequest = (
	input: SkillSharingRequestCreationInput,
): SkillSharingRequestCreationResult => {
	if (
		!canRequestSkillSharing({
			viewer: input.requester,
			recipient: input.recipient,
			positions: input.positions,
			roles: input.roles,
		})
	)
		return { status: "error", reason: "notAllowed" };
	const hasUnansweredRequest = input.existingSkillSharingRequests.some(
		(request) =>
			request.skillId === input.skillId &&
			request.recipientUserId === input.recipient.userId &&
			request.requestStatus === "unanswered",
	);
	if (hasUnansweredRequest)
		return { status: "error", reason: "duplicateUnansweredRequest" };
	return {
		status: "ok",
		request: {
			skillSharingRequestId: input.skillSharingRequestId,
			skillId: input.skillId,
			requesterUserId: input.requester.userId,
			recipientUserId: input.recipient.userId,
			requestedAt: input.requestedAt,
			requestStatus: "unanswered",
		},
	};
};

export type SkillSharingRequestAnswerResult =
	| { status: "ok"; request: SkillSharingRequest }
	| { status: "error"; reason: "alreadyAnswered" };

export const answerSkillSharingRequest = (
	request: SkillSharingRequest,
): SkillSharingRequestAnswerResult =>
	request.requestStatus === "answered"
		? { status: "error", reason: "alreadyAnswered" }
		: { status: "ok", request: { ...request, requestStatus: "answered" } };
