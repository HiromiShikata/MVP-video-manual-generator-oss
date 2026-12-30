import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import type { CurrentUser } from "./currentUser";

const currentUser: CurrentUser = {
	userId: "user-1",
	displayName: "Alice",
	tenantName: "Acme",
	organizationNames: ["Sales"],
	positionNames: ["Manager"],
	roleKind: "tenantDefined",
	permissionCodes: [],
};

const emptySkillMap = {
	skills: [],
	people: [],
	hiddenPersonCount: 0,
	canManageProficiency: false,
	canExportProficiency: false,
};

const flagProps = {
	workSharingEnabled: false,
	manualEnabled: false,
	recordingEnabled: false,
};

describe("App skill map routes", () => {
	beforeEach(() => {
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async () =>
					new Response(JSON.stringify(emptySkillMap), {
						status: 200,
						headers: { "content-type": "application/json" },
					}),
			),
		);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		window.history.replaceState({}, "", "/");
	});

	it("renders the skill map page with its heading when the flag is on", async () => {
		window.history.replaceState({}, "", "/skills");
		render(<App initialUser={currentUser} skillMapEnabled {...flagProps} />);

		expect(
			screen.getByRole("heading", { level: 1, name: "スキルマップ" }),
		).toBeInTheDocument();
		expect(window.location.pathname).toBe("/skills");
		expect(screen.getByRole("link", { name: "自分のスキル" })).toHaveAttribute(
			"href",
			"/users/user-1/skills",
		);
	});

	it("sends the skill routes back to the requests route when the flag is off", async () => {
		window.history.replaceState({}, "", "/skills");
		render(
			<App initialUser={currentUser} skillMapEnabled={false} {...flagProps} />,
		);

		await waitFor(() => expect(window.location.pathname).toBe("/requests"));
		expect(screen.queryByRole("heading", { name: "スキルマップ" })).toBeNull();
		expect(screen.queryByRole("link", { name: "スキルマップ" })).toBeNull();
	});
});
