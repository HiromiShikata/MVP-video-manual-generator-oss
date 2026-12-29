import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PasswordResetConfirmPage } from "./PasswordResetConfirmPage";
import { PasswordResetRequestPage } from "./PasswordResetRequestPage";

afterEach(() => {
	vi.restoreAllMocks();
	window.history.replaceState({}, "", "/");
});

describe("PasswordResetRequestPage", () => {
	it("shows the same neutral message after a 202 response", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(new Response(null, { status: 202 }));
		render(<PasswordResetRequestPage />);
		fireEvent.change(screen.getByLabelText("メールアドレス"), {
			target: { value: "user@example.test" },
		});
		fireEvent.click(screen.getByRole("button", { name: "メールを送信" }));
		expect(
			await screen.findByText(
				"このメールアドレスが登録されていれば、パスワード再設定のメールを送信しました。",
			),
		).toBeInTheDocument();
		expect(fetchMock).toHaveBeenCalledWith(
			"/api/password-reset-requests",
			expect.objectContaining({ method: "POST" }),
		);
	});

	it("shows an alert when the request fails", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(null, { status: 500 }),
		);
		render(<PasswordResetRequestPage />);
		fireEvent.change(screen.getByLabelText("メールアドレス"), {
			target: { value: "user@example.test" },
		});
		fireEvent.click(screen.getByRole("button", { name: "メールを送信" }));
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"再設定のメールを送信できませんでした",
		);
	});
});

describe("PasswordResetConfirmPage", () => {
	it("confirms the reset with the token from the link", async () => {
		window.history.replaceState({}, "", "/password-reset/confirm?token=abc");
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(new Response(null, { status: 200 }));
		render(<PasswordResetConfirmPage />);
		fireEvent.change(screen.getByLabelText("新しいパスワード"), {
			target: { value: "new-password-1" },
		});
		fireEvent.click(screen.getByRole("button", { name: "パスワードを更新" }));
		expect(
			await screen.findByText(
				"パスワードを変更しました。新しいパスワードでログインしてください。",
			),
		).toBeInTheDocument();
		expect(fetchMock).toHaveBeenCalledWith(
			"/api/password-resets",
			expect.objectContaining({
				body: JSON.stringify({ token: "abc", newPassword: "new-password-1" }),
			}),
		);
	});

	it("shows an alert when the link is invalid or expired", async () => {
		window.history.replaceState({}, "", "/password-reset/confirm?token=old");
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(null, { status: 400 }),
		);
		render(<PasswordResetConfirmPage />);
		fireEvent.change(screen.getByLabelText("新しいパスワード"), {
			target: { value: "new-password-1" },
		});
		fireEvent.click(screen.getByRole("button", { name: "パスワードを更新" }));
		await waitFor(() =>
			expect(screen.getByRole("alert")).toHaveTextContent(
				"リンクが無効か期限切れです",
			),
		);
	});
});
