import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountPage } from "./AccountPage";

afterEach(() => {
	vi.restoreAllMocks();
});

describe("AccountPage", () => {
	it.each([
		{
			status: 400,
			error: "invalidTotpCode",
			expected: "認証コードが正しくありません",
		},
		{
			status: 409,
			error: "totpRequiredByTenant",
			expected: "テナントの設定で二要素認証が必須のため無効にできません",
		},
		{
			status: 429,
			error: "tooManyTotpAttempts",
			expected: "試行回数が多すぎます。時間をおいて再度お試しください",
		},
	])(
		"shows the disable error for $status",
		async ({ status, error, expected }) => {
			const fetchMock = vi
				.spyOn(globalThis, "fetch")
				.mockImplementation(async (input, init) => {
					if (input === "/api/me/totp" && init?.method === "DELETE")
						return Response.json({ error }, { status });
					return Response.json({ enrolled: true, required: false });
				});

			render(<AccountPage />);
			await waitFor(() => expect(screen.getByText("有効")).toBeInTheDocument());
			fireEvent.change(
				screen.getByLabelText("認証コードまたはリカバリーコード"),
				{ target: { value: "123456" } },
			);
			fireEvent.click(screen.getByRole("button", { name: "無効にする" }));

			await waitFor(() =>
				expect(screen.getByRole("alert")).toHaveTextContent(expected),
			);
			expect(fetchMock).toHaveBeenCalledWith(
				"/api/me/totp",
				expect.objectContaining({ method: "DELETE" }),
			);
		},
	);
});
