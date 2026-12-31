import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SkillSharingRequestDialog } from "./SkillSharingRequestDialog";

const people = [
	{ userId: "user-sato", userName: "佐藤 結衣", organizationName: "総務部" },
	{ userId: "user-ito", userName: "伊藤 さくら", organizationName: "経理部" },
];

describe("SkillSharingRequestDialog", () => {
	it("disables the request button until a person is chosen", () => {
		render(
			<SkillSharingRequestDialog
				skillName="請求書の登録"
				people={people}
				onSubmit={() => {}}
				onClose={() => {}}
			/>,
		);
		const submit = screen.getByRole("button", { name: "依頼する" });
		expect((submit as HTMLButtonElement).disabled).toBe(true);
		fireEvent.click(screen.getByRole("button", { name: /伊藤 さくら/ }));
		expect((submit as HTMLButtonElement).disabled).toBe(false);
	});

	it("submits the chosen person's id", () => {
		const onSubmit = vi.fn();
		render(
			<SkillSharingRequestDialog
				skillName="請求書の登録"
				people={people}
				onSubmit={onSubmit}
				onClose={() => {}}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: /佐藤 結衣/ }));
		fireEvent.click(screen.getByRole("button", { name: "依頼する" }));
		expect(onSubmit).toHaveBeenCalledWith("user-sato");
	});

	it("shows the error message from the caller", () => {
		render(
			<SkillSharingRequestDialog
				skillName="請求書の登録"
				people={people}
				errorMessage="未回答の依頼があります"
				onSubmit={() => {}}
				onClose={() => {}}
			/>,
		);
		expect(screen.getByRole("alert").textContent).toBe(
			"未回答の依頼があります",
		);
	});
});
