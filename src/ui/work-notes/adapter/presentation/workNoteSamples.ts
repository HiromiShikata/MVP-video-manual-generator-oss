import type {
	WorkNoteResponse,
	WorkNoteWorkResponse,
} from "../../domain/workNotePayload";

export const sampleWorks: WorkNoteWorkResponse[] = [
	{
		workId: "work-sample-invoice",
		workName: "架空の請求書の確認",
		workOrigin: "userRegistration",
		workNoteCount: 2,
		manualId: null,
		manualDraftId: null,
	},
	{
		workId: "work-sample-shipment",
		workName: "架空の出荷の登録",
		workOrigin: "recordingAnalysis",
		workNoteCount: 0,
		manualId: "manual-sample-shipment",
		manualDraftId: null,
	},
];

export const sampleNotes: WorkNoteResponse[] = [
	{
		workNoteId: "note-sample-1",
		workId: "work-sample-invoice",
		workName: "架空の請求書の確認",
		authorUserId: "user-sample-a",
		authorDisplayName: "架空 利用者 A",
		inputKind: "text",
		noteText: "金額の欄を先に見ると、差し戻しが減る。",
		createdAt: "2026-12-01T01:00:00.000Z",
	},
	{
		workNoteId: "note-sample-2",
		workId: "work-sample-invoice",
		workName: "架空の請求書の確認",
		authorUserId: "user-sample-b",
		authorDisplayName: "架空 利用者 B",
		inputKind: "voice",
		noteText: "取引先の番号が二重に入っていないか、最後に確かめる。",
		createdAt: "2026-12-02T03:30:00.000Z",
	},
];
