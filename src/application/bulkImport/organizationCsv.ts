import type { BulkValidationOutcome } from "./bulkImportTypes";
import { rowError, validateRows } from "./validation";
export const organizationCsvColumns = ["organizationName"] as const;
export function validateOrganizationCsv(input: {
	csvText: string;
	existingOrganizationNames: readonly string[];
}): BulkValidationOutcome<{ organizationName: string }> {
	const seen = new Set<string>();
	const existing = new Set(input.existingOrganizationNames);
	return validateRows(
		input.csvText,
		organizationCsvColumns,
		(values) => {
			const name = values.organizationName.trim();
			const errors = name
				? []
				: [rowError("organizationName", "required", "組織名は必須です")];
			if (name && existing.has(name))
				errors.push(
					rowError(
						"organizationName",
						"duplicateInDatabase",
						"同じ組織名が登録済みです",
					),
				);
			else if (name && seen.has(name))
				errors.push(
					rowError(
						"organizationName",
						"duplicateInFile",
						"ファイル内で重複しています",
					),
				);
			if (name) seen.add(name);
			return {
				record: errors.length ? undefined : { organizationName: name },
				errors,
			};
		},
		["organizationName"],
	);
}
