import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PasswordResetConfirmForm } from "./PasswordResetConfirmForm";

describe("PasswordResetConfirmForm", () => {
	it("submits the entered password and disables while submitting", () => {
		const submit = vi.fn();
		const { rerender } = render(
			<PasswordResetConfirmForm onSubmit={submit} isSubmitting={false} />,
		);
		const input = screen.getByLabelText("新しいパスワード");
		fireEvent.change(input, { target: { value: "new-password" } });
		const form = input.closest("form");
		expect(form).not.toBeNull();
		if (!(form instanceof HTMLFormElement)) throw new Error("form not found");
		fireEvent.submit(form);
		expect(submit).toHaveBeenCalledWith("new-password");
		rerender(<PasswordResetConfirmForm onSubmit={submit} isSubmitting />);
		expect(screen.getByRole("button")).toBeDisabled();
	});
});
