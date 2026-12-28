import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type {
	CreateUserInput,
	OrganizationOption,
	PositionOption,
	RoleOption,
} from "./UsersPage";
import { UsersPage } from "./UsersPage";

describe("users page", () => {
	it("renders the user management title, action, table values, usage, and status", () => {
		render(
			<UsersPage
				users={[
					{
						displayName: "Alice",
						loginEmail: "alice@example.com",
						organizationNames: ["Sales"],
						positionNames: ["Manager"],
						roleName: "Owner",
						todayUsageCount: 7,
						accountStatus: "active",
					},
				]}
			/>,
		);
		expect(
			screen.getByRole("heading", { name: "ユーザー" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "ユーザーを追加" }),
		).toBeInTheDocument();
		for (const header of [
			"名前",
			"メールアドレス",
			"組織",
			"役職",
			"ロール",
			"今日の利用",
			"状態",
		])
			expect(
				screen.getByRole("columnheader", { name: header }),
			).toBeInTheDocument();
		expect(screen.getByText("Alice")).toBeInTheDocument();
		expect(screen.getByText("alice@example.com")).toBeInTheDocument();
		expect(screen.getByText("7 / 10")).toBeInTheDocument();
		expect(screen.getByText("有効")).toBeInTheDocument();
	});

	it("renders stopped accounts as 停止", () => {
		render(
			<UsersPage
				users={[
					{
						displayName: "Bob",
						loginEmail: "bob@example.com",
						organizationNames: [],
						positionNames: [],
						roleName: "Member",
						todayUsageCount: 0,
						accountStatus: "stopped",
					},
				]}
			/>,
		);
		expect(screen.getByText("停止")).toBeInTheDocument();
	});

	it("opens the user creation form and submits selected options", () => {
		const onCreateUser = vi.fn<(input: CreateUserInput) => void>();
		const organizations: OrganizationOption[] = [
			{ organizationId: "organization-1", organizationName: "営業" },
		];
		const positions: PositionOption[] = [
			{ positionId: "position-1", positionName: "部長" },
		];
		const roles: RoleOption[] = [{ roleId: "role-1", roleName: "管理者" }];
		render(
			<UsersPage
				users={[]}
				organizations={organizations}
				positions={positions}
				roles={roles}
				onCreateUser={onCreateUser}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "ユーザーを追加" }));
		for (const label of [
			"名前",
			"メールアドレス",
			"パスワード",
			"組織",
			"役職",
			"ロール",
		])
			expect(screen.getByLabelText(label)).toBeInTheDocument();
		fireEvent.change(screen.getByLabelText("名前"), {
			target: { value: "Bob" },
		});
		fireEvent.change(screen.getByLabelText("メールアドレス"), {
			target: { value: "bob@example.com" },
		});
		fireEvent.change(screen.getByLabelText("パスワード"), {
			target: { value: "12345678" },
		});
		fireEvent.change(screen.getByLabelText("組織"), {
			target: { value: "organization-1" },
		});
		fireEvent.change(screen.getByLabelText("役職"), {
			target: { value: "position-1" },
		});
		fireEvent.change(screen.getByLabelText("ロール"), {
			target: { value: "role-1" },
		});
		const form = screen.getByLabelText("名前").closest("form");
		expect(form).not.toBeNull();
		fireEvent.submit(form as HTMLFormElement);
		expect(onCreateUser).toHaveBeenCalledOnce();
		expect(onCreateUser).toHaveBeenCalledWith({
			displayName: "Bob",
			loginEmail: "bob@example.com",
			password: "12345678",
			organizationId: "organization-1",
			positionId: "position-1",
			roleId: "role-1",
		});
	});

	it("shows tenant options and submits the selected tenant", () => {
		const onCreateUser = vi.fn();
		render(
			<UsersPage
				users={[]}
				tenants={[
					{ tenantId: "tenant-1", tenantName: "Tenant One" },
					{ tenantId: "tenant-2", tenantName: "Tenant Two" },
				]}
				onCreateUser={onCreateUser}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "ユーザーを追加" }));
		const tenantSelect = screen.getByLabelText("テナント");
		expect(tenantSelect).toHaveDisplayValue("選択");
		expect(
			screen.getByRole("option", { name: "Tenant One" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("option", { name: "Tenant Two" }),
		).toBeInTheDocument();
		fireEvent.change(screen.getByLabelText("名前"), {
			target: { value: "Bob" },
		});
		fireEvent.change(tenantSelect, { target: { value: "tenant-2" } });
		fireEvent.submit(
			screen.getByLabelText("名前").closest("form") as HTMLFormElement,
		);
		expect(onCreateUser).toHaveBeenCalledWith(
			expect.objectContaining({ tenantId: "tenant-2" }),
		);
	});

	it("does not show a tenant select or submit a tenant when tenants are omitted", () => {
		const onCreateUser = vi.fn();
		render(<UsersPage users={[]} onCreateUser={onCreateUser} />);
		fireEvent.click(screen.getByRole("button", { name: "ユーザーを追加" }));
		expect(screen.queryByLabelText("テナント")).not.toBeInTheDocument();
		fireEvent.change(screen.getByLabelText("名前"), {
			target: { value: "Bob" },
		});
		fireEvent.submit(
			screen.getByLabelText("名前").closest("form") as HTMLFormElement,
		);
		expect(onCreateUser).toHaveBeenCalledWith(
			expect.not.objectContaining({ tenantId: expect.anything() }),
		);
	});

	it("requires a name when submitting the user creation form", () => {
		const onCreateUser = vi.fn<(input: CreateUserInput) => void>();
		render(
			<UsersPage
				users={[]}
				organizations={[]}
				positions={[]}
				roles={[]}
				onCreateUser={onCreateUser}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "ユーザーを追加" }));
		const form = screen.getByLabelText("名前").closest("form");
		expect(form).not.toBeNull();
		fireEvent.submit(form as HTMLFormElement);
		expect(onCreateUser).not.toHaveBeenCalled();
		expect(screen.getByText("名前は必須です")).toBeInTheDocument();
	});
});
