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

	it("shows the organization and position names as 組織名 役職名 without type labels", () => {
		render(
			<AppShell
				currentUser={currentUser}
				activeRoute="requests"
				recordingControlSlot={null}
			>
				内容
			</AppShell>,
		);
		const identity = screen.getByText("Sales").closest("span.block");
		expect(identity).toHaveTextContent("Sales Manager");
		expect(identity?.textContent).not.toContain("組織");
		expect(identity?.textContent).not.toContain("役職");
	});

	it("gives every sidebar item its icon", () => {
		const administrator = {
			...currentUser,
			roleKind: "tenantAdministrator" as const,
		};
		render(
			<AppShell
				currentUser={administrator}
				activeRoute="requests"
				recordingControlSlot={null}
			>
				内容
			</AppShell>,
		);
		for (const name of [
			"依頼",
			"録画",
			"業務",
			"マニュアル",
			"ユーザー",
			"組織",
			"役職",
			"ロール",
		]) {
			expect(
				screen.getByRole("link", { name }).querySelector("svg"),
			).not.toBeNull();
		}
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

	it("shows the unhandled request count beside 依頼 and hides it at zero", () => {
		const { rerender } = render(
			<AppShell
				currentUser={currentUser}
				activeRoute="requests"
				recordingControlSlot={null}
				unhandledRequestCount={3}
			>
				内容
			</AppShell>,
		);
		expect(screen.getByRole("link", { name: /依頼/ })).toHaveTextContent("3");
		rerender(
			<AppShell
				currentUser={currentUser}
				activeRoute="requests"
				recordingControlSlot={null}
				unhandledRequestCount={0}
			>
				内容
			</AppShell>,
		);
		expect(screen.queryByTestId("unhandled-request-count")).toBeNull();
	});
});
