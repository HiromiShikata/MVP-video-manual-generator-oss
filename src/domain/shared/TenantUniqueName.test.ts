import { describe, expect, it } from "vitest";
import { validateTenantUniqueName } from "./TenantUniqueName";

describe("validateTenantUniqueName", () => {
	it.each([
		{
			label: "blank name",
			name: "   ",
			existingNames: [],
			expected: {
				status: "error",
				error: { code: "required", message: "組織名は必須です" },
			},
		},
		{
			label: "duplicate of an existing name after trimming",
			name: " Sales ",
			existingNames: ["Sales"],
			expected: {
				status: "error",
				error: {
					code: "duplicateInDatabase",
					message: "同じ組織名が登録済みです",
				},
			},
		},
		{
			label: "101 characters",
			name: "a".repeat(101),
			existingNames: [],
			expected: {
				status: "error",
				error: {
					code: "tooLong",
					message: "組織名は100字以内で入力してください",
				},
			},
		},
		{
			label: "100 characters",
			name: "a".repeat(100),
			existingNames: [],
			expected: { status: "ok", name: "a".repeat(100) },
		},
		{
			label: "a Japanese name of 100 characters counts code points",
			name: "あ".repeat(100),
			existingNames: [],
			expected: { status: "ok", name: "あ".repeat(100) },
		},
		{
			label: "a new name is stored trimmed",
			name: "  Support  ",
			existingNames: ["Sales"],
			expected: { status: "ok", name: "Support" },
		},
	])("$label", ({ name, existingNames, expected }) => {
		expect(
			validateTenantUniqueName({ label: "組織名", name, existingNames }),
		).toEqual(expected);
	});
});
