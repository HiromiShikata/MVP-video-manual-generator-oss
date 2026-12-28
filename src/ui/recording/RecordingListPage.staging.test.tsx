import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RecordingListPage } from "./RecordingListPage";

describe("recording list staging deviations", () => {
	it("shows recording lengths as elapsed whole hours and minutes", () => {
		render(
			<RecordingListPage
				recordings={[
					{
						recordingId: "recording-122-seconds",
						recorderUserId: "user-1",
						startedAt: "2026-12-25T10:00:00Z",
						stoppedAt: "2026-12-25T10:02:02Z",
						recordingStatus: "saved" as const,
						durationSeconds: 122.4,
					},
					{
						recordingId: "recording-8076-seconds",
						recorderUserId: "user-1",
						startedAt: "2026-12-25T11:01:00Z",
						stoppedAt: "2026-12-25T13:15:36Z",
						recordingStatus: "saved" as const,
						durationSeconds: 8076,
					},
					{
						recordingId: "recording-derived-122-seconds",
						recorderUserId: "user-1",
						startedAt: "2026-12-25T12:02:00Z",
						stoppedAt: "2026-12-25T12:04:02Z",
						recordingStatus: "saved" as const,
					},
				]}
			/>,
		);

		expect(
			within(
				screen.getByRole("row", { name: /recording-122-seconds/ }),
			).getByText("00:03"),
		).toBeInTheDocument();
		expect(
			within(
				screen.getByRole("row", { name: /recording-8076-seconds/ }),
			).getByText("02:15"),
		).toBeInTheDocument();
		expect(
			within(
				screen.getByRole("row", { name: /recording-derived-122-seconds/ }),
			).getByText("00:03"),
		).toBeInTheDocument();
	});

	it("shows the list length rounded up to the next minute", () => {
		const cases = [
			[0, "00:00"],
			[1, "00:01"],
			[59, "00:01"],
			[60, "00:01"],
			[61, "00:02"],
			[120, "00:02"],
			[121, "00:03"],
			[122, "00:03"],
			[3599, "01:00"],
			[3600, "01:00"],
		] as const;

		for (const [durationSeconds, expectedLength] of cases) {
			const { container } = render(
				<RecordingListPage
					recordings={[
						{
							recordingId: `recording-${durationSeconds}-seconds`,
							recorderUserId: "user-1",
							startedAt: "2026-12-25T10:00:00Z",
							stoppedAt: "2026-12-25T11:00:00Z",
							recordingStatus: "saved" as const,
							durationSeconds,
						},
					]}
				/>,
			);

			expect(within(container).getByText(expectedLength)).toBeInTheDocument();
		}
	});
});
