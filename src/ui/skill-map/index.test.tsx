import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sampleOrganizations } from "./adapter/presentation/skillMapSamples";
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

	it("uses selectedOrganizationId from the response when the URL has no organization", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(
				JSON.stringify({
					selectedOrganizationId: "org-accounting",
					skills: [],
					people: [],
					organizations: sampleOrganizations,
					canManageProficiency: false,
					canExportProficiency: false,
				}),
				{ status: 200, headers: { "content-type": "application/json" } },
			),
		);
		render(<SkillMapScreen onSelectSkill={vi.fn()} />);

		await waitFor(() =>
			expect(screen.getByRole("button", { name: "経理部" })).toHaveAttribute(
				"aria-pressed",
				"true",
			),
		);
	});

	it("keeps the selected organization after the screen is remounted", async () => {
		const initialUrl = window.location.href;
		vi.spyOn(globalThis, "fetch").mockImplementation(
			async () =>
				new Response(
					JSON.stringify({
						selectedOrganizationId: "org-general",
						skills: [],
						people: [],
						organizations: sampleOrganizations,
						canManageProficiency: false,
						canExportProficiency: false,
					}),
					{ status: 200, headers: { "content-type": "application/json" } },
				),
		);

		const firstScreen = render(<SkillMapScreen onSelectSkill={vi.fn()} />);
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "総務部" })).toBeVisible(),
		);
		fireEvent.click(screen.getByRole("button", { name: "経理部" }));
		expect(window.location.search).toBe("?organizationId=org-accounting");

		firstScreen.unmount();
		render(<SkillMapScreen onSelectSkill={vi.fn()} />);
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "経理部" })).toHaveAttribute(
				"aria-pressed",
				"true",
			),
		);
		window.history.replaceState({}, "", initialUrl);
	});
});
