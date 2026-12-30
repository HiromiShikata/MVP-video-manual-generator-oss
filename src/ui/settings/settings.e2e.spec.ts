import { expect, type Page, test } from "@playwright/test";
import { e2eLoginEmail, e2eLoginPassword } from "../../e2e/loginFixture";

const logIn = async (page: Page) => {
	await page.goto("/");
	await page.getByLabel("メールアドレス").fill(e2eLoginEmail);
	await page.getByLabel("パスワード").fill(e2eLoginPassword);
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page.getByRole("banner")).toBeVisible();
};

test("@flag-off hides the settings control and page", async ({ page }) => {
	await logIn(page);
	await expect(page.getByRole("link", { name: "設定" })).toHaveCount(0);
	await page.goto("/settings");
	await expect(page.getByRole("heading", { name: "設定" })).toHaveCount(0);
});

test("@flag-on opens settings from the header", async ({ page }) => {
	await logIn(page);
	await page.getByRole("link", { name: "設定" }).click();
	await expect(page.getByRole("heading", { name: "設定" })).toBeVisible();
	const displayName = page.getByLabel("表示名");
	await expect(displayName).toBeVisible();
	await displayName.fill("E2E 設定利用者");
	await page.getByRole("button", { name: "保存" }).first().click();
	await expect(page.getByRole("banner")).toContainText("E2E 設定利用者");
	await displayName.fill("a".repeat(51));
	await page.getByRole("button", { name: "保存" }).first().click();
	await expect(page.getByText("1〜50字で入力")).toBeVisible();
	await expect(page.getByRole("banner")).toContainText("E2E 設定利用者");

	const tenantName = page.getByLabel("会社名");
	await expect(tenantName).toBeVisible();
	await tenantName.fill("E2E 設定テナント");
	await page.getByRole("button", { name: "保存" }).nth(1).click();
	await tenantName.fill("E2E テナント");
	await page.getByRole("button", { name: "保存" }).nth(1).click();

	await page.getByLabel("現在のパスワード").fill("wrong-password");
	await page.getByLabel("新しいパスワード").fill("e2e-temporary-password");
	await page.getByRole("button", { name: "変更" }).click();
	await expect(page.getByText("現在のパスワードが違います")).toBeVisible();
	await page.getByLabel("現在のパスワード").fill(e2eLoginPassword);
	await page.getByRole("button", { name: "変更" }).click();
	await page.getByLabel("現在のパスワード").fill("e2e-temporary-password");
	await page.getByLabel("新しいパスワード").fill(e2eLoginPassword);
	await page.getByRole("button", { name: "変更" }).click();

	await displayName.fill("E2E 利用者");
	await page.getByRole("button", { name: "保存" }).first().click();
});
