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
	hiddenPersonCount: 0,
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

	it("marks the selected organization with aria-pressed and reports the chosen one", () => {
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
		expect(
			within(group).getByRole("button", { name: "総務部" }),
		).toHaveAttribute("aria-pressed", "true");
		fireEvent.click(within(group).getByRole("button", { name: "全体" }));
		expect(onSelectOrganization).toHaveBeenCalledWith(null);
	});

	it("shows the confirmed level, the candidate, and 記録なし for each cell", () => {
		render(<SkillMapPage {...baseProps()} />);

		const table = screen.getByRole("table");
		const satoRow = within(table)
			.getByRole("rowheader", { name: /佐藤 結衣/ })
			.closest("tr");
		const nakamuraRow = within(table)
			.getByRole("rowheader", { name: /中村 葵/ })
			.closest("tr");
		expect(satoRow).not.toBeNull();
		expect(nakamuraRow).not.toBeNull();
		expect(
			within(satoRow as HTMLElement).getByLabelText("確認済み 4 指導できる"),
		).toBeInTheDocument();
		expect(
			within(nakamuraRow as HTMLElement).getByLabelText(
				"候補 2 支援を受けて実施",
			),
		).toBeInTheDocument();
		expect(within(table).getAllByText("記録なし").length).toBeGreaterThan(0);
	});

	it("opens a skill from its header button", () => {
		const onSelectSkill = vi.fn();
		render(<SkillMapPage {...baseProps({ onSelectSkill })} />);

		fireEvent.click(
			within(screen.getByRole("table")).getByRole("button", {
				name: "勤怠の締め",
			}),
		);
		expect(onSelectSkill).toHaveBeenCalledWith("skill-attendance");
	});

	it("keeps the heading and shows the empty state when there is no skill", () => {
		render(<SkillMapPage {...baseProps({ skills: [], people: [] })} />);

		expect(
			screen.getByRole("heading", { level: 1, name: "スキルマップ" }),
		).toBeInTheDocument();
		expect(screen.getByText("スキルがありません")).toBeInTheDocument();
	});

	it("shows the count of people the viewer cannot see", () => {
		render(<SkillMapPage {...baseProps({ hiddenPersonCount: 3 })} />);

		expect(screen.getByText("見られない社員 3 名")).toBeInTheDocument();
	});
});
