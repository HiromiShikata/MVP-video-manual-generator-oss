import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EditedVideoRenderPanel } from "./EditedVideoRenderPanel";

describe("EditedVideoRenderPanel", () => {
	it("allows rendering only when an edit exists and reports progress", () => {
		const onRender = vi.fn();
		const { rerender } = render(
			<EditedVideoRenderPanel
				status="idle"
				canRender={false}
				errorMessage={null}
				onRender={onRender}
			/>,
		);
		expect(
			screen.getByRole("button", { name: "編集した動画を作る" }),
		).toBeDisabled();
		rerender(
			<EditedVideoRenderPanel
				status="rendering"
				canRender
				onRender={onRender}
				errorMessage={null}
			/>,
		);
		expect(screen.getByRole("status")).toHaveTextContent("描画中");
		expect(
			screen.getByRole("button", { name: "編集した動画を作る" }),
		).toBeDisabled();
	});

	it("starts rendering and displays a save failure", () => {
		const onRender = vi.fn();
		const { rerender } = render(
			<EditedVideoRenderPanel
				status="idle"
				canRender
				errorMessage={null}
				onRender={onRender}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "編集した動画を作る" }));
		expect(onRender).toHaveBeenCalledTimes(1);
		rerender(
			<EditedVideoRenderPanel
				status="failed"
				canRender
				errorMessage="保存できません"
				onRender={onRender}
			/>,
		);
		expect(screen.getByRole("alert")).toHaveTextContent("保存できません");
	});
});
