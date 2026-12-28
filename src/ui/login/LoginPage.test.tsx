import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LoginPage } from "./LoginPage";

describe("login page", () => {
	it("renders the login form and submits JSON", async () => {
		const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(JSON.stringify({ user: { displayName: "Alice" } }), {
				status: 201,
			}),
		);
		const onLoggedIn = vi.fn();
		render(<LoginPage onLoggedIn={onLoggedIn} />);
		expect(
			screen.getByRole("heading", { name: "AIマニュアル自動作成" }),
		).toBeInTheDocument();
		expect(screen.getByLabelText("メールアドレス")).toBeInTheDocument();
		expect(screen.getByLabelText("パスワード")).toBeInTheDocument();
		fireEvent.change(screen.getByLabelText("メールアドレス"), {
			target: { value: "alice@example.com" },
		});
		fireEvent.change(screen.getByLabelText("パスワード"), {
			target: { value: "password" },
		});
		fireEvent.click(screen.getByRole("button", { name: "ログイン" }));
		await waitFor(() =>
			expect(fetchMock).toHaveBeenCalledWith(
				"/api/sessions",
				expect.objectContaining({
					method: "POST",
					body: JSON.stringify({
						loginEmail: "alice@example.com",
						password: "password",
					}),
				}),
			),
		);
		await waitFor(() => expect(onLoggedIn).toHaveBeenCalled());
		fetchMock.mockRestore();
	});

	it("shows the invalid credentials message without logging in", async () => {
		const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(JSON.stringify({ error: "invalidCredentials" }), {
				status: 401,
			}),
		);
		const onLoggedIn = vi.fn();
		render(<LoginPage onLoggedIn={onLoggedIn} />);
		fireEvent.change(screen.getByLabelText("メールアドレス"), {
			target: { value: "alice@example.com" },
		});
		fireEvent.change(screen.getByLabelText("パスワード"), {
			target: { value: "wrong" },
		});
		fireEvent.click(screen.getByRole("button", { name: "ログイン" }));
		await waitFor(() =>
			expect(
				screen.getByText("メールアドレスかパスワードが正しくありません"),
			).toBeInTheDocument(),
		);
		expect(onLoggedIn).not.toHaveBeenCalled();
		fetchMock.mockRestore();
	});
});
