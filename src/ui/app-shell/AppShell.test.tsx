import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CurrentUser } from "../currentUser";
import { AppShell } from "./AppShell";

const currentUser: CurrentUser = {
	displayName: "Alice",
	tenantName: "Acme",
	organizationNames: ["Sales"],
	positionNames: ["Manager"],
	roleKind: "tenantDefined",
	permissionCodes: [],
};

describe("application shell", () => {
	it("renders branding, user context, primary navigation, and the active route", () => {
		render(
			<AppShell
				currentUser={currentUser}
				activeRoute="recordings"
				recordingControlSlot={<button type="button">録画開始</button>}
			>
				内容
			</AppShell>,
		);
		expect(screen.getByText("AIマニュアル自動作成")).toBeInTheDocument();
		expect(screen.getByText("録画開始")).toBeInTheDocument();
		expect(screen.getByText("Acme")).toBeInTheDocument();
		expect(screen.getByText("Alice")).toBeInTheDocument();
		expect(screen.getByText("Sales")).toBeInTheDocument();
		expect(screen.getByText("Manager")).toBeInTheDocument();
		const recordingsLink = screen.getByRole("link", { name: "録画" });
		expect(recordingsLink).toHaveAttribute("aria-current", "page");
		expect(recordingsLink).toHaveAttribute("href", "/recordings");
		expect(
			screen.getByRole("navigation", { name: "メインメニュー" }),
		).toHaveTextContent("依頼録画業務マニュアル");
		expect(
			screen.queryByRole("heading", { name: "管理" }),
		).not.toBeInTheDocument();
	});

	it("shows the administration group for an administrator or registerUser permission", () => {
		const administrator = {
			...currentUser,
			roleKind: "tenantAdministrator" as const,
		};
		render(
			<AppShell
				currentUser={administrator}
				activeRoute="users"
				recordingControlSlot={null}
			>
				内容
			</AppShell>,
		);
		expect(screen.getByRole("heading", { name: "管理" })).toBeInTheDocument();
		expect(
			screen.getByRole("navigation", { name: "管理メニュー" }),
		).toHaveTextContent("ユーザー組織役職ロール");
		const usersLink = screen.getByRole("link", { name: "ユーザー" });
		expect(usersLink).toHaveAttribute("aria-current", "page");
		expect(usersLink).toHaveAttribute("href", "/users");
	});
	it("hides the audit-log link when the user lacks viewAuditLog", () => {
		render(
			<AppShell
				currentUser={{
					...currentUser,
					roleKind: "tenantAdministrator",
					permissionCodes: [],
				}}
				activeRoute="users"
				recordingControlSlot={null}
				auditLogEnabled={true}
			>
				内容
			</AppShell>,
		);
		expect(
			screen.queryByRole("link", { name: "監査ログ" }),
		).not.toBeInTheDocument();
	});
});
