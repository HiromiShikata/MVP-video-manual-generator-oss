import { ManualUsagePanel } from "../presentation/ManualUsagePanel";
import { useManualUsage } from "./useManualUsage";

export const ManualUsagePanelContainer = ({
	manualId,
}: {
	manualId: string;
}) => {
	const state = useManualUsage(manualId);
	return (
		<ManualUsagePanel
			summary={state.summary}
			loading={state.loading}
			loadError={state.loadError}
			source={state.source}
			recording={state.recording}
			recordError={state.recordError}
			onRecord={(input) => {
				void state.record(input);
			}}
		/>
	);
};
