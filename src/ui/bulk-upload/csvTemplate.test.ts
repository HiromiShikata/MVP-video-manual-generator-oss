import { describe, expect, it } from "vitest";
import { buildCsvTemplate, bulkTemplateFileName } from "./csvTemplate";

describe("CSV templates", () => {
	it("builds a UTF-8 BOM header with CRLF", () =>
		expect(buildCsvTemplate(["displayName", "loginEmail"])).toBe(
			"\uFEFFdisplayName,loginEmail\r\n",
		));
	it("uses the three prescribed file names", () =>
		expect(bulkTemplateFileName).toEqual({
			users: "users-template.csv",
			organizations: "organizations-template.csv",
			positions: "positions-template.csv",
		}));
});
