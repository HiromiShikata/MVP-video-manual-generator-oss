export type WorkSharingRequestInboxStatus =
	| "unanswered"
	| "shared"
	| "manualReviewRequested";

export type WorkSharingRequestInboxItem = {
	workSharingRequestId: string;
	title: string;
	deliveredAt: string;
	requestStatus: WorkSharingRequestInboxStatus;
	estimatedRequiredMinutes: number;
};

export type WorkSharingRequestRecordingClip = {
	recordingId: string;
	startOffsetSeconds: number;
	endOffsetSeconds: number;
	hasRecordingVideo: boolean;
};

export type WorkSharingRequestWorkStatistics = {
	dailyOperationCount: number;
	dailyMinutes: number;
	shareOfWorkPercent: number;
};

export type WorkSharingRequestDetail = WorkSharingRequestInboxItem & {
	requestText: string;
	recordingClips: WorkSharingRequestRecordingClip[];
	workStatistics: WorkSharingRequestWorkStatistics | null;
	sharedSharingMode?: "voice" | "chat" | null;
};
