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
});
