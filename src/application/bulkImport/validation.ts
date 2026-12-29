import {
	type BulkFileError,
	type BulkRowError,
	type BulkRowResult,
	type BulkValidationOutcome,
	maxBulkRows,
} from "./bulkImportTypes";
import { parseCsv } from "./parseCsv";
export const validateRows = <T>(
	text: string,
	columns: readonly string[],
	validate: (
		values: Record<string, string>,
		rowNumber: number,
	) => { record?: T; errors: BulkRowError[] },
	displayColumns: readonly string[],
): BulkValidationOutcome<T> => {
	const parsed = parseCsv(text);
	if (parsed.length === 0)
		return {
			fileErrors: [{ code: "emptyFile", message: "CSVファイルが空です" }],
			rows: [],
			records: [],
		};
	const header = parsed[0].map((value) => value.trim());
	const fileErrors: BulkFileError[] = [];
	const missing = columns.filter((column) => !header.includes(column));
	const unknown = header.filter((column) => !columns.includes(column));
	if (missing.length)
		fileErrors.push({
			code: "missingColumns",
			message: "必須列がありません",
			columns: missing,
		});
	if (unknown.length)
		fileErrors.push({
			code: "unknownColumns",
			message: "不明な列があります",
			columns: unknown,
		});
	if (new Set(header).size !== header.length)
		fileErrors.push({
			code: "duplicateColumns",
			message: "列が重複しています",
		});
	const data = parsed.slice(1);
	if (data.length > maxBulkRows)
		return {
			fileErrors: [
				...fileErrors,
				{ code: "tooManyRows", message: "行数が上限を超えています" },
			],
			rows: [],
			records: [],
		};
	if (fileErrors.length) return { fileErrors, rows: [], records: [] };
	const rows: BulkRowResult[] = [];
	const records: T[] = [];
	for (let index = 0; index < data.length; index += 1) {
		const values = Object.fromEntries(
			columns.map((column) => [
				column,
				data[index][header.indexOf(column)] ?? "",
			]),
		) as Record<string, string>;
		const result = validate(values, index + 1);
		rows.push({
			rowNumber: index + 1,
			status: result.errors.length ? "error" : "valid",
			errors: result.errors,
			displayValues: Object.fromEntries(
				displayColumns.map((column) => [column, (values[column] ?? "").trim()]),
			),
		});
		if (result.record !== undefined) records.push(result.record);
	}
	return {
		fileErrors,
		rows,
		records: rows.some((row) => row.status === "error") ? [] : records,
	};
};
export const rowError = (
	column: string,
	code: BulkRowError["code"],
	message: string,
): BulkRowError => ({ column, code, message });
