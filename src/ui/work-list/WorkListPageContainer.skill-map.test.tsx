import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkListPageContainer } from "./WorkListPageContainer";

const workListBody = {
	status: "analyzed",
	analyzedAt: "2026-01-15T00:30:00.000Z",
	analyzedRecordingDayCount: 3,
	recorderCount: 2,
	rows: [
		{
			workId: "work-expense",
			workName: "経費精算のチェック",
			dailyOccurrenceCount: 6.1,
			dailyTimeSpentSeconds: 3480,
			userStatistics: [],
			manualStatus: "creating",
		},
	],
};

describe("WorkListPageContainer with the skill-map flag on", () => {
	afterEach(() => vi.restoreAllMocks());

	it("selects a work and adds it as a new skill", async () => {
		const posts: unknown[] = [];
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			if (requestUrl.endsWith("/api/works")) return Response.json(workListBody);
			if (requestUrl.endsWith("/api/skills") && init?.method === "POST") {
				posts.push(JSON.parse(String(init.body)));
				return Response.json(
					{ skillId: "skill-new", created: true },
					{ status: 201 },
				);
			}
			if (requestUrl.endsWith("/api/skills"))
				return Response.json({ skills: [] });
			throw new Error(`unexpected request ${requestUrl}`);
		});
		render(<WorkListPageContainer skillMapEnabled />);
		await waitFor(() =>
			expect(
				screen.getByRole("checkbox", { name: "経費精算のチェックを選ぶ" }),
			).toBeInTheDocument(),
		);
		fireEvent.click(
			screen.getByRole("checkbox", { name: "経費精算のチェックを選ぶ" }),
		);
		fireEvent.click(screen.getByRole("button", { name: "スキルマップに追加" }));
		fireEvent.change(screen.getByLabelText("スキル"), {
			target: { value: "new" },
		});
		fireEvent.change(screen.getByLabelText("スキル名"), {
			target: { value: "経費精算" },
		});
		fireEvent.click(screen.getByRole("button", { name: "追加" }));
		await waitFor(() =>
			expect(posts).toEqual([
				{ skillName: "経費精算", workIds: ["work-expense"] },
			]),
		);
	});
});
