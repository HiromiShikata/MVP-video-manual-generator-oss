import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkListTable } from "./WorkListTable";

afterEach(() => {
	cleanup();
});

describe("WorkListTable", () => {
	it("lists each worker's values beneath the work", () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch");

		render(
			<WorkListTable
				rows={[
					{
						workId: "work-2",
						workName: "経費精算のチェック",
						userStatistics: [
							{
								userId: "user-yamamoto",
								userDisplayName: "利用者 A",
								dailyOccurrenceCount: 6.1,
								dailyTimeSpentSeconds: 3480,
								workingTimeSharePercent: 12,
							},
							{
								userId: "user-sato",
								userDisplayName: "利用者 B",
								dailyOccurrenceCount: 2.4,
								dailyTimeSpentSeconds: 3900,
								workingTimeSharePercent: 8.5,
							},
						],
						manualStatus: "creating",
					},
				]}
			/>,
		);

		const tableBody = screen.getAllByRole("rowgroup")[1];
		const rows = within(tableBody).getAllByRole("row");
		expect(rows).toHaveLength(2);
		expect(
			within(rows[0])
				.getAllByRole("cell")
				.map((cell) => cell.textContent),
		).toEqual([
			"経費精算のチェック",
			"6.1回",
			"58分",
			"12%",
			"利用者 A",
			"作成中",
		]);
		expect(
			within(rows[1])
				.getAllByRole("cell")
				.map((cell) => cell.textContent),
		).toEqual(["2.4回", "1時間05分", "9%", "利用者 B"]);
		expect(
			within(rows[0])
				.getByText("経費精算のチェック")
				.closest("td")
				?.getAttribute("rowspan"),
		).toBe("2");
		expect(
			within(rows[0])
				.getByText("作成中")
				.closest("td")
				?.getAttribute("rowspan"),
		).toBe("2");
		expect(
			within(rows[0])
				.getAllByText("12%")[0]
				.parentElement?.querySelector(".bg-neutral-200"),
		).not.toBeNull();
		expect(fetchSpy).not.toHaveBeenCalled();
		fetchSpy.mockRestore();
	});

	it("renders a single worker with the work and manual cells spanning one row", () => {
		render(
			<WorkListTable
				rows={[
					{
						workId: "work-payment",
						workName: "支払処理",
						userStatistics: [
							{
								userId: "user-tanaka",
								userDisplayName: "利用者 D",
								dailyOccurrenceCount: 1,
								dailyTimeSpentSeconds: 3600,
								workingTimeSharePercent: 25,
							},
						],
						manualStatus: "available",
					},
				]}
			/>,
		);

		const row = screen.getByText("支払処理").closest("tr");
		expect(row).not.toBeNull();
		expect(
			within(row as HTMLElement)
				.getAllByRole("cell")
				.map((cell) => cell.textContent),
		).toEqual(["支払処理", "1.0回", "1時間00分", "25%", "利用者 D", "あり"]);
		expect(
			within(row as HTMLElement)
				.getByText("支払処理")
				.closest("td")
				?.getAttribute("rowspan"),
		).toBe("1");
	});

	it("renders no body rows when the work list is empty", () => {
		render(<WorkListTable rows={[]} />);

		expect(screen.getAllByRole("rowgroup")).toHaveLength(1);
		expect(screen.getAllByRole("row")).toHaveLength(1);
	});

	it("renders a work without workers with empty value cells", () => {
		render(
			<WorkListTable
				rows={[
					{
						workId: "work-unassigned",
						workName: "未割当業務",
						userStatistics: [],
						manualStatus: "none",
					},
				]}
			/>,
		);

		const row = screen.getByText("未割当業務").closest("tr");
		expect(row).not.toBeNull();
		expect(
			within(row as HTMLElement)
				.getAllByRole("cell")
				.map((cell) => cell.textContent),
		).toEqual(["未割当業務", "", "", "", "", "なし"]);
	});

	it.each([
		{ manualStatus: "available" as const, label: "あり" },
		{ manualStatus: "creating" as const, label: "作成中" },
		{ manualStatus: "none" as const, label: "なし" },
	])(
		"renders the $manualStatus manual status label",
		({ manualStatus, label }) => {
			render(
				<WorkListTable
					rows={[
						{
							workId: `work-${manualStatus}`,
							workName: `業務-${manualStatus}`,
							userStatistics: [],
							manualStatus,
						},
					]}
				/>,
			);

			expect(screen.getByText(label)).toBeTruthy();
		},
	);

	it("fills each worker's share bar with the approved slate colour", () => {
		const { container } = render(
			<WorkListTable
				rows={[
					{
						workId: "work-3",
						workName: "請求書の発行",
						userStatistics: [
							{
								userId: "user-sato",
								userDisplayName: "利用者 B",
								dailyOccurrenceCount: 1,
								dailyTimeSpentSeconds: 600,
								workingTimeSharePercent: 40,
							},
						],
						manualStatus: "creating",
					},
				]}
			/>,
		);

		const fill = container.querySelector("span.block.h-2.rounded");
		expect(fill?.classList.contains("bg-slate-500")).toBe(true);
	});

	it("keeps the selection checkbox eight pixels left of the work name", () => {
		render(
			<WorkListTable
				onToggleWork={vi.fn()}
				rows={[
					{
						workId: "work-expense",
						workName: "経費精算のチェック",
						userStatistics: [],
						manualStatus: "none",
					},
				]}
			/>,
		);
		const checkbox = screen.getByRole("checkbox", {
			name: "経費精算のチェックを選ぶ",
		});
		const workName = screen.getByText("経費精算のチェック");
		expect(checkbox.parentElement?.className).toContain("gap-2");
		expect(checkbox.parentElement?.className).toContain("items-center");
		expect(checkbox.nextElementSibling).toBe(workName);
	});
});
