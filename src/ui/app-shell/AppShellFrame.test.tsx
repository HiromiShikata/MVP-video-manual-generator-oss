import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppShellFrame } from "./AppShellFrame";

describe("AppShellFrame", () => {
	it("renders its title and children without network access", () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch");

		render(<AppShellFrame title="動画から手順書">本文</AppShellFrame>);

		expect(screen.getByText("動画から手順書")).toBeTruthy();
		expect(screen.getByText("本文")).toBeTruthy();
		expect(fetchSpy).not.toHaveBeenCalled();
		fetchSpy.mockRestore();
	});

	it.each<{
		name: string;
		props: { showAdministration?: boolean };
		visibleLabels: string[];
	}>([
		{
			name: "showAdministration not given",
			props: {},
			visibleLabels: [],
		},
		{
			name: "showAdministration false",
			props: { showAdministration: false },
			visibleLabels: [],
		},
		{
			name: "showAdministration true",
			props: { showAdministration: true },
			visibleLabels: ["ユーザー", "組織", "役職", "ロール"],
		},
	])("$name", ({ props, visibleLabels }) => {
		render(
			<AppShellFrame title="動画から手順書" {...props}>
				本文
			</AppShellFrame>,
		);

		for (const label of ["ユーザー", "組織", "役職", "ロール"]) {
			const labelElement = screen.queryByText(label);

			if (visibleLabels.includes(label)) {
				expect(labelElement).toBeTruthy();
			} else {
				expect(labelElement).toBeNull();
			}
		}
	});
});
