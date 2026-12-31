// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ManualListPanel } from "./ManualListPanel";

afterEach(cleanup);

const failedItem = {
	workId: "work-1",
	workName: "経費精算",
	message: "もう一度作ってください。",
	generating: false,
};

const renderPanel = (generating: boolean) => {
	const onRetry = vi.fn();
	render(
		<ManualListPanel
			failedItems={[{ ...failedItem, generating }]}
			items={[]}
			onRetry={onRetry}
			onSelect={() => undefined}
			selectedManualId={null}
		/>,
	);
	return onRetry;
};

describe("ManualListPanel failed works", () => {
	it("shows the work, the mark, the reason and the retry button", () => {
		const onRetry = renderPanel(false);

		expect(screen.getByText("経費精算")).toBeTruthy();
		expect(screen.getByText("作成に失敗")).toBeTruthy();
		expect(screen.getByText("もう一度作ってください。")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "もう一度作る" }));
		expect(onRetry).toHaveBeenCalledWith("work-1");
	});

	it("disables the button while generating", () => {
		const onRetry = renderPanel(true);

		const button = screen.getByRole("button", { name: "作成中" });
		fireEvent.click(button);
		expect((button as HTMLButtonElement).disabled).toBe(true);
		expect(onRetry).not.toHaveBeenCalled();
	});
});
