import { useCallback, useEffect, useState } from "react";
import {
	fetchManualReadingStatus,
	type ManualReadingStatusValue,
	recordManualReading,
} from "../skill/skillRequests";

export const useManualReadingStatus = (
	enabled: boolean,
	manualId: string | null,
	latestVersionNumber: number | null,
) => {
	const [status, setStatus] = useState<ManualReadingStatusValue | null>(null);
	useEffect(() => {
		if (!enabled || manualId === null || latestVersionNumber === null) {
			setStatus(null);
			return;
		}
		let active = true;
		fetchManualReadingStatus(fetch, manualId).then(
			(value) => {
				if (active) setStatus(value);
			},
			() => {
				if (active) setStatus(null);
			},
		);
		return () => {
			active = false;
		};
	}, [enabled, manualId, latestVersionNumber]);
	const markRead = useCallback(
		async (manualVersionNumber: number) => {
			if (manualId === null) return;
			const { readAt } = await recordManualReading(fetch, {
				manualId,
				manualVersionNumber,
			});
			setStatus({
				currentVersionNumber: manualVersionNumber,
				viewerReadAt: readAt,
			});
		},
		[manualId],
	);
	return { status, markRead };
};
