import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "./currentUser";
import { EmptyStateFlagProvider } from "./EmptyListLine";
import { OrganizationsPageContainer } from "./organizations/OrganizationsPageContainer";
import { PositionsPageContainer } from "./positions/PositionsPageContainer";
import { RecordingListPageContainer } from "./recording/RecordingListPageContainer";
import { RolesPageContainer } from "./roles/RolesPageContainer";
import { UsersPageContainer } from "./users/UsersPageContainer";
import { WorkListPageContainer } from "./work-list/WorkListPageContainer";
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
	"/api/recordings": { recordings: [] },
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

describe("a failed list load is not shown as empty", () => {
	const failingLists: Array<{
		name: string;
		endpoint: string;
		ui: ReactElement;
		line: string;
	}> = [
		{
			name: "organizations",
			endpoint: "/api/organizations",
			ui: <OrganizationsPageContainer currentUser={currentUser} />,
			line: "組織はまだありません",
		},
		{
			name: "positions",
			endpoint: "/api/positions",
			ui: <PositionsPageContainer currentUser={currentUser} />,
			line: "役職はまだありません",
		},
		{
			name: "roles",
			endpoint: "/api/roles",
			ui: <RolesPageContainer currentUser={currentUser} />,
			line: "ロールはまだありません",
		},
		{
			name: "users",
			endpoint: "/api/users",
			ui: <UsersPageContainer currentUser={currentUser} />,
			line: "ユーザーはまだありません",
		},
	];

	for (const testCase of failingLists) {
		it(`${testCase.name}: shows an alert and no empty line when the server returns an error`, async () => {
			stubFetch(async (url) =>
				url === testCase.endpoint
					? new Response(JSON.stringify({ message: "server error" }), {
							status: 500,
							headers: { "content-type": "application/json" },
						})
					: jsonResponse(emptyBodies[url] ?? {}),
			);
			renderOn(testCase.ui);
			expect(await screen.findByRole("alert")).toBeInTheDocument();
			expect(screen.queryByText(testCase.line)).not.toBeInTheDocument();
		});

		it(`${testCase.name}: shows an alert and no empty line when the request is rejected`, async () => {
			stubFetch(async (url) => {
				if (url === testCase.endpoint) throw new TypeError("network down");
				return jsonResponse(emptyBodies[url] ?? {});
			});
			renderOn(testCase.ui);
			expect(await screen.findByRole("alert")).toBeInTheDocument();
			expect(screen.queryByText(testCase.line)).not.toBeInTheDocument();
		});
	}
});

describe("work and recording lists", () => {
	it("works: hides the line while loading and after a failed load", async () => {
		stubFetch(async () => {
			throw new TypeError("network down");
		});
		renderOn(<WorkListPageContainer />);
		expect(screen.queryByText("業務はまだありません")).not.toBeInTheDocument();
		expect(await screen.findByRole("alert")).toBeInTheDocument();
		expect(screen.queryByText("業務はまだありません")).not.toBeInTheDocument();
	});

	it("recordings: shows an alert and no empty line when the list fails", async () => {
		stubFetch(async (url) =>
			url === "/api/recordings"
				? new Response("{}", { status: 500 })
				: jsonResponse(emptyBodies[url] ?? {}),
		);
		renderOn(<RecordingListPageContainer />);
		expect(await screen.findByRole("alert")).toBeInTheDocument();
		expect(screen.queryByText("録画はまだありません")).not.toBeInTheDocument();
	});

	it("recordings: shows the empty line after an empty load", async () => {
		stubFetch(async (url) => jsonResponse(emptyBodies[url] ?? {}));
		renderOn(<RecordingListPageContainer />);
		expect(await screen.findByText("録画はまだありません")).toBeInTheDocument();
	});
});

describe("a failed list load with the empty-state flag off", () => {
	const containersOnFailure: Array<{
		name: string;
		endpoint: string;
		ui: ReactElement;
	}> = [
		{
			name: "organizations",
			endpoint: "/api/organizations",
			ui: <OrganizationsPageContainer currentUser={currentUser} />,
		},
		{
			name: "positions",
			endpoint: "/api/positions",
			ui: <PositionsPageContainer currentUser={currentUser} />,
		},
		{
			name: "roles",
			endpoint: "/api/roles",
			ui: <RolesPageContainer currentUser={currentUser} />,
		},
		{
			name: "users",
			endpoint: "/api/users",
			ui: <UsersPageContainer currentUser={currentUser} />,
		},
	];
	for (const testCase of containersOnFailure) {
		it(`${testCase.name}: shows no alert and no empty line when the request is rejected`, async () => {
			stubFetch(async (url) => {
				if (url === testCase.endpoint) throw new TypeError("network down");
				return jsonResponse(emptyBodies[url] ?? {});
			});
			renderOn(testCase.ui, false);
			await new Promise((resolve) => setTimeout(resolve, 0));
			expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		});
	}
});
