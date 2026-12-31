import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	organizationIdOfSearch,
	SkillMapScreen,
	skillMapPathWithOrganization,
} from "./index";

describe("skill map URL and organization helpers", () => {
	afterEach(() => vi.restoreAllMocks());

	it.each([
		{ search: "", expected: null },
		{ search: "?organizationId=", expected: null },
		{ search: "?organizationId=org-general", expected: "org-general" },
	])("reads organizationId from '$search'", ({ search, expected }) => {
		expect(organizationIdOfSearch(search)).toBe(expected);
	});

	it.each([
		{ organizationId: null, expected: "/skills" },
		{ organizationId: "org a", expected: "/skills?organizationId=org%20a" },
	])("builds the path for $organizationId", ({ organizationId, expected }) => {
		expect(skillMapPathWithOrganization(organizationId)).toBe(expected);
	});

	it("shows a Japanese sentence when loading fails", async () => {
		vi.spyOn(globalThis, "fetch").mockRejectedValue(
			new TypeError("Failed to fetch"),
		);

		render(<SkillMapScreen onSelectSkill={vi.fn()} />);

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
