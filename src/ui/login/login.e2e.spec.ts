import { expect, test } from "@playwright/test";
import {
	e2eDisplayName,
	e2eLoginEmail,
	e2eLoginPassword,
	e2eTenantName,
	e2eWrongPassword,
} from "../../e2e/loginFixture";

// The login flow itself is under test, so this spec starts without the saved owner session.
test.use({ storageState: { cookies: [], origins: [] } });

const mainMenuEntries = ["依頼", "録画", "業務", "マニュアル"];

test("a wrong password is refused, then the correct login shows the header and sidebar", async ({
	page,
}) => {
	await page.goto("/");
	await page.getByLabel("メールアドレス").fill(e2eLoginEmail);
	await page.getByLabel("パスワード").fill(e2eWrongPassword);
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page.getByRole("alert")).toHaveText(
		"メールアドレスかパスワードが正しくありません",
	);

	await page.getByLabel("パスワード").fill(e2eLoginPassword);
	await page.getByRole("button", { name: "ログイン" }).click();
	const header = page.getByRole("banner");
	await expect(header).toContainText("AIマニュアル自動作成");
	await expect(header).toContainText(e2eTenantName);
	await expect(header).toContainText(e2eDisplayName);
	const mainMenu = page.getByRole("navigation", { name: "メインメニュー" });
	for (const entry of mainMenuEntries) {
		await expect(mainMenu.getByRole("link", { name: entry })).toBeVisible();
	}
	await expect(
		page.getByRole("navigation", { name: "管理メニュー" }).getByRole("link", {
			name: "ユーザー",
		}),
	).toBeVisible();

	await page.reload();
	await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
	await expect(mainMenu.getByRole("link", { name: "依頼" })).toBeVisible();
});
