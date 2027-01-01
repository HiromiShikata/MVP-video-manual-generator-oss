import { useEffect, useState } from "react";
import type { WorkNoteWorkResponse } from "../../domain/workNotePayload";
import {
	fetchWorkNoteWorks,
	type WorkNoteApiFetcher,
} from "./workNoteApiClient";

export type WorkNoteWorksState = {
	loading: boolean;
	error: Error | null;
	works: WorkNoteWorkResponse[];
};

export const useWorkNoteWorks = (
	fetcher?: WorkNoteApiFetcher,
): WorkNoteWorksState => {
	const [state, setState] = useState<WorkNoteWorksState>({
		loading: true,
		error: null,
		works: [],
	});
	useEffect(() => {
		let mounted = true;
		setState((previous) => ({ ...previous, loading: true }));
		fetchWorkNoteWorks(fetcher)
			.then((body) => {
				if (mounted)
					setState({ loading: false, error: null, works: body.works });
			})
			.catch((error: unknown) => {
				if (mounted)
					setState({
						loading: false,
						error: error instanceof Error ? error : new Error(String(error)),
						works: [],
					});
			});
		return () => {
			mounted = false;
		};
	}, [fetcher]);
	return state;
};
