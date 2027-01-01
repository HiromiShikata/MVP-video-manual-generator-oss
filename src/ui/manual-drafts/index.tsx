import { ManualDraftContainer } from "./adapter/repository/ManualDraftContainer";

export const ManualDraftScreen = ({
	manualDraftId,
}: {
	manualDraftId: string;
}) => (
	<ManualDraftContainer key={manualDraftId} manualDraftId={manualDraftId} />
);
