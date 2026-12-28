import { describe, expect, it } from "vitest";
import type { Organization } from "./Organization";

describe("organization", () => {
	it("represents an organization", () => {
		const organization: Organization = {
			organizationId: "organization-1",
			tenantId: "tenant-1",
			organizationName: "Operations",
		};

		expect(organization).toEqual({
			organizationId: "organization-1",
			tenantId: "tenant-1",
			organizationName: "Operations",
		});
	});
});
