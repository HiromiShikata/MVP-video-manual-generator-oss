import { describe, expect, it } from "vitest";
import { userCsvColumns, validateUserCsv } from "./userCsv";

const input = (csvText: string, overrides: Record<string, unknown> = {}) =>
	validateUserCsv({
		csvText,
		existingLoginEmails: [],
		roles: [
			{ roleId: "role-admin", roleName: "Admin" },
			{ roleId: "role-member", roleName: "Member" },
		],
		tenantRoleNames: ["Admin", "Member"],
		organizations: [{ organizationId: "org-1", organizationName: "Sales" }],
		positions: [{ positionId: "position-1", positionName: "Lead" }],
		...overrides,
	});
const row = (values: string[]) =>
	`${userCsvColumns.join(",")}\n${values.join(",")}`;
const validRow = (organizationName = "Sales", positionName = "Lead") =>
	row([
		"Alice",
		"alice@example.com",
		"12345678",
		"Member",
		organizationName,
		positionName,
	]);

describe("validateUserCsv", () => {
	it("reports required fields and every file error shape", () => {
		const missingValues = input(row(["", "", "", "", "", ""]));
		expect(missingValues.rows[0]?.errors).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ column: "displayName", code: "required" }),
				expect.objectContaining({ column: "loginEmail", code: "required" }),
				expect.objectContaining({ column: "password", code: "required" }),
				expect.objectContaining({ column: "roleName", code: "required" }),
			]),
		);
		expect(input("userCsvColumns").fileErrors).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ code: "missingColumns" }),
			]),
		);
		expect(
			input(`${userCsvColumns.join(",")},extra\n${",,,,,,"}`).fileErrors,
		).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ code: "unknownColumns" }),
			]),
		);
		expect(
			input(`${userCsvColumns.join(",")},${userCsvColumns[0]}\n${",,,,,,,"}`)
				.fileErrors,
		).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ code: "duplicateColumns" }),
			]),
		);
		expect(input("\n").fileErrors).toEqual([
			expect.objectContaining({ code: "emptyFile" }),
		]);
		expect(
			input(
				`${userCsvColumns.join(",")}\n${Array.from({ length: 101 }, () => ",,,,,").join("\n")}`,
			).fileErrors,
		).toEqual([expect.objectContaining({ code: "tooManyRows" })]);
	});
	it("creates memberships by splitting equal semicolon lists and permits empty membership", () => {
		const distinctMemberships = {
			organizations: [
				{ organizationId: "org-1", organizationName: "Sales" },
				{ organizationId: "org-2", organizationName: "Lead" },
			],
			positions: [
				{ positionId: "position-1", positionName: "Lead" },
				{ positionId: "position-2", positionName: "Sales" },
			],
		};
		expect(
			input(validRow("Sales;Lead", "Lead;Sales"), distinctMemberships)
				.records[0]?.memberships,
		).toEqual([
			{ organizationId: "org-1", positionId: "position-1" },
			{ organizationId: "org-2", positionId: "position-2" },
		]);
		expect(input(validRow("", "")).records[0]?.memberships).toEqual([]);
	});
	it.each([
		["Sales;Sales", "Lead", "membershipCountMismatch", "organizationName"],
		["Missing", "Lead", "unknownOrganization", "organizationName"],
		["Sales", "Missing", "unknownPosition", "positionName"],
		["Sales;", "Lead;Lead", "required", "organizationName"],
	])(
		"reports membership error %s",
		(organizations, positions, code, column) => {
			const result = input(validRow(organizations, positions));
			expect(result.rows[0]?.errors).toEqual(
				expect.arrayContaining([expect.objectContaining({ column, code })]),
			);
			expect(result.records).toEqual([]);
		},
	);
	it("distinguishes unknown and non-assignable roles and rejects duplicate memberships", () => {
		expect(
			input(validRow(), { roles: [{ roleId: "other", roleName: "Other" }] })
				.rows[0]?.errors,
		).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ code: "roleNotAssignable" }),
			]),
		);
		expect(
			input(row(["Alice", "alice@example.com", "12345678", "Missing", "", ""]))
				.rows[0]?.errors,
		).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ code: "unknownRole" }),
			]),
		);
		expect(input(validRow("Sales;Sales", "Lead;Lead")).rows[0]?.errors).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ code: "duplicateMembership" }),
			]),
		);
	});
	it.each([
		["1234567", "passwordTooShort"],
		["12345678", undefined],
	])("enforces the eight-character password boundary", (password, code) => {
		const result = input(
			row(["Alice", "alice@example.com", password, "Member", "", ""]),
		);
		if (code)
			expect(result.rows[0]?.errors).toEqual(
				expect.arrayContaining([expect.objectContaining({ code })]),
			);
		else expect(result.records).toHaveLength(1);
	});
	it("validates email format and case-insensitive duplicate login email", () => {
		expect(
			input(row(["Alice", "not-an-email", "12345678", "Member", "", ""]))
				.rows[0]?.errors,
		).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ code: "invalidFormat" }),
			]),
		);
		expect(
			input(validRow(), { existingLoginEmails: ["ALICE@EXAMPLE.COM"] }).rows[0]
				?.errors,
		).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ code: "duplicateInDatabase" }),
			]),
		);
		expect(
			input(
				`${userCsvColumns.join(",")}\nAlice,a@example.com,12345678,Member,,\nBob,A@EXAMPLE.COM,12345678,Member,,`,
			).rows[1]?.errors,
		).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ code: "duplicateInFile" }),
			]),
		);
	});
});
