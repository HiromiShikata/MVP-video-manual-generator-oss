import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CurrentUser } from "../currentUser";
import { AppShell } from "./AppShell";

const currentUser: CurrentUser = {
	userId: "user-1",
	displayName: "Alice",
	tenantName: "Acme",
	organizationNames: ["Sales"],
	positionNames: ["Manager"],
	roleKind: "tenantDefined",
	permissionCodes: [],
};

const renderShell = (skillMapEnabled: boolean) =>
	render(
		<AppShell
			currentUser={currentUser}
			activeRoute="skills"
			skillMapEnabled={skillMapEnabled}
			recordingControlSlot={null}
		>
			内容
		</AppShell>,
	);

describe("application shell skill map entries", () => {
	it("shows スキルマップ and 自分のスキル links to the skill routes when the flag is on", () => {
		renderShell(true);

		expect(screen.getByRole("link", { name: "スキルマップ" })).toHaveAttribute(
			"href",
			"/skills",
		);
		expect(screen.getByRole("link", { name: "自分のスキル" })).toHaveAttribute(
			"href",
			"/users/user-1/skills",
		);
	});

	it("shows neither skill link when the flag is off", () => {
		renderShell(false);

		expect(screen.queryByRole("link", { name: "スキルマップ" })).toBeNull();
		expect(screen.queryByRole("link", { name: "自分のスキル" })).toBeNull();
	});
});
