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

const manualId = "manual-sample-1";

const responsesFor = (
	enabledFeatureFlags: string[],
): Record<string, unknown> => ({
	"/api/feature-flags": { enabledFeatureFlags },
	"/api/manuals": [
		{ manualId, workId: "work-sample-1", workName: "架空の請求書の確認" },
	],
	[`/api/manuals/${manualId}`]: {
		manualId,
		workId: "work-sample-1",
		sourceRecordingIds: [],
		videoEditInstructions: [],
		versions: [
			{
				manualVersionNumber: 1,
				createdAt: "2026-12-01T01:00:00.000Z",
				artifactKinds: ["document"],
				feedbacks: [],
			},
		],
		document: {
			manualId,
			manualVersionNumber: 1,
			prerequisites: [],
			completionCriteria: "",
			steps: [],
		},
		voiceReuseAllowed: false,
		canChangeVoiceReuse: false,
	},
	[`/api/manuals/${manualId}/usage-summary`]: {
		manualId,
		readerCount: 1,
		usageUserCount: 1,
		usageCount: 1,
		mostFrequentStuckStepNumber: null,
		mostFrequentStuckCount: 0,
	},
});

const stubFetch = (enabledFeatureFlags: string[]) => {
	const responses = responsesFor(enabledFeatureFlags);
	return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
		const key = String(input);
		return Response.json(key in responses ? responses[key] : []);
	});
};

describe("App manual usage panel", () => {
	beforeEach(() => {
		window.history.replaceState({}, "", `/manuals/${manualId}`);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		window.history.replaceState({}, "", "/");
	});

	it.each([
		{
			name: "does not show the usage panel or request its summary when the work-note flag is off",
			flags: ["manual"],
			expectedPanel: false,
		},
		{
			name: "shows the usage panel beside the manual page and requests its summary when the work-note flag is on",
			flags: ["manual", "work-note"],
			expectedPanel: true,
		},
	])("$name", async ({ flags, expectedPanel }) => {
		const fetchMock = stubFetch(flags);
		render(<App initialUser={currentUser} />);
		await waitFor(() =>
			expect(
				screen.getByRole("navigation", { name: "マニュアル一覧" }),
			).toBeInTheDocument(),
		);
		if (expectedPanel) {
			expect(
				await screen.findByRole("heading", { name: "マニュアルの利用" }),
			).toBeInTheDocument();
		}
		await waitFor(() =>
			expect(
				fetchMock.mock.calls.some(
					([input]) =>
						String(input) === `/api/manuals/${manualId}/usage-summary`,
				),
			).toBe(expectedPanel),
		);
		expect(
			screen.queryByRole("heading", { name: "マニュアルの利用" }) !== null,
		).toBe(expectedPanel);
	});
});
