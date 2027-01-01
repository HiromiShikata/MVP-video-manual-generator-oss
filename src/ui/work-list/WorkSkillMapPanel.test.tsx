import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WorkSkillMapPanel } from "./WorkSkillMapPanel";

const skills = [{ skillId: "skill-1", skillName: "請求書の登録" }];
const organizations = [
	{ organizationId: "org-1", organizationName: "経理部" },
	{ organizationId: "org-2", organizationName: "営業部" },
];

const openPanel = () =>
	fireEvent.click(screen.getByRole("button", { name: "スキルマップに追加" }));

const departmentGroup = () => screen.getByRole("group", { name: "部署" });

describe("WorkSkillMapPanel", () => {
	it("disables the add action while no work is selected", () => {
		render(
			<WorkSkillMapPanel
				defaultOrganizationIds={[]}
				onSubmit={() => undefined}
				organizations={organizations}
				selectedWorkCount={0}
				skills={skills}
			/>,
		);
		expect(
			screen.getByRole("button", { name: "スキルマップに追加" }),
		).toBeDisabled();
	});

	it.each([
		{
			name: "checks the default department that exists",
			defaultOrganizationIds: ["org-1"],
			checkedOrganizationNames: ["経理部"],
		},
		{
			name: "ignores a default department that is not in the organizations",
			defaultOrganizationIds: ["org-2", "org-missing"],
			checkedOrganizationNames: ["営業部"],
		},
		{
			name: "checks no department when no default is given",
			defaultOrganizationIds: [],
			checkedOrganizationNames: [],
		},
	])(
		"$name when the panel opens",
		({ defaultOrganizationIds, checkedOrganizationNames }) => {
			render(
				<WorkSkillMapPanel
					defaultOrganizationIds={defaultOrganizationIds}
					onSubmit={() => undefined}
					organizations={organizations}
					selectedWorkCount={1}
					skills={skills}
				/>,
			);
			openPanel();
			const group = within(departmentGroup());
			expect(group.getAllByRole("checkbox")).toHaveLength(organizations.length);
			for (const organization of organizations) {
				const checkbox = group.getByRole("checkbox", {
					name: organization.organizationName,
				});
				if (checkedOrganizationNames.includes(organization.organizationName))
					expect(checkbox).toBeChecked();
				else expect(checkbox).not.toBeChecked();
			}
		},
	);

	it("disables the add action until a department is checked", () => {
		render(
			<WorkSkillMapPanel
				defaultOrganizationIds={[]}
				onSubmit={() => undefined}
				organizations={organizations}
				selectedWorkCount={1}
				skills={skills}
			/>,
		);
		openPanel();
		fireEvent.change(screen.getByLabelText("スキル"), {
			target: { value: "skill-1" },
		});
		expect(screen.getByRole("button", { name: "追加" })).toBeDisabled();
		fireEvent.click(
			within(departmentGroup()).getByRole("checkbox", { name: "経理部" }),
		);
		expect(screen.getByRole("button", { name: "追加" })).toBeEnabled();
	});

	it("disables the add action again after every department is unchecked", () => {
		render(
			<WorkSkillMapPanel
				defaultOrganizationIds={["org-1"]}
				onSubmit={() => undefined}
				organizations={organizations}
				selectedWorkCount={1}
				skills={skills}
			/>,
		);
		openPanel();
		fireEvent.change(screen.getByLabelText("スキル"), {
			target: { value: "skill-1" },
		});
		expect(screen.getByRole("button", { name: "追加" })).toBeEnabled();
		fireEvent.click(
			within(departmentGroup()).getByRole("checkbox", { name: "経理部" }),
		);
		expect(screen.getByRole("button", { name: "追加" })).toBeDisabled();
	});

	it.each([
		{
			name: "adds the selected works to an existing skill with the checked departments",
			choose: (): void => {
				fireEvent.change(screen.getByLabelText("スキル"), {
					target: { value: "skill-1" },
				});
			},
			checkNames: ["経理部"],
			expectedTarget: {
				kind: "existing",
				skillId: "skill-1",
				skillName: "請求書の登録",
			},
			expectedOrganizationIds: ["org-1"],
		},
		{
			name: "creates a new skill with the trimmed typed name and every checked department",
			choose: (): void => {
				fireEvent.change(screen.getByLabelText("スキル"), {
					target: { value: "new" },
				});
				fireEvent.change(screen.getByLabelText("スキル名"), {
					target: { value: "  経費精算  " },
				});
			},
			checkNames: ["経理部", "営業部"],
			expectedTarget: { kind: "new", skillName: "経費精算" },
			expectedOrganizationIds: ["org-1", "org-2"],
		},
	])(
		"$name",
		({ choose, checkNames, expectedTarget, expectedOrganizationIds }) => {
			const onSubmit = vi.fn();
			render(
				<WorkSkillMapPanel
					defaultOrganizationIds={[]}
					onSubmit={onSubmit}
					organizations={organizations}
					selectedWorkCount={2}
					skills={skills}
				/>,
			);
			openPanel();
			choose();
			for (const checkName of checkNames) {
				fireEvent.click(
					within(departmentGroup()).getByRole("checkbox", { name: checkName }),
				);
			}
			fireEvent.click(screen.getByRole("button", { name: "追加" }));
			expect(onSubmit).toHaveBeenCalledWith(
				expectedTarget,
				expectedOrganizationIds,
			);
		},
	);

	it("shows the error message when the add fails", () => {
		render(
			<WorkSkillMapPanel
				defaultOrganizationIds={[]}
				errorMessage="追加できませんでした"
				onSubmit={() => undefined}
				organizations={organizations}
				selectedWorkCount={1}
				skills={skills}
			/>,
		);
		expect(screen.getByRole("alert")).toHaveTextContent("追加できませんでした");
	});
});
