import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
	WorkSharingRecordingClip,
	formatRecordingOffset,
} from "./WorkSharingRecordingClip";

describe("WorkSharingRecordingClip", () => {
	it.each([
		[0, "0:00"],
		[1, "0:01"],
		[59, "0:59"],
		[60, "1:00"],
		[1860, "31:00"],
		[3661, "61:01"],
	])("formats %s seconds as %s", (seconds, expected) => {
		expect(formatRecordingOffset(seconds)).toBe(expected);
	});

	it("shows the formatter contract for a one-to-thirty-one minute clip", () => {
		render(
			<WorkSharingRecordingClip
				recordingId="recording-1"
				startOffsetSeconds={60}
				endOffsetSeconds={1860}
			/>,
		);
		expect(screen.getByText("1:00–31:00")).toBeInTheDocument();
	});
});
