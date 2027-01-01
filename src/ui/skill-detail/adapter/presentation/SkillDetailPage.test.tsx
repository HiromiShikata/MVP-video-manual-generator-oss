import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SkillDetailPage, type SkillDetailPageProps } from "./SkillDetailPage";
import {
	skillDetailSamplePeople,
	skillDetailSamplePeopleWithManualUsage,
} from "./skillDetailSamples";

const props = (
	overrides: Partial<SkillDetailPageProps> = {},
): SkillDetailPageProps => ({
	skillName: "請求書の登録",
	independentPersonCount: 4,
	referenceDurationSeconds: 720,
	durationLimitSeconds: 1440,
	manual: {
		manualId: "manual-invoice",
		manualVersionNumber: 3,
		readPersonCount: 8,
	},
	works: [{ workId: "work-register", workName: "請求書を登録する" }],
	people: skillDetailSamplePeople,
	canManageProficiency: true,
	onRemoveWork: () => {},
	onConfirmLevel: () => {},
	onOpenSharingRequest: () => {},
	...overrides,
});

describe("SkillDetailPage", () => {
	it("shows the five summary values with the level-3 limit and the manual version", () => {
		render(<SkillDetailPage {...props()} />);
		expect(screen.getByText("段階 3 の上限")).toBeTruthy();
		expect(screen.getByText("24")).toBeTruthy();
		expect(screen.getByText("版 3")).toBeTruthy();
		expect(screen.getByText("8")).toBeTruthy();
	});

	it("shows manual usage metrics when the API provides them", () => {
		render(
			<SkillDetailPage
				{...props({
					manual: {
						manualId: "manual-invoice",
						manualVersionNumber: 3,
						readPersonCount: 8,
						usageUserCount: 5,
						usageCount: 12,
						mostFrequentStuckStepNumber: 3,
						mostFrequentStuckCount: 2,
					},
				})}
			/>,
		);
		const metricText = (label: string) =>
			screen.getByText(label).parentElement?.textContent;
		expect(metricText("使った人")).toContain("5 名");
		expect(metricText("使った回数")).toContain("12 回");
		expect(metricText("最も多いつまずき")).toContain("手順 3 2 回");
		expect(screen.getByText("2 回").className).toContain("whitespace-nowrap");
	});

	it("does not render manual usage metrics without optional data or a manual", () => {
		render(<SkillDetailPage {...props()} />);
		expect(screen.queryByText("使った人")).toBeNull();
		expect(screen.queryByText("使った回数")).toBeNull();
		expect(screen.queryByText("最も多いつまずき")).toBeNull();
	});

	it("shows the person table with count, median, question count and the confirm button", () => {
		render(<SkillDetailPage {...props()} />);
		const table = screen.getByRole("table");
		const satoRow = within(table)
			.getByRole("rowheader", { name: /佐藤 結衣/ })
			.closest("tr");
		if (satoRow === null) throw new Error("row for 佐藤 結衣 is missing");
		expect(within(satoRow).getByText("6 回")).toBeTruthy();
		expect(within(satoRow).getByText("11 分")).toBeTruthy();
		expect(within(satoRow).getByText("1 件")).toBeTruthy();
		expect(
			within(satoRow).getByRole("button", { name: "習熟度を確認" }),
		).toBeTruthy();
	});

	it("opens the sharing request from the header button, not per person", () => {
		const onOpenSharingRequest = vi.fn();
		render(<SkillDetailPage {...props({ onOpenSharingRequest })} />);
		expect(screen.getAllByRole("button", { name: "共有を依頼" })).toHaveLength(
			1,
		);
		fireEvent.click(screen.getByRole("button", { name: "共有を依頼" }));
		expect(onOpenSharingRequest).toHaveBeenCalledTimes(1);
	});

	it("hides the header sharing button and the confirm buttons without the permission", () => {
		render(<SkillDetailPage {...props({ canManageProficiency: false })} />);
		expect(screen.queryByRole("button", { name: "共有を依頼" })).toBeNull();
		expect(screen.queryByRole("button", { name: "習熟度を確認" })).toBeNull();
	});

	it("reports the person whose level the viewer wants to confirm", () => {
		const onConfirmLevel = vi.fn();
		render(<SkillDetailPage {...props({ onConfirmLevel })} />);
		const table = screen.getByRole("table");
		const satoRow = within(table)
			.getByRole("rowheader", { name: /佐藤 結衣/ })
			.closest("tr");
		if (satoRow === null) throw new Error("row for 佐藤 結衣 is missing");
		fireEvent.click(
			within(satoRow).getByRole("button", { name: "習熟度を確認" }),
		);
		expect(onConfirmLevel).toHaveBeenCalledWith("user-sato");
	});

	it("never shows a hidden person count", () => {
		render(<SkillDetailPage {...props()} />);
		expect(screen.queryByText(/見られない社員/)).toBeNull();
	});

	it("keeps the heading and shows an empty message with no people", () => {
		render(
			<SkillDetailPage {...props({ people: [], works: [], manual: null })} />,
		);
		expect(screen.getByRole("heading", { name: "請求書の登録" })).toBeTruthy();
		expect(screen.getByText("社員がいません")).toBeTruthy();
	});

	it.each([
		{
			name: "hides the manual usage column when the server omits the counts",
			people: skillDetailSamplePeople,
			expectedHeader: false,
		},
		{
			name: "shows the manual usage column and each count when the server sends them",
			people: skillDetailSamplePeopleWithManualUsage,
			expectedHeader: true,
		},
	])("$name", ({ people, expectedHeader }) => {
		render(<SkillDetailPage {...props({ people })} />);
		const table = screen.getByRole("table");
		expect(
			within(table).queryByRole("columnheader", {
				name: "マニュアルの利用",
			}) !== null,
		).toBe(expectedHeader);
		if (!expectedHeader) return;
		const satoRow = within(table).getByRole("rowheader", { name: /佐藤 結衣/ });
		expect(satoRow.closest("tr")?.textContent?.includes("3 回")).toBe(true);
	});
});
