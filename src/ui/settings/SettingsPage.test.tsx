import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsPage } from "./SettingsPage";

afterEach(() => {
	vi.restoreAllMocks();
});

describe("SettingsPage", () => {
	it("lists unenrolled users and shows each issued code only once", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input, init) => {
				if (input === "/api/tenant/security/enrollment-codes")
					return Response.json(
						{ enrollmentCode: "abcde-fghij" },
						{ status: 201 },
					);
				return Response.json({
					totpRequired: true,
					unenrolledUsers: [
						{
							userId: "member-1",
							displayName: "未登録 利用者",
							loginEmail: "member@example.com",
						},
					],
				});
			});

		render(<SettingsPage />);
		await waitFor(() =>
			expect(screen.getByText("未登録 利用者")).toBeInTheDocument(),
		);
		const issue = screen.getByRole("button", { name: "登録コードを発行" });
		fireEvent.click(issue);
		await waitFor(() =>
			expect(screen.getByText("abcde-fghij")).toBeInTheDocument(),
		);
		expect(fetchMock).toHaveBeenCalledWith(
			"/api/tenant/security/enrollment-codes",
			expect.objectContaining({
				method: "POST",
				body: JSON.stringify({ userId: "member-1" }),
			}),
		);
		fireEvent.click(issue);
		await waitFor(() =>
			expect(screen.getAllByText("abcde-fghij")).toHaveLength(1),
		);
	});

	it("shows the owner enrollment message when enabling tenant TOTP is rejected", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
			if (input === "/api/tenant/security" && init?.method === "PUT")
				return Response.json(
					{ error: "ownerTotpNotEnrolled" },
					{ status: 409 },
				);
			return Response.json({ totpRequired: false });
		});

		render(<SettingsPage />);
		await waitFor(() =>
			expect(
				screen.getByLabelText("全ユーザーに二要素認証を必須にする"),
			).toBeEnabled(),
		);
		fireEvent.click(
			screen.getByLabelText("全ユーザーに二要素認証を必須にする"),
		);

		await waitFor(() =>
			expect(screen.getByRole("alert")).toHaveTextContent(
				"先にアカウント画面で二要素認証を設定してください",
			),
		);
	});
});
