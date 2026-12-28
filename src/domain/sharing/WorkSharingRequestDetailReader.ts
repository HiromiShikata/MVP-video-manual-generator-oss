export type WorkSharingRequestWorkStatistics = {
	dailyOperationCount: number;
	dailyMinutes: number;
	shareOfWorkPercent: number;
};

export type WorkSharingRequestRecordingClip = {
	recordingId: string;
	startOffsetSeconds: number;
	endOffsetSeconds: number;
	hasRecordingVideo: boolean;
};

export interface WorkSharingRequestDetailReader {
	readWorkSharingRequestDetail(input: {
		workId: string;
		recipientUserId: string;
	}): Promise<{
		workName?: string;
		workStatistics: WorkSharingRequestWorkStatistics | null;
		recordingClips: WorkSharingRequestRecordingClip[];
	}>;
}
