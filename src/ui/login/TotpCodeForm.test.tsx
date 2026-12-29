import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TotpCodeForm } from "./TotpCodeForm";

describe("TotpCodeForm", () => {
	it("submits the entered TOTP or recovery code", () => {
		const onSubmit = vi.fn();
		render(<TotpCodeForm onSubmit={onSubmit} errorMessage={null} />);

		fireEvent.change(
			screen.getByLabelText("認証コードまたはリカバリーコード"),
			{
				target: { value: "abc12-def34" },
			},
		);
		fireEvent.click(screen.getByRole("button", { name: "ログイン" }));

		expect(onSubmit).toHaveBeenCalledWith("abc12-def34");
	});

	it("renders the server error", () => {
		render(
			<TotpCodeForm
				onSubmit={vi.fn()}
				errorMessage="認証コードが正しくありません"
			/>,
		);

		expect(screen.getByRole("alert")).toHaveTextContent(
			"認証コードが正しくありません",
		);
	});
});
