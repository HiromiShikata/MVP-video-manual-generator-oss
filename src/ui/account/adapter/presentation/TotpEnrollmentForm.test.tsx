import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TotpEnrollmentForm } from "./TotpEnrollmentForm";

describe("TotpEnrollmentForm", () => {
	it("shows the QR code and manual key and confirms the code", () => {
		const onSubmit = vi.fn();
		render(
			<TotpEnrollmentForm
				secret="JBSWY3DPEHPK3PXP"
				otpauthUri="otpauth://totp/Example:alice?secret=JBSWY3DPEHPK3PXP"
				onSubmit={onSubmit}
				errorMessage={null}
			/>,
		);

		expect(
			screen.getByRole("img", { name: "認証アプリ用QRコード" }),
		).toBeInTheDocument();
		expect(screen.getByText("JBSWY3DPEHPK3PXP")).toBeInTheDocument();
		fireEvent.change(screen.getByLabelText("6桁のコード"), {
			target: { value: "123456" },
		});
		fireEvent.click(screen.getByRole("button", { name: "確認" }));

		expect(onSubmit).toHaveBeenCalledWith("123456");
	});

	it("renders the server error", () => {
		render(
			<TotpEnrollmentForm
				secret="JBSWY3DPEHPK3PXP"
				otpauthUri="otpauth://totp/Example:alice?secret=JBSWY3DPEHPK3PXP"
				onSubmit={vi.fn()}
				errorMessage="認証コードが正しくありません"
			/>,
		);

		expect(screen.getByRole("alert")).toHaveTextContent(
			"認証コードが正しくありません",
		);
	});
});
