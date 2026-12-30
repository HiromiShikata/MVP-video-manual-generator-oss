import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "../app-shell/AppShell";
import type { CurrentUser } from "../currentUser";
import { SettingsPageContainer } from "./index";

const owner: CurrentUser = {
	displayName: "Alice",
	tenantName: "Old Tenant",
	organizationNames: [],
	positionNames: [],
	roleKind: "tenantAdministrator",
	permissionCodes: [],
};

const SettingsHarness = () => {
	const [currentUser, setCurrentUser] = useState<CurrentUser | null>(owner);
	if (currentUser === null) return null;
	return (
		<AppShell
			currentUser={currentUser}
			activeRoute="settings"
			recordingControlSlot={null}
		>
			<SettingsPageContainer onUserUpdated={setCurrentUser} />
		</AppShell>
	);
};

afterEach(() => vi.unstubAllGlobals());

describe("SettingsPageContainer", () => {
	it("refreshes the header tenant label after a successful tenant save", async () => {
		const fetchMock = vi.fn<typeof fetch>((input) => {
			if (input === "/api/settings")
				return Promise.resolve(
					Response.json({ displayName: "Alice", tenantName: "Old Tenant" }),
				);
			return Promise.resolve(
				Response.json({ displayName: "Alice", tenantName: "New Tenant" }),
			);
		});
		vi.spyOn(globalThis, "fetch").mockImplementation(fetchMock);

		render(<SettingsHarness />);
		await waitFor(() =>
			expect(screen.getByLabelText("会社名")).toHaveValue("Old Tenant"),
		);
		fireEvent.change(screen.getByLabelText("会社名"), {
			target: { value: "New Tenant" },
		});
		fireEvent.click(screen.getAllByRole("button", { name: "保存" })[1]);

		await waitFor(() =>
			expect(screen.getByText("New Tenant")).toBeInTheDocument(),
		);
		expect(screen.queryByText("Old Tenant")).not.toBeInTheDocument();
	});

	it("keeps the header tenant label after a failed tenant save", async () => {
		const fetchMock = vi.fn<typeof fetch>((input) => {
			if (input === "/api/settings")
				return Promise.resolve(
					Response.json({ displayName: "Alice", tenantName: "Old Tenant" }),
				);
			return Promise.resolve(
				Response.json({ error: "forbidden" }, { status: 403 }),
			);
		});
		vi.spyOn(globalThis, "fetch").mockImplementation(fetchMock);

		render(<SettingsHarness />);
		await waitFor(() =>
			expect(screen.getByLabelText("会社名")).toHaveValue("Old Tenant"),
		);
		fireEvent.change(screen.getByLabelText("会社名"), {
			target: { value: "Rejected Tenant" },
		});
		fireEvent.click(screen.getAllByRole("button", { name: "保存" })[1]);

		await waitFor(() =>
			expect(screen.getByText("権限がありません")).toBeInTheDocument(),
		);
		expect(screen.getByText("Old Tenant")).toBeInTheDocument();
		expect(screen.queryByText("Rejected Tenant")).not.toBeInTheDocument();
	});
});
