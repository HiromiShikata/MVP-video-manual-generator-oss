import {
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type {
	CreateUserInput,
	OrganizationOption,
	PositionOption,
	RoleOption,
	UpdateUserInput,
} from "./UsersPage";
import { UsersPage } from "./UsersPage";
import { UsersPageContainer } from "./UsersPageContainer";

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

	const organizations = [
		{ organizationId: "organization-1", organizationName: "営業" },
		{ organizationId: "organization-2", organizationName: "開発" },
	];
	const positions = [
		{ positionId: "position-1", positionName: "部長" },
		{ positionId: "position-2", positionName: "課長" },
	];
	const roles = [
		{ roleId: "role-1", roleName: "管理者" },
		{ roleId: "role-2", roleName: "閲覧者" },
	];
	const editButtonFor = (displayName: string) =>
		within(
			screen.getByText(displayName).closest("tr") as HTMLElement,
		).getByRole("button", { name: "編集" });
	const editableUsers = [
		{
			userId: "user-1",
			displayName: "Alice",
			loginEmail: "alice@example.com",
			organizationNames: ["営業"],
			positionNames: ["部長"],
			roleName: "管理者",
			todayUsageCount: 0,
			accountStatus: "active" as const,
			roleIds: ["role-1"],
			userOrganizationPositions: [
				{ organizationId: "organization-1", positionId: "position-1" },
			],
			userOrganizations: [{ organizationId: "organization-2" }],
		},
		{
			userId: "user-2",
			displayName: "Bob",
			loginEmail: "bob@example.com",
			organizationNames: ["開発"],
			positionNames: ["課長"],
			roleName: "閲覧者",
			todayUsageCount: 0,
			accountStatus: "active" as const,
			roleIds: ["role-2"],
			userOrganizationPositions: [
				{ organizationId: "organization-2", positionId: "position-2" },
			],
			userOrganizations: [{ organizationId: "organization-1" }],
		},
	];

	it("keeps the usage and status columns and adds 操作 when user-edit is on", () => {
		render(
			<UsersPage
				users={editableUsers}
				organizations={organizations}
				positions={positions}
				roles={roles}
				userEditEnabled
				canEditUsers
				onUpdateUser={vi.fn<
					(input: UpdateUserInput) => Promise<string | undefined>
				>(async () => undefined)}
			/>,
		);
		expect(
			screen.getAllByRole("columnheader").map((header) => header.textContent),
		).toEqual([
			"名前",
			"メールアドレス",
			"組織",
			"役職",
			"ロール",
			"今日の利用",
			"状態",
			"操作",
		]);
		expect(screen.getAllByRole("button", { name: "編集" })).toHaveLength(2);
	});

	it("shows no 編集 button when the requester cannot register users", () => {
		render(
			<UsersPage
				users={editableUsers}
				organizations={organizations}
				positions={positions}
				roles={roles}
				userEditEnabled
				canEditUsers={false}
			/>,
		);
		expect(
			screen.queryByRole("button", { name: "編集" }),
		).not.toBeInTheDocument();
	});

	it("opens the edit dialog over the page with the user's current values", () => {
		render(
			<UsersPage
				users={editableUsers}
				organizations={organizations}
				positions={positions}
				roles={roles}
				userEditEnabled
				canEditUsers
				onUpdateUser={vi.fn<
					(input: UpdateUserInput) => Promise<string | undefined>
				>(async () => undefined)}
			/>,
		);
		fireEvent.click(editButtonFor("Alice"));
		const dialog = screen.getByRole("dialog", { name: "Alice" });
		expect(dialog).toHaveTextContent("alice@example.com");
		expect(within(dialog).getByLabelText("ロール")).toHaveValue("role-1");
		expect(within(dialog).getByLabelText("組織")).toHaveValue("organization-1");
		expect(within(dialog).getByLabelText("役職")).toHaveValue("position-1");
		expect(
			within(dialog).getByRole("checkbox", { name: "開発" }),
		).toBeChecked();
		expect(
			within(dialog).getByRole("checkbox", { name: "営業" }),
		).not.toBeChecked();
	});

	it("saves the edited values and closes the dialog when the save succeeds", async () => {
		const onUpdateUser = vi.fn<
			(input: UpdateUserInput) => Promise<string | undefined>
		>(async () => undefined);
		render(
			<UsersPage
				users={editableUsers}
				organizations={organizations}
				positions={positions}
				roles={roles}
				userEditEnabled
				canEditUsers
				onUpdateUser={onUpdateUser}
			/>,
		);
		fireEvent.click(editButtonFor("Alice"));
		const dialog = screen.getByRole("dialog", { name: "Alice" });
		fireEvent.change(within(dialog).getByLabelText("ロール"), {
			target: { value: "role-2" },
		});
		fireEvent.click(within(dialog).getByRole("checkbox", { name: "営業" }));
		fireEvent.click(within(dialog).getByRole("button", { name: "保存" }));
		await waitFor(() =>
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
		);
		expect(onUpdateUser).toHaveBeenCalledWith({
			userId: "user-1",
			accountStatus: "active",
			roleIds: ["role-2"],
			userOrganizationPositions: [
				{ organizationId: "organization-1", positionId: "position-1" },
			],
			userOrganizations: [
				{ organizationId: "organization-2" },
				{ organizationId: "organization-1" },
			],
		});
	});

	it("changes the affiliation separately from the viewable organizations", async () => {
		const onUpdateUser = vi.fn<
			(input: UpdateUserInput) => Promise<string | undefined>
		>(async () => undefined);
		render(
			<UsersPage
				users={editableUsers}
				organizations={organizations}
				positions={positions}
				roles={roles}
				userEditEnabled
				canEditUsers
				onUpdateUser={onUpdateUser}
			/>,
		);
		fireEvent.click(editButtonFor("Alice"));
		const dialog = screen.getByRole("dialog", { name: "Alice" });
		fireEvent.change(within(dialog).getByLabelText("組織"), {
			target: { value: "organization-2" },
		});
		fireEvent.click(within(dialog).getByRole("button", { name: "保存" }));
		await waitFor(() => expect(onUpdateUser).toHaveBeenCalledTimes(1));
		expect(onUpdateUser.mock.calls[0][0]).toEqual(
			expect.objectContaining({
				userOrganizationPositions: [
					{ organizationId: "organization-2", positionId: "position-1" },
				],
				userOrganizations: [{ organizationId: "organization-2" }],
			}),
		);
	});

	it.each([
		{
			action: "キャンセル",
			trigger: (dialog: HTMLElement) =>
				within(dialog).getByRole("button", { name: "キャンセル" }),
		},
		{
			action: "閉じるボタン",
			trigger: (dialog: HTMLElement) =>
				within(dialog).getByRole("button", { name: "閉じる" }),
		},
		{ action: "Escape", trigger: (dialog: HTMLElement) => dialog },
	])("changes nothing when $action is used", async ({ action, trigger }) => {
		const onUpdateUser = vi.fn<
			(input: UpdateUserInput) => Promise<string | undefined>
		>(async () => undefined);
		render(
			<UsersPage
				users={editableUsers}
				organizations={organizations}
				positions={positions}
				roles={roles}
				userEditEnabled
				canEditUsers
				onUpdateUser={onUpdateUser}
			/>,
		);
		fireEvent.click(editButtonFor("Alice"));
		const dialog = screen.getByRole("dialog", { name: "Alice" });
		fireEvent.change(within(dialog).getByLabelText("ロール"), {
			target: { value: "role-2" },
		});
		const target = trigger(dialog);
		if (action === "Escape") fireEvent.keyDown(target, { key: "Escape" });
		else fireEvent.click(target);
		await waitFor(() =>
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
		);
		expect(onUpdateUser).not.toHaveBeenCalled();
		fireEvent.click(editButtonFor("Alice"));
		expect(screen.getByRole("dialog", { name: "Alice" })).toBeInTheDocument();
		expect(screen.getByLabelText("ロール")).toHaveValue("role-1");
	});

	it("keeps the dialog open with the entered values and the reason when the save fails", async () => {
		const onUpdateUser = vi.fn<
			(input: UpdateUserInput) => Promise<string | undefined>
		>(async () => "invalidRequest");
		render(
			<UsersPage
				users={editableUsers}
				organizations={organizations}
				positions={positions}
				roles={roles}
				userEditEnabled
				canEditUsers
				onUpdateUser={onUpdateUser}
			/>,
		);
		fireEvent.click(editButtonFor("Alice"));
		const dialog = screen.getByRole("dialog", { name: "Alice" });
		fireEvent.change(within(dialog).getByLabelText("ロール"), {
			target: { value: "role-2" },
		});
		fireEvent.click(within(dialog).getByRole("button", { name: "保存" }));
		await waitFor(() =>
			expect(within(dialog).getByRole("alert")).toHaveTextContent(
				"invalidRequest",
			),
		);
		expect(screen.getByRole("dialog", { name: "Alice" })).toBeInTheDocument();
		expect(within(dialog).getByLabelText("ロール")).toHaveValue("role-2");
	});

	it.each([
		{
			name: "a tenant administrator with user-edit on",
			userEditEnabled: true,
			roleKind: "tenantAdministrator" as const,
			permissionCodes: [],
			expectedEditButtons: 2,
		},
		{
			name: "a tenantDefined user with registerUser and user-edit on",
			userEditEnabled: true,
			roleKind: "tenantDefined" as const,
			permissionCodes: ["registerUser"],
			expectedEditButtons: 2,
		},

		{
			name: "a tenant administrator with user-edit off",
			userEditEnabled: false,
			roleKind: "tenantAdministrator" as const,
			permissionCodes: [],
			expectedEditButtons: 0,
		},
	])(
		"shows 編集 for $name only when the flag and permission allow it",
		async ({
			userEditEnabled,
			roleKind,
			permissionCodes,
			expectedEditButtons,
		}) => {
			const fetchMock = vi
				.spyOn(globalThis, "fetch")
				.mockImplementation(async (input) => {
					const bodies: Record<string, unknown> = {
						"/api/users": {
							users: editableUsers,
						},
						"/api/organizations": { organizations },
						"/api/positions": {
							positions: positions.map((position) => ({
								...position,
								positionRank: 1,
							})),
						},
						"/api/roles": { roles },
					};
					return new Response(JSON.stringify(bodies[String(input)]), {
						status: 200,
					});
				});
			try {
				render(
					<UsersPageContainer
						currentUser={{
							displayName: "管理者",
							tenantName: "テナント",
							organizationNames: [],
							positionNames: [],
							roleKind,
							permissionCodes,
						}}
						userEditEnabled={userEditEnabled}
					/>,
				);
				await waitFor(() =>
					expect(screen.getByText("Alice")).toBeInTheDocument(),
				);
				expect(screen.queryAllByRole("button", { name: "編集" })).toHaveLength(
					expectedEditButtons,
				);
			} finally {
				fetchMock.mockRestore();
			}
		},
	);

	it("keeps the dialog open with the failure and does not reload the user list", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async (input) => {
				const path = String(input);
				if (path === "/api/users/user-1")
					return new Response(JSON.stringify({ message: "invalidRequest" }), {
						status: 400,
					});
				const bodies: Record<string, unknown> = {
					"/api/users": {
						users: editableUsers,
					},
					"/api/organizations": { organizations },
					"/api/positions": {
						positions: positions.map((position) => ({
							...position,
							positionRank: 1,
						})),
					},
					"/api/roles": { roles },
				};
				return new Response(JSON.stringify(bodies[path]), { status: 200 });
			});
		try {
			render(
				<UsersPageContainer
					currentUser={{
						displayName: "管理者",
						tenantName: "テナント",
						organizationNames: [],
						positionNames: [],
						roleKind: "tenantAdministrator",
						permissionCodes: [],
					}}
					userEditEnabled
				/>,
			);
			await waitFor(() =>
				expect(screen.getByText("Alice")).toBeInTheDocument(),
			);
			fireEvent.click(editButtonFor("Alice"));
			const dialog = screen.getByRole("dialog", { name: "Alice" });
			fireEvent.click(within(dialog).getByRole("button", { name: "保存" }));
			await waitFor(() =>
				expect(within(dialog).getByRole("alert")).toHaveTextContent(
					"invalidRequest",
				),
			);
			expect(
				fetchMock.mock.calls.filter(
					([input]) => String(input) === "/api/users",
				),
			).toHaveLength(1);
		} finally {
			fetchMock.mockRestore();
		}
	});

	it("keeps the original header markup when bulk upload is off", () => {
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
		const header = screen.getByRole("heading", {
			name: "ユーザー",
		}).parentElement;
		expect(header).toHaveClass(
			"mb-6",
			"flex",
			"items-center",
			"justify-between",
		);
		expect(header).not.toHaveClass("flex-wrap", "gap-3");
		expect(
			screen.getByRole("button", { name: "ユーザーを追加" }).parentElement,
		).toBe(header);
	});
});

