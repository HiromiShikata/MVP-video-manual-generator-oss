import { expect, type Page, test } from "@playwright/test";
import {
	e2eDisplayName,
	e2eLoginEmail,
	e2eLoginPassword,
} from "../../e2e/loginFixture";

const saveAndWait = async (
	page: Page,
	buttonName: string,
	buttonIndex: number,
	apiPath: string,
) => {
	const saved = page.waitForResponse((response) =>
		response.url().endsWith(apiPath),
	);
	await page.getByRole("button", { name: buttonName }).nth(buttonIndex).click();
	await saved;
};

const changePasswordAndWait = async (page: Page) => {
	const saved = page.waitForResponse((response) =>
		response.url().endsWith("/api/settings/password"),
	);
	await page.getByRole("button", { name: "変更" }).click();
	await saved;
};

test("@flag-off hides the settings control and page", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
	await expect(page.getByRole("link", { name: "設定" })).toHaveCount(0);
	await page.goto("/settings");
	await expect(page.getByRole("heading", { name: "設定" })).toHaveCount(0);
});

test("@flag-on opens settings from the header", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
	await page.getByRole("link", { name: "設定" }).click();
	await expect(page.getByRole("heading", { name: "設定" })).toBeVisible();
	const displayName = page.getByLabel("表示名");
	await expect(displayName).toBeVisible();
	await expect(page.getByLabel("会社名")).toHaveValue("E2E テナント");
	await displayName.fill("E2E 設定利用者");
	await saveAndWait(page, "保存", 0, "/api/settings/display-name");
	await expect(page.getByRole("banner")).toContainText("E2E 設定利用者");
	await displayName.fill("a".repeat(51));
	await page.getByRole("button", { name: "保存" }).first().click();
	await expect(page.getByText("1〜50字で入力")).toBeVisible();
	await expect(page.getByRole("banner")).toContainText("E2E 設定利用者");

	const tenantName = page.getByLabel("会社名");
	await expect(tenantName).toBeVisible();
	await tenantName.fill("E2E 設定テナント");
	await saveAndWait(page, "保存", 1, "/api/settings/tenant-name");
	await tenantName.fill("E2E テナント");
	await saveAndWait(page, "保存", 1, "/api/settings/tenant-name");

	await page.getByLabel("現在のパスワード").fill("wrong-password");
	await page.getByLabel("新しいパスワード").fill("e2e-temporary-password");
	await page.getByRole("button", { name: "変更" }).click();
	await expect(page.getByText("現在のパスワードが違います")).toBeVisible();
	await page.getByLabel("現在のパスワード").fill(e2eLoginPassword);
	await changePasswordAndWait(page);
	await page.getByLabel("現在のパスワード").fill("e2e-temporary-password");
	await page.getByLabel("新しいパスワード").fill(e2eLoginPassword);
	await changePasswordAndWait(page);

	await displayName.fill("E2E 利用者");
	await saveAndWait(page, "保存", 0, "/api/settings/display-name");
	await expect(page.getByRole("banner")).toContainText("E2E 利用者");
});

test.describe("@flag-on signed-out settings", () => {
	test.use({ storageState: { cookies: [], origins: [] } });

	test("signs out from settings and remains signed out after reload", async ({
		page,
	}) => {
		await page.goto("/");
		await page.getByLabel("メールアドレス").fill(e2eLoginEmail);
		await page.getByLabel("パスワード").fill(e2eLoginPassword);
		await page.getByRole("button", { name: "ログイン" }).click();
		await expect(page.getByRole("banner")).toContainText(e2eDisplayName);

		await page.getByRole("link", { name: "設定" }).click();
		await expect(page.getByRole("heading", { name: "設定" })).toBeVisible();
		await page.getByRole("button", { name: "ログアウト" }).click();

		await expect(page.getByLabel("メールアドレス")).toBeVisible();
		await expect(page.getByLabel("パスワード")).toBeVisible();
		await expect(page.getByRole("button", { name: "ログイン" })).toBeVisible();

		await page.reload();
		await expect(page.getByLabel("メールアドレス")).toBeVisible();
		await expect(page.getByLabel("パスワード")).toBeVisible();
		await expect(page.getByRole("button", { name: "ログイン" })).toBeVisible();
	});
});
