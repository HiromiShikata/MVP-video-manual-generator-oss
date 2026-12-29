import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PasswordResetRequestForm } from "./PasswordResetRequestForm";

describe("PasswordResetRequestForm", () => {
	it("renders label, submits entered email, and disables while submitting", async () => {
		const submit = vi.fn();
		const { rerender } = render(
			<PasswordResetRequestForm onSubmit={submit} isSubmitting={false} />,
		);
		const input = screen.getByLabelText("メールアドレス");
		fireEvent.change(input, { target: { value: "user@example.com" } });
		const form = input.closest("form");
		expect(form).not.toBeNull();
		if (!(form instanceof HTMLFormElement)) throw new Error("form not found");
		fireEvent.submit(form);
		expect(submit).toHaveBeenCalledWith("user@example.com");
		rerender(<PasswordResetRequestForm onSubmit={submit} isSubmitting />);
		expect(screen.getByRole("button")).toBeDisabled();
	});
});
