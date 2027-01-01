import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ManualPage } from "./index";

const manualDetail = {
	manualId: "manual-1",
	workId: "work-1",
	sourceRecordingIds: [],
	videoEditInstructions: [],
	versions: [
		{
			manualVersionNumber: 1,
			createdAt: "2026-12-01T00:00:00Z",
			artifactKinds: ["document"],
			feedbacks: [],
		},
	],
	document: {
		prerequisites: [],
		completionCriteria: "請求書を登録する",
		steps: [
			{
				stepNumber: 1,
				instruction: "請求書を開く",
				sceneRecordingOffsetSeconds: 0,
				sceneImageUrl: null,
			},
		],
	},
	voiceReuseAllowed: false,
	canChangeVoiceReuse: false,
};

describe("ManualPage with the skill-map flag off", () => {
	afterEach(() => vi.restoreAllMocks());

	it("renders the document without any reading or question request", async () => {
		const requested: string[] = [];
		vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
			const requestUrl = input instanceof Request ? input.url : String(input);
			requested.push(requestUrl);
			if (requestUrl.endsWith("/api/manuals"))
				return Response.json([
					{ manualId: "manual-1", workId: "work-1", workName: "請求書の登録" },
				]);
			if (requestUrl.endsWith("/api/manuals/manual-1"))
				return Response.json(manualDetail);
			throw new Error(`unexpected request ${requestUrl}`);
		});
		render(<ManualPage selectedManualId="manual-1" />);
		await waitFor(() =>
			expect(screen.getByText("請求書を開く")).toBeInTheDocument(),
		);
		expect(screen.queryByRole("button", { name: "読み終えた" })).toBeNull();
		expect(screen.queryByText("質問する")).toBeNull();
		expect(requested.some((url) => url.includes("reading-status"))).toBe(false);
		expect(requested.some((url) => url.includes("/questions"))).toBe(false);
	});
});
