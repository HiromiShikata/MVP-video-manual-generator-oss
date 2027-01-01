import { composeStories } from "@storybook/react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SkillOrganizationsDialog } from "./SkillOrganizationsDialog";
import * as stories from "./SkillOrganizationsDialog.stories";

const { Default } = composeStories(stories);

const organizations = [
	{ organizationId: "org-general", organizationName: "総務部" },
	{ organizationId: "org-accounting", organizationName: "経理部" },
	{ organizationId: "org-facility", organizationName: "施設部" },
];

describe("SkillOrganizationsDialog", () => {
	it("renders department choices and reports toggles, close, and save", () => {
		const onToggle = vi.fn();
		const onClose = vi.fn();
		const onSave = vi.fn();
		render(
			<SkillOrganizationsDialog
				organizations={organizations}
				selectedOrganizationIds={["org-accounting"]}
				saveDisabled={false}
				onToggle={onToggle}
				onClose={onClose}
				onSave={onSave}
			/>,
		);
		const dialog = screen.getByRole("dialog");
		expect(
			within(dialog).getByRole("heading", { name: "部署を変更" }),
		).toBeVisible();
		expect(
			within(dialog).getByRole("checkbox", { name: "総務部" }),
		).not.toBeChecked();
		expect(
			within(dialog).getByRole("checkbox", { name: "経理部" }),
		).toBeChecked();
		expect(
			within(dialog).getByRole("checkbox", { name: "施設部" }),
		).not.toBeChecked();
		fireEvent.click(within(dialog).getByRole("checkbox", { name: "総務部" }));
		fireEvent.click(within(dialog).getByRole("button", { name: "キャンセル" }));
		fireEvent.click(within(dialog).getByRole("button", { name: "保存する" }));
		expect(onToggle).toHaveBeenCalledWith("org-general", true);
		expect(onClose).toHaveBeenCalledOnce();
		expect(onSave).toHaveBeenCalledOnce();
	});

	it("disables saving when requested and keeps dialog text readable at mobile width", () => {
		render(
			<SkillOrganizationsDialog
				organizations={organizations}
				selectedOrganizationIds={[]}
				saveDisabled
				onToggle={() => {}}
				onClose={() => {}}
				onSave={() => {}}
			/>,
		);
		const dialog = screen.getByRole("dialog");
		expect(
			within(dialog).getByRole("button", { name: "保存する" }),
		).toBeDisabled();
		expect(dialog).toHaveClass("w-full");
		expect(dialog.querySelector(".text-xs, .text-sm")).toBeNull();
		expect(
			within(dialog).getByRole("heading", { name: "部署を変更" }),
		).toHaveClass("text-lg");
	});

	it("uses the action accent for organization checkboxes", () => {
		render(
			<SkillOrganizationsDialog
				organizations={organizations}
				selectedOrganizationIds={[]}
				saveDisabled={false}
				onToggle={() => {}}
				onClose={() => {}}
				onSave={() => {}}
			/>,
		);

		for (const checkbox of screen.getAllByRole("checkbox"))
			expect(checkbox).toHaveClass("accent-action");
	});

	it("applies the brand marker when the story is composed", () => {
		delete document.documentElement.dataset.brand;
		render(<Default />);
		expect(document.documentElement.dataset.brand).toBe("on");
	});
});
