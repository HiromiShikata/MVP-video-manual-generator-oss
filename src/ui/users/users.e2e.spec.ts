import { expect, type Page, test } from "@playwright/test";
import { expectNoVisibleOverflow } from "../../../scripts/e2e/assert-no-visible-overflow";
import {
	e2eDisplayName,
	e2eLoginEmail,
	e2eLoginPassword,
} from "../../e2e/loginFixture";

const userEditFlagOn = (process.env.E2E_FEATURE_FLAGS ?? "")
	.split(",")
	.map((name) => name.trim())
	.includes("user-edit");

const logIn = async (page: Page) => {
	await page.goto("/");
	await page.getByLabel("メールアドレス").fill(e2eLoginEmail);
	await page.getByLabel("パスワード").fill(e2eLoginPassword);
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
};

const openUsers = async (page: Page) => {
	await page
		.getByRole("navigation", { name: "管理メニュー" })
		.getByRole("link", { name: "ユーザー" })
		.click();
};

test("ユーザーの編集 @flag-on", async ({ page }) => {
	test.skip(
		!userEditFlagOn,
		"runs only when E2E_FEATURE_FLAGS lists user-edit",
	);

	await logIn(page);
	await openUsers(page);

	const main = page.locator("main");
	await expect(main.getByRole("heading", { name: "ユーザー" })).toBeVisible();
	const userRows = main.locator("tbody tr");
	await expect(userRows.first()).toBeVisible();
	const userRowCount = await userRows.count();
	expect(userRowCount).toBeGreaterThan(0);
	for (let rowIndex = 0; rowIndex < userRowCount; rowIndex += 1) {
		await expect(
			userRows.nth(rowIndex).getByRole("button", { name: "編集" }),
		).toBeVisible();
	}

	const userRow = userRows.filter({ hasText: e2eDisplayName }).first();
	await userRow.getByRole("button", { name: "編集" }).click();
	const dialog = page.getByRole("dialog");
	await expect(dialog).toBeVisible();
	for (const label of ["ロール", "組織", "役職"]) {
		await expect(dialog.getByLabel(label, { exact: true })).toBeVisible();
	}
	await expect(
		dialog.getByRole("group", { name: "閲覧できる組織" }),
	).toBeVisible();

	const roleSelect = dialog.getByLabel("ロール", { exact: true });
	await roleSelect.selectOption({ index: 1 });
	const selectedRole =
		(await roleSelect.locator("option:checked").textContent())?.trim() ?? "";
	expect(selectedRole).not.toBe("");
	await dialog.getByRole("button", { name: "保存" }).click();
	await expect(dialog).toBeHidden();
	await page.reload();

	const reloadedUserRow = page
		.locator("main tbody tr")
		.filter({ hasText: e2eDisplayName })
		.first();
	await expect(
		reloadedUserRow.getByText(selectedRole, { exact: true }),
	).toBeVisible();
});

test("ユーザーの編集なし @flag-off", async ({ page }) => {
	test.skip(
		userEditFlagOn,
		"runs only when E2E_FEATURE_FLAGS does not list user-edit",
	);

	await logIn(page);
	await openUsers(page);

	const main = page.locator("main");
	await expect(main.getByRole("heading", { name: "ユーザー" })).toBeVisible();
	await expect(main.getByRole("button", { name: "編集" })).toHaveCount(0);
});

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
	const cellCount = await firstRowCells.count();
	for (let cellIndex = 0; cellIndex < cellCount; cellIndex += 1) {
		const cell = firstRowCells.nth(cellIndex);
		const right = await cell.evaluate(
			(element) => element.getBoundingClientRect().right,
		);
		expect(right).toBeLessThanOrEqual(390);
	}
	await expectNoVisibleOverflow(page);
	if (userEditFlagOn) {
		await main
			.locator("tbody tr")
			.first()
			.getByRole("button", { name: "編集" })
			.click();
		const dialog = page.getByRole("dialog");
		await expect(dialog).toBeVisible();
		const box = await dialog.boundingBox();
		expect(box?.width).toBeGreaterThanOrEqual(389);
		await expectNoVisibleOverflow(page);
	}
});

test("ユーザー has no overflow within a 1280px viewport", async ({ page }) => {
	await logIn(page);
	await openUsers(page);
	await page.setViewportSize({ width: 1280, height: 800 });
	const main = page.locator("main");
	await expect(main.getByRole("heading", { name: "ユーザー" })).toBeVisible();
	await expectNoVisibleOverflow(page);
	if (userEditFlagOn) {
		await main
			.locator("tbody tr")
			.first()
			.getByRole("button", { name: "編集" })
			.click();
		await expect(page.getByRole("dialog")).toBeVisible();
		await expectNoVisibleOverflow(page);
	}
});
