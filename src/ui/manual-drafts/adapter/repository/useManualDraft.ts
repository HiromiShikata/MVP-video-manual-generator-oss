import { useEffect, useState } from "react";
import { WorkNoteApiError } from "../../../work-notes/domain/workNoteApiError";
import type { ManualDraftResponse } from "../../domain/manualDraftPayload";
import {
	fetchManualDraft,
	type ManualDraftApiFetcher,
} from "./manualDraftApiClient";

export type ManualDraftLoadStatus = "loading" | "notFound" | "failed" | "ready";

export type ManualDraftState = {
	status: ManualDraftLoadStatus;
	failureMessage: string | null;
	draft: ManualDraftResponse | null;
	setDraft: (draft: ManualDraftResponse) => void;
};

const loadingState = {
	status: "loading" as const,
	failureMessage: null,
	draft: null,
};

export const useManualDraft = (
	manualDraftId: string,
	fetcher?: ManualDraftApiFetcher,
): ManualDraftState => {
	const [state, setState] =
		useState<Omit<ManualDraftState, "setDraft">>(loadingState);
	useEffect(() => {
		let mounted = true;
		setState(loadingState);
		fetchManualDraft(manualDraftId, fetcher)
			.then((draft) => {
				if (mounted) setState({ status: "ready", failureMessage: null, draft });
			})
			.catch((error: unknown) => {
				if (!mounted) return;
				if (
					error instanceof WorkNoteApiError &&
					(error.status === 403 || error.status === 404)
				)
					setState({ status: "notFound", failureMessage: null, draft: null });
				else
					setState({
						status: "failed",
						failureMessage:
							error instanceof Error
								? error.message
								: "通信に失敗しました。時間をおいてもう一度お試しください",
						draft: null,
					});
			});
		return () => {
			mounted = false;
		};
	}, [manualDraftId, fetcher]);
	return {
		...state,
		setDraft: (draft) =>
			setState({ status: "ready", failureMessage: null, draft }),
	};
};
