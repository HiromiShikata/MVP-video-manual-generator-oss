import { describe, expect, it } from "vitest";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { User } from "../../domain/user/User";
import { workSharingRequestGet } from "./workSharingRequestGet";

const user = (
	id: string,
	accountStatus: User["accountStatus"] = "active",
): User => ({
	userId: id as User["userId"],
	tenantId: "tenant" as User["tenantId"],
	displayName: id,
	loginEmail: `${id}@x.test`,
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus,
});
const request: WorkSharingRequest = {
	workSharingRequestId: "request-1",
	recipientUserId: "recipient",
	workId: "work-1",
	deliveredAt: "2026-12-23T09:00:00Z",
	estimatedRequiredMinutes: 10,
	requestStatus: "unanswered",
};
describe("workSharingRequestGet", () => {
	it.each([
		{
			name: "statistics and recipient recording clips",
			readerResult: {
				workStatistics: {
					dailyOperationCount: 3,
					dailyMinutes: 30,
					shareOfWorkPercent: 12.5,
				},
				recordingClips: [
					{
						recordingId: "recording-1",
						startOffsetSeconds: 60,
						endOffsetSeconds: 1860,
					},
				],
			},
		},
		{
			name: "null statistics and no clips",
			readerResult: { workStatistics: null, recordingClips: [] },
		},
	])("returns $name in the request detail", async ({ readerResult }) => {
		const result = await workSharingRequestGet(
			{
				workSharingRequestRepository: {
					findWorkSharingRequestById: async () => request,
				},
				workSharingRequestDetailReader: {
					readWorkSharingRequestDetail: async (input: {
						workId: string;
						recipientUserId: string;
					}) => {
						expect(input).toEqual({
							workId: "work-1",
							recipientUserId: "recipient",
						});
						return readerResult;
					},
				},
			} as never,
			{ viewer: user("recipient"), workSharingRequestId: "request-1" },
		);

		expect(result).toEqual({
			status: "ok",
			request: { ...request, ...readerResult },
		});
	});

	it("returns every contract status", async () => {
		const cases = [
			{
				name: "notFound",
				setup: { stored: null },
				input: { viewer: user("recipient"), workSharingRequestId: "request-1" },
				expected: { status: "notFound" },
			},
			{
				name: "notRecipient",
				setup: { stored: request },
				input: { viewer: user("other"), workSharingRequestId: "request-1" },
				expected: { status: "notRecipient" },
			},
			{
				name: "stopped is notRecipient",
				setup: { stored: request },
				input: {
					viewer: user("recipient", "stopped"),
					workSharingRequestId: "request-1",
				},
				expected: { status: "notRecipient" },
			},
			{
				name: "ok",
				setup: { stored: request },
				input: { viewer: user("recipient"), workSharingRequestId: "request-1" },
				expected: { status: "ok", request },
			},
		] as const;
		for (const c of cases) {
			const calls: { workSharingRequestId: string }[] = [];
			const result = await workSharingRequestGet(
				{
					workSharingRequestRepository: {
						findWorkSharingRequestById: async (input: {
							workSharingRequestId: string;
						}) => {
							calls.push(input);
							return c.setup.stored;
						},
					},
				} as never,
				c.input,
			);
			expect(result).toEqual(c.expected);
			expect(calls).toEqual([{ workSharingRequestId: "request-1" }]);
		}
	});
});
