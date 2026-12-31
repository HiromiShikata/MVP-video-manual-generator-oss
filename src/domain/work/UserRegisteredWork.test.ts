import { describe, expect, it } from "vitest";
import type { TenantId, UserId } from "../shared/ids";
import { createUserRegisteredWork } from "./UserRegisteredWork";

const tenantId = "tenant-1" as TenantId;
const registeredByUserId = "user-1" as UserId;

describe("createUserRegisteredWork", () => {
	it.each([
		{
			name: "keeps a name with surrounding spaces trimmed",
			workName: "  Prepare report  ",
			expectedName: "Prepare report",
		},
		{
			name: "accepts a single character name",
			workName: "A",
			expectedName: "A",
		},
	])("$name", ({ workName, expectedName }) => {
		expect(
			createUserRegisteredWork({
				workId: "work-1",
				tenantId,
				workName,
				registeredByUserId,
			}),
		).toEqual({
			status: "ok",
			work: {
				workId: "work-1",
				tenantId,
				workName: expectedName,
				workOrigin: "userRegistration",
				registeredByUserId,
			},
		});
	});

	it.each(["", " ", "\n\t"])("rejects a blank name %j", (workName) => {
		expect(
			createUserRegisteredWork({
				workId: "work-1",
				tenantId,
				workName,
				registeredByUserId,
			}),
		).toEqual({
			status: "error",
			reason: "emptyWorkName",
		});
	});
});
