import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ManualListPanel } from "./ManualListPanel";

describe("ManualListPanel", () => {
	it("frames the manual list as one bordered list like the other screens' tables", () => {
		render(
			<ManualListPanel
				items={[{ manualId: "manual-a", workName: "支払処理" }]}
				selectedManualId={null}
				onSelect={vi.fn()}
			/>,
		);
		expect(
			screen.getByRole("navigation", { name: "マニュアル一覧" }),
		).toHaveClass("rounded-md", "border", "bg-white");
	});

	it("marks the selected manual with the light selection colour used by other lists", () => {
		render(
			<ManualListPanel
				items={[
					{ manualId: "manual-a", workName: "支払処理" },
					{ manualId: "manual-b", workName: "請求処理" },
				]}
				selectedManualId="manual-a"
				onSelect={vi.fn()}
			/>,
		);
		const selected = screen.getByRole("button", { name: "支払処理" });
		expect(selected).toHaveClass("bg-neutral-100");
		expect(selected).not.toHaveClass("bg-black");
	});

	it("shows tenant manuals and reports the selected manual", () => {
		const onSelect = vi.fn();
		render(
			<ManualListPanel
				items={[
					{ manualId: "manual-a", workName: "支払処理" },
					{ manualId: "manual-b", workName: "請求処理" },
				]}
				selectedManualId="manual-a"
				onSelect={onSelect}
			/>,
		);
		expect(
			screen.getByRole("navigation", { name: "マニュアル一覧" }),
		).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "支払処理" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		fireEvent.click(screen.getByRole("button", { name: "請求処理" }));
		expect(onSelect).toHaveBeenCalledWith("manual-b");
	});
});
