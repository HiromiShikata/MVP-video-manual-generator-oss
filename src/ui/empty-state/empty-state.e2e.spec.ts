import { expect, type Page, test } from "@playwright/test";
import {
	e2eDisplayName,
	e2eLoginEmail,
	e2eLoginPassword,
} from "../../e2e/loginFixture";

test.use({ storageState: { cookies: [], origins: [] } });

const emptyStateFlagOn = (process.env.E2E_FEATURE_FLAGS ?? "")
	.split(",")
	.map((name) => name.trim())
	.includes("empty-state");

const emptyLineText = "依頼はまだありません";
const recordingEmptyLineText = "録画はまだありません";

const logIn = async (page: Page) => {
	await page.goto("/");
	await page.getByLabel("メールアドレス").fill(e2eLoginEmail);
	await page.getByLabel("パスワード").fill(e2eLoginPassword);
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
};

const openRequests = async (page: Page) => {
	await page
		.getByRole("navigation", { name: "メインメニュー" })
		.getByRole("link", { name: "依頼" })
		.click();
};

const answerRecordingsEmpty = async (page: Page) => {
	await page.route("**/api/recordings", (route) =>
		route.request().method() === "GET"
			? route.fulfill({ json: { recordings: [] } })
			: route.continue(),
	);
};

const openRecordings = async (page: Page) => {
	await page
		.getByRole("navigation", { name: "メインメニュー" })
		.getByRole("link", { name: "録画" })
		.click();
};

const answerInboxEmpty = async (page: Page) => {
	await page.route("**/api/work-sharing-requests", (route) =>
		route.request().method() === "GET"
			? route.fulfill({ json: [] })
			: route.continue(),
	);
};

test.describe("empty state of the requests inbox @flag-on", () => {
	test.describe("with the empty-state feature flag on", () => {
		test.skip(
			!emptyStateFlagOn,
			"runs only when E2E_FEATURE_FLAGS lists empty-state",
		);

		test("依頼 shows the empty line for an inbox with no requests", async ({
			page,
		}) => {
			await answerInboxEmpty(page);
			await logIn(page);
			await openRequests(page);
			await expect(
				page.getByRole("heading", { name: "依頼", exact: true }),
			).toBeVisible();
			await expect(
				page.getByText(emptyLineText, { exact: true }),
			).toBeVisible();
		});

		test("依頼 hides the empty line when the inbox has requests", async ({
			page,
		}) => {
			await logIn(page);
			await openRequests(page);
			await expect(
				page.getByRole("heading", { name: "依頼", exact: true }),
			).toBeVisible();
			await expect(page.getByText(emptyLineText, { exact: true })).toHaveCount(
				0,
			);
		});

		test("recordings shows only the heading and empty line with no recordings", async ({
			page,
		}) => {
			await answerRecordingsEmpty(page);
			await logIn(page);
			await openRecordings(page);
			await expect(
				page.getByRole("heading", { name: "録画", exact: true }),
			).toBeVisible();
			await expect(
				page.getByText(recordingEmptyLineText, { exact: true }),
			).toBeVisible();
			await expect(page.getByText("日付", { exact: true })).not.toBeVisible();
			await expect(
				page.getByRole("combobox", { name: "録画した人" }),
			).not.toBeVisible();
		});
	});

	test.describe("with the empty-state feature flag off", () => {
		test.skip(
			emptyStateFlagOn,
			"runs only when E2E_FEATURE_FLAGS does not list empty-state",
		);

		test("依頼 shows no empty line for an inbox with no requests", async ({
			page,
		}) => {
			await answerInboxEmpty(page);
			await logIn(page);
			await openRequests(page);
			await expect(
				page.getByRole("heading", { name: "依頼", exact: true }),
			).toBeVisible();
			await expect(page.getByText(emptyLineText, { exact: true })).toHaveCount(
				0,
			);
		});
	});
});
