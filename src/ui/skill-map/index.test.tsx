import { describe, expect, it } from "vitest";
import { organizationIdOfSearch, skillMapPathWithOrganization } from "./index";

describe("skill map URL and organization helpers", () => {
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
});
