import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ManualVideoPlayer } from "./ManualVideoPlayer";

describe("ManualVideoPlayer", () => {
	it("plays the edited manual version and has no source fallback", () => {
		render(<ManualVideoPlayer src="/api/manuals/manual-1/versions/2/video" />);
		const video = document.querySelector('video[aria-label="手順の動画"]');
		expect(video).toHaveAttribute(
			"src",
			"/api/manuals/manual-1/versions/2/video",
		);
		expect(video).toHaveAttribute("controls");
	});

	it("shows the empty state when no edited version is available", () => {
		render(<ManualVideoPlayer src={null} />);
		expect(screen.getByText("動画なし")).toBeInTheDocument();
	});
});
