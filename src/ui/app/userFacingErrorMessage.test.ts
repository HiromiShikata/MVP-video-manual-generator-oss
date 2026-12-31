import { describe, expect, it } from "vitest";
import { ApiRequestError } from "./apiFetch";
import { userFacingErrorMessage } from "./userFacingErrorMessage";

const fallback = "操作できませんでした。もう一度操作してください。";
const screenShareRefused =
	"画面共有が許可されなかったため、録画を始められませんでした。もう一度録画を始め、共有する画面を選んでください。";
const requestNotOpened =
	"依頼が見つからないか、開けませんでした。一覧からもう一度開いてください。";
const networkFailed =
	"通信に失敗しました。通信環境を確かめて、もう一度操作してください。";

describe("userFacingErrorMessage", () => {
	it.each([
		{
			name: "screen share refused",
			error: new DOMException("Permission denied", "NotAllowedError"),
			expected: screenShareRefused,
		},
		{
			name: "refused screen share wrapped in an aggregate error",
			error: new AggregateError(
				[new DOMException("Permission denied", "NotAllowedError")],
				"Permission denied",
			),
			expected: screenShareRefused,
		},
		{
			name: "request not found",
			error: new ApiRequestError(404),
			expected: requestNotOpened,
		},
		{
			name: "network failure",
			error: new TypeError("Failed to fetch"),
			expected: networkFailed,
		},
		{
			name: "server error without a dedicated sentence",
			error: new ApiRequestError(500),
			expected: fallback,
		},
		{
			name: "unknown error",
			error: new Error("something else"),
			expected: fallback,
		},
		{
			name: "non-error value",
			error: "text",
			expected: fallback,
		},
	])("$name", ({ error, expected }) => {
		expect(userFacingErrorMessage(error, fallback)).toBe(expected);
	});
});
