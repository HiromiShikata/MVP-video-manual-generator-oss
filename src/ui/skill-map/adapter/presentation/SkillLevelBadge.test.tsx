import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SkillLevelBadge } from "./SkillLevelBadge";

describe("SkillLevelBadge", () => {
	it("shows the level number and name for a confirmed level", () => {
		render(<SkillLevelBadge level={3} showName />);

		expect(screen.getByLabelText("確認済み 3 一人で実施")).toHaveTextContent(
			"3一人で実施",
		);
	});

	it("marks a candidate with its kind and the candidate suffix", () => {
		render(<SkillLevelBadge level={2} kind="candidate" showName />);

		const badge = screen.getByLabelText("候補 2 支援を受けて実施");
		expect(badge).toHaveAttribute("data-skill-level-kind", "candidate");
		expect(badge).toHaveTextContent("支援を受けて実施（候補）");
	});

	it("hides the name when showName is off", () => {
		render(<SkillLevelBadge level={4} />);

		expect(screen.queryByText("指導できる")).not.toBeInTheDocument();
		expect(screen.getByText("4")).toBeInTheDocument();
	});
});
