import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { expectNoVisibleOverflow } from "../../../scripts/e2e/assert-no-visible-overflow";
import {
	e2eDisplayName,
	e2eWorkId,
	e2eWorkName,
	e2eWorkSharingRequestId,
} from "../../e2e/loginFixture";

const signIn = async (page: Page) => {
	await page.goto("/");
	await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
};

const runFlagOnScenario = async (page: Page) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await expect(
		page
			.getByRole("button", { name: /E2E 月次締め処理/ })
			.filter({ hasText: "12/24" }),
	).toBeVisible();
	const requestListFrame = page
		.getByRole("list")
		.filter({
			has: page.getByRole("button", { name: /E2E 月次締め処理/ }),
		})
		.locator("xpath=..");
	await expect(requestListFrame).toHaveCount(1);
	const requestListFrameStyle = await requestListFrame.evaluate((element) => {
		const style = getComputedStyle(element);
		return { overflow: style.overflow, borderRadius: style.borderRadius };
	});
	expect(requestListFrameStyle.overflow).toBe("hidden");
	expect(requestListFrameStyle.borderRadius).not.toBe("0px");
	await page
		.getByRole("button", { name: /E2E 月次締め処理/ })
		.filter({ hasText: "12/24" })
		.click();
	await expect(page).toHaveURL(
		new URL(`/requests/${e2eWorkSharingRequestId}`, page.url()).toString(),
	);
	await page.reload();
	await expect(
		page.locator("dl > div", { hasText: "1日の回数" }).locator("dd"),
	).toHaveText("1.0回");
	await page.goto(
		new URL(`/requests/${e2eWorkSharingRequestId}`, page.url()).toString(),
	);
	await expect(page.getByRole("heading", { name: e2eWorkName })).toBeVisible();
	await expect(page.getByText(e2eWorkId, { exact: true })).toHaveCount(0);
	await expect(
		page.locator("dl > div", { hasText: "1日の回数" }).locator("dd"),
	).toHaveText("1.0回");
	await expect(
		page.locator("dl > div", { hasText: "1日の回数" }).locator("dd"),
	).toHaveText("1.0回");
	await expect(
		page.locator("dl > div", { hasText: "1日の時間" }).locator("dd"),
	).toHaveText("30分");
	await expect(
		page.locator("dl > div", { hasText: "作業時間に占める割合" }).locator("dd"),
	).toHaveText("100%");
	await expect(
		page.locator("dl > div", { hasText: "見込み" }).locator("dd"),
	).toHaveText("30分");
	await expect(
		page.locator(
			'video[src="/api/recordings/recording-e2e-monthly-close/video"]',
		),
	).toHaveCount(1);
	await expect(page.getByText("1:00–30:00")).toContainText("1:00–30:00");
	await page.getByLabel("返信").fill("締め処理の確認です");
	await page.getByRole("button", { name: "送信" }).click();
	await expect(
		page.getByRole("heading", { name: "チャットで共有" }),
	).toBeVisible();
	await expect(
		page.getByText("締め処理の確認です", { exact: true }),
	).toBeVisible();
	await expect(
		page.getByText("E2E 共有の AI 返信", { exact: true }),
	).toHaveCount(2);

	await page
		.getByRole("navigation", { name: "メインメニュー" })
		.getByRole("link", { name: "録画" })
		.click();
	await page
		.getByRole("navigation", { name: "メインメニュー" })
		.getByRole("link", { name: "依頼" })
		.click();
	await page
		.getByRole("button", { name: /E2E 月次締め処理/ })
		.filter({ hasText: "12/24" })
		.click();
	await page.getByLabel("返信").fill("二回目の確認です");
	await page.getByRole("button", { name: "送信" }).click();
	await expect(
		page.getByRole("heading", { name: "チャットで共有" }),
	).toBeVisible();
	await expect(
		page.getByText("締め処理の確認です", { exact: true }),
	).toBeVisible();
	await expect(
		page.getByText("二回目の確認です", { exact: true }),
	).toBeVisible();
	await expect(page.getByRole("alert")).not.toBeVisible();
};

const runFlagOffScenario = async (page: Page) => {
	await expect(page.getByRole("heading", { name: "依頼" })).toBeVisible();
	await expect(page.getByText(e2eWorkName, { exact: true })).not.toBeVisible();
	await page.setViewportSize({ width: 390, height: 844 });
	for (const label of ["業務", "依頼", "録画"]) {
		await page
			.getByRole("navigation", { name: "メインメニュー" })
			.getByRole("link", { name: label })
			.click();
		await expectNoVisibleOverflow(page);
	}
};

test("shares a seeded work request when the work-sharing flag is configured", async ({
	page,
}) => {
	await signIn(page);
	const scenario = process.env.E2E_FEATURE_FLAGS?.split(",").includes(
		"work-sharing",
	)
		? runFlagOnScenario
		: runFlagOffScenario;
	await scenario(page);
});
