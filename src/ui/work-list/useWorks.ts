import { useEffect, useState } from "react";
import type { WorkListGetResult } from "../../usecase/workList/WorkListGetUseCase";
import { apiFetch } from "../app/apiFetch";

export type WorkListState = {
	loading: boolean;
	error: Error | null;
	data: WorkListGetResult | null;
};

type WorkListFetcher = (
	input: RequestInfo | URL,
	init?: RequestInit,
) => Promise<Response>;

export const useWorks = (
	fetcher: WorkListFetcher = apiFetch,
): WorkListState => {
	const [state, setState] = useState<WorkListState>({
		loading: true,
		error: null,
		data: null,
	});

	useEffect(() => {
		let mounted = true;
		void fetcher("/api/works")
			.then(async (response) => {
				if (!response.ok) throw new Error("業務一覧を取得できませんでした");
				return (await response.json()) as WorkListGetResult;
			})
			.then((data) => {
				if (mounted) setState({ loading: false, error: null, data });
			})
			.catch((error: unknown) => {
				if (mounted)
					setState({
						loading: false,
						error: error instanceof Error ? error : new Error(String(error)),
						data: null,
					});
			});
		return () => {
			mounted = false;
		};
	}, [fetcher]);

	return state;
};
