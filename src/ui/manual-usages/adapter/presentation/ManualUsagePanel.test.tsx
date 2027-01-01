import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ManualUsageApiError } from "../../domain/manualUsageApiError";
import {
	ManualUsagePanel,
	type ManualUsagePanelProperties,
} from "./ManualUsagePanel";
import {
	sampleManualUsageSource,
	sampleManualUsageSummary,
	sampleNoStuckManualUsageSummary,
} from "./manualUsageSamples";

const baseProps: ManualUsagePanelProperties = {
	summary: sampleManualUsageSummary,
	loading: false,
	loadError: null,
	source: sampleManualUsageSource,
	recording: false,
	recordError: null,
	onRecord: () => undefined,
};

describe("ManualUsagePanel", () => {
	it.each([
		{ label: "読了", value: "12 名" },
		{ label: "使った人", value: "5 名" },
		{ label: "使った回数", value: "9 回" },
		{ label: "最も多いつまずき", value: "手順 3（4回）" },
	])("shows $label as $value", ({ label, value }) => {
		render(<ManualUsagePanel {...baseProps} />);
		const term = screen.getByText(label);
		expect(term.nextElementSibling?.textContent).toBe(value);
	});

	it("shows none as the most frequent stuck step when no one got stuck", () => {
		render(
			<ManualUsagePanel
				{...baseProps}
				summary={sampleNoStuckManualUsageSummary}
			/>,
		);
		expect(
			screen.getByText("最も多いつまずき").nextElementSibling?.textContent,
		).toBe("なし");
	});

	it("records a completed usage when できた is pressed", () => {
		const onRecord = vi.fn();
		render(<ManualUsagePanel {...baseProps} onRecord={onRecord} />);
		fireEvent.click(screen.getByRole("button", { name: "できた" }));
		expect(onRecord).toHaveBeenCalledWith({
			usageResult: "completed",
			stuckStepNumber: null,
		});
	});

	it("keeps つまずいた disabled until a step is chosen, then records that step", () => {
		const onRecord = vi.fn();
		render(<ManualUsagePanel {...baseProps} onRecord={onRecord} />);
		const stuckButton = screen.getByRole("button", { name: "つまずいた" });
		expect(stuckButton.hasAttribute("disabled")).toBe(true);
		fireEvent.change(screen.getByLabelText("つまずいた手順"), {
			target: { value: "2" },
		});
		expect(stuckButton.hasAttribute("disabled")).toBe(false);
		fireEvent.click(stuckButton);
		expect(onRecord).toHaveBeenCalledWith({
			usageResult: "stuck",
			stuckStepNumber: 2,
		});
	});

	it.each([
		{
			name: "disables the record button while recording",
			props: { recording: true },
			expectedDisabled: true,
		},
		{
			name: "disables the record button when no version exists",
			props: { source: { latestVersionNumber: null, steps: [] } },
			expectedDisabled: true,
		},
		{
			name: "enables the record button when a version exists",
			props: {},
			expectedDisabled: false,
		},
	])("$name", ({ props, expectedDisabled }) => {
		render(<ManualUsagePanel {...baseProps} {...props} />);
		expect(
			screen.getByRole("button", { name: "できた" }).hasAttribute("disabled"),
		).toBe(expectedDisabled);
	});

	it("shows the record error as an alert", () => {
		render(
			<ManualUsagePanel
				{...baseProps}
				recordError={
					new Error("このマニュアルの利用を記録する権限がありません")
				}
			/>,
		);
		expect(screen.getByRole("alert").textContent).toBe(
			"このマニュアルの利用を記録する権限がありません",
		);
	});

	it("hides the record controls when loading failed", () => {
		render(
			<ManualUsagePanel
				{...baseProps}
				summary={null}
				source={null}
				loadError={new Error("通信に失敗しました")}
			/>,
		);
		expect(screen.queryByRole("button", { name: "できた" })).toBeNull();
		expect(screen.queryByRole("button", { name: "つまずいた" })).toBeNull();
	});

	it("gives the reason when no version is published", () => {
		render(
			<ManualUsagePanel
				{...baseProps}
				source={{ latestVersionNumber: null, steps: [] }}
			/>,
		);
		expect(
			screen.getByText("公開された版がないため記録できません"),
		).toBeTruthy();
	});

	it("disables recording after a permission error", () => {
		render(
			<ManualUsagePanel
				{...baseProps}
				recordError={
					new ManualUsageApiError(
						403,
						"このマニュアルの利用を記録する権限がありません",
					)
				}
			/>,
		);
		expect(
			screen.getByRole("button", { name: "できた" }).hasAttribute("disabled"),
		).toBe(true);
		expect(screen.getByRole("combobox").hasAttribute("disabled")).toBe(true);
	});
});
