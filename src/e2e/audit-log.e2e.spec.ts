import { type Page, expect, test } from "@playwright/test";
import { e2eLoginEmail, e2eLoginPassword } from "./loginFixture";

const signIn = async (page: Page) => {
	await page.goto("/");
	await page.getByLabel("メールアドレス").fill(e2eLoginEmail);
	await page.getByLabel("パスワード").fill(e2eLoginPassword);
	await page.getByRole("button", { name: "ログイン" }).click();
};

test("@flag-on Owner can navigate to audit logs, see sign-in, and download CSV", async ({
	page,
}) => {
	await signIn(page);
	await page.getByRole("link", { name: /監査ログ/ }).click();
	const auditLogSection = page.locator("section");
	await expect(
		auditLogSection.getByRole("heading", { name: "監査ログ" }),
	).toBeVisible();
	await expect(
		auditLogSection.getByRole("cell", { name: /ログイン|POST/ }),
	).toBeVisible();
	const download = page.waitForEvent("download");
	await page.getByRole("button", { name: /CSV/ }).click();
	await expect((await download).suggestedFilename()).toBe("audit-logs.csv");
});
test("@flag-off hides the audit log navigation entry", async ({ page }) => {
	await signIn(page);
	await expect(page.getByRole("link", { name: /監査ログ/ })).toHaveCount(0);
});
