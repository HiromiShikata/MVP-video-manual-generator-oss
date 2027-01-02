import { describe, expect, it } from "vitest";
import { toWorkSharingRequestInboxItem } from "./workSharingRequestInboxItem";

describe("toWorkSharingRequestInboxItem", () => {
	it("titles each request with the name of its work the server returned, never with the work id", () => {
		const cases = [
			{
				name: "a named work",
				record: {
					workSharingRequestId: "request-1",
					workId: "work-sample-invoice-b",
					workName: "請求書の受領と登録",
					deliveredAt: "2026-12-31T09:16:51.783Z",
					requestStatus: "unanswered" as const,
					estimatedRequiredMinutes: 80,
				},
				expectedTitle: "「請求書の受領と登録」の手順を共有してください",
			},
			{
				name: "a work without a name",
				record: {
					workSharingRequestId: "request-2",
					workId: "work-sample-invoice-b",
					workName: "",
					deliveredAt: "2026-12-31T09:16:51.783Z",
					requestStatus: "shared" as const,
					estimatedRequiredMinutes: 30,
				},
				expectedTitle: "",
			},
		];
		for (const c of cases) {
			const item = toWorkSharingRequestInboxItem(c.record);
			expect({ name: c.name, title: item.title }).toEqual({
				name: c.name,
				title: c.expectedTitle,
			});
			expect(item).toEqual({
				workSharingRequestId: c.record.workSharingRequestId,
				title: c.expectedTitle,
				deliveredAt: c.record.deliveredAt,
				requestStatus: c.record.requestStatus,
				estimatedRequiredMinutes: c.record.estimatedRequiredMinutes,
			});
		}
	});
});

describe("request title", () => {
	it("quotes the work name in the request title", () => {
		const item = toWorkSharingRequestInboxItem({
			workSharingRequestId: "request-1",
			workId: "work-1",
			workName: "請求書の入力",
			deliveredAt: "2026-12-30T00:00:00Z",
			requestStatus: "unanswered",
			estimatedRequiredMinutes: 5,
		});
		expect(item.title).toBe("「請求書の入力」の手順を共有してください");
	});
});
