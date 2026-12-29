import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RecoveryCodeList } from "./RecoveryCodeList";

describe("RecoveryCodeList", () => {
	it("lists every recovery code and closes after the user stores them", () => {
		const onClose = vi.fn();
		const recoveryCodes = ["abc12-def34", "ghi56-jkl78"];
		render(
			<RecoveryCodeList recoveryCodes={recoveryCodes} onClose={onClose} />,
		);

		for (const code of recoveryCodes)
			expect(screen.getByText(code)).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "保管しました" }));

		expect(onClose).toHaveBeenCalledOnce();
	});
});
