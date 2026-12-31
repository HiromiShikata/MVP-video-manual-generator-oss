import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RolesPage } from "./RolesPage";

describe("RolesPage with the skill-map flag on", () => {
	it("lists the two proficiency permissions in the role form and in the role rows", () => {
		render(
			<RolesPage
				roles={[
					{
						roleId: "role-1",
						roleName: "人事",
						roleKind: "tenantDefined",
						permissionCodes: ["manageProficiency", "exportProficiency"],
					},
				]}
				skillMapEnabled
			/>,
		);
		expect(
			screen.getByText("習熟度の出力", { selector: "span" }),
		).toBeInTheDocument();
		expect(
			screen.getByText("習熟度の管理", { selector: "span" }),
		).toBeInTheDocument();
		const table = screen.getByRole("table");
		expect(table.className).toContain("w-full");
		expect(table.className).toContain("border");
		expect(
			screen.getByRole("columnheader", { name: "ロール名" }).className,
		).toContain("px-4");
		expect(
			screen.getByRole("columnheader", { name: "ロール名" }).className,
		).toContain("py-3");
		expect(table.querySelector("thead")?.className).toContain("bg-neutral-100");
		for (const cell of table.querySelectorAll("th, td")) {
			expect(cell.className).toContain("px-4");
			expect(cell.className).toContain("py-3");
		}
		for (const permission of ["習熟度の管理", "習熟度の出力"]) {
			const permissionBox = screen.getByText(permission, { selector: "span" });
			expect(permissionBox.className).toContain("border");
			expect(permissionBox.className).toContain("whitespace-nowrap");
		}
	});
});
