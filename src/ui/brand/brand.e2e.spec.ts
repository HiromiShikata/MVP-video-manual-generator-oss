import { expect, test } from "@playwright/test";
import { e2eLoginEmail, e2eLoginPassword } from "../../e2e/loginFixture";

// The login page and its sign-in form are under test, so this spec starts without the saved owner session.
test.use({ storageState: { cookies: [], origins: [] } });

test("@flag-off the login page and the header keep the current name and title", async ({
	page,
}) => {
	await page.goto("/");
	await expect(
		page.getByRole("heading", { name: "AIマニュアル自動作成" }),
	).toBeVisible();
	await expect(page).toHaveTitle("AIマニュアル自動作成");
	await page.getByLabel("メールアドレス").fill(e2eLoginEmail);
	await page.getByLabel("パスワード").fill(e2eLoginPassword);
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page.getByRole("banner")).toContainText("AIマニュアル自動作成");
	await expect(page).toHaveTitle("AIマニュアル自動作成");
});

test("@brand-on the login page and the header show the branded name and the indigo action colour", async ({
	page,
}) => {
	await page.goto("/");
	await expect(
		page.getByRole("heading", { name: "業務手順書メーカー" }),
	).toBeVisible();
	await expect(page).toHaveTitle("業務手順書メーカー");
	await expect(page.locator("html")).toHaveAttribute("data-brand", "on");
	const loginButton = page.getByRole("button", { name: "ログイン" });
	await expect(loginButton).toHaveCSS("background-color", "rgb(29, 78, 137)");
	await page.getByLabel("メールアドレス").fill(e2eLoginEmail);
	await page.getByLabel("パスワード").fill(e2eLoginPassword);
	await loginButton.click();
	await expect(page.getByRole("banner")).toContainText("業務手順書メーカー");
	await expect(page).toHaveTitle("業務手順書メーカー");
});
