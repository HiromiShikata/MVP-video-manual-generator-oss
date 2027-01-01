import { describe, expect, it } from "vitest";
import { formatUtcDateTime } from "../../../work-sharing-inbox/adapter/presentation/format";
import { WorkNoteApiError } from "../repository/workNoteApiClient";
import { describeWorkNoteError, formatAvailableAt } from "./workNoteMessages";

describe("formatAvailableAt", () => {
	it.each([
		{ availableAt: "2027-01-01T00:00:00.000Z" },
		{ availableAt: "2026-12-31T15:00:00.000Z" },
		{ availableAt: "2027-06-30T23:59:00.000Z" },
	])("shows $availableAt in the device's local time", ({ availableAt }) => {
		expect(formatAvailableAt(availableAt)).toBe(
			formatUtcDateTime(availableAt, "device"),
		);
	});
});

describe("describeWorkNoteError", () => {
	it("tells the user when the daily AI limit resets in local time", () => {
		const availableAt = "2027-01-01T00:00:00.000Z";
		const error = new WorkNoteApiError(
			429,
			"AI の利用上限に達しました",
			availableAt,
		);
		expect(describeWorkNoteError(error)).toBe(
			`AI の利用上限に達しました。${formatUtcDateTime(availableAt, "device")} 以降に使えます`,
		);
	});

	it.each([
		{
			name: "a 429 without a reset time keeps the plain message",
			error: new WorkNoteApiError(429, "AI の利用上限に達しました", null),
			expected: "AI の利用上限に達しました",
		},
		{
			name: "other errors keep their own message",
			error: new WorkNoteApiError(500, "通信に失敗しました", null),
			expected: "通信に失敗しました",
		},
		{
			name: "a plain error keeps its message",
			error: new Error("別の失敗"),
			expected: "別の失敗",
		},
	])("$name", ({ error, expected }) => {
		expect(describeWorkNoteError(error)).toBe(expected);
	});
});
