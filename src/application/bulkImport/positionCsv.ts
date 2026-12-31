import { validateTenantUniqueName } from "../../domain/shared/TenantUniqueName";
import type { BulkRowError, BulkValidationOutcome } from "./bulkImportTypes";
import { rowError, validateRows } from "./validation";

export const positionCsvColumns = ["positionName", "positionRank"] as const;

export function validatePositionCsv(input: {
	csvText: string;
	existingPositionNames: readonly string[];
}): BulkValidationOutcome<{ positionName: string; positionRank: number }> {
	const seen = new Set<string>();
	return validateRows(
		input.csvText,
		positionCsvColumns,
		(values) => {
			const errors: BulkRowError[] = [];
			const nameResult = validateTenantUniqueName({
				label: "役職名",
				name: values.positionName,
				existingNames: input.existingPositionNames,
			});
			let name = "";
			if (nameResult.status === "error")
				errors.push(
					rowError(
						"positionName",
						nameResult.error.code,
						nameResult.error.message,
					),
				);
			else if (seen.has(nameResult.name))
				errors.push(
					rowError(
						"positionName",
						"duplicateInFile",
						"ファイル内で重複しています",
					),
				);
			else {
				name = nameResult.name;
				seen.add(name);
			}
			const rank = values.positionRank.trim();
			if (!rank)
				errors.push(rowError("positionRank", "required", "順位は必須です"));
			else if (!/^\d+$/.test(rank))
				errors.push(
					rowError("positionRank", "invalidFormat", "順位は0以上の整数です"),
				);
			return {
				record: errors.length
					? undefined
					: { positionName: name, positionRank: Number(rank) },
				errors,
			};
		},
		["positionName", "positionRank"],
	);
}
