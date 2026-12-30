import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WorkSkillMapPanel } from "./WorkSkillMapPanel";

const skills = [{ skillId: "skill-1", skillName: "請求書の登録" }];

describe("WorkSkillMapPanel", () => {
	it("disables the add action while no work is selected", () => {
		render(
			<WorkSkillMapPanel
				onSubmit={() => undefined}
				selectedWorkCount={0}
				skills={skills}
			/>,
		);
		expect(
			screen.getByRole("button", { name: "スキルマップに追加" }),
		).toBeDisabled();
	});

	it("adds the selected works to an existing skill", () => {
		const onSubmit = vi.fn();
		render(
			<WorkSkillMapPanel
				onSubmit={onSubmit}
				selectedWorkCount={2}
				skills={skills}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "スキルマップに追加" }));
		fireEvent.change(screen.getByLabelText("スキル"), {
			target: { value: "skill-1" },
		});
		fireEvent.click(screen.getByRole("button", { name: "追加" }));
		expect(onSubmit).toHaveBeenCalledWith({
			kind: "existing",
			skillId: "skill-1",
		});
	});

	it("creates a new skill with the trimmed typed name", () => {
		const onSubmit = vi.fn();
		render(
			<WorkSkillMapPanel
				onSubmit={onSubmit}
				selectedWorkCount={1}
				skills={skills}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "スキルマップに追加" }));
		fireEvent.change(screen.getByLabelText("スキル"), {
			target: { value: "new" },
		});
		expect(screen.getByRole("button", { name: "追加" })).toBeDisabled();
		fireEvent.change(screen.getByLabelText("スキル名"), {
			target: { value: "  経費精算  " },
		});
		fireEvent.click(screen.getByRole("button", { name: "追加" }));
		expect(onSubmit).toHaveBeenCalledWith({
			kind: "new",
			skillName: "経費精算",
		});
	});

	it("shows the error message when the add fails", () => {
		render(
			<WorkSkillMapPanel
				errorMessage="追加できませんでした"
				onSubmit={() => undefined}
				selectedWorkCount={1}
				skills={skills}
			/>,
		);
		expect(screen.getByRole("alert")).toHaveTextContent("追加できませんでした");
	});
});
