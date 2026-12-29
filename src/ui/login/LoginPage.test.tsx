import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginPage } from "./LoginPage";

describe("login page", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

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

	it("switches to the TOTP step after an enrolled user submits a password", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(
				Response.json({ step: "totpCode", challengeToken: "challenge-token" }),
			);
		const onLoggedIn = vi.fn();
		render(<LoginPage onLoggedIn={onLoggedIn} />);
		fireEvent.change(screen.getByLabelText("メールアドレス"), {
			target: { value: "alice@example.com" },
		});
		fireEvent.change(screen.getByLabelText("パスワード"), {
			target: { value: "password" },
		});
		fireEvent.click(screen.getByRole("button", { name: "ログイン" }));

		await waitFor(() =>
			expect(
				screen.getByLabelText("認証コードまたはリカバリーコード"),
			).toBeInTheDocument(),
		);
		expect(onLoggedIn).not.toHaveBeenCalled();
		fetchMock.mockRestore();
	});

	it("asks for the owner-issued enrolment code before revealing TOTP setup", async () => {
		const recoveryCodes = ["abc12-def34", "ghi56-jkl78"];
		const onLoggedIn = vi.fn();
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input, init) => {
				if (input === "/api/sessions")
					return Response.json({
						step: "totpEnrollment",
						challengeToken: "challenge-token",
					});
				if (
					input === "/api/sessions/totp/enrollment" &&
					init?.method === "POST"
				)
					return Response.json({
						secret: "JBSWY3DPEHPK3PXP",
						otpauthUri: "otpauth://totp/Example:alice?secret=JBSWY3DPEHPK3PXP",
					});
				if (input === "/api/sessions/totp" && init?.method === "POST")
					return Response.json({ recoveryCodes });
				return Response.json({ user: { displayName: "Alice" } });
			});
		render(<LoginPage onLoggedIn={onLoggedIn} />);
		fireEvent.change(screen.getByLabelText("メールアドレス"), {
			target: { value: "alice@example.com" },
		});
		fireEvent.change(screen.getByLabelText("パスワード"), {
			target: { value: "password" },
		});
		fireEvent.click(screen.getByRole("button", { name: "ログイン" }));

		await waitFor(() => screen.getByLabelText("登録コード"));
		fireEvent.change(screen.getByLabelText("登録コード"), {
			target: { value: "owner-code" },
		});
		fireEvent.click(screen.getByRole("button", { name: "次へ" }));
		await waitFor(() => screen.getByLabelText("6桁のコード"));
		fireEvent.change(screen.getByLabelText("6桁のコード"), {
			target: { value: "123456" },
		});
		fireEvent.click(screen.getByRole("button", { name: "確認" }));
		await waitFor(() =>
			expect(screen.getByText(recoveryCodes[0])).toBeInTheDocument(),
		);
		fireEvent.click(screen.getByRole("button", { name: "保管しました" }));

		await waitFor(() => expect(onLoggedIn).toHaveBeenCalled());
		fetchMock.mockRestore();
	});

	it("fetches the logged-in user when closing the recovery code list", async () => {
		const recoveryCodes = ["abc12-def34", "ghi56-jkl78"];
		const user = { displayName: "Test User" };
		const onLoggedIn = vi.fn();
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input, init) => {
				if (input === "/api/sessions")
					return Response.json({
						step: "totpEnrollment",
						challengeToken: "challenge-token",
					});
				if (
					input === "/api/sessions/totp/enrollment" &&
					init?.method === "POST"
				)
					return Response.json({
						secret: "JBSWY3DPEHPK3PXP",
						otpauthUri: "otpauth://totp/Example:user?secret=JBSWY3DPEHPK3PXP",
					});
				if (input === "/api/sessions/totp" && init?.method === "POST")
					return Response.json({ recoveryCodes });
				if (input === "/api/me") return Response.json({ user });
				return Response.json({ user });
			});
		render(<LoginPage onLoggedIn={onLoggedIn} />);
		fireEvent.change(screen.getByLabelText("メールアドレス"), {
			target: { value: "user@example.test" },
		});
		fireEvent.change(screen.getByLabelText("パスワード"), {
			target: { value: "fictional-password" },
		});
		fireEvent.click(screen.getByRole("button", { name: "ログイン" }));

		await waitFor(() => screen.getByLabelText("登録コード"));
		fireEvent.change(screen.getByLabelText("登録コード"), {
			target: { value: "fictional-owner-code" },
		});
		fireEvent.click(screen.getByRole("button", { name: "次へ" }));
		await waitFor(() => screen.getByLabelText("6桁のコード"));
		fireEvent.change(screen.getByLabelText("6桁のコード"), {
			target: { value: "123456" },
		});
		fireEvent.click(screen.getByRole("button", { name: "確認" }));
		await waitFor(() => screen.getByText(recoveryCodes[0]));
		fireEvent.click(screen.getByRole("button", { name: "保管しました" }));

		await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/me"));
		await waitFor(() => expect(onLoggedIn).toHaveBeenCalledWith(user));
		fetchMock.mockRestore();
	});
});
