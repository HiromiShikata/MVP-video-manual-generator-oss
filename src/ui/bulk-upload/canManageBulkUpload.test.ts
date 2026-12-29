import { describe, expect, it } from "vitest";
import { canManageBulkUpload } from "./canManageBulkUpload";

describe("canManageBulkUpload", () => {
	it.each([
		["Owner", "tenantAdministrator", [], true],
		["superUser", "superUser", [], true],
		["role with registerUser only", "tenantDefined", ["registerUser"], true],
		[
			"role with shareKnowledge only",
			"tenantDefined",
			["shareKnowledge"],
			false,
		],
		["no roles", "tenantDefined", [], false],
	] as const)("%s", (_name, roleKind, permissionCodes, expected) => {
		expect(
			canManageBulkUpload({
				roleKind,
				permissionCodes: [...permissionCodes],
			}),
		).toBe(expected);
	});
});
