import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { WorkListGetResult } from "../usecase/workList/WorkListGetUseCase";
import { EmptyStateFlagProvider } from "./EmptyListLine";
import { RecordingListPage } from "./recording/RecordingListPage";
import { WorkListPage } from "./work-list/WorkListPage";
import { WorkSharingRequestInboxScreen } from "./work-sharing-inbox/adapter/presentation/WorkSharingRequestInboxScreen";

const emptyAnalyzedWorkList: Extract<
	WorkListGetResult,
	{ status: "analyzed" }
> = {
	status: "analyzed",
	analyzedAt: "2026-01-15T00:30:00.000Z",
	analyzedRecordingDayCount: 0,
	recorderCount: 0,
	rows: [],
};

const workTableHeader = "作業時間に占める割合";
const inboxEmptyLine = "依頼はまだありません";
const recordingTableHeaders = [
	"日付",
	"録画した人",
	"開始",
	"終了",
	"長さ",
	"状態",
	"業務",
];

const recording = {
	recordingId: "recording-1",
	recorderUserId: "user-1",
	startedAt: "2026-12-23T00:00:00Z",
	stoppedAt: "2026-12-23T01:00:00Z",
	recordingStatus: "saved" as const,
};

const renderWorkList = (enabled: boolean) =>
	render(
		<EmptyStateFlagProvider enabled={enabled}>
			<WorkListPage loading={false} error={null} data={emptyAnalyzedWorkList} />
		</EmptyStateFlagProvider>,
	);

const renderInbox = (enabled: boolean, loaded: boolean) =>
	render(
		<EmptyStateFlagProvider enabled={enabled}>
			<WorkSharingRequestInboxScreen
				items={[]}
				loaded={loaded}
				selectedDetail={null}
				unreadWorkSharingRequestIds={[]}
				replyText=""
				onSelectWorkSharingRequest={vi.fn()}
				onReplyTextChange={vi.fn()}
				onStartVoiceSharing={vi.fn()}
				onStartChatSharing={vi.fn()}
				onSendReply={vi.fn()}
			/>
		</EmptyStateFlagProvider>,
	);

const renderRecordings = (
	enabled: boolean,
	recordings: (typeof recording)[] = [],
) =>
	render(
		<EmptyStateFlagProvider enabled={enabled}>
			<RecordingListPage recordings={recordings} />
		</EmptyStateFlagProvider>,
	);

describe("empty work list frame", () => {
	afterEach(() => {
		cleanup();
	});

	it("with the flag on, shows only the heading and the empty line", () => {
		renderWorkList(true);

		expect(screen.getByRole("heading", { name: "業務" })).toBeInTheDocument();
		expect(screen.getByText("業務はまだありません")).toBeInTheDocument();
		expect(screen.queryByText(workTableHeader)).not.toBeInTheDocument();
		expect(screen.queryByText("最終分析")).not.toBeInTheDocument();
	});

	it("with the flag off, keeps the summary and the table header", () => {
		renderWorkList(false);

		expect(screen.getByText(workTableHeader)).toBeInTheDocument();
		expect(screen.getByText("最終分析")).toBeInTheDocument();
		expect(screen.queryByText("業務はまだありません")).not.toBeInTheDocument();
	});
});

describe("empty requests inbox frame", () => {
	afterEach(() => {
		cleanup();
	});

	it("with the flag on and the list loaded, drops the empty two-pane frame", () => {
		const { container } = renderInbox(true, true);

		expect(screen.getByText(inboxEmptyLine)).toBeInTheDocument();
		expect(container.querySelector("ul")).toBeNull();
	});

	it("with the flag on and the list still loading, keeps the frame", () => {
		const { container } = renderInbox(true, false);

		expect(screen.queryByText(inboxEmptyLine)).not.toBeInTheDocument();
		expect(container.querySelector("ul")).not.toBeNull();
	});

	it("with the flag off, keeps the frame and shows no line", () => {
		const { container } = renderInbox(false, true);

		expect(screen.queryByText(inboxEmptyLine)).not.toBeInTheDocument();
		expect(container.querySelector("ul")).not.toBeNull();
	});
});

describe("empty recordings frame", () => {
	afterEach(() => {
		cleanup();
	});

	it.each([
		{
			name: "with the flag on and no recordings, shows the empty message and no filters or table",
			flag: true,
			recordings: [],
			expected: {
				emptyMessage: true,
				filters: false,
				headers: false,
			},
		},
		{
			name: "with the flag off and no recordings, shows the filters and table without the empty message",
			flag: false,
			recordings: [],
			expected: {
				emptyMessage: false,
				filters: true,
				headers: true,
			},
		},
		{
			name: "with the flag on and one recording, shows the filters and table without the empty message",
			flag: true,
			recordings: [recording],
			expected: {
				emptyMessage: false,
				filters: true,
				headers: true,
			},
		},
	])("$name", ({ flag, recordings, expected }) => {
		renderRecordings(flag, recordings);
		expect(screen.getByRole("heading", { name: "録画" })).toBeInTheDocument();
		if (expected.emptyMessage)
			expect(screen.getByText("録画はまだありません")).toBeInTheDocument();
		else
			expect(
				screen.queryByText("録画はまだありません"),
			).not.toBeInTheDocument();
		if (expected.filters)
			expect(screen.getAllByLabelText("期間")).toHaveLength(2);
		else expect(screen.queryAllByLabelText("期間")).toHaveLength(0);
		if (expected.filters)
			expect(
				screen.getByRole("combobox", { name: "録画した人" }),
			).toBeInTheDocument();
		else
			expect(
				screen.queryByRole("combobox", { name: "録画した人" }),
			).not.toBeInTheDocument();
		const columnHeaderTexts = screen
			.queryAllByRole("columnheader")
			.map((headerElement) => headerElement.textContent);
		for (const header of recordingTableHeaders) {
			if (expected.headers) expect(columnHeaderTexts).toContain(header);
			else expect(columnHeaderTexts).not.toContain(header);
		}
	});

	it("with the flag on and a filter that matches nothing, keeps the filters and the table", () => {
		renderRecordings(true, [recording]);
		fireEvent.change(screen.getAllByLabelText("期間")[0], {
			target: { value: "2099-01-01" },
		});

		expect(screen.queryByText("録画はまだありません")).not.toBeInTheDocument();
		expect(screen.getAllByLabelText("期間")).toHaveLength(2);
		expect(
			screen.getByRole("combobox", { name: "録画した人" }),
		).toBeInTheDocument();
		for (const header of recordingTableHeaders)
			expect(
				screen.getByRole("columnheader", { name: header }),
			).toBeInTheDocument();
	});
});
