import { useEffect, useState } from "react";
import type { WorkNoteResponse } from "../../domain/workNotePayload";
import { fetchWorkNotes, type WorkNoteApiFetcher } from "./workNoteApiClient";

export type WorkNotesState = {
	loading: boolean;
	error: Error | null;
	notes: WorkNoteResponse[];
};

export const useWorkNotes = (
	workId: string | null,
	fetcher?: WorkNoteApiFetcher,
): WorkNotesState => {
	const [state, setState] = useState<WorkNotesState>({
		loading: false,
		error: null,
		notes: [],
	});
	useEffect(() => {
		if (workId === null) {
			setState({ loading: false, error: null, notes: [] });
			return;
		}
		let mounted = true;
		setState({ loading: true, error: null, notes: [] });
		fetchWorkNotes(workId, fetcher)
			.then((body) => {
				if (mounted)
					setState({ loading: false, error: null, notes: body.workNotes });
			})
			.catch((error: unknown) => {
				if (mounted)
					setState({
						loading: false,
						error: error instanceof Error ? error : new Error(String(error)),
						notes: [],
					});
			});
		return () => {
			mounted = false;
		};
	}, [fetcher, workId]);
	return state;
};
