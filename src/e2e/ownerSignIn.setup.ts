import { expect, test as setup } from "@playwright/test";
import {
	e2eDisplayName,
	e2eLoginEmail,
	e2eLoginPassword,
	ownerStorageStatePath,
} from "./loginFixture";

setup(
	"sign in as the e2e owner once through the login form",
	async ({ page }) => {
		await page.goto("/");
		await page.getByLabel("メールアドレス").fill(e2eLoginEmail);
		await page.getByLabel("パスワード").fill(e2eLoginPassword);
		await page.getByRole("button", { name: "ログイン" }).click();
		await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
		await page.context().storageState({ path: ownerStorageStatePath });
	},
);
