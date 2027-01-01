import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SkillAssessmentDialog } from "./SkillAssessmentDialog";

const renderDialog = (
	overrides: Partial<Parameters<typeof SkillAssessmentDialog>[0]> = {},
) => {
	const onSubmit = vi.fn();
	const onClose = vi.fn();
	render(
		<SkillAssessmentDialog
			open
			title="習熟度を確認"
			personName="佐藤 結衣"
			organizationName="総務部"
			summary={[]}
			skillName="請求書の登録"
			candidateLevel={3}
			submitLabel="確認する"
			onSubmit={onSubmit}
			onClose={onClose}
			{...overrides}
		/>,
	);
	return { onSubmit, onClose };
};

describe("SkillAssessmentDialog", () => {
	it("starts with the candidate level selected and submits it with the memo", () => {
		const { onSubmit } = renderDialog();

		fireEvent.change(screen.getByRole("textbox"), {
			target: { value: "一人で作業できた" },
		});
		fireEvent.click(screen.getByRole("button", { name: "確認する" }));

		expect(onSubmit).toHaveBeenCalledWith(3, "一人で作業できた");
	});

	it("submits the level the user picks instead of the candidate", () => {
		const { onSubmit } = renderDialog();

		fireEvent.click(screen.getByRole("radio", { name: /指導できる/ }));
		fireEvent.click(screen.getByRole("button", { name: "確認する" }));

		expect(onSubmit).toHaveBeenCalledWith(4, "");
	});

	it("disables submit when no candidate exists and no level is picked", () => {
		renderDialog({ candidateLevel: null });

		expect(screen.getByRole("button", { name: "確認する" })).toBeDisabled();
	});

	it("renders nothing when closed", () => {
		renderDialog({ open: false });

		expect(screen.queryByRole("dialog")).toBeNull();
	});

	it("shows the error message as an alert", () => {
		renderDialog({ errorMessage: "保存できませんでした" });

		expect(screen.getByRole("alert")).toHaveTextContent("保存できませんでした");
	});

	it("does not render a text-xs utility class", () => {
		const { container } = renderDialog();
		expect(container.querySelector(".text-xs")).toBeNull();
	});

	it.each(["習熟度を確認", "申告する"])(
		"offers proficiency words without displaying level digits in the %s dialog",
		(title) => {
			renderDialog({ title, submitLabel: title });
			const dialog = screen.getByRole("dialog");
			for (const word of [
				"教育済み",
				"教えればできる",
				"一人でできる",
				"指導できる",
			]) {
				expect(
					screen.getByRole("radio", { name: new RegExp(word) }),
				).toBeTruthy();
			}
			expect(dialog.textContent).not.toMatch(/(^|[^0-9])[1-4]([^0-9]|$)/);
		},
	);
});
