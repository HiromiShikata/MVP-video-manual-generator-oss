import type { CurrentUser } from "../currentUser";
import { InquiryDetailPageContainer } from "./adapter/repository/InquiryDetailPageContainer";
import { InquiryListPageContainer } from "./adapter/repository/InquiryListPageContainer";

export const InquiriesScreen = ({
	detailId,
	currentUser,
}: {
	detailId: string | null;
	currentUser: CurrentUser;
}) =>
	detailId === null ? (
		<InquiryListPageContainer />
	) : (
		<InquiryDetailPageContainer
			key={detailId}
			inquiryId={detailId}
			currentUser={currentUser}
		/>
	);
