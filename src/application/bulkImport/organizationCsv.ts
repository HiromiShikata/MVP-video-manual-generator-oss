import { validateTenantUniqueName } from "../../domain/shared/TenantUniqueName";
import type { BulkValidationOutcome } from "./bulkImportTypes";
import { rowError, validateRows } from "./validation";

export const organizationCsvColumns = ["organizationName"] as const;

export function validateOrganizationCsv(input: {
	csvText: string;
	existingOrganizationNames: readonly string[];
}): BulkValidationOutcome<{ organizationName: string }> {
	const seen = new Set<string>();
	return validateRows(
		input.csvText,
		organizationCsvColumns,
		(values) => {
			const result = validateTenantUniqueName({
				label: "組織名",
				name: values.organizationName,
				existingNames: input.existingOrganizationNames,
			});
			if (result.status === "error")
				return {
					errors: [
						rowError(
							"organizationName",
							result.error.code,
							result.error.message,
						),
					],
				};
			if (seen.has(result.name))
				return {
					errors: [
						rowError(
							"organizationName",
							"duplicateInFile",
							"ファイル内で重複しています",
						),
					],
				};
			seen.add(result.name);
			return {
				record: { organizationName: result.name },
				errors: [],
			};
		},
		["organizationName"],
	);
}
