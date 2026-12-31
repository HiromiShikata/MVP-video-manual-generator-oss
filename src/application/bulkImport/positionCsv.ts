import type { BulkValidationOutcome } from "./bulkImportTypes";
import { rowError, validateRows } from "./validation";
export const positionCsvColumns = ["positionName", "positionRank"] as const;
export function validatePositionCsv(input: {
	csvText: string;
	existingPositionNames: readonly string[];
}): BulkValidationOutcome<{ positionName: string; positionRank: number }> {
	const seen = new Set<string>();
	const existing = new Set(input.existingPositionNames);
	return validateRows(
		input.csvText,
		positionCsvColumns,
		(values) => {
			const name = values.positionName.trim();
			const rank = values.positionRank.trim();
			const errors = [];
			if (!name)
				errors.push(rowError("positionName", "required", "役職名は必須です"));
			else if (existing.has(name))
				errors.push(
					rowError(
						"positionName",
						"duplicateInDatabase",
						"同じ役職名が登録済みです",
					),
				);
			else if (seen.has(name))
				errors.push(
					rowError(
						"positionName",
						"duplicateInFile",
						"ファイル内で重複しています",
					),
				);
			if (name) seen.add(name);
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
