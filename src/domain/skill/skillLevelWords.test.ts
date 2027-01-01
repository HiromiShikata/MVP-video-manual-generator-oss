import { describe, expect, it } from "vitest";
import { skillLevelWords } from "./skillLevelWords";

describe("skill level words", () => {
	it("maps every stored level to its Japanese word", () => {
		expect(skillLevelWords).toEqual({
			1: "教育済み",
			2: "教えればできる",
			3: "一人でできる",
			4: "指導できる",
		});
	});
});
