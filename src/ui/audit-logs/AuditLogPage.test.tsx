import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuditLogPage, type AuditLogPageProps } from "./AuditLogPage";

type AuditLogPagePagingProps = AuditLogPageProps & {
	pageOffset: number;
	hasNextPage: boolean;
	onPageOffsetChange: (offset: number) => void;
};
const AuditLogPageWithPaging = AuditLogPage as unknown as (
	props: AuditLogPagePagingProps,
) => ReturnType<typeof AuditLogPage>;

describe("AuditLogPage", () => {
	it("renders entries and all filters as a props-only component", () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch");
		render(
			<AuditLogPageWithPaging
				entries={[
					{
						auditLogEntryId: "e1",
						occurredAt: "2026-12-28T00:00:00Z",
						actorUserId: "u1",
						actorDisplayName: "Owner",
						operation: "POST /api/users",
						targetKind: "users",
						targetId: "u1",
						result: "succeeded",
						clientIpAddress: "203.0.113.1",
					},
				]}
				operations={["POST /api/users"]}
				actors={[{ userId: "u1", displayName: "Owner" }]}
				from=""
				to=""
				actorUserId=""
				operation=""
				onFromChange={vi.fn()}
				onToChange={vi.fn()}
				onActorUserIdChange={vi.fn()}
				onOperationChange={vi.fn()}
				onDownloadCsv={vi.fn()}
				pageOffset={0}
				hasNextPage={false}
				onPageOffsetChange={vi.fn()}
			/>,
		);
		expect(screen.getAllByText("Owner")).toHaveLength(2);
		expect(screen.getAllByText("POST /api/users")).toHaveLength(2);
		expect(screen.getByLabelText("利用者")).toBeInTheDocument();
		expect(screen.getByLabelText("操作の種類")).toBeInTheDocument();
		expect(screen.getByLabelText("開始")).toBeInTheDocument();
		expect(screen.getByLabelText("終了")).toBeInTheDocument();
		expect(screen.getByText("CSVをダウンロード").tagName).toBe("BUTTON");
		expect(fetchSpy).not.toHaveBeenCalled();
		fetchSpy.mockRestore();
	});

	it("renders paging controls and changes the page offset", () => {
		const onPageOffsetChange = vi.fn();
		const props = {
			entries: [],
			operations: [],
			actors: [],
			from: "",
			to: "",
			actorUserId: "",
			operation: "",
			onFromChange: vi.fn(),
			onToChange: vi.fn(),
			onActorUserIdChange: vi.fn(),
			onOperationChange: vi.fn(),
			onDownloadCsv: vi.fn(),
			pageOffset: 0,
			hasNextPage: true,
			onPageOffsetChange,
		};
		const { rerender } = render(<AuditLogPageWithPaging {...props} />);

		expect(screen.getByRole("button", { name: "前のページ" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "次のページ" })).toBeEnabled();
		fireEvent.click(screen.getByRole("button", { name: "次のページ" }));
		expect(onPageOffsetChange).toHaveBeenCalledWith(50);

		rerender(
			<AuditLogPageWithPaging {...props} pageOffset={50} hasNextPage={false} />,
		);
		expect(screen.getByRole("button", { name: "前のページ" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "次のページ" })).toBeDisabled();
		fireEvent.click(screen.getByRole("button", { name: "前のページ" }));
		expect(onPageOffsetChange).toHaveBeenCalledWith(0);
	});
});
