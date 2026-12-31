import { describe, expect, it } from "vitest";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { User } from "../../domain/user/User";
import { workSharingRequestList } from "./workSharingRequestList";

const user = (
	id = "recipient",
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
const req = (
	id: string,
	recipientUserId: string,
	deliveredAt: string,
): WorkSharingRequest => ({
	workSharingRequestId: id,
	recipientUserId,
	workId: `work-${id}`,
	deliveredAt,
	estimatedRequiredMinutes: 10,
	requestStatus: "unanswered",
});
describe("workSharingRequestList work names", () => {
	it("gives each returned request the name of its work, read for the recipient, and never an empty id", async () => {
		const workNames: Record<string, string> = {
			"work-a": "請求書の登録",
			"work-b": "経費精算の確認",
		};
		const readCalls: { workId: string; recipientUserId: string }[] = [];
		const result = await workSharingRequestList(
			{
				workSharingRequestRepository: {
					listWorkSharingRequestsByRecipientUserId: async () => [
						req("a", "recipient", "2026-12-23T09:00:00Z"),
						req("b", "recipient", "2026-12-23T10:00:00Z"),
						req("c", "recipient", "2026-12-23T11:00:00Z"),
					],
				},
				workSharingRequestDetailReader: {
					readWorkSharingRequestDetail: async (input: {
						workId: string;
						recipientUserId: string;
					}) => {
						readCalls.push(input);
						return {
							...(workNames[input.workId] === undefined
								? {}
								: { workName: workNames[input.workId] }),
							workStatistics: null,
							recordingClips: [],
						};
					},
				},
			} as never,
			{ viewer: user() },
		);
		expect(result.map((item) => item.workName)).toEqual([
			"",
			"経費精算の確認",
			"請求書の登録",
		]);
		expect(readCalls).toEqual([
			{ workId: "work-c", recipientUserId: "recipient" },
			{ workId: "work-b", recipientUserId: "recipient" },
			{ workId: "work-a", recipientUserId: "recipient" },
		]);
	});
});

describe("workSharingRequestList", () => {
	it("returns each contract case", async () => {
		const cases = [
			{
				name: "stopped viewer",
				setup: { stored: [req("a", "recipient", "2026-12-23T09:00:00Z")] },
				input: { viewer: user("recipient", "stopped") },
				expected: [],
			},
			{
				name: "filters recipient and visibility and sorts newest first",
				setup: {
					stored: [
						req("old", "recipient", "2026-12-23T09:00:00Z"),
						req("other", "other", "2026-12-23T12:00:00Z"),
						req("new", "recipient", "2026-12-23T10:00:00Z"),
					],
				},
				input: { viewer: user() },
				expected: ["new", "old"],
			},
		];
		for (const c of cases) {
			const calls: { recipientUserId: string }[] = [];
			const result = await workSharingRequestList(
				{
					workSharingRequestRepository: {
						listWorkSharingRequestsByRecipientUserId: async (input: {
							recipientUserId: string;
						}) => {
							calls.push(input);
							return c.setup.stored;
						},
					},
				} as never,
				c.input,
			);
			expect(result.map((x) => x.workSharingRequestId)).toEqual(c.expected);
			expect(calls).toEqual([{ recipientUserId: c.input.viewer.userId }]);
		}
	});
});
