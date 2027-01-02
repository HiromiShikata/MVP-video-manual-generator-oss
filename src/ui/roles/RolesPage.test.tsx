import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PermissionCode, RoleRow } from "./RolesPage";
import { RolesPage } from "./RolesPage";

describe("roles page", () => {
	it("renders role permissions and submits only checked codes", () => {
		const onCreateRole = vi.fn();
		const roles: RoleRow[] = [
			{
				roleId: "role-1",
				roleName: "編集者",
				roleKind: "tenantDefined",
				permissionCodes: [
					"shareKnowledge",
					"registerUser",
					"viewAcrossOrganizations",
				],
			},
		];
		render(<RolesPage roles={roles} onCreateRole={onCreateRole} />);
		expect(screen.getByRole("heading", { name: "ロール" })).toBeInTheDocument();
		expect(
			screen.getByRole("columnheader", { name: "ロール名" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("columnheader", { name: "権限" }),
		).toBeInTheDocument();
		expect(screen.getByText("編集者")).toBeInTheDocument();
		for (const label of [
			"知識を共有する",
			"ユーザーを登録する",
			"組織を横断して見る",
		])
			expect(screen.getByText(label)).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "ロールを追加" }));
		const permissionLabels: [string, PermissionCode][] = [
			["知識を共有する", "shareKnowledge"],
			["ユーザーを登録する", "registerUser"],
			["組織を横断して見る", "viewAcrossOrganizations"],
		];
		for (const [label] of permissionLabels)
			expect(screen.getByLabelText(label)).not.toBeChecked();
		fireEvent.change(screen.getByLabelText("ロール名"), {
			target: { value: "閲覧者" },
		});
		fireEvent.click(screen.getByLabelText("知識を共有する"));
		fireEvent.click(screen.getByLabelText("ユーザーを登録する"));
		const form = screen.getByLabelText("ロール名").closest("form");
		expect(form).not.toBeNull();
		fireEvent.submit(form as HTMLFormElement);
		expect(onCreateRole).toHaveBeenCalledWith({
			roleName: "閲覧者",
			permissionCodes: ["shareKnowledge", "registerUser"],
		});
	});
});

describe("roles page long names", () => {
	it("keeps a long role name on one line and keeps the full name in its title", () => {
		const longName =
			"顧客対応と売上管理と在庫確認を含む長い名前のロール".repeat(3);
		render(
			<RolesPage
				roles={[
					{
						roleId: "role-long",
						roleName: longName,
						roleKind: "tenantDefined",
						permissionCodes: [],
					},
				]}
			/>,
		);
		const name = screen.getByTitle(longName);
		expect(name).toHaveClass("truncate");
		expect(name).toHaveClass("whitespace-nowrap");
	});

	it("shows the roles table in the same framed frame as the positions table", () => {
		render(
			<RolesPage
				roles={[
					{
						roleId: "role-1",
						roleName: "管理",
						roleKind: "tenantDefined",
						permissionCodes: [],
					},
				]}
			/>,
		);
		expect(screen.getByRole("table").parentElement).toHaveClass("rounded-lg");
	});
});
