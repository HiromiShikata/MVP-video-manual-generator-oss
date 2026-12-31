import { describe, expect, it } from "vitest";
import { manualCreationFailureMessage } from "./manualCreationFailureMessage";

const materialMissing =
	"業務を説明する会話がないため、業務を共有してから、もう一度作ってください。";
const sceneMissing =
	"録画にこの業務の場面がないため、録画の解析が終わってから、もう一度作ってください。";
const stepsUnusable =
	"手順をうまくまとめられなかったため、もう一度作ってください。";
const frameNotChosen = "手順の画像を選べなかったため、もう一度作ってください。";
const recordingImageMissing =
	"録画に手順の画像がないため、業務を共有し直してから、もう一度作ってください。";
const voiceFailed =
	"音声を処理できなかったため、少し時間をおいて、もう一度作ってください。";
const limitReached =
	"今日の作成回数が上限に達したため、明日、もう一度作ってください。";
const fallback =
	"手順書を作れなかったため、少し時間をおいて、もう一度作ってください。";

describe("manualCreationFailureMessage", () => {
	it.each([
		["noSourceMessages", materialMissing],
		["noOccurrences", sceneMissing],
		["stepOutsideOccurrence", stepsUnusable],
		["stepWithoutFrame", frameNotChosen],
		["noRecordingFrames", recordingImageMissing],
		["document_emptyHeading", stepsUnusable],
		["document_emptySteps", stepsUnusable],
		["voiceUnavailable", voiceFailed],
		["dailyLimitReached", limitReached],
		["unexpectedError", fallback],
		["somethingNew", fallback],
	])("turns %s into a Japanese sentence", (reason, message) => {
		expect(manualCreationFailureMessage(reason)).toBe(message);
	});
});
