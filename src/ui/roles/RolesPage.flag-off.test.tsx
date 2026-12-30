import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RolesPage } from "./RolesPage";

describe("RolesPage with the skill-map flag off", () => {
	it("lists only the three existing permissions in the role form", () => {
		render(<RolesPage roles={[]} onCreateRole={() => undefined} />);
		fireEvent.click(screen.getByRole("button", { name: "ロールを追加" }));
		expect(screen.getAllByRole("checkbox")).toHaveLength(3);
		expect(screen.queryByLabelText("習熟度の管理")).toBeNull();
		expect(screen.queryByLabelText("習熟度の出力")).toBeNull();
	});
});
