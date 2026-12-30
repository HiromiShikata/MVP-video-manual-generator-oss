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
						permissionCodes: ["exportProficiency"],
					},
				]}
				skillMapEnabled
			/>,
		);
		expect(
			screen.getByText("習熟度の出力", { selector: "span" }),
		).toBeInTheDocument();
		expect(screen.queryByText("習熟度の管理", { selector: "span" })).toBeNull();
	});
});
