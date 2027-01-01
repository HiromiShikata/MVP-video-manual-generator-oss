import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkSharingRequestInboxPage } from "./index";

describe("WorkSharingRequestInboxPage with the skill-map flag off", () => {
	afterEach(() => vi.restoreAllMocks());

	it("shows no skill sharing request or question and requests none", async () => {
		const requested: string[] = [];
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			requested.push(requestUrl);
			if (requestUrl.endsWith("/api/work-sharing-requests"))
				return Response.json([]);
			if (requestUrl.endsWith("/api/works")) return Response.json({ rows: [] });
			throw new Error(`unexpected request ${requestUrl}`);
		});
		render(<WorkSharingRequestInboxPage />);
		await waitFor(() => expect(requested.length).toBeGreaterThan(0));
		expect(screen.queryByText("共有の依頼")).toBeNull();
		expect(screen.queryByText("未回答の質問")).toBeNull();
		expect(screen.queryByRole("button", { name: "答える" })).toBeNull();
		expect(
			requested.some((url) => url.includes("skill-sharing-requests")),
		).toBe(false);
		expect(requested.some((url) => url.includes("manual-questions"))).toBe(
			false,
		);
	});
});
