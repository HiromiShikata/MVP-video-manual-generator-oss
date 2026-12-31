import { describe, expect, it } from "vitest";
import { positionCsvColumns, validatePositionCsv } from "./positionCsv";

const validate = (
	csvText: string,
	existingPositionNames: readonly string[] = [],
) => validatePositionCsv({ csvText, existingPositionNames });

describe("validatePositionCsv", () => {
	it("validates rows, trims values, and starts rowNumber at one", () => {
		const result = validate("positionName,positionRank\n Lead , 3 ");
		expect(positionCsvColumns).toEqual(["positionName", "positionRank"]);
		expect(result.rows[0]).toEqual({
			rowNumber: 1,
			status: "valid",
			errors: [],
			displayValues: { positionName: "Lead", positionRank: "3" },
		});
		expect(result.records).toEqual([{ positionName: "Lead", positionRank: 3 }]);
	});
	it.each([
		["\n3", "positionRank", "required"],
		["Lead\n3", "positionRank", "required"],
		["Lead,x", "positionRank", "invalidFormat"],
		["Lead,-1", "positionRank", "invalidFormat"],
		["Lead,1.5", "positionRank", "invalidFormat"],
	])("reports %s with %s on %s", (row, column, code) => {
		const result = validate(`positionName,positionRank\n${row}`);
		expect(result.rows[0]?.errors).toEqual([
			expect.objectContaining({ column, code }),
		]);
		expect(result.records).toEqual([]);
	});
	it("reports duplicate database and file names and all file errors", () => {
		expect(
			validate("positionName,positionRank\nLead,1", ["Lead"]).rows[0]?.errors,
		).toEqual([expect.objectContaining({ code: "duplicateInDatabase" })]);
		expect(
			validate("positionName,positionRank\nLead,1\nLead,2").rows[1]?.errors,
		).toEqual([expect.objectContaining({ code: "duplicateInFile" })]);
		expect(
			validate("positionName,positionRank,extra\nLead,1").fileErrors,
		).toEqual([
			expect.objectContaining({ code: "unknownColumns", columns: ["extra"] }),
		]);
		expect(validate("positionName\nLead").fileErrors).toEqual([
			expect.objectContaining({
				code: "missingColumns",
				columns: ["positionRank"],
			}),
		]);
		expect(
			validate("positionName,positionRank,positionRank\nLead,1,1").fileErrors,
		).toEqual([expect.objectContaining({ code: "duplicateColumns" })]);
		expect(validate("\n").fileErrors).toEqual([
			expect.objectContaining({ code: "emptyFile" }),
		]);
		expect(
			validate(
				`positionName,positionRank\n${Array.from({ length: 101 }, (_, index) => `P${index},1`).join("\n")}`,
			).fileErrors,
		).toEqual([expect.objectContaining({ code: "tooManyRows" })]);
	});
});
