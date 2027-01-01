import { useCallback, useEffect, useState } from "react";
import type {
	InquiryReplyDraftResponse,
	InquiryResponse,
} from "../../domain/inquiryPayload";
import { fetchInquiry, type InquiryApiFetcher } from "./inquiryApiClient";

export type InquiryDetailState = {
	loading: boolean;
	error: Error | null;
	inquiry: InquiryResponse | null;
	replyDrafts: InquiryReplyDraftResponse[];
	reload: () => Promise<void>;
};

type InquiryDetailData = Omit<InquiryDetailState, "reload">;

export const useInquiryDetail = (
	inquiryId: string,
	fetcher?: InquiryApiFetcher,
): InquiryDetailState => {
	const [state, setState] = useState<InquiryDetailData>({
		loading: true,
		error: null,
		inquiry: null,
		replyDrafts: [],
	});
	const load = useCallback(async () => {
		setState((previous) => ({ ...previous, loading: true }));
		try {
			const body = await fetchInquiry(inquiryId, fetcher);
			setState({
				loading: false,
				error: null,
				inquiry: body.inquiry,
				replyDrafts: body.replyDrafts,
			});
		} catch (error: unknown) {
			setState({
				loading: false,
				error: error instanceof Error ? error : new Error(String(error)),
				inquiry: null,
				replyDrafts: [],
			});
		}
	}, [fetcher, inquiryId]);
	useEffect(() => {
		void load();
	}, [load]);
	return { ...state, reload: load };
};
