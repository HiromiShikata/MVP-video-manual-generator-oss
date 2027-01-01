import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SkillMapPage, type SkillMapPageProps } from "./SkillMapPage";
import {
	accountingPeople,
	accountingSkills,
	facilityPeople,
	facilitySkills,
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
	it("provides organization-specific sample skills and people", () => {
		expect(
			sampleOrganizations.map(({ organizationId }) => organizationId),
		).toEqual(["org-general", "org-accounting", "org-facility"]);
		expect(sampleSkills.map(({ skillId }) => skillId)).toEqual([
			"skill-attendance",
			"skill-supplies",
			"skill-contract",
		]);
		expect(
			samplePeople.every((person) => person.organizationId === "org-general"),
		).toBe(true);
		expect(accountingSkills.map(({ skillId }) => skillId)).toEqual([
			"skill-invoice",
			"skill-expense",
			"skill-reconcile",
		]);
		expect(
			accountingPeople.every(
				(person) => person.organizationId === "org-accounting",
			),
		).toBe(true);
		expect(facilitySkills).toEqual([
			expect.objectContaining({
				skillId: "skill-venue",
				skillName: "会場の設営",
				manual: null,
			}),
		]);
		expect(facilityPeople).toEqual([
			expect.objectContaining({ organizationId: "org-facility" }),
		]);
	});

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

	it("uses equal-width table columns and fills every level badge cell", () => {
		render(<SkillMapPage {...baseProps()} />);
		const table = screen.getByRole("table");
		expect(table).toHaveClass("table-fixed");
		for (const badge of within(table).getAllByLabelText(/^確認済み /))
			expect(badge).toHaveClass("w-full");
	});

	it("lists every person and each level word in the narrow-screen cards", () => {
		render(<SkillMapPage {...baseProps()} />);
		const cards = screen.getByTestId("skill-map-cards");
		expect(cards).toHaveAttribute("aria-hidden", "true");
		for (const skill of sampleSkills)
			expect(within(cards).getByText(skill.skillName)).toBeTruthy();
		for (const person of samplePeople)
			expect(
				within(cards).getAllByText(person.userName).length,
			).toBeGreaterThan(0);
		expect(
			within(cards).getAllByText(
				/教育済み|教えればできる|一人でできる|指導できる|－/,
			).length,
		).toBeGreaterThan(0);
	});

	it("keeps every map cell to a level word or a dash", () => {
		render(<SkillMapPage {...baseProps()} />);
		const allowed = /^(教育済み|教えればできる|一人でできる|指導できる|－)$/;
		for (const cell of screen.getAllByRole("cell")) {
			expect(cell).toHaveTextContent(allowed);
		}
	});

	it("shows only the selected organization skills and people", () => {
		const organizationSkills = ["勤怠の締め", "備品の発注", "契約書の保管"];
		const accountingSkills = ["請求書の登録", "経費精算の確認", "入金の消込"];
		const view = render(
			<SkillMapPage
				{...baseProps({
					selectedOrganizationId: "org-general",
					organizations: [
						{ organizationId: "org-general", organizationName: "総務部" },
						{ organizationId: "org-accounting", organizationName: "経理部" },
					],
					skills: organizationSkills.map((skillName, index) => ({
						skillId: `general-${index}`,
						skillName,
						independentPersonCount: 1,
						manual: null,
					})),
					people: [
						{
							userId: "general-person",
							userName: "総務 太郎",
							organizationId: "org-general",
							organizationName: "総務部",
							levels: [],
						},
					],
				})}
			/>,
		);
		for (const skillName of organizationSkills)
			expect(
				within(screen.getByRole("table")).getByText(skillName),
			).toBeTruthy();
		for (const skillName of accountingSkills)
			expect(screen.queryByText(skillName)).toBeNull();
		expect(
			within(screen.getByRole("table")).getByText("総務 太郎"),
		).toBeTruthy();
		expect(screen.queryByText("全体")).toBeNull();

		fireEvent.click(screen.getByRole("button", { name: "経理部" }));
		view.rerender(
			<SkillMapPage
				{...baseProps({
					selectedOrganizationId: "org-accounting",
					skills: accountingSkills.map((skillName, index) => ({
						skillId: `accounting-${index}`,
						skillName,
						independentPersonCount: 1,
						manual: null,
					})),
					people: [
						{
							userId: "accounting-person",
							userName: "経理 太郎",
							organizationId: "org-accounting",
							organizationName: "経理部",
							levels: [],
						},
					],
				})}
			/>,
		);
		for (const skillName of accountingSkills)
			expect(
				within(screen.getByRole("table")).getByText(skillName),
			).toBeTruthy();
		for (const skillName of organizationSkills)
			expect(screen.queryByText(skillName)).toBeNull();
		expect(
			within(screen.getByRole("table")).getByText("経理 太郎"),
		).toBeTruthy();
	});

	it("renders a zero-recording work as a confirmable skill column", () => {
		const onSelectSkill = vi.fn();
		render(
			<SkillMapPage
				{...baseProps({
					onSelectSkill,
					skills: [
						{
							skillId: "facility-setup",
							skillName: "会場の設営",
							independentPersonCount: 0,
							manual: null,
						},
					],
					people: [
						{
							userId: "facility-person",
							userName: "施設 太郎",
							organizationId: "org-general",
							organizationName: "総務部",
							levels: [],
						},
					],
				})}
			/>,
		);
		const skill = screen.getByRole("link", { name: "会場の設営" });
		expect(skill).toBeTruthy();
		fireEvent.click(skill);
		expect(onSelectSkill).toHaveBeenCalledWith("facility-setup");
	});

	it("declares at least sixteen pixels for table text", () => {
		render(<SkillMapPage {...baseProps()} />);
		expect(screen.getByRole("table")).toHaveClass("text-base");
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
		const view = render(
			<SkillMapPage {...baseProps({ skills: [], people: [] })} />,
		);
		expect(screen.getByRole("heading", { name: "スキルマップ" })).toBeTruthy();
		expect(screen.getByText("スキルがありません")).toBeTruthy();
		view.rerender(
			<SkillMapPage
				{...baseProps({ organizations: [], skills: [], people: [] })}
			/>,
		);
		expect(screen.getByText("部署がありません")).toBeTruthy();
	});

	it("does not render a text-xs utility class", () => {
		const { container } = render(<SkillMapPage {...baseProps()} />);
		expect(container.querySelector(".text-xs")).toBeNull();
	});

	it("shows the heading and an empty message when there are no people", () => {
		render(<SkillMapPage {...baseProps({ people: [] })} />);
		expect(screen.getByRole("heading", { name: "スキルマップ" })).toBeTruthy();
		expect(screen.getByText("社員がいません")).toBeTruthy();
	});

	it("reports the skill the viewer chose", () => {
		const onSelectSkill = vi.fn();
		render(<SkillMapPage {...baseProps({ onSelectSkill })} />);
		const link = screen.getAllByRole("link", { name: "勤怠の締め" })[0];
		expect(link.getAttribute("href")).toBe("/skills/skill-attendance");
		fireEvent.click(link);
		expect(onSelectSkill).toHaveBeenCalledWith("skill-attendance");
	});

	it("does not render the department switcher when there are no departments", () => {
		render(<SkillMapPage {...baseProps({ organizations: [] })} />);
		expect(screen.queryByRole("group", { name: "部署" })).toBeNull();
	});
});
