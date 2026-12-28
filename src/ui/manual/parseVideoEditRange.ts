import { formatRecordingTime } from "./formatRecordingTime";

export type VideoEditRangeInput = {
	startText: string;
	endText: string;
	recordingDurationSeconds: number | null;
};

export type VideoEditRangeResult =
	| { status: "ok"; startOffsetSeconds: number; endOffsetSeconds: number }
	| {
			status: "error";
			reason:
				| "invalidTimeText"
				| "recordingLengthUnknown"
				| "startNotBeforeEnd"
				| "beyondRecordingLength";
	  };

const parseMinutesAndSeconds = (text: string): number | null => {
	const match = /^(\d+):([0-5]\d)$/.exec(text.trim());
	if (match === null) return null;
	return Number(match[1]) * 60 + Number(match[2]);
};

export const parseRecordingTime = (text: string): number | null =>
	parseMinutesAndSeconds(text);

export const parseVideoEditRange = (
	input: VideoEditRangeInput,
): VideoEditRangeResult => {
	const startOffsetSeconds = parseMinutesAndSeconds(input.startText);
	const endOffsetSeconds = parseMinutesAndSeconds(input.endText);
	if (startOffsetSeconds === null || endOffsetSeconds === null)
		return { status: "error", reason: "invalidTimeText" };
	if (input.recordingDurationSeconds === null)
		return { status: "error", reason: "recordingLengthUnknown" };
	if (startOffsetSeconds >= endOffsetSeconds)
		return { status: "error", reason: "startNotBeforeEnd" };
	if (endOffsetSeconds > input.recordingDurationSeconds)
		return { status: "error", reason: "beyondRecordingLength" };
	return { status: "ok", startOffsetSeconds, endOffsetSeconds };
};

export const videoEditRangeErrorMessage = (
	result: Extract<VideoEditRangeResult, { status: "error" }>,
	recordingDurationSeconds: number | null,
): string => {
	switch (result.reason) {
		case "invalidTimeText":
			return "時間は mm:ss の形式で入力してください";
		case "recordingLengthUnknown":
			return "録画の長さを読み込めていません";
		case "startNotBeforeEnd":
			return "開始は終了より前にしてください";
		case "beyondRecordingLength":
			return `録画の長さ ${formatRecordingTime(recordingDurationSeconds ?? 0)} を超えています`;
	}
};
