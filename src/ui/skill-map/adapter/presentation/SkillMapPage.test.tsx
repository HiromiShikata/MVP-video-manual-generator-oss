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

		const group = screen.getByRole("group", { name: "部署" });
		expect(
			within(group).getByRole("button", { name: "総務部" }),
		).toHaveAttribute("aria-pressed", "true");
		expect(
			within(group).getByRole("button", { name: "経理部" }),
		).toHaveAttribute("aria-pressed", "false");
	});

	it("has no all-organizations option and reports the chosen organization", () => {
		const onSelectOrganization = vi.fn();
		render(
			<SkillMapPage
				{...baseProps({
					selectedOrganizationId: "org-general",
					onSelectOrganization,
				})}
			/>,
		);
		const group = screen.getByRole("group", { name: "部署" });
		expect(within(group).queryByRole("button", { name: "全体" })).toBeNull();
		fireEvent.click(within(group).getByRole("button", { name: "経理部" }));
		expect(onSelectOrganization).toHaveBeenCalledWith("org-accounting");
	});

	it("shows one level word per cell and no count or minutes", () => {
		render(<SkillMapPage {...baseProps()} />);

		const table = screen.getByRole("table");
		const satoRow = within(table)
			.getByRole("rowheader", { name: /佐藤 結衣/ })
			.closest("tr");
		if (satoRow === null) throw new Error("row for 佐藤 結衣 is missing");
		expect(
			within(satoRow).getByLabelText("確認済み 一人でできる"),
		).toHaveTextContent(/^一人でできる$/);
		expect(within(satoRow).getByLabelText("確認済み 指導できる")).toBeTruthy();
		expect(within(satoRow).queryByText(/回|分/)).toBeNull();
	});

	it("shows a dash with the name 記録なし for an empty cell", () => {
		render(<SkillMapPage {...baseProps()} />);
		expect(screen.getAllByText("－").length).toBeGreaterThan(0);
		expect(screen.getAllByText("記録なし").length).toBeGreaterThan(0);
	});

	it("never shows a count of people outside the viewable range", () => {
		render(<SkillMapPage {...baseProps()} />);
		expect(screen.queryByText(/見られない社員/)).toBeNull();
	});

	it("shows the legend with only 確認済み and 確認前", () => {
		render(<SkillMapPage {...baseProps()} />);
		expect(screen.getByText("確認済み")).toBeTruthy();
		expect(screen.getByText("確認前")).toBeTruthy();
		expect(screen.queryByText("候補")).toBeNull();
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