describe("users page account stop and resume", () => {
	const organizations = [
		{ organizationId: "organization-1", organizationName: "営業" },
	];
	const positions = [{ positionId: "position-1", positionName: "部長" }];
	const roles = [{ roleId: "role-1", roleName: "管理者" }];
	const rowFor = (
		displayName: string,
		accountStatus: "active" | "stopped",
	) => ({
		userId: `${displayName.toLowerCase()}-id`,
		displayName,
		loginEmail: `${displayName.toLowerCase()}@example.com`,
		organizationNames: ["営業"],
		positionNames: ["部長"],
		roleName: "管理者",
		todayUsageCount: 0,
		accountStatus,
		roleIds: ["role-1"],
		userOrganizationPositions: [
			{ organizationId: "organization-1", positionId: "position-1" },
		],
		userOrganizations: [],
	});
	const editButtonFor = (displayName: string) =>
		within(
			screen.getByText(displayName).closest("tr") as HTMLElement,
		).getByRole("button", { name: "編集" });

	it("marks only stopped users with 停止中 when the user-edit flag is on", () => {
		render(
			<UsersPage
				users={[rowFor("Alice", "active"), rowFor("Bob", "stopped")]}
				userEditEnabled
				canEditUsers
			/>,
		);
		expect(screen.getByText("停止中")).toBeInTheDocument();
		expect(screen.getByText("有効")).toBeInTheDocument();
		expect(screen.getAllByText("停止中")).toHaveLength(1);
		expect(
			within(screen.getByText("Bob").closest("tr") as HTMLElement).getByText(
				"停止中",
			),
		).toBeInTheDocument();
	});

	it("keeps the existing 有効 and 停止 labels while the user-edit flag is off", () => {
		render(
			<UsersPage
				users={[rowFor("Alice", "active"), rowFor("Bob", "stopped")]}
			/>,
		);
		expect(screen.getByText("有効")).toBeInTheDocument();
		expect(screen.getByText("停止")).toBeInTheDocument();
		expect(screen.queryByText("停止中")).not.toBeInTheDocument();
	});

	it("shows the account status select in the edit dialog with the current status", () => {
		render(
			<UsersPage
				users={[rowFor("Alice", "active"), rowFor("Bob", "stopped")]}
				organizations={organizations}
				positions={positions}
				roles={roles}
				userEditEnabled
				canEditUsers
				onUpdateUser={vi.fn(async () => undefined)}
			/>,
		);
		fireEvent.click(editButtonFor("Bob"));
		const dialog = screen.getByRole("dialog", { name: "Bob" });
		expect(within(dialog).getByLabelText("状態")).toHaveValue("stopped");
		expect(within(dialog).getByRole("option", { name: "有効" })).toHaveValue(
			"active",
		);
		expect(within(dialog).getByRole("option", { name: "停止中" })).toHaveValue(
			"stopped",
		);
	});

	it("saves the stopped status chosen in the edit dialog", async () => {
		const onUpdateUser = vi.fn<
			(input: UpdateUserInput) => Promise<string | undefined>
		>(async () => undefined);
		render(
			<UsersPage
				users={[rowFor("Alice", "active")]}
				organizations={organizations}
				positions={positions}
				roles={roles}
				userEditEnabled
				canEditUsers
				onUpdateUser={onUpdateUser}
			/>,
		);
		fireEvent.click(editButtonFor("Alice"));
		const dialog = screen.getByRole("dialog", { name: "Alice" });
		fireEvent.change(within(dialog).getByLabelText("状態"), {
			target: { value: "stopped" },
		});
		fireEvent.click(within(dialog).getByRole("button", { name: "保存" }));
		await waitFor(() =>
			expect(onUpdateUser).toHaveBeenCalledWith(
				expect.objectContaining({
					userId: "alice-id",
					accountStatus: "stopped",
				}),
			),
		);
	});

	it("shows the refusal message and keeps the dialog open when the save is refused", async () => {
		render(
			<UsersPage
				users={[rowFor("Alice", "active")]}
				organizations={organizations}
				positions={positions}
				roles={roles}
				userEditEnabled
				canEditUsers
				onUpdateUser={vi.fn(async () => "自分自身は停止できません")}
			/>,
		);
		fireEvent.click(editButtonFor("Alice"));
		const dialog = screen.getByRole("dialog", { name: "Alice" });
		fireEvent.click(within(dialog).getByRole("button", { name: "保存" }));
		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"自分自身は停止できません",
		);
	});
});
