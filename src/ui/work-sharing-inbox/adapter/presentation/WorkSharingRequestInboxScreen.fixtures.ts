import type {
	WorkSharingRequestDetail,
	WorkSharingRequestInboxItem,
} from "../../domain/WorkSharingRequestInbox";

export const approvedDesignInboxItems: WorkSharingRequestInboxItem[] = [
	{
		workSharingRequestId: "request-monthly-profit",
		title: "「月次の部門別損益の集計」の手順を共有してください",
		deliveredAt: "2026-12-21T06:00:00Z",
		requestStatus: "unanswered",
		estimatedRequiredMinutes: 25,
	},
	{
		workSharingRequestId: "request-receivable-collection",
		title: "「売掛金の消込」の手順を共有してください",
		deliveredAt: "2026-12-20T06:00:00Z",
		requestStatus: "shared",
		estimatedRequiredMinutes: 40,
	},
	{
		workSharingRequestId: "request-receivable-manual",
		title: "「売掛金の消込」のマニュアルを確認してください",
		deliveredAt: "2026-12-21T06:00:00Z",
		requestStatus: "manualReviewRequested",
		estimatedRequiredMinutes: 15,
	},
];

export const approvedDesignRequestDetail: WorkSharingRequestDetail = {
	...approvedDesignInboxItems[0],
	requestText:
		"月次の部門別損益の集計について、手順を共有いただけますか。\n作業の進め方や、確認時に気を付けている点を教えてください。\n12/16・12/17・12/18の録画で確認できました。",
	recordingClips: [
		{
			recordingId: "recording-1216",
			startOffsetSeconds: 120,
			endOffsetSeconds: 5460,
			hasRecordingVideo: true,
		},
		{
			recordingId: "recording-1217",
			startOffsetSeconds: 180,
			endOffsetSeconds: 5580,
			hasRecordingVideo: true,
		},
		{
			recordingId: "recording-1218",
			startOffsetSeconds: 60,
			endOffsetSeconds: 5460,
			hasRecordingVideo: true,
		},
	],
	workStatistics: {
		dailyOperationCount: 1,
		dailyMinutes: 92,
		shareOfWorkPercent: 19,
	},
};
