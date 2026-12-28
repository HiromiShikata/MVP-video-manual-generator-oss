import { type Page, expect, test } from "@playwright/test";
import { expectNoVisibleOverflow } from "../../../scripts/e2e/assert-no-visible-overflow";
import {
	e2eDisplayName,
	e2eLoginEmail,
	e2eLoginPassword,
} from "../../e2e/loginFixture";

const logIn = async (page: Page) => {
	await page.goto("/");
	await page.getByLabel("メールアドレス").fill(e2eLoginEmail);
	await page.getByLabel("パスワード").fill(e2eLoginPassword);
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
};

test("ユーザー keeps every user column within a 390px viewport", async ({
	page,
}) => {
	await logIn(page);
	await page
		.getByRole("navigation", { name: "管理メニュー" })
		.getByRole("link", { name: "ユーザー" })
		.click();
	await page.setViewportSize({ width: 390, height: 844 });
	const main = page.locator("main");
	await expect(main.getByRole("heading", { name: "ユーザー" })).toBeVisible();
	await expect(
		main.getByText(e2eDisplayName, { exact: true }).first(),
	).toBeVisible();
	const firstRowCells = main.locator("tbody tr").first().locator("td");
	for (const cellIndex of [4, 5, 6]) {
		const cell = firstRowCells.nth(cellIndex);
		await expect(cell).toBeVisible();
		const right = await cell.evaluate(
			(element) => element.getBoundingClientRect().right,
		);
		expect(right).toBeLessThanOrEqual(390);
	}
	await expectNoVisibleOverflow(page);
});
