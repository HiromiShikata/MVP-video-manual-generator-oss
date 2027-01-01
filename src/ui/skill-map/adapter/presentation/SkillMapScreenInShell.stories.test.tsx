import { isValidElement } from "react";
import { describe, expect, it } from "vitest";
import type { SkillMapPageProps } from "./SkillMapPage";
import skillMapScreenInShellMeta from "./SkillMapScreenInShell.stories";

describe("SkillMapScreenInShell story", () => {
	it("shows exactly the two departments used by the in-shell sample", () => {
		const children = skillMapScreenInShellMeta.args?.children;
		expect(isValidElement(children)).toBe(true);
		if (!isValidElement(children)) return;

		const pageProps = children.props as SkillMapPageProps;
		expect(pageProps.organizations).toEqual([
			{ organizationId: "org-general", organizationName: "総務部" },
			{ organizationId: "org-accounting", organizationName: "経理部" },
		]);
		expect(pageProps.organizations).not.toContainEqual({
			organizationId: "org-facility",
			organizationName: "施設部",
		});
	});
});
