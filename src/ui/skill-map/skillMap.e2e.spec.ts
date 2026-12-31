import { expect, type Page, test } from "@playwright/test";
import { expectNoVisibleOverflow } from "../../../scripts/e2e/assert-no-visible-overflow";
import {
	e2eDisplayName,
	e2ePersonDisplayName,
	e2ePersonLoginEmail,
	e2ePersonLoginPassword,
	e2eSkillName,
} from "../../e2e/loginFixture";

const logIn = async (page: Page) => {
	await page.goto("/");
	await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
};

const openMainMenu = async (page: Page, label: string) => {
	await page
		.getByRole("navigation", { name: "メインメニュー" })
		.getByRole("link", { name: label })
		.click();
};

// Both widths are checked in the same test, as the golden path requires.
const assertNoOverflowAtBothWidths = async (page: Page) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await expectNoVisibleOverflow(page);
	await page.setViewportSize({ width: 390, height: 844 });
	await expectNoVisibleOverflow(page);
};

test.describe("skill map with the skill-map flag on @flag-on", () => {
	test("supervisor confirms a level and the person declares one", async ({
		page,
		browser,
	}) => {
		await logIn(page);
		await openMainMenu(page, "スキルマップ");
		await expect(
			page.getByRole("heading", { name: "スキルマップ" }),
		).toBeVisible();
		await page.getByRole("link", { name: e2eSkillName }).click();

		const personRow = page
			.getByRole("row")
			.filter({ hasText: e2ePersonDisplayName });
		await personRow.getByRole("button", { name: "習熟度を確認" }).click();
		await page.getByRole("button", { name: "確認する" }).click();
		await expect(page.getByText("確認").first()).toBeVisible();
		await expect(page.getByRole("table").last()).toContainText(
			e2ePersonDisplayName,
		);

		// The project's owner storage state must not reach the person's session.
		const personContext = await browser.newContext({
			storageState: { cookies: [], origins: [] },
		});
		const personPage = await personContext.newPage();
		await personPage.goto("/");
		await personPage.getByLabel("メールアドレス").fill(e2ePersonLoginEmail);
		await personPage.getByLabel("パスワード").fill(e2ePersonLoginPassword);
		await personPage.getByRole("button", { name: "ログイン" }).click();
		await expect(personPage.getByRole("banner")).toContainText(
			e2ePersonDisplayName,
		);
		await openMainMenu(personPage, "自分のスキル");
		await expect(
			personPage.getByRole("link", { name: "自分のスキル" }),
		).toHaveAttribute("aria-current", "page");
		await personPage.getByRole("button", { name: "申告する" }).first().click();
		await personPage.getByRole("button", { name: "申告する" }).last().click();
		await expect(personPage.getByRole("table").first()).toContainText("申告");
		await assertNoOverflowAtBothWidths(personPage);
		await personContext.close();

		await assertNoOverflowAtBothWidths(page);
	});
});

test.describe("skill map with the skill-map flag off @flag-off", () => {
	test("no skill sidebar entries and /skills leaves the skill screens", async ({
		page,
	}) => {
		await logIn(page);
		const main = page.getByRole("navigation", { name: "メインメニュー" });
		await expect(main.getByRole("link", { name: "スキルマップ" })).toHaveCount(
			0,
		);
		await expect(main.getByRole("link", { name: "自分のスキル" })).toHaveCount(
			0,
		);
		await page.goto("/skills");
		await expect(
			page.getByRole("heading", { name: "スキルマップ" }),
		).toHaveCount(0);
		await assertNoOverflowAtBothWidths(page);
	});
});
