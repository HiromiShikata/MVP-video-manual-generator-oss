import { describe, expect, it } from "vitest";
import type { Tenant } from "./Tenant";

describe("tenant", () => {
	it("represents a tenant", () => {
		const tenant: Tenant = {
			tenantId: "tenant-1",
			tenantName: "Example tenant",
		};

		expect(tenant).toEqual({
			tenantId: "tenant-1",
			tenantName: "Example tenant",
		});
	});
});
