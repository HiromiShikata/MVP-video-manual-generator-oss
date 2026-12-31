import { describe, expect, it } from "vitest";
import {
	organizationCsvColumns,
	validateOrganizationCsv,
} from "./organizationCsv";

const validate = (
	csvText: string,
	existingOrganizationNames: readonly string[] = [],
) => validateOrganizationCsv({ csvText, existingOrganizationNames });

describe("validateOrganizationCsv", () => {
	it("validates the exact header and records trimmed values", () => {
		const result = validate("organizationName\n Sales \nSupport");
		expect(organizationCsvColumns).toEqual(["organizationName"]);
		expect(result).toEqual({
			fileErrors: [],
			rows: [
				{
					rowNumber: 1,
					status: "valid",
					errors: [],
					displayValues: { organizationName: "Sales" },
				},
				{
					rowNumber: 2,
					status: "valid",
					errors: [],
					displayValues: { organizationName: "Support" },
				},
			],
			records: [{ organizationName: "Sales" }, { organizationName: "Support" }],
		});
	});
	it("accepts a header-only file and rejects an empty file", () => {
		expect(validate("organizationName")).toEqual({
			fileErrors: [],
			rows: [],
			records: [],
		});
		expect(validate("\n\r\n").fileErrors).toEqual([
			expect.objectContaining({ code: "emptyFile" }),
		]);
	});
	it.each([
		["   ", "required"],
		["Sales", "duplicateInDatabase"],
		["Sales\nSales", "duplicateInFile"],
	])("reports %s as %s", (value, code) => {
		const result = validate(
			`organizationName\n${value}`,
			value === "Sales" ? ["Sales"] : [],
		);
		expect(result.rows.at(-1)?.errors).toEqual([
			expect.objectContaining({ column: "organizationName", code }),
		]);
		expect(result.records).toEqual([]);
	});
	it("reports header errors, lists missing columns, and caps data rows at 100", () => {
		const rows = Array.from({ length: 101 }, (_, index) => `Org ${index}`).join(
			"\n",
		);
		expect(validate(`organizationName,extra\n${rows}`).fileErrors).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ code: "unknownColumns", columns: ["extra"] }),
			]),
		);
		expect(validate("wrong").fileErrors).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					code: "missingColumns",
					columns: ["organizationName"],
				}),
				expect.objectContaining({ code: "unknownColumns", columns: ["wrong"] }),
			]),
		);
		expect(
			validate("organizationName,organizationName\nSales").fileErrors,
		).toEqual([expect.objectContaining({ code: "duplicateColumns" })]);
		expect(validate(`organizationName\n${rows}`).fileErrors).toEqual([
			expect.objectContaining({ code: "tooManyRows" }),
		]);
		expect(
			validate(
				`organizationName\n${Array.from({ length: 100 }, (_, index) => `Org ${index}`).join("\n")}`,
			).fileErrors,
		).toEqual([]);
	});
});
