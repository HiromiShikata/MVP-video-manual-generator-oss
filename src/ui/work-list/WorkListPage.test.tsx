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
			userStatistics: [
				{
					userId: "user-yamamoto",
					userDisplayName: "利用者 A",
					dailyOccurrenceCount: 6.1,
					dailyTimeSpentSeconds: 3480,
					workingTimeSharePercent: 12,
				},
			],
			manualStatus: "creating",
		},
	],
};

describe("WorkListPage", () => {
	it("uses the same page heading size as the other screens", () => {
		render(<WorkListPage loading={false} error={null} data={analyzedResult} />);
		expect(screen.getByRole("heading", { level: 1, name: "業務" })).toHaveClass(
			"text-2xl",
		);
	});

	it("renders the analyzed work list with summary and table", () => {
		render(<WorkListPage loading={false} error={null} data={analyzedResult} />);

		expect(screen.getByRole("heading", { name: "業務" })).toBeInTheDocument();
		expect(screen.getByText("最終分析")).toBeInTheDocument();
		expect(screen.getByText("経費精算のチェック")).toBeInTheDocument();
		expect(screen.getByText("利用者 A")).toBeInTheDocument();
	});

	it("renders the pending analysis progress", () => {
		const pendingResult: Extract<WorkListGetResult, { status: "pending" }> = {
			status: "pending",
			recordedDayCount: 2,
			requiredDayCount: 3,
		};

		render(<WorkListPage loading={false} error={null} data={pendingResult} />);

		expect(screen.getByRole("heading", { name: "業務" })).toBeInTheDocument();
		expect(screen.getByRole("progressbar")).toHaveAttribute(
			"aria-valuenow",
			"2",
		);
		expect(screen.getByText("2 / 3日")).toBeInTheDocument();
		expect(screen.queryByText("最終分析")).not.toBeInTheDocument();
	});

	it("renders loading and error states", () => {
		const { rerender } = render(
			<WorkListPage loading={true} error={null} data={null} />,
		);
		expect(screen.getByText("読み込み中")).toBeInTheDocument();

		rerender(
			<WorkListPage
				loading={false}
				error={new Error("業務一覧を取得できませんでした")}
				data={null}
			/>,
		);
		expect(screen.getByRole("alert")).toHaveTextContent(
			"一覧を読めませんでした。再読み込みしてください。",
		);
	});
});
