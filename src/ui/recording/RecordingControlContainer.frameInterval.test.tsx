import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecordingControlContainer } from "./RecordingControlContainer";
import { recordingApiClient } from "./recordingApiClient";
import { recordingChunkStore } from "./recordingChunkStore";
import { useRecordingSession } from "./useRecordingSession";

vi.mock("./useRecordingSession", async (importOriginal) => {
	const actual = await importOriginal<typeof import("./useRecordingSession")>();
	return {
		...actual,
		useRecordingSession: vi.fn(actual.useRecordingSession),
	};
});

describe("RecordingControlContainer frame interval", () => {
	beforeEach(() => {
		vi.spyOn(recordingChunkStore, "listRecordingIds").mockResolvedValue([]);
		vi.spyOn(recordingApiClient, "list").mockResolvedValue({ recordings: [] });
	});

	afterEach(() => {
		cleanup();
		vi.restoreAllMocks();
	});

	it.each([
		{ stepScenesEnabled: true, expectedFrameIntervalMilliseconds: 5_000 },
		{ stepScenesEnabled: false, expectedFrameIntervalMilliseconds: 60_000 },
		{ stepScenesEnabled: undefined, expectedFrameIntervalMilliseconds: 60_000 },
	])(
		"passes $expectedFrameIntervalMilliseconds ms to the recording session when stepScenesEnabled is $stepScenesEnabled",
		async ({ stepScenesEnabled, expectedFrameIntervalMilliseconds }) => {
			vi.mocked(useRecordingSession).mockClear();
			render(
				<RecordingControlContainer stepScenesEnabled={stepScenesEnabled} />,
			);
			await waitFor(() => {
				expect(vi.mocked(useRecordingSession)).toHaveBeenCalledWith(
					expect.objectContaining({
						frameIntervalMilliseconds: expectedFrameIntervalMilliseconds,
					}),
				);
			});
		},
	);
});
