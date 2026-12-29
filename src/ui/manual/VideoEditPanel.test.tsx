import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VideoEditPanelProperties } from "./VideoEditPanel";
import { VideoEditPanel } from "./VideoEditPanel";

const properties = (
	overrides: Partial<VideoEditPanelProperties> = {},
): VideoEditPanelProperties => ({
	draft: { editAction: "cut", startOffsetSeconds: 0, endOffsetSeconds: 0 },
	recordingDurationSeconds: 600,
	onDraftChange: vi.fn(),
	onSubmit: vi.fn(),
	appliedEdits: [],
	manualVersionNumber: 2,
	...overrides,
});

const typeTime = (label: "開始" | "終了", value: string) =>
	fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("VideoEditPanel", () => {
	afterEach(() => cleanup());

	it("sends a valid range with the cut action", () => {
		const onSubmit = vi.fn();
		render(<VideoEditPanel {...properties({ onSubmit })} />);
		typeTime("開始", "00:10");
		typeTime("終了", "00:20");
		fireEvent.click(screen.getByRole("button", { name: "指示する" }));
		expect(onSubmit).toHaveBeenCalledWith({
			editAction: "cut",
			startOffsetSeconds: 10,
			endOffsetSeconds: 20,
		});
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("sends the blackout action chosen by the user", () => {
		const onSubmit = vi.fn();
		render(<VideoEditPanel {...properties({ onSubmit })} />);
		fireEvent.click(screen.getByRole("button", { name: "黒塗り" }));
		typeTime("開始", "01:00");
		typeTime("終了", "01:30");
		fireEvent.click(screen.getByRole("button", { name: "指示する" }));
		expect(onSubmit).toHaveBeenCalledWith({
			editAction: "blackout",
			startOffsetSeconds: 60,
			endOffsetSeconds: 90,
		});
	});

	it("refuses a start equal to or after the end with a visible message", () => {
		const onSubmit = vi.fn();
		render(<VideoEditPanel {...properties({ onSubmit })} />);
		typeTime("開始", "00:20");
		typeTime("終了", "00:20");
		fireEvent.click(screen.getByRole("button", { name: "指示する" }));
		expect(onSubmit).not.toHaveBeenCalled();
		expect(screen.getByRole("alert").textContent).toBe(
			"開始は終了より前にしてください",
		);
		typeTime("開始", "00:30");
		fireEvent.click(screen.getByRole("button", { name: "指示する" }));
		expect(onSubmit).not.toHaveBeenCalled();
		expect(screen.getByRole("alert").textContent).toBe(
			"開始は終了より前にしてください",
		);
	});

	it("refuses a range that runs beyond the recording length", () => {
		const onSubmit = vi.fn();
		render(<VideoEditPanel {...properties({ onSubmit })} />);
		typeTime("開始", "09:30");
		typeTime("終了", "10:01");
		fireEvent.click(screen.getByRole("button", { name: "指示する" }));
		expect(onSubmit).not.toHaveBeenCalled();
		expect(screen.getByRole("alert").textContent).toBe(
			"録画の長さ 10:00 を超えています",
		);
	});

	it("refuses to submit while the recording length is not yet known", () => {
		const onSubmit = vi.fn();
		render(
			<VideoEditPanel
				{...properties({ onSubmit, recordingDurationSeconds: null })}
			/>,
		);
		typeTime("開始", "00:10");
		typeTime("終了", "00:20");
		fireEvent.click(screen.getByRole("button", { name: "指示する" }));
		expect(onSubmit).not.toHaveBeenCalled();
		expect(screen.getByRole("alert").textContent).toBe(
			"録画の長さを読み込めていません",
		);
	});
});
