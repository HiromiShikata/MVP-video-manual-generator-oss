export const maxBulkRows = 100;
export type BulkFileErrorCode =
	| "emptyFile"
	| "missingColumns"
	| "unknownColumns"
	| "duplicateColumns"
	| "tooManyRows";
export type BulkFileError = {
	code: BulkFileErrorCode;
	message: string;
	columns?: string[];
};
export type BulkRowErrorCode =
	| "required"
	| "invalidFormat"
	| "duplicateInDatabase"
	| "duplicateInFile"
	| "unknownOrganization"
	| "unknownPosition"
	| "unknownRole"
	| "roleNotAssignable"
	| "membershipCountMismatch"
	| "duplicateMembership"
	| "passwordTooShort"
	| "tooLong";
export type BulkRowError = {
	column: string;
	code: BulkRowErrorCode;
	message: string;
};
export type BulkRowResult = {
	rowNumber: number;
	status: "valid" | "error";
	errors: BulkRowError[];
	displayValues: Record<string, string>;
};
export type BulkValidationOutcome<T> = {
	fileErrors: BulkFileError[];
	rows: BulkRowResult[];
	records: T[];
};
