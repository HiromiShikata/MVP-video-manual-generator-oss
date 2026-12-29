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
