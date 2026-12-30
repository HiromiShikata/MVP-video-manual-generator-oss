import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";

afterEach(() => {
	vi.restoreAllMocks();
	delete document.documentElement.dataset.brand;
	document.title = "AIマニュアル自動作成";
});

const mockFlags = (enabledFeatureFlags: string[]) =>
	vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
		if (input === "/api/feature-flags")
			return Response.json({ enabledFeatureFlags });
		return Promise.reject(new TypeError("Failed to fetch"));
	});

describe("brand flag on the login page", () => {
	it("shows the branded name, title, and root marker before login when the flag is on", async () => {
		mockFlags(["brand"]);
		render(<App />);
		await waitFor(() =>
			expect(
				screen.getByRole("heading", { name: "業務手順書メーカー" }),
			).toBeInTheDocument(),
		);
		expect(document.documentElement.dataset.brand).toBe("on");
		expect(document.title).toBe("業務手順書メーカー");
	});

	it("keeps the current name, title, and colours when the flag is off", async () => {
		mockFlags([]);
		render(<App />);
		await waitFor(() =>
			expect(
				screen.getByRole("heading", { name: "AIマニュアル自動作成" }),
			).toBeInTheDocument(),
		);
		expect(screen.queryByText("業務手順書メーカー")).not.toBeInTheDocument();
		expect(document.documentElement.dataset.brand).toBeUndefined();
		expect(document.title).toBe("AIマニュアル自動作成");
	});
});

describe("brand flag after login", () => {
	const signedInUser = {
		displayName: "Test User",
		tenantName: "Test Tenant",
		organizationNames: [],
		positionNames: [],
		roleKind: "tenantDefined" as const,
		permissionCodes: [],
	};

	it.each([
		{
			name: "shows the branded name in the header and title when the flag is on",
			flags: ["brand"],
			productName: "業務手順書メーカー",
		},
		{
			name: "shows the current name in the header and title when the flag is off",
			flags: [],
			productName: "AIマニュアル自動作成",
		},
	])("$name", async ({ flags, productName }) => {
		mockFlags(flags);
		render(<App initialUser={signedInUser} />);
		await waitFor(() =>
			expect(screen.getByText(productName)).toBeInTheDocument(),
		);
		expect(document.title).toBe(productName);
	});
});
