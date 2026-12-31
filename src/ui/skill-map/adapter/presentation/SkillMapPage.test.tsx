import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SkillMapPage, type SkillMapPageProps } from "./SkillMapPage";
import {
	sampleOrganizations,
	samplePeople,
	sampleSkills,
} from "./skillMapSamples";

const baseProps = (
	overrides: Partial<SkillMapPageProps> = {},
): SkillMapPageProps => ({
	skills: sampleSkills,
	people: samplePeople,
	organizations: sampleOrganizations,
	selectedOrganizationId: null,
	canExportProficiency: true,
	exportCsvHref: "/api/skill-assessments/export",
	onSelectOrganization: () => {},
	onSelectSkill: () => {},
	...overrides,
});

describe("SkillMapPage", () => {
	it("shows the CSV export button only when the viewer can export proficiency", () => {
		const { unmount } = render(<SkillMapPage {...baseProps()} />);
		expect(screen.getByRole("link", { name: "CSV 出力" })).toHaveAttribute(
			"href",
			"/api/skill-assessments/export",
		);
		unmount();

		render(<SkillMapPage {...baseProps({ canExportProficiency: false })} />);
		expect(screen.queryByRole("link", { name: "CSV 出力" })).toBeNull();
	});

	it("lists every organization from the response even when one is selected", () => {
		render(
			<SkillMapPage
				{...baseProps({
					selectedOrganizationId: "org-general",
					people: samplePeople.filter(
						(person) => person.organizationId === "org-general",
					),
				})}
			/>,
		);

		const group = screen.getByRole("group", { name: "組織" });
		expect(
			within(group).getByRole("button", { name: "総務部" }),
		).toHaveAttribute("aria-pressed", "true");
		expect(
			within(group).getByRole("button", { name: "経理部" }),
		).toHaveAttribute("aria-pressed", "false");
	});

	it("reports the chosen organization", () => {
		const onSelectOrganization = vi.fn();
		render(
			<SkillMapPage
				{...baseProps({
					selectedOrganizationId: "org-general",
					onSelectOrganization,
				})}
			/>,
		);
		const group = screen.getByRole("group", { name: "組織" });
		fireEvent.click(within(group).getByRole("button", { name: "全体" }));
		expect(onSelectOrganization).toHaveBeenCalledWith(null);
	});

	it("shows the badge with the count and median beside it in each cell", () => {
		render(<SkillMapPage {...baseProps()} />);

		const table = screen.getByRole("table");
		const satoRow = within(table)
			.getByRole("rowheader", { name: /佐藤 結衣/ })
			.closest("tr");
		if (satoRow === null) throw new Error("row for 佐藤 結衣 is missing");
		expect(within(satoRow).getByText("6回・11分")).toBeTruthy();
		expect(within(satoRow).getByText("5回・7分")).toBeTruthy();
		expect(within(satoRow).getByText("2回・30分")).toBeTruthy();
	});

	it.each([
		{ name: "a candidate with no recorded occurrence", cell: "0回" },
		{ name: "an empty cell with neither level nor record", cell: "記録なし" },
	])("shows $cell for $name", ({ cell }) => {
		render(<SkillMapPage {...baseProps()} />);
		expect(screen.getAllByText(cell).length).toBeGreaterThan(0);
	});

	it("never shows a count of people outside the viewable range", () => {
		render(<SkillMapPage {...baseProps()} />);
		expect(screen.queryByText(/見られない社員/)).toBeNull();
	});

	it("shows the skill-level legend with the candidate and 記録なし", () => {
		render(<SkillMapPage {...baseProps()} />);
		expect(screen.getByText("候補")).toBeTruthy();
		expect(screen.getAllByText("記録なし").length).toBeGreaterThan(0);
	});

	it("shows the heading and a stateful empty message when there are no skills", () => {
		render(<SkillMapPage {...baseProps({ skills: [], people: [] })} />);
		expect(screen.getByRole("heading", { name: "スキルマップ" })).toBeTruthy();
		expect(screen.getByText("スキルがありません")).toBeTruthy();
	});

	it("shows the heading and an empty message when there are no people", () => {
		render(<SkillMapPage {...baseProps({ people: [] })} />);
		expect(screen.getByRole("heading", { name: "スキルマップ" })).toBeTruthy();
		expect(screen.getByText("社員がいません")).toBeTruthy();
	});

	it("reports the skill the viewer chose", () => {
		const onSelectSkill = vi.fn();
		render(<SkillMapPage {...baseProps({ onSelectSkill })} />);
		const link = screen.getAllByRole("link", { name: "請求書の登録" })[0];
		expect(link.getAttribute("href")).toBe("/skills/skill-invoice");
		fireEvent.click(link);
		expect(onSelectSkill).toHaveBeenCalledWith("skill-invoice");
	});
});
