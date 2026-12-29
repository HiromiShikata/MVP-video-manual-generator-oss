import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../../components/ui/button";

describe("Button default variant", () => {
	it("takes its colours from the action tokens so the brand theme applies", () => {
		render(<Button>送信</Button>);
		const button = screen.getByRole("button", { name: "送信" });
		expect(button.className).toContain("bg-action");
		expect(button.className).toContain("hover:bg-action-hover");
	});
});
