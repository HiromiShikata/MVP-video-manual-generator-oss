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

	it("sizes each share bar relative to the largest share in the table", () => {
		const { container } = render(
			<WorkListTable
				rows={[
					{
						workId: "work-4",
						workName: "見積書の作成",
						userStatistics: [
							{
								userId: "user-sato",
								userDisplayName: "利用者 B",
								dailyOccurrenceCount: 1,
								dailyTimeSpentSeconds: 600,
								workingTimeSharePercent: 40,
							},
							{
								userId: "user-tanaka",
								userDisplayName: "利用者 D",
								dailyOccurrenceCount: 1,
								dailyTimeSpentSeconds: 600,
								workingTimeSharePercent: 10,
							},
						],
						manualStatus: "creating",
					},
					{
						workId: "work-5",
						workName: "在庫の確認",
						userStatistics: [
							{
								userId: "user-yamamoto",
								userDisplayName: "利用者 A",
								dailyOccurrenceCount: 1,
								dailyTimeSpentSeconds: 600,
								workingTimeSharePercent: 20,
							},
						],
						manualStatus: "none",
					},
				]}
			/>,
		);

		const fills = Array.from(
			container.querySelectorAll<HTMLElement>("span.block.h-2.rounded"),
		);
		expect(fills.map((fill) => fill.style.width)).toEqual([
			"100%",
			"25%",
			"50%",
		]);
		expect(screen.getByText("40%")).toBeTruthy();
		expect(screen.getByText("10%")).toBeTruthy();
		expect(screen.getByText("20%")).toBeTruthy();
	});

	it("leaves every share bar empty when the largest share is zero", () => {
		const { container } = render(
			<WorkListTable
				rows={[
					{
						workId: "work-zero",
						workName: "休止中の業務",
						userStatistics: [
							{
								userId: "user-sato",
								userDisplayName: "利用者 B",
								dailyOccurrenceCount: 0,
								dailyTimeSpentSeconds: 0,
								workingTimeSharePercent: 0,
							},
							{
								userId: "user-tanaka",
								userDisplayName: "利用者 D",
								dailyOccurrenceCount: 0,
								dailyTimeSpentSeconds: 0,
								workingTimeSharePercent: 0,
							},
						],
						manualStatus: "none",
					},
				]}
			/>,
		);

		const fills = Array.from(
			container.querySelectorAll<HTMLElement>("span.block.h-2.rounded"),
		);
		expect(fills.map((fill) => fill.style.width)).toEqual(["0%", "0%"]);
	});

	it("gives each share percentage a fixed minimum width so bars align", () => {
		render(
			<WorkListTable
				rows={[
					{
						workId: "work-6",
						workName: "週次の集計",
						userStatistics: [
							{
								userId: "user-sato",
								userDisplayName: "利用者 B",
								dailyOccurrenceCount: 1,
								dailyTimeSpentSeconds: 600,
								workingTimeSharePercent: 100,
							},
							{
								userId: "user-tanaka",
								userDisplayName: "利用者 D",
								dailyOccurrenceCount: 1,
								dailyTimeSpentSeconds: 600,
								workingTimeSharePercent: 9,
							},
						],
						manualStatus: "creating",
					},
				]}
			/>,
		);

		expect(screen.getByText("100%").classList.contains("min-w-12")).toBe(true);
		expect(screen.getByText("9%").classList.contains("min-w-12")).toBe(true);
	});

	it("keeps the share label on one line on narrow screens", () => {
		const { container } = render(
			<WorkListTable
				rows={[
					{
						workId: "work-label",
						workName: "日報の作成",
						userStatistics: [
							{
								userId: "user-sato",
								userDisplayName: "利用者 B",
								dailyOccurrenceCount: 1,
								dailyTimeSpentSeconds: 600,
								workingTimeSharePercent: 19,
							},
						],
						manualStatus: "creating",
					},
				]}
			/>,
		);

		const shareCell = container.querySelector<HTMLElement>(
			'td[data-label="作業時間に占める割合"]',
		);
		expect(shareCell?.classList.contains("before:shrink-0")).toBe(true);
		expect(shareCell?.classList.contains("before:whitespace-nowrap")).toBe(
			true,
		);
	});

	it("lets the share bar take the remaining width below md and keep its width from md", () => {
		const { container } = render(
			<WorkListTable
				rows={[
					{
						workId: "work-bar",
						workName: "経費の精算",
						userStatistics: [
							{
								userId: "user-sato",
								userDisplayName: "利用者 B",
								dailyOccurrenceCount: 1,
								dailyTimeSpentSeconds: 600,
								workingTimeSharePercent: 19,
							},
						],
						manualStatus: "creating",
					},
				]}
			/>,
		);

		const track = container.querySelector<HTMLElement>(
			"span.h-2.rounded.bg-neutral-200",
		);
		expect(track?.classList.contains("flex-1")).toBe(true);
		expect(track?.classList.contains("min-w-0")).toBe(true);
		expect(track?.classList.contains("md:w-32")).toBe(true);
		expect(track?.classList.contains("md:flex-none")).toBe(true);
		expect(track?.classList.contains("w-32")).toBe(false);
	});

	it("right-aligns the work name below md and keeps it left-aligned from md", () => {
		render(
			<WorkListTable
				rows={[
					{
						workId: "work-name",
						workName: "請求書の入力",
						userStatistics: [],
						manualStatus: "none",
					},
				]}
			/>,
		);

		const nameSpan = screen.getByText("請求書の入力");
		expect(nameSpan.classList.contains("text-right")).toBe(true);
		expect(nameSpan.classList.contains("md:text-left")).toBe(true);
		expect(nameSpan.classList.contains("break-words")).toBe(true);
	});
});
