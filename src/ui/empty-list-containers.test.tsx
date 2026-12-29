import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmptyStateFlagProvider } from "./EmptyListLine";
import type { CurrentUser } from "./currentUser";
import { OrganizationsPageContainer } from "./organizations/OrganizationsPageContainer";
import { PositionsPageContainer } from "./positions/PositionsPageContainer";
import { RolesPageContainer } from "./roles/RolesPageContainer";
import { UsersPageContainer } from "./users/UsersPageContainer";
import { WorkSharingRequestInboxPage } from "./work-sharing-inbox";

const currentUser: CurrentUser = {
	displayName: "利用者",
	tenantName: "Tenant One",
	organizationNames: [],
	positionNames: [],
	roleKind: "tenantAdministrator",
	permissionCodes: [],
};

const jsonResponse = (body: unknown) =>
	new Response(JSON.stringify(body), {
		status: 200,
		headers: { "content-type": "application/json" },
	});

const emptyBodies: Record<string, unknown> = {
	"/api/users": { users: [], todayUsageCounts: [] },
	"/api/organizations": { organizations: [] },
	"/api/positions": { positions: [] },
	"/api/roles": { roles: [] },
	"/api/tenants": { tenants: [] },
	"/api/work-sharing-requests": [],
	"/api/works": { rows: [] },
};

const stubFetch = (respond: (url: string) => Promise<Response>) => {
	vi.stubGlobal(
		"fetch",
		vi.fn(async (input: RequestInfo | URL) =>
			respond(typeof input === "string" ? input : input.toString()),
		),
	);
};

const renderOn = (ui: ReactElement, enabled = true) =>
	render(
		<EmptyStateFlagProvider enabled={enabled}>{ui}</EmptyStateFlagProvider>,
	);

afterEach(() => {
	vi.unstubAllGlobals();
});

const containers: Array<{ name: string; ui: ReactElement; line: string }> = [
	{
		name: "organizations",
		ui: <OrganizationsPageContainer currentUser={currentUser} />,
		line: "組織はまだありません",
	},
	{
		name: "positions",
		ui: <PositionsPageContainer currentUser={currentUser} />,
		line: "役職はまだありません",
	},
	{
		name: "roles",
		ui: <RolesPageContainer currentUser={currentUser} />,
		line: "ロールはまだありません",
	},
	{
		name: "users",
		ui: <UsersPageContainer currentUser={currentUser} />,
		line: "ユーザーはまだありません",
	},
];

describe("empty line in the containers", () => {
	for (const testCase of containers) {
		it(`${testCase.name}: hides the line while loading and shows it after an empty load`, async () => {
			let release: () => void = () => undefined;
			const gate = new Promise<void>((resolve) => {
				release = resolve;
			});
			stubFetch(async (url) => {
				await gate;
				return jsonResponse(emptyBodies[url] ?? {});
			});
			renderOn(testCase.ui);
			expect(screen.queryByText(testCase.line)).not.toBeInTheDocument();
			release();
			expect(await screen.findByText(testCase.line)).toBeInTheDocument();
		});

		it(`${testCase.name}: hides the line when the flag is off`, async () => {
			stubFetch(async (url) => jsonResponse(emptyBodies[url] ?? {}));
			renderOn(testCase.ui, false);
			await new Promise((resolve) => setTimeout(resolve, 0));
			expect(screen.queryByText(testCase.line)).not.toBeInTheDocument();
		});
	}

	it("requests: hides the line while loading and shows it after an empty inbox load", async () => {
		let release: () => void = () => undefined;
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		stubFetch(async (url) => {
			await gate;
			return jsonResponse(emptyBodies[url] ?? {});
		});
		renderOn(<WorkSharingRequestInboxPage />);
		expect(screen.queryByText("依頼はまだありません")).not.toBeInTheDocument();
		release();
		expect(await screen.findByText("依頼はまだありません")).toBeInTheDocument();
	});

	it("requests: shows an alert and no empty line when the inbox load fails", async () => {
		stubFetch(async () => {
			throw new TypeError("network down");
		});
		renderOn(<WorkSharingRequestInboxPage />);
		expect(await screen.findByRole("alert")).toBeInTheDocument();
		expect(screen.queryByText("依頼はまだありません")).not.toBeInTheDocument();
	});
});
