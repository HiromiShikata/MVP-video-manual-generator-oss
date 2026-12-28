import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { OrganizationRow } from "./OrganizationsPage";
import { OrganizationsPage } from "./OrganizationsPage";

describe("organizations page", () => {
	it("renders organizations and submits a new organization", () => {
		const onCreateOrganization = vi.fn();
		const organizations: OrganizationRow[] = [
			{ organizationId: "organization-1", organizationName: "営業部" },
		];
		render(
			<OrganizationsPage
				organizations={organizations}
				onCreateOrganization={onCreateOrganization}
			/>,
		);
		expect(screen.getByRole("heading", { name: "組織" })).toBeInTheDocument();
		expect(
			screen.getByRole("columnheader", { name: "組織名" }),
		).toBeInTheDocument();
		expect(screen.getByText("営業部")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "組織を追加" }));
		fireEvent.change(screen.getByLabelText("組織名"), {
			target: { value: "開発部" },
		});
		const form = screen.getByLabelText("組織名").closest("form");
		expect(form).not.toBeNull();
		fireEvent.submit(form as HTMLFormElement);
		expect(onCreateOrganization).toHaveBeenCalledWith({
			organizationName: "開発部",
		});
	});

	it("shows the supplied creation error as an alert", () => {
		const { rerender } = render(
			<OrganizationsPage
				organizations={[]}
				errorMessage="作成に失敗しました"
			/>,
		);
		expect(screen.getByRole("alert")).toHaveTextContent("作成に失敗しました");
		rerender(<OrganizationsPage organizations={[]} />);
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});
});
