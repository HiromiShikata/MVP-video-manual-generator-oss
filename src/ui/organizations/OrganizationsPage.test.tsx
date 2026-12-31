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

	it("frames the table with a shaded header row when bulk upload is enabled", () => {
		render(
			<OrganizationsPage
				organizations={[
					{ organizationId: "organization-1", organizationName: "営業部" },
				]}
				bulkUploadEnabled
			/>,
		);

		const table = screen.getByRole("table");
		expect(table.parentElement).toHaveClass(
			"rounded-lg",
			"border",
			"border-neutral-200",
			"bg-white",
		);
		expect(table.querySelector("thead")).toHaveClass("bg-neutral-50");
	});

	it("keeps the unframed table when bulk upload is disabled", () => {
		render(
			<OrganizationsPage
				organizations={[
					{ organizationId: "organization-1", organizationName: "営業部" },
				]}
			/>,
		);

		const table = screen.getByRole("table");
		expect(table.parentElement).not.toHaveClass("rounded-lg");
		expect(table.querySelector("thead")).not.toHaveClass("bg-neutral-50");
	});

	it("keeps the original header markup when bulk upload is off", () => {
		render(
			<OrganizationsPage
				organizations={[
					{ organizationId: "organization-1", organizationName: "営業部" },
				]}
				onCreateOrganization={vi.fn()}
			/>,
		);
		const header = screen.getByRole("heading", { name: "組織" }).parentElement;
		expect(header).toHaveClass(
			"mb-6",
			"flex",
			"items-center",
			"justify-between",
		);
		expect(header).not.toHaveClass("flex-wrap", "gap-3");
		expect(
			screen.getByRole("button", { name: "組織を追加" }).parentElement,
		).toBe(header);
	});
});

describe("organizations page long names", () => {
	it("keeps a long organization name on one line and keeps the full name in its title", () => {
		const longName = "営業推進本部第一支社と関連会社の顧客管理部門".repeat(3);
		render(
			<OrganizationsPage
				organizations={[
					{ organizationId: "org-long", organizationName: longName },
				]}
			/>,
		);
		const name = screen.getByTitle(longName);
		expect(name).toHaveClass("truncate");
		expect(name).toHaveClass("whitespace-nowrap");
	});
});
