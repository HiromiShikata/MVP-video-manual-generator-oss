import { useCallback, useEffect, useRef, useState } from "react";
import { getSkillJson, type SkillApiFetcher } from "./skillApiClient";

export type SkillJsonResourceState<T> = {
	loading: boolean;
	error: Error | null;
	data: T | null;
	reload: () => void;
};

export const useSkillJsonResource = <T>(
	path: string,
	fetcher?: SkillApiFetcher,
): SkillJsonResourceState<T> => {
	const [state, setState] = useState<{
		loading: boolean;
		error: Error | null;
		data: T | null;
	}>({ loading: true, error: null, data: null });
	const latestRequestId = useRef(0);

	const load = useCallback(() => {
		latestRequestId.current += 1;
		const requestId = latestRequestId.current;
		setState((previous) => ({ ...previous, loading: true }));
		getSkillJson<T>(path, fetcher)
			.then((data) => {
				if (latestRequestId.current === requestId)
					setState({ loading: false, error: null, data });
			})
			.catch((error: unknown) => {
				if (latestRequestId.current === requestId)
					setState({
						loading: false,
						error: error instanceof Error ? error : new Error(String(error)),
						data: null,
					});
			});
	}, [path, fetcher]);

	useEffect(() => {
		load();
		return () => {
			latestRequestId.current += 1;
		};
	}, [load]);

	return { ...state, reload: load };
};
