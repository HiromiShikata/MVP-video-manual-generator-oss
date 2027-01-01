import { useCallback, useEffect, useState } from "react";
import type { InquiryResponse } from "../../domain/inquiryPayload";
import { fetchInquiries, type InquiryApiFetcher } from "./inquiryApiClient";

export type InquiryListState = {
	loading: boolean;
	error: Error | null;
	inquiries: InquiryResponse[];
	total: number;
	reload: () => Promise<void>;
};

type InquiryListData = Omit<InquiryListState, "reload">;

export const useInquiryList = (
	fetcher?: InquiryApiFetcher,
): InquiryListState => {
	const [state, setState] = useState<InquiryListData>({
		loading: true,
		error: null,
		inquiries: [],
		total: 0,
	});
	const load = useCallback(async () => {
		setState((previous) => ({ ...previous, loading: true }));
		try {
			const body = await fetchInquiries(fetcher);
			setState({
				loading: false,
				error: null,
				inquiries: body.inquiries,
				total: body.total,
			});
		} catch (error: unknown) {
			setState({
				loading: false,
				error: error instanceof Error ? error : new Error(String(error)),
				inquiries: [],
				total: 0,
			});
		}
	}, [fetcher]);
	useEffect(() => {
		void load();
	}, [load]);
	return { ...state, reload: load };
};
