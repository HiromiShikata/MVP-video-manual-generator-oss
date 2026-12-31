import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "../currentUser";
import { OrganizationsPageContainer } from "../organizations/OrganizationsPageContainer";
import { PositionsPageContainer } from "../positions/PositionsPageContainer";
import { RolesPageContainer } from "../roles/RolesPageContainer";
import { UsersPageContainer } from "../users/UsersPageContainer";

const deniedMessage = "この画面を見る権限がありません";
const loadFailedMessage = "読み込めませんでした";

const owner: CurrentUser = {
	displayName: "Owner",
	tenantName: "Tenant",
	organizationNames: [],
	positionNames: [],
	roleKind: "tenantAdministrator",
	permissionCodes: ["shareKnowledge", "registerUser"],
};
const registrar: CurrentUser = {
	...owner,
	roleKind: "tenantDefined",
	permissionCodes: ["registerUser"],
};
const memberWithoutPermission: CurrentUser = {
	...owner,
	roleKind: "tenantDefined",
	permissionCodes: ["shareKnowledge"],
};

const screens = [
	{
		name: "roles",
		render: (currentUser: CurrentUser) => (
			<RolesPageContainer currentUser={currentUser} />
		),
		addButton: "ロールを追加",
	},
	{
		name: "organizations",
		render: (currentUser: CurrentUser) => (
			<OrganizationsPageContainer currentUser={currentUser} />
		),
		addButton: "組織を追加",
	},
	{
		name: "positions",
		render: (currentUser: CurrentUser) => (
			<PositionsPageContainer currentUser={currentUser} />
		),
		addButton: "役職を追加",
	},
	{
		name: "users",
		render: (currentUser: CurrentUser) => (
			<UsersPageContainer currentUser={currentUser} />
		),
		addButton: "ユーザーを追加",
	},
];

describe("administration screens for a user without the registration permission", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it.each(screens)(
		"shows only the permission line on the $name screen and fetches nothing",
		({ render: renderScreen, addButton }) => {
			const fetchMock = vi.fn();
			vi.stubGlobal("fetch", fetchMock);
			render(renderScreen(memberWithoutPermission));
			expect(screen.getByText(deniedMessage)).toBeInTheDocument();
			expect(
				screen.queryByRole("button", { name: addButton }),
			).not.toBeInTheDocument();
			expect(screen.queryByRole("table")).not.toBeInTheDocument();
			expect(fetchMock).not.toHaveBeenCalled();
		},
	);

	it.each(screens)(
		"lets a registrar see the $name screen",
		async ({ render: renderScreen, addButton }) => {
			vi.stubGlobal(
				"fetch",
				vi.fn(async () =>
					Response.json({
						roles: [],
						organizations: [],
						positions: [],
						users: [],
					}),
				),
			);
			render(renderScreen(registrar));
			expect(
				await screen.findByRole("button", { name: addButton }),
			).toBeInTheDocument();
			expect(screen.queryByText(deniedMessage)).not.toBeInTheDocument();
		},
	);
});

describe("administration screens when the list cannot be read", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it.each(screens)(
		"shows the load failure line on the $name screen without the empty-state flag",
		async ({ render: renderScreen }) => {
			vi.stubGlobal(
				"fetch",
				vi.fn(async () => new Response("{}", { status: 500 })),
			);
			render(renderScreen(owner));
			await waitFor(() =>
				expect(screen.getByText(loadFailedMessage)).toBeInTheDocument(),
			);
		},
	);
});
