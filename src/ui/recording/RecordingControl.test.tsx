import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecordingControl } from "./RecordingControl";

describe("RecordingControl", () => {
	afterEach(() => {
		cleanup();
	});

	it("renders idle and starts", () => {
		const onStart = vi.fn();
		render(
			<RecordingControl status="idle" onStart={onStart} onStop={vi.fn()} />,
		);
		fireEvent.click(screen.getByRole("button", { name: "録画を開始" }));
		expect(onStart).toHaveBeenCalledOnce();
	});

	it("while a stop is being saved, shows neither the recording state nor an enabled start button", () => {
		const onStart = vi.fn();
		render(
			<RecordingControl
				status="idle"
				saving
				onStart={onStart}
				onStop={vi.fn()}
			/>,
		);
		expect(screen.queryByText("録画中")).toBeNull();
		expect(screen.getByRole("button", { name: "録画を開始" })).toBeDisabled();
	});

	it("frames the recording state with the same border as the other header controls", () => {
		render(
			<RecordingControl
				status="recording"
				elapsedSeconds={1}
				microphoneOn
				onStart={vi.fn()}
				onStop={vi.fn()}
			/>,
		);
		const box = screen.getByText("録画中").closest("div") as HTMLElement;
		expect(box).toHaveClass("border-neutral-200", "shadow-sm");
		expect(box).not.toHaveClass("border-neutral-950");
	});

	it("renders recording state with elapsed time, microphone and stop", () => {
		const onStop = vi.fn();
		render(
			<RecordingControl
				status="recording"
				elapsedSeconds={3661}
				microphoneOn
				onStart={vi.fn()}
				onStop={onStop}
			/>,
		);
		expect(screen.getByText("録画中")).toBeTruthy();
		expect(screen.getByText("01:01:01")).toBeTruthy();
		expect(screen.getByLabelText("マイク")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "停止" }));
		expect(onStop).toHaveBeenCalledOnce();
	});

	it("renders unsupported without a start button", () => {
		render(
			<RecordingControl
				status="unsupported"
				onStart={vi.fn()}
				onStop={vi.fn()}
			/>,
		);
		expect(
			screen.getByText("パソコンの Chrome か Edge で録画できます"),
		).toBeTruthy();
		expect(screen.queryByRole("button", { name: "録画を開始" })).toBeNull();
	});

	it.each([
		{
			name: "after a recording stops",
			statusesAfterClick: ["recording", "idle"] as const,
		},
		{
			name: "after a cancelled screen share leaves the status idle",
			statusesAfterClick: ["idle"] as const,
		},
	])("shows the start button again $name", ({ statusesAfterClick }) => {
		const onStart = vi.fn();
		const { rerender } = render(
			<RecordingControl status="idle" onStart={onStart} onStop={vi.fn()} />,
		);
		fireEvent.click(screen.getByRole("button", { name: "録画を開始" }));
		for (const status of statusesAfterClick)
			rerender(
				<RecordingControl status={status} onStart={onStart} onStop={vi.fn()} />,
			);
		expect(screen.getByRole("button", { name: "録画を開始" })).toBeTruthy();
	});
});
