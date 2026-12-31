import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SettingsPage } from "./SettingsPage";

const renderSettingsPage = (tenantName: string | null = "Tenant") => {
	const handlers = {
		onSaveDisplayName: vi.fn(),
		onSavePassword: vi.fn(),
		onSaveTenantName: vi.fn(),
		onSignOut: vi.fn(),
	};
	render(
		<SettingsPage
			displayName="Alice"
			tenantName={tenantName}
			displayNameErrorCode={null}
			passwordErrorCode={null}
			tenantNameErrorCode={null}
			{...handlers}
		/>,
	);
	return handlers;
};

describe("SettingsPage", () => {
	it("signs the user out from the settings page", () => {
		const handlers = renderSettingsPage();
		fireEvent.click(screen.getByRole("button", { name: "ログアウト" }));
		expect(handlers.onSignOut).toHaveBeenCalledOnce();
	});

	it("shows the sign-out failure sentence in an alert", () => {
		render(
			<SettingsPage
				displayName="Alice"
				tenantName="Tenant"
				displayNameErrorCode={null}
				passwordErrorCode={null}
				tenantNameErrorCode={null}
				onSaveDisplayName={vi.fn()}
				onSavePassword={vi.fn()}
				onSaveTenantName={vi.fn()}
				onSignOut={vi.fn()}
				signOutErrorMessage="操作できませんでした。もう一度操作してください。"
			/>,
		);
		expect(screen.getByRole("alert")).toHaveTextContent(
			"操作できませんでした。もう一度操作してください。",
		);
	});

	it("submits display name, password, and tenant name values", () => {
		const handlers = renderSettingsPage();
		fireEvent.change(screen.getByLabelText("表示名"), {
			target: { value: "New Alice" },
		});
		fireEvent.click(screen.getAllByRole("button", { name: "保存" })[0]);
		fireEvent.change(screen.getByLabelText("現在のパスワード"), {
			target: { value: "old-password" },
		});
		fireEvent.change(screen.getByLabelText("新しいパスワード"), {
			target: { value: "new-password" },
		});
		fireEvent.click(screen.getByRole("button", { name: "変更" }));
		fireEvent.change(screen.getByLabelText("会社名"), {
			target: { value: "New Tenant" },
		});
		fireEvent.click(screen.getAllByRole("button", { name: "保存" })[1]);
		expect(handlers.onSaveDisplayName).toHaveBeenCalledWith("New Alice");
		expect(handlers.onSavePassword).toHaveBeenCalledWith({
			currentPassword: "old-password",
			newPassword: "new-password",
		});
		expect(handlers.onSaveTenantName).toHaveBeenCalledWith("New Tenant");
	});

	it("omits the tenant section for a non-owner", () => {
		renderSettingsPage(null);
		expect(screen.queryByText("会社名")).not.toBeInTheDocument();
	});

	it("shows loaded values when the props change after mount", () => {
		const { rerender } = render(
			<SettingsPage
				onSignOut={vi.fn()}
				displayName=""
				tenantName={null}
				displayNameErrorCode={null}
				passwordErrorCode={null}
				tenantNameErrorCode={null}
				onSaveDisplayName={vi.fn()}
				onSavePassword={vi.fn()}
				onSaveTenantName={vi.fn()}
			/>,
		);

		rerender(
			<SettingsPage
				onSignOut={vi.fn()}
				displayName="Alice"
				tenantName="Tenant"
				displayNameErrorCode={null}
				passwordErrorCode={null}
				tenantNameErrorCode={null}
				onSaveDisplayName={vi.fn()}
				onSavePassword={vi.fn()}
				onSaveTenantName={vi.fn()}
			/>,
		);

		expect(screen.getByLabelText("表示名")).toHaveValue("Alice");
		expect(screen.getByLabelText("会社名")).toHaveValue("Tenant");
	});

	it("shows every non-null error code", () => {
		const errorCases = [
			["invalidDisplayName", "1〜50字で入力"],
			["invalidNewPassword", "8字以上で入力"],
			["currentPasswordMismatch", "現在のパスワードが違います"],
			["invalidTenantName", "1〜100字で入力"],
			["forbidden", "権限がありません"],
			["unknown", "保存できませんでした"],
		] as const;
		const { rerender } = render(
			<SettingsPage
				onSignOut={vi.fn()}
				displayName="Alice"
				tenantName="Tenant"
				displayNameErrorCode={null}
				passwordErrorCode={null}
				tenantNameErrorCode={null}
				onSaveDisplayName={vi.fn()}
				onSavePassword={vi.fn()}
				onSaveTenantName={vi.fn()}
			/>,
		);

		for (const [code, expectedText] of errorCases) {
			rerender(
				<SettingsPage
					onSignOut={vi.fn()}
					displayName="Alice"
					tenantName="Tenant"
					displayNameErrorCode={code}
					passwordErrorCode={code}
					tenantNameErrorCode={code}
					onSaveDisplayName={vi.fn()}
					onSavePassword={vi.fn()}
					onSaveTenantName={vi.fn()}
				/>,
			);
			expect(screen.getAllByText(expectedText)).toHaveLength(3);
			expect(document.body).not.toHaveTextContent(code);
		}
	});
});
