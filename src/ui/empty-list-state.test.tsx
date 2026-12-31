import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { EmptyStateFlagProvider } from "./EmptyListLine";
import { OrganizationsPage } from "./organizations/OrganizationsPage";
import { PositionsPage } from "./positions/PositionsPage";
import { RecordingListPage } from "./recording/RecordingListPage";
import { RolesPage } from "./roles/RolesPage";
import { UsersPage } from "./users/UsersPage";
import { WorkListPage } from "./work-list/WorkListPage";
import { WorkSharingRequestInboxScreen } from "./work-sharing-inbox/adapter/presentation/WorkSharingRequestInboxScreen";

const noop = vi.fn();

const renderOn = (ui: ReactElement, enabled = true) =>
	render(
		<EmptyStateFlagProvider enabled={enabled}>{ui}</EmptyStateFlagProvider>,
	);

describe("empty list state", () => {
	it("shows the organization empty line when loaded and empty", () => {
		renderOn(<OrganizationsPage organizations={[]} />);
		expect(
			screen.getByText("組織はまだありません", { selector: "p" }),
		).toBeInTheDocument();
	});

	it("hides the empty line while the list has not loaded", () => {
		renderOn(<OrganizationsPage organizations={[]} loaded={false} />);
		expect(screen.queryByText("組織はまだありません")).not.toBeInTheDocument();
	});

	it("hides the empty line when the list has rows", () => {
		renderOn(
			<OrganizationsPage
				organizations={[{ organizationId: "o1", organizationName: "営業部" }]}
			/>,
		);
		expect(screen.queryByText("組織はまだありません")).not.toBeInTheDocument();
	});

	it("shows the positions, roles and users empty lines", () => {
		const { unmount: u1 } = renderOn(<PositionsPage positions={[]} />);
		expect(screen.getByText("役職はまだありません")).toBeInTheDocument();
		u1();
		const { unmount: u2 } = renderOn(<RolesPage roles={[]} />);
		expect(screen.getByText("ロールはまだありません")).toBeInTheDocument();
		u2();
		renderOn(<UsersPage users={[]} />);
		expect(screen.getByText("ユーザーはまだありません")).toBeInTheDocument();
	});

	it("shows the works empty line only for an analyzed empty list", () => {
		const { unmount } = renderOn(
			<WorkListPage
				loading={false}
				error={null}
				data={
					{
						status: "analyzed",
						analyzedAt: "2026-12-26T00:00:00Z",
						analyzedRecordingDayCount: 3,
						recorderCount: 1,
						rows: [],
					} as never
				}
			/>,
		);
		expect(screen.getByText("業務はまだありません")).toBeInTheDocument();
		unmount();
		renderOn(<WorkListPage loading={true} error={null} data={null} />);
		expect(screen.queryByText("業務はまだありません")).not.toBeInTheDocument();
	});

	it("shows the recordings empty line when there are no recordings", () => {
		renderOn(<RecordingListPage recordings={[]} />);
		expect(screen.getByText("録画はまだありません")).toBeInTheDocument();
	});

	it("shows the requests empty line for an empty inbox", () => {
		renderOn(
			<WorkSharingRequestInboxScreen
				items={[]}
				selectedDetail={null}
				unreadWorkSharingRequestIds={[]}
				replyText=""
				onSelectWorkSharingRequest={noop}
				onReplyTextChange={noop}
				onStartVoiceSharing={noop}
				onStartChatSharing={noop}
				onSendReply={noop}
			/>,
		);
		expect(screen.getByText("依頼はまだありません")).toBeInTheDocument();
	});

	it("hides every empty line when the empty-state flag is off", () => {
		renderOn(<OrganizationsPage organizations={[]} />, false);
		expect(screen.queryByText("組織はまだありません")).not.toBeInTheDocument();
	});

	it("drops the table of each list when it is loaded and empty", () => {
		const emptyLists: (() => ReactElement)[] = [
			() => <OrganizationsPage organizations={[]} />,
			() => <PositionsPage positions={[]} />,
			() => <RolesPage roles={[]} />,
			() => <UsersPage users={[]} />,
		];
		for (const ui of emptyLists) {
			const { unmount } = renderOn(ui());
			expect(screen.queryByRole("table")).not.toBeInTheDocument();
			unmount();
		}
	});

	it("keeps the table of each list while it is not loaded", () => {
		const notLoaded: (() => ReactElement)[] = [
			() => <OrganizationsPage organizations={[]} loaded={false} />,
			() => <PositionsPage positions={[]} loaded={false} />,
			() => <RolesPage roles={[]} loaded={false} />,
			() => <UsersPage users={[]} loaded={false} />,
		];
		for (const ui of notLoaded) {
			const { unmount } = renderOn(ui());
			expect(screen.getByRole("table")).toBeInTheDocument();
			unmount();
		}
	});

	it("keeps the table of each list when the empty-state flag is off", () => {
		const flagOff: (() => ReactElement)[] = [
			() => <OrganizationsPage organizations={[]} />,
			() => <PositionsPage positions={[]} />,
			() => <RolesPage roles={[]} />,
			() => <UsersPage users={[]} />,
		];
		for (const ui of flagOff) {
			const { unmount } = renderOn(ui(), false);
			expect(screen.getByRole("table")).toBeInTheDocument();
			unmount();
		}
	});
});
