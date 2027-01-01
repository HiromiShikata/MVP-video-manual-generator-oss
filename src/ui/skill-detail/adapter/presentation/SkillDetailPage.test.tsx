import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SkillDetailPage, type SkillDetailPageProps } from "./SkillDetailPage";
import { skillDetailSamplePeople } from "./skillDetailSamples";

const props = (
	overrides: Partial<SkillDetailPageProps> = {},
): SkillDetailPageProps => ({
	skillName: "請求書の登録",
	organizations: [
		{ organizationId: "org-general", organizationName: "総務部" },
		{ organizationId: "org-accounting", organizationName: "経理部" },
	],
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
	it("shows the required top-row values without duration thresholds", () => {
		render(<SkillDetailPage {...props()} />);
		expect(screen.getByText("部署")).toBeTruthy();
		expect(screen.getByText("総務部、経理部")).toBeTruthy();
		expect(screen.getByText("一人でできる人")).toBeTruthy();
		expect(screen.getByText("マニュアル")).toBeTruthy();
		expect(screen.getByText("読んだ人")).toBeTruthy();
		expect(screen.queryByText("基準の時間")).toBeNull();
		expect(screen.queryByText("段階 3 の上限")).toBeNull();
	});

	it("keeps the organization change button in the organization summary box", () => {
		render(
			<SkillDetailPage {...props({ onOpenOrganizationDialog: () => {} })} />,
		);

		const organizationBox = screen
			.getByText("部署", { exact: true })
			.closest("div");
		if (organizationBox === null)
			throw new Error("organization summary is missing");
		expect(organizationBox).toContainElement(
			screen.getByRole("button", { name: "部署を変更" }),
		);
		expect(organizationBox).toHaveTextContent("総務部、経理部");
	});

	it("uses the specified employee table columns", () => {
		render(<SkillDetailPage {...props()} />);
		const table = screen.getByRole("table");
		expect(
			within(table)
				.getAllByRole("columnheader")
				.map((header) => header.textContent?.trim()),
		).toEqual([
			"社員",
			"習熟度",
			"記録からの候補",
			"行った回数",
			"1回の時間",
			"最後に行った日",
			"",
		]);
		for (const name of [
			"社員",
			"習熟度",
			"記録からの候補",
			"行った回数",
			"1回の時間",
			"最後に行った日",
		]) {
			expect(within(table).getByRole("columnheader", { name })).toBeTruthy();
		}
		for (const name of [
			"段階",
			"候補",
			"録画",
			"中央値",
			"最後",
			"読んだ日",
			"質問",
		]) {
			expect(within(table).queryByRole("columnheader", { name })).toBeNull();
		}
	});

	it("keeps a zero-recording employee confirmable", () => {
		const onConfirmLevel = vi.fn();
		render(
			<SkillDetailPage
				{...props({
					people: [
						{
							...skillDetailSamplePeople[2],
							occurrenceCount: 0,
							candidateLevel: null,
						},
					],
					onConfirmLevel,
				})}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "習熟度を確認" }));
		expect(onConfirmLevel).toHaveBeenCalledWith("user-hayashi");
	});

	it("declares at least sixteen pixels for the table text", () => {
		render(<SkillDetailPage {...props()} />);
		expect(screen.getByRole("table")).toHaveClass("text-base");
	});

	it("shows the person table with count, duration and the confirm button", () => {
		render(<SkillDetailPage {...props()} />);
		const table = screen.getByRole("table");
		const satoRow = within(table)
			.getByRole("rowheader", { name: /佐藤 結衣/ })
			.closest("tr");
		if (satoRow === null) throw new Error("row for 佐藤 結衣 is missing");
		expect(within(satoRow).getByText("6 回")).toBeTruthy();
		expect(within(satoRow).getByText("11 分")).toBeTruthy();
		expect(within(satoRow).queryByText(/件/)).toBeNull();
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

	it("does not render a text-xs utility class", () => {
		const { container } = render(<SkillDetailPage {...props()} />);
		expect(container.querySelector(".text-xs")).toBeNull();
	});
});
