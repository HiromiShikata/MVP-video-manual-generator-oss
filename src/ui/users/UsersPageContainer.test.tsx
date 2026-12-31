import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "../currentUser";
import { UsersPageContainer } from "./UsersPageContainer";

const administrator: CurrentUser = {
	displayName: "Administrator",
	tenantName: "Tenant",
	organizationNames: [],
	positionNames: [],
	roleKind: "tenantAdministrator",
	permissionCodes: [],
};

const memberWithoutPermission: CurrentUser = {
	...administrator,
	roleKind: "tenantDefined",
	permissionCodes: [],
};

const bulkUploadButtonName = "CSVで一括登録";

describe("UsersPageContainer bulk upload entry", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it.each([
		{
			name: "shows the CSV button when the flag is on and the user can manage users",
			bulkUploadEnabled: true,
			currentUser: administrator,
			expectedVisible: true,
		},
		{
			name: "hides the CSV button when the flag is off",
			bulkUploadEnabled: false,
			currentUser: administrator,
			expectedVisible: false,
		},
		{
			name: "hides the CSV button from a user without the registration permission",
			bulkUploadEnabled: true,
			currentUser: memberWithoutPermission,
			expectedVisible: false,
		},
	])("$name", ({ bulkUploadEnabled, currentUser, expectedVisible }) => {
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async () =>
					new Response(
						JSON.stringify({
							users: [],
							organizations: [],
							positions: [],
							roles: [],
						}),
						{
							status: 200,
							headers: { "Content-Type": "application/json" },
						},
					),
			),
		);

		render(
			<UsersPageContainer
				currentUser={currentUser}
				bulkUploadEnabled={bulkUploadEnabled}
			/>,
		);

		const button = screen.queryByRole("button", {
			name: bulkUploadButtonName,
		});
		expect(button !== null).toBe(expectedVisible);
	});

	it("places the CSV button in the same header group as the add-user button", () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async () =>
					new Response(
						JSON.stringify({
							users: [],
							organizations: [],
							positions: [],
							roles: [],
						}),
						{
							status: 200,
							headers: { "Content-Type": "application/json" },
						},
					),
			),
		);

		render(
			<UsersPageContainer currentUser={administrator} bulkUploadEnabled />,
		);

		const csvButton = screen.getByRole("button", {
			name: bulkUploadButtonName,
		});
		const addButton = screen.getByRole("button", { name: /ユーザーを追加/ });
		expect(csvButton.parentElement).toBe(addButton.parentElement);
	});
});
