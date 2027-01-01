import type { WorkNoteResponse } from "../../../work-notes/domain/workNotePayload";
import type { ManualDraftResponse } from "../../domain/manualDraftPayload";

const sampleNote = (
	workNoteId: string,
	authorDisplayName: string,
	noteText: string,
): WorkNoteResponse => ({
	workNoteId,
	workId: "work-sample-invoice",
	workName: "架空の請求書の確認",
	authorUserId: `user-${workNoteId}`,
	authorDisplayName,
	inputKind: "text",
	noteText,
	createdAt: "2027-01-01T01:00:00.000Z",
});

export const sampleManualDraft: ManualDraftResponse = {
	manualDraftId: "draft-sample-invoice",
	workId: "work-sample-invoice",
	workName: "架空の請求書の確認",
	createdByUserId: "user-sample-a",
	createdAt: "2027-01-01T02:00:00.000Z",
	publishedAt: null,
	prerequisites: ["架空の請求書の控えが手元にある"],
	steps: [
		{
			stepNumber: 1,
			stepTitle: "金額の欄を確かめる",
			stepBody: "請求書の金額の欄を先に見る。",
			workNotes: [
				sampleNote(
					"note-sample-1",
					"架空 利用者 A",
					"金額の欄を先に見ると、差し戻しが減る。",
				),
			],
		},
		{
			stepNumber: 2,
			stepTitle: "取引先の名前を照合する",
			stepBody: "取引先の名前を台帳と照合する。",
			workNotes: [
				sampleNote(
					"note-sample-2",
					"架空 利用者 B",
					"台帳の名前と一字違うことがあるので照合する。",
				),
				sampleNote(
					"note-sample-3",
					"架空 利用者 A",
					"照合は旧い台帳ではなく最新の台帳で行う。",
				),
			],
		},
	],
	completionCriteria: ["金額と取引先の名前が台帳と一致している"],
};

export const sampleManualDraftWithoutPrerequisites: ManualDraftResponse = {
	...sampleManualDraft,
	manualDraftId: "draft-sample-no-prerequisites",
	prerequisites: [],
};

export const samplePublishedManualDraft: ManualDraftResponse = {
	...sampleManualDraft,
	manualDraftId: "draft-sample-published",
	publishedAt: "2027-01-01T03:00:00.000Z",
};
