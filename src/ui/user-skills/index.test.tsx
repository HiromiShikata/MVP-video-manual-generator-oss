import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UserSkillsScreen } from "./index";

describe("user skills screen", () => {
	afterEach(() => vi.restoreAllMocks());

	it("shows a Japanese sentence when loading fails", async () => {
		vi.spyOn(globalThis, "fetch").mockRejectedValue(
			new TypeError("Failed to fetch"),
		);

		render(<UserSkillsScreen userId="user-1" />);

		await waitFor(() =>
			expect(
				screen.getByText(
					"通信に失敗しました。通信環境を確かめて、もう一度操作してください。",
				),
			).toBeInTheDocument(),
		);
		expect(screen.queryByText("Failed to fetch")).not.toBeInTheDocument();
	});
});
