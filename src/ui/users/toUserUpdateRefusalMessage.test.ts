import { describe, expect, it } from "vitest";
import { toUserUpdateRefusalMessage } from "./toUserUpdateRefusalMessage";

describe("toUserUpdateRefusalMessage", () => {
	it.each([
		{
			label: "self stop refusal",
			body: { error: "cannotStopSelf" },
			expected: "自分自身は停止できません",
		},
		{
			label: "last active Owner refusal",
			body: { error: "cannotStopLastActiveOwner" },
			expected: "利用中の最後の Owner は停止できません",
		},
		{
			label: "unknown error code with a message",
			body: { error: "somethingElse", message: "server message" },
			expected: "server message",
		},
		{
			label: "unknown error code without a message",
			body: { error: "somethingElse" },
			expected: "保存できませんでした",
		},
		{
			label: "empty body",
			body: {},
			expected: "保存できませんでした",
		},
	])("maps $label", ({ body, expected }) => {
		expect(toUserUpdateRefusalMessage(body)).toBe(expected);
	});
});
