import type { ManualDocument } from "../../domain/manual/createManualDocument";
import type { ManualDraftId, ManualId } from "../../domain/shared/ids";
import type { ManualDocumentStore } from "../../usecase/manual/manualPorts";
import {
	createR2ManualDocumentStore,
	type R2Like,
} from "../r2/R2ManualDocumentStore";
import type { D1Database } from "./D1Database";

export type ManualDraftDocumentStore = ManualDocumentStore & {
	saveManualDraftDocument(input: {
		manualDraftId: ManualDraftId;
		document: ManualDocument;
	}): Promise<void>;
};

const manualDraftDocumentObjectKey = (input: {
	manualId: ManualId;
	manualVersionNumber: number;
	manualDraftId: ManualDraftId;
}): string =>
	`manuals/${input.manualId}/versions/${input.manualVersionNumber}/drafts/${input.manualDraftId}.json`;

type Row = Record<string, unknown>;

export class D1R2ManualDocumentStore implements ManualDraftDocumentStore {
	private readonly versionDocumentStore: ManualDocumentStore;

	constructor(
		private readonly database: D1Database,
		private readonly bucket: R2Like,
		versionDocumentStore: ManualDocumentStore,
	) {
		this.versionDocumentStore = versionDocumentStore;
	}

	async saveManualDraftDocument(input: {
		manualDraftId: ManualDraftId;
		document: ManualDocument;
	}): Promise<void> {
		await this.bucket.put(
			manualDraftDocumentObjectKey({
				manualId: input.document.manualId,
				manualVersionNumber: input.document.manualVersionNumber,
				manualDraftId: input.manualDraftId,
			}),
			JSON.stringify(input.document),
		);
	}

	async findManualDocument(input: {
		manualId: ManualId;
		manualVersionNumber: number;
	}): Promise<ManualDocument | null> {
		const row = await this.database
			.prepare(
				"SELECT manual_draft_id FROM manual_drafts WHERE published_manual_id = ? AND published_manual_version_number = ?",
			)
			.bind(input.manualId, input.manualVersionNumber)
			.first<Row>();
		if (row === null)
			return this.versionDocumentStore.findManualDocument(input);
		const object = await this.bucket.get(
			manualDraftDocumentObjectKey({
				manualId: input.manualId,
				manualVersionNumber: input.manualVersionNumber,
				manualDraftId: row.manual_draft_id as ManualDraftId,
			}),
		);
		return object ? (JSON.parse(await object.text()) as ManualDocument) : null;
	}

	async saveManualDocument(input: {
		manualId: ManualId;
		manualVersionNumber: number;
		document: ManualDocument;
	}): Promise<void> {
		return this.versionDocumentStore.saveManualDocument(input);
	}
}

export const createD1R2ManualDocumentStore = (
	database: D1Database,
	bucket: unknown,
): D1R2ManualDocumentStore =>
	new D1R2ManualDocumentStore(
		database,
		bucket as R2Like,
		createR2ManualDocumentStore(bucket),
	);
