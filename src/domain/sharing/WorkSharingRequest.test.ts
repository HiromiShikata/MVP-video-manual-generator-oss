import { describe, expect, it } from "vitest";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { UserId } from "../shared/ids";
import {
	answerWorkSharingRequest,
	createWorkSharingRequest,
} from "./WorkSharingRequest";
import type { WorkSharingRequest } from "./WorkSharingRequest";

const unansweredRequest: WorkSharingRequest = {
	workSharingRequestId: "request-1",
	recipientUserId: "user-1",
	workId: "work-1",
	deliveredAt: "2026-12-23T00:00:00Z" as UtcIso8601,
	estimatedRequiredMinutes: 30,
	requestStatus: "unanswered",
};
const creationInput = {
	workSharingRequestId: unansweredRequest.workSharingRequestId,
	recipientUserId: unansweredRequest.recipientUserId,
	workId: unansweredRequest.workId,
	deliveredAt: unansweredRequest.deliveredAt,
	recipientRecordedOnPreviousDayUserIds: [
		unansweredRequest.recipientUserId as UserId,
	],
};

describe("work sharing request", () => {
	it.each([
		{ estimatedRequiredMinutes: 1, expected: "ok" },
		{ estimatedRequiredMinutes: 30, expected: "ok" },
		{ estimatedRequiredMinutes: 0, expected: "error" },
		{ estimatedRequiredMinutes: -1, expected: "error" },
		{ estimatedRequiredMinutes: 1.5, expected: "error" },
	])(
		"creates a request with $estimatedRequiredMinutes estimated minutes",
		({ estimatedRequiredMinutes, expected }) => {
			const result = createWorkSharingRequest({
				...creationInput,
				estimatedRequiredMinutes,
			});
			if (expected === "ok") {
				expect(result).toEqual({
					status: "ok",
					request: {
						...creationInput,
						estimatedRequiredMinutes,
						requestStatus: "unanswered",
					},
				});
				return;
			}
			expect(result).toEqual({
				status: "error",
				reason: "nonPositiveEstimatedMinutes",
			});
		},
	);

	it.each([
		{
			name: "the recipient recorded the previous day",
			recipientRecordedOnPreviousDayUserIds: [
				unansweredRequest.recipientUserId as UserId,
			],
			expected: {
				status: "ok",
				request: {
					...creationInput,
					estimatedRequiredMinutes: 30,
					requestStatus: "unanswered",
				},
			},
		},
		{
			name: "the recipient did not record the previous day",
			recipientRecordedOnPreviousDayUserIds: ["another-user" as UserId],
			expected: {
				status: "error",
				reason: "recipientDidNotRecordPreviousDay",
			},
		},
	])(
		"returns $expected.status when $name",
		({ recipientRecordedOnPreviousDayUserIds, expected }) => {
			expect(
				createWorkSharingRequest({
					...creationInput,
					estimatedRequiredMinutes: 30,
					recipientRecordedOnPreviousDayUserIds,
				}),
			).toEqual(expected);
		},
	);

	it.each(["shared", "manualReviewRequested"] as const)(
		"answers an unanswered request as %s",
		(outcome) => {
			expect(answerWorkSharingRequest(unansweredRequest, outcome)).toEqual({
				status: "ok",
				request: { ...unansweredRequest, requestStatus: outcome },
			});
		},
	);

	it("rejects answering an already shared request", () => {
		expect(
			answerWorkSharingRequest(
				{ ...unansweredRequest, requestStatus: "shared" },
				"shared",
			),
		).toEqual({ status: "error", reason: "alreadyAnswered" });
	});
});
