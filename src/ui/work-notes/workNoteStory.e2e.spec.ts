import { type Browser, expect, type Page, test } from "@playwright/test";
import { expectNoVisibleOverflow } from "../../../scripts/e2e/assert-no-visible-overflow";
import {
	e2eDisplayName,
	e2ePersonDisplayName,
	e2ePersonLoginEmail,
	e2ePersonLoginPassword,
	e2eSkillName,
	e2eWorkName,
} from "../../e2e/loginFixture";

const workNoteFlagOn = (process.env.E2E_FEATURE_FLAGS ?? "")
	.split(",")
	.map((name) => name.trim())
	.includes("work-note");

const noteText = "注文番号の欄を先に見ると、差し戻しが減る。";
const editedStepBody = "注文番号の欄を最初に確かめる。";

const capture = async (page: Page, name: string) => {
	for (const width of [1440, 390]) {
		await page.setViewportSize({ width, height: 900 });
		await page.screenshot({
			path: `.local/evidence/e2e/${name}-${width}.png`,
			fullPage: true,
		});
		await expectNoVisibleOverflow(page);
	}
	await page.setViewportSize({ width: 1440, height: 900 });
};

const openMainMenu = async (page: Page, label: string) => {
	await page
		.getByRole("navigation", { name: "メインメニュー" })
		.getByRole("link", { name: label })
		.click();
};

const logInAsOwner = async (page: Page) => {
	await page.goto("/");
	await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
};

const openPersonPage = async (browser: Browser) => {
	const context = await browser.newContext({
		storageState: { cookies: [], origins: [] },
		permissions: ["microphone"],
	});
	const page = await context.newPage();
	await page.goto("/");
	await page.getByLabel("メールアドレス").fill(e2ePersonLoginEmail);
	await page.getByLabel("パスワード").fill(e2ePersonLoginPassword);
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page.getByRole("banner")).toContainText(e2ePersonDisplayName);
	return page;
};

const metric = (page: Page, label: string) =>
	page.getByText(label, { exact: true }).locator("..");

const submitInquiry = async (page: Page, inquiryText: string) => {
	await openMainMenu(page, "問い合わせ");
	await page.getByLabel("問い合わせ内容").fill(inquiryText);
	await page.getByRole("button", { name: "問い合わせる" }).click();
	await expect(page).toHaveURL(/\/inquiries\/[^/]+$/);
};

test.use({
	launchOptions: {
		args: [
			"--use-fake-ui-for-media-stream",
			"--use-fake-device-for-media-stream",
		],
	},
});

