import { expect, type Page, test } from "@playwright/test";
import { expectNoVisibleOverflow } from "../../../scripts/e2e/assert-no-visible-overflow";
import { e2eDisplayName } from "../../e2e/loginFixture";

const workNoteFlagOn = (process.env.E2E_FEATURE_FLAGS ?? "")
	.split(",")
	.map((name) => name.trim())
	.includes("work-note");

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

const assertNoOverflowAtBothWidths = async (page: Page) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await expectNoVisibleOverflow(page);
	await page.setViewportSize({ width: 390, height: 844 });
	await expectNoVisibleOverflow(page);
};

test.describe("work notes with the work-note flag on @flag-on", () => {
	test.beforeEach(() => {
		test.skip(
			!workNoteFlagOn,
			"runs only when E2E_FEATURE_FLAGS lists work-note",
		);
	});

	test("a user writes a note for a new work and sees it in the work list", async ({
		page,
	}) => {
		const workName = `E2E 業務メモ ${Date.now()}`;
		await logIn(page);
		await page.setViewportSize({ width: 390, height: 844 });
		const main = page.getByRole("navigation", { name: "メインメニュー" });
		await expect(main.getByRole("link", { name: "業務メモ" })).toBeInViewport();
		await expect(
			main.getByRole("link", { name: "スキルマップ" }),
		).toBeInViewport();
		await expect(
			main.getByRole("link", { name: "自分のスキル" }),
		).toBeInViewport();

		await openMainMenu(page, "業務メモ");
		await expect(page.getByRole("heading", { name: "業務メモ" })).toBeVisible();
		await page.getByRole("button", { name: "メモを書く" }).click();
		await expect(
			page.getByRole("heading", { name: "メモを書く" }),
		).toBeVisible();

		await page.getByRole("button", { name: "新しい業務" }).click();
		await page.getByRole("textbox", { name: "業務の名前" }).fill(workName);
		await page
			.getByLabel("メモ", { exact: true })
			.fill("注文番号の欄を先に見ると、差し戻しが減る。");
		await expect(page.getByText("21 / 10,000 文字")).toBeVisible();
		await page.getByRole("button", { name: "保存" }).click();

		await expect(page).toHaveURL(/\/work-notes\?workId=/);
		await expect(page.getByRole("button", { pressed: true })).toContainText(
			workName,
		);
		await expect(
			page.getByText("注文番号の欄を先に見ると、差し戻しが減る。"),
		).toBeVisible();
		await assertNoOverflowAtBothWidths(page);
	});

	test("a note over 10,000 characters cannot be saved", async ({ page }) => {
		await logIn(page);
		await page.goto("/work-notes/new");
		await page.getByLabel("業務を選ぶ").selectOption({ index: 1 });
		await page.getByLabel("メモ", { exact: true }).fill("あ".repeat(10001));
		await expect(page.getByText("10001 / 10,000 文字")).toBeVisible();
		await expect(
			page.getByRole("alert").filter({ hasText: "10,000 文字以内" }),
		).toBeVisible();
		await expect(page.getByRole("button", { name: "保存" })).toBeDisabled();
		await assertNoOverflowAtBothWidths(page);
	});
});

test.describe("work notes with the work-note flag off @flag-off", () => {
	test("the work note menu entry is not shown", async ({ page }) => {
		await logIn(page);
		await expect(
			page
				.getByRole("navigation", { name: "メインメニュー" })
				.getByRole("link", { name: "業務メモ" }),
		).toHaveCount(0);
	});
});
