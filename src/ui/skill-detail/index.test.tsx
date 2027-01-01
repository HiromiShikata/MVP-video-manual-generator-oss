import {
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SkillDetailScreen } from "./index";

describe("skill detail screen", () => {
	afterEach(() => vi.restoreAllMocks());

	it("shows a Japanese sentence when loading fails", async () => {
		vi.spyOn(globalThis, "fetch").mockRejectedValue(
			new TypeError("Failed to fetch"),
		);

		render(<SkillDetailScreen skillId="skill-1" />);

		await waitFor(() =>
			expect(
				screen.getByText(
					"通信に失敗しました。通信環境を確かめて、もう一度操作してください。",
				),
			).toBeInTheDocument(),
		);
		expect(screen.queryByText("Failed to fetch")).not.toBeInTheDocument();
	});

	it.each([403, 404, 400])(
		"shows organization update status %s as an error instead of success",
		async (status) => {
			const detail = {
				skillId: "skill-invoice",
				skillName: "請求書の登録",
				independentPersonCount: 0,
				referenceDurationSeconds: null,
				durationLimitSeconds: null,
				manual: null,
				works: [],
				people: [],
				assessmentHistory: [],
				organizations: [
					{ organizationId: "org-accounting", organizationName: "経理部" },
				],
				canManageProficiency: true,
			};
			let requestCount = 0;
			vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
				requestCount += 1;
				if (requestCount === 1) {
					return new Response(JSON.stringify(detail), {
						status: 200,
						headers: { "content-type": "application/json" },
					});
				}
				if (
					init?.method === "PUT" &&
					String(input).includes("/organizations")
				) {
					return new Response(JSON.stringify({ error: "rejected" }), {
						status,
					});
				}
				return new Response(JSON.stringify(detail), { status: 200 });
			});

			render(<SkillDetailScreen skillId="skill-invoice" />);
			await waitFor(() =>
				expect(screen.getByRole("button", { name: "部署を変更" })).toBeTruthy(),
			);
			fireEvent.click(screen.getByRole("button", { name: "部署を変更" }));
			const dialog = screen.getByRole("dialog");
			expect(
				within(dialog).getByRole("button", { name: "保存する" }),
			).toBeDisabled();
			fireEvent.click(within(dialog).getByRole("checkbox", { name: "経理部" }));
			fireEvent.click(within(dialog).getByRole("button", { name: "保存する" }));
			await waitFor(() =>
				expect(screen.getByRole("alert")).toHaveTextContent(String(status)),
			);
			expect(screen.queryByText("変更しました")).toBeNull();
		},
	);

	it("opens the confirmation dialog with the specified evidence terms", async () => {
		const detail = {
			skillId: "skill-invoice",
			skillName: "請求書の登録",
			independentPersonCount: 0,
			referenceDurationSeconds: 600,
			durationLimitSeconds: 1200,
			manual: {
				manualId: "manual-invoice",
				manualVersionNumber: 1,
				readPersonCount: 1,
			},
			works: [],
			people: [
				{
					userId: "user-sato",
					userName: "佐藤 結衣",
					organizationId: "org-general",
					organizationName: "総務部",
					confirmed: null,
					selfReport: null,
					candidateLevel: 3,
					occurrenceCount: 2,
					medianDurationSeconds: 660,
					lastPerformedAt: "2026-12-24T01:00:00.000Z",
					manualReadAt: "2026-12-10T01:00:00.000Z",
					nextRequirement: { kind: "none" },
					questionCount: 1,
				},
			],
			assessmentHistory: [],
			organizations: [
				{ organizationId: "org-general", organizationName: "総務部" },
			],
			canManageProficiency: true,
		};
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(JSON.stringify(detail), {
				status: 200,
				headers: { "content-type": "application/json" },
			}),
		);

		render(<SkillDetailScreen skillId="skill-invoice" />);
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "習熟度を確認" })).toBeTruthy(),
		);
		fireEvent.click(screen.getByRole("button", { name: "習熟度を確認" }));
		const dialog = await screen.findByRole("dialog");
		for (const label of [
			"行った回数",
			"1回の時間",
			"慣れた人の時間",
			"最後に行った日",
			"マニュアルを読んだ日",
			"質問",
		]) {
			expect(within(dialog).getByText(label)).toBeTruthy();
		}
		expect(within(dialog).getByText("10 分")).toBeTruthy();
		expect(within(dialog).queryByText("候補")).toBeNull();
		expect(within(dialog).queryByText(/(^|[^0-9])[1-4]([^0-9]|$)/)).toBeNull();
	});
});
