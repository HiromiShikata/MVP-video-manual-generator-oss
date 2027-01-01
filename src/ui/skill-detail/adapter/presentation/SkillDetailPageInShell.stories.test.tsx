import { composeStories } from "@storybook/react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import * as stories from "./SkillDetailPageInShell.stories";

const { SkillDetail } = composeStories(stories);

describe("SkillDetailPage in shell story", () => {
	it("shows the organization change button", () => {
		render(<SkillDetail />);

		expect(
			screen.getByRole("button", { name: "部署を変更" }),
		).toBeInTheDocument();
	});
});
