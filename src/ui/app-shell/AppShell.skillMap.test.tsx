import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
	let originalScrollIntoView: PropertyDescriptor | undefined;
	let scrollIntoView: ReturnType<typeof vi.fn>;

	beforeEach(() => {
		originalScrollIntoView = Object.getOwnPropertyDescriptor(
			HTMLElement.prototype,
			"scrollIntoView",
		);
		scrollIntoView = vi.fn();
		Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
			configurable: true,
			value: scrollIntoView,
		});
	});

	afterEach(() => {
		if (originalScrollIntoView === undefined)
			delete (HTMLElement.prototype as { scrollIntoView?: unknown })
				.scrollIntoView;
		else
			Object.defineProperty(
				HTMLElement.prototype,
				"scrollIntoView",
				originalScrollIntoView,
			);
	});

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

	it("centers the active main-menu link on the initial and changed routes only", () => {
		const view = renderShell(true);
		const mainMenu = () =>
			screen.getByRole("navigation", { name: "メインメニュー" });

		expect(scrollIntoView).toHaveBeenCalledTimes(1);
		expect(scrollIntoView).toHaveBeenLastCalledWith({
			block: "nearest",
			inline: "center",
		});

		view.rerender(
			<AppShell
				currentUser={currentUser}
				activeRoute="skills"
				skillMapEnabled
				recordingControlSlot={null}
			>
				内容
			</AppShell>,
		);
		expect(scrollIntoView).toHaveBeenCalledTimes(1);
		expect(
			within(mainMenu()).getByRole("link", { current: "page" }),
		).toHaveAccessibleName("スキルマップ");

		view.rerender(
			<AppShell
				currentUser={currentUser}
				activeRoute="manuals"
				skillMapEnabled
				recordingControlSlot={null}
			>
				内容
			</AppShell>,
		);
		expect(scrollIntoView).toHaveBeenCalledTimes(2);
		expect(scrollIntoView).toHaveBeenLastCalledWith({
			block: "nearest",
			inline: "center",
		});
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
