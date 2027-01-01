import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { WorkListGetResult } from "../../usecase/workList/WorkListGetUseCase";
import { WorkListPage } from "./WorkListPage";

const analyzedResult: Extract<WorkListGetResult, { status: "analyzed" }> = {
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

describe("WorkListPage with the skill-map flag off", () => {
	it("renders no selection control and no skill-map action", () => {
		render(<WorkListPage loading={false} error={null} data={analyzedResult} />);
		expect(screen.getByText("経費精算のチェック")).toBeInTheDocument();
		expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
		expect(
			screen.queryByRole("button", { name: "スキルマップに追加" }),
		).toBeNull();
	});
});
