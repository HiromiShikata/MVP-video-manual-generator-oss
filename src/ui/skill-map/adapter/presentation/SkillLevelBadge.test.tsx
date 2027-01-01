import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SkillLevelBadge } from "./SkillLevelBadge";

describe("SkillLevelBadge", () => {
	it("shows only the level name for a confirmed level", () => {
		render(<SkillLevelBadge level={3} />);

		const badge = screen.getByLabelText("確認済み 一人でできる");
		expect(badge).toHaveTextContent(/^一人でできる$/);
		expect(badge).toHaveAttribute("data-skill-level-kind", "confirmed");
	});

	it("marks a candidate as not yet confirmed by a supervisor", () => {
		render(<SkillLevelBadge level={2} kind="candidate" />);

		const badge = screen.getByLabelText("確認前 教えればできる");
		expect(badge).toHaveAttribute("data-skill-level-kind", "candidate");
		expect(badge).toHaveTextContent(/^教えればできる$/);
	});

	it("never prints a level digit", () => {
		const { container } = render(<SkillLevelBadge level={4} />);

		expect(container.textContent).toBe("指導できる");
	});
});
