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

describe("application shell current link on detail routes", () => {
	it("keeps the current link on an existing detail route when the flag is off", () => {
		render(
			<AppShell
				currentUser={currentUser}
				activeRoute="manuals"
				activeDetailId="manual-1"
				skillMapEnabled={false}
				recordingControlSlot={null}
			>
				内容
			</AppShell>,
		);

		expect(screen.getByRole("link", { name: "マニュアル" })).toHaveAttribute(
			"aria-current",
			"page",
		);
	});

	it("does not mark the own-skills link on another user's page", () => {
		render(
			<AppShell
				currentUser={currentUser}
				activeRoute="userSkills"
				activeDetailId="user-2"
				skillMapEnabled
				recordingControlSlot={null}
			>
				内容
			</AppShell>,
		);

		expect(
			screen.getByRole("link", { name: "自分のスキル" }),
		).not.toHaveAttribute("aria-current");
	});
});
