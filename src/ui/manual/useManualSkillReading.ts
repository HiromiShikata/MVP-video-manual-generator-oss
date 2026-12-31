import { useCallback, useEffect, useState } from "react";
import {
	fetchManualReadingStatus,
	fetchManualReadingStatuses,
	type ManualReadingStatusItemValue,
	type ManualReadingStatusValue,
	recordManualReading,
} from "../skill/skillRequests";

export const useManualReadingStatuses = (enabled: boolean) => {
	const [statuses, setStatuses] = useState<
		ManualReadingStatusItemValue[] | null
	>(null);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	useEffect(() => {
		if (!enabled) {
			setStatuses(null);
			return;
		}
		let active = true;
		fetchManualReadingStatuses(fetch).then(
			(value) => {
				if (active) setStatuses(value);
			},
			(error: unknown) => {
				if (active)
					setErrorMessage(
						error instanceof Error ? error.message : "読み込めませんでした",
					);
			},
		);
		return () => {
			active = false;
		};
	}, [enabled]);
	const recordRead = useCallback(
		(manualId: string, currentVersionNumber: number, viewerReadAt: string) => {
			setStatuses((current) =>
				current === null
					? current
					: current.map((item) =>
							item.manualId === manualId
								? { ...item, currentVersionNumber, viewerReadAt }
								: item,
						),
			);
		},
		[],
	);
	return { statuses, errorMessage, recordRead };
};

export const useManualReadingStatus = (
	enabled: boolean,
	manualId: string | null,
	latestVersionNumber: number | null,
) => {
	const [status, setStatus] = useState<ManualReadingStatusValue | null>(null);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	useEffect(() => {
		if (!enabled || manualId === null || latestVersionNumber === null) {
			setStatus(null);
			setErrorMessage(null);
			return;
		}
		let active = true;
		fetchManualReadingStatus(fetch, manualId).then(
			(value) => {
				if (active) {
					setStatus(value);
					setErrorMessage(null);
				}
			},
			(error: unknown) => {
				if (active) {
					setStatus(null);
					setErrorMessage(
						error instanceof Error ? error.message : "読み込めませんでした",
					);
				}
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
			return readAt;
		},
		[manualId],
	);
	return { status, errorMessage, markRead };
};
