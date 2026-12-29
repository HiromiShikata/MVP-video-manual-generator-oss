import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LoginPage } from "./LoginPage";

describe("LoginPage password reset link", () => {
	it.each([
		{ enabled: true, count: 1 },
		{ enabled: false, count: 0 },
	])("shows the link according to the flag", ({ enabled, count }) => {
		render(
			<LoginPage enabledFeatureFlags={enabled ? ["password-reset"] : []} />,
		);
		expect(
			screen.queryAllByRole("link", { name: "パスワードを忘れた場合" }),
		).toHaveLength(count);
		if (enabled)
			expect(
				screen.getByRole("link", { name: "パスワードを忘れた場合" }),
			).toHaveAttribute("href", "/password-reset");
	});
});
