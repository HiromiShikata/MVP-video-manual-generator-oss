import { describe, expect, it } from "vitest";
import { isRecordingBrowser } from "./recordingBrowserSupport";

const chromeDesktop =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const edgeDesktop = `${chromeDesktop} Edg/131.0.0.0`;
const firefoxDesktop =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0";
const safariDesktop =
	"Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const chromeAndroid = `${chromeDesktop.replace("Windows NT 10.0; Win64; x64", "Linux; Android 14; Pixel 8")} Mobile Safari/537.36`;
const safariIphone =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const operaDesktop = `${chromeDesktop} OPR/117.0.0.0`;

describe("isRecordingBrowser", () => {
	it.each([
		{ name: "desktop Chrome", userAgent: chromeDesktop, expected: true },
		{ name: "desktop Edge", userAgent: edgeDesktop, expected: true },
		{ name: "desktop Firefox", userAgent: firefoxDesktop, expected: false },
		{ name: "desktop Safari", userAgent: safariDesktop, expected: false },
		{ name: "Chrome on Android", userAgent: chromeAndroid, expected: false },
		{ name: "Safari on iPhone", userAgent: safariIphone, expected: false },
		{ name: "Opera desktop", userAgent: operaDesktop, expected: false },
		{ name: "empty user agent", userAgent: "", expected: false },
	])("$name -> $expected", ({ userAgent, expected }) => {
		expect(isRecordingBrowser(userAgent)).toBe(expected);
	});
});