test.describe
	.serial("work note story with the work-note flag on @flag-on", () => {
		test.beforeEach(() => {
			test.skip(
				!workNoteFlagOn,
				"runs only when E2E_FEATURE_FLAGS lists work-note",
			);
		});

		test("a person without any recording writes a voice note for a new work", async ({
			browser,
		}) => {
			const page = await openPersonPage(browser);
			const workName = `E2E 梱包作業 ${Date.now()}`;
			await openMainMenu(page, "業務メモ");
			await page.getByRole("button", { name: "メモを書く" }).click();
			await page.getByRole("button", { name: "新しい業務" }).click();
			await page.getByRole("textbox", { name: "業務の名前" }).fill(workName);
			await page.getByRole("button", { name: "音声で書く" }).click();
			await capture(page, "01-voice-recording");
			await page.getByRole("button", { name: "録音を止める" }).click();
			await expect(page.getByLabel("メモ", { exact: true })).toHaveValue(
				noteText,
			);
			await capture(page, "02-voice-transcribed");
			await page.getByRole("button", { name: "保存" }).click();
			await expect(
				page.getByRole("button", { name: new RegExp(workName) }),
			).toBeVisible();
			await capture(page, "03-work-list");
			await page.context().close();
		});

		test("a draft from notes is edited, published, opened and used", async ({
			browser,
		}) => {
			const page = await openPersonPage(browser);
			await openMainMenu(page, "業務メモ");
			await page.getByRole("button", { name: "メモを書く" }).click();
			await page.getByLabel("業務を選ぶ").selectOption({ label: e2eWorkName });
			await page.getByLabel("メモ", { exact: true }).fill(noteText);
			await page.getByRole("button", { name: "保存" }).click();
			await expect(
				page.getByRole("heading", { name: e2eWorkName }),
			).toBeVisible();
			await page.getByRole("button", { name: "マニュアルを作る" }).click();
			await expect(page).toHaveURL(/\/manual-drafts\//);
			await expect(page.getByLabel("手順 1 の本文")).toHaveValue(noteText);
			await capture(page, "04-draft");
			await page.getByLabel("手順 1 の本文").fill(editedStepBody);
			await page.getByRole("button", { name: "保存" }).click();
			await expect(page.getByText("保存しました")).toBeVisible();
			await page.getByRole("button", { name: "公開", exact: true }).click();
			await capture(page, "05-publish-dialog");
			await page.getByRole("button", { name: "公開する" }).click();
			await expect(page).toHaveURL(/\/manuals\//);
			await expect(
				page.getByRole("heading", { name: e2eWorkName }),
			).toBeVisible();
			await expect(
				page.getByRole("listitem").filter({ hasText: editedStepBody }),
			).toBeVisible();
			await capture(page, "06-manual");

			await page.getByRole("button", { name: "できた" }).click();
			await expect(metric(page, "使った回数")).toContainText("1 回");
			await page
				.getByLabel("つまずいた手順")
				.selectOption({ label: `手順 1: ${editedStepBody}` });
			await page
				.getByRole("button", { name: "つまずいた", exact: true })
				.click();
			await expect(metric(page, "使った回数")).toContainText("2 回");
			await expect(metric(page, "使った人")).toContainText("1 名");
			await expect(metric(page, "最も多いつまずき")).toContainText(
				"手順 1（1回）",
			);
			await capture(page, "07-manual-usage");
			await page.context().close();
		});

		test("the usage counts show on the skill detail", async ({ page }) => {
			await logInAsOwner(page);
			await openMainMenu(page, "スキルマップ");
			await page.getByRole("link", { name: e2eSkillName }).click();
			await expect(metric(page, "使った人")).toContainText("1 名");
			await expect(metric(page, "使った回数")).toContainText("2 回");
			await expect(metric(page, "最も多いつまずき")).toContainText("手順 1");
			await capture(page, "08-skill-detail");
		});

		test("an inquiry with evidence cites the manual step and a person approves it", async ({
			browser,
		}) => {
			const page = await openPersonPage(browser);
			await submitInquiry(page, "注文番号の欄はいつ確かめますか");
			await expect(page.getByText("AI の回答案")).toBeVisible();
			await expect(
				page.getByRole("link", {
					name: new RegExp(`${e2eWorkName} 版1 手順1`),
				}),
			).toBeVisible();
			await capture(page, "09-inquiry-draft");
			await page.getByRole("button", { name: "承認する" }).click();
			await expect(page.getByText(/^承認済み/)).toBeVisible();
			await capture(page, "10-inquiry-approved");
			await page.context().close();
		});

		test("an inquiry without evidence asks a person, who replies", async ({
			browser,
		}) => {
			const page = await openPersonPage(browser);
			await submitInquiry(page, "社員食堂の営業時間を教えてください");
			await expect(
				page.getByText("担当者の確認が必要", { exact: true }),
			).toBeVisible();
			await expect(page.getByText("AI の回答案")).toHaveCount(0);
			await capture(page, "11-inquiry-needs-person");
			await page.getByLabel("担当者の回答").fill("12 時から 14 時です。");
			await page.getByRole("button", { name: "回答を保存する" }).click();
			await expect(
				page
					.getByRole("paragraph")
					.filter({ hasText: "12 時から 14 時です。" }),
			).toBeVisible();
			await capture(page, "12-inquiry-person-reply");
			await page.context().close();
		});
	});

test.describe("work note story with the work-note flag off @flag-off", () => {
	test("the sidebar and the work note routes are as before", async ({
		page,
	}) => {
		await logInAsOwner(page);
		const menu = page.getByRole("navigation", { name: "メインメニュー" });
		for (const name of ["業務メモ", "問い合わせ"])
			await expect(menu.getByRole("link", { name })).toHaveCount(0);
		await capture(page, "13-flag-off-home");
		for (const [path, heading] of [
			["/work-notes", "業務メモ"],
			["/work-notes/new", "メモを書く"],
			["/inquiries", "問い合わせ"],
		] as const) {
			await page.goto(path);
			await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
			await expect(page.getByRole("heading", { name: heading })).toHaveCount(0);
		}
		await capture(page, "14-flag-off-route");
	});
});
