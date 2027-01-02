import { expect, type Page, test } from "@playwright/test";
import { expectNoVisibleOverflow } from "../../../scripts/e2e/assert-no-visible-overflow";
import { e2eDisplayName } from "../../e2e/loginFixture";

const userEditFlagOn = (process.env.E2E_FEATURE_FLAGS ?? "")
	.split(",")
	.map((name) => name.trim())
	.includes("user-edit");

const logIn = async (page: Page) => {
	await page.goto("/");
	await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
};

const waitForUsersList = (page: Page) =>
	page.waitForResponse(
		(response) =>
			new URL(response.url()).pathname === "/api/users" &&
			response.request().method() === "GET",
	);

const waitForUserSave = (page: Page) =>
	page.waitForResponse(
		(response) =>
			new URL(response.url()).pathname.startsWith("/api/users/") &&
			response.request().method() === "PATCH",
	);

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
	const edited = waitForUserSave(page);
	await dialog.getByRole("button", { name: "保存" }).click();
	expect((await edited).status()).toBe(200);
	await expect(dialog).toBeHidden();
	const usersLoaded = page.waitForResponse(
		(response) =>
			new URL(response.url()).pathname === "/api/users" &&
			response.request().method() === "GET",
	);
	await page.reload();
	expect((await usersLoaded).status()).toBe(200);

	const reloadedUserRow = page
		.locator("main tbody tr")
		.filter({ hasText: e2eDisplayName })
		.first();
	await expect(
		reloadedUserRow.getByText(selectedRole, { exact: true }),
	).toBeVisible();
});

test("ユーザー keeps every user column within 390px and 1280px viewports", async ({
	page,
}) => {
	await logIn(page);
	const usersListed = waitForUsersList(page);
	await openUsers(page);
	expect((await usersListed).status()).toBe(200);
	const main = page.locator("main");
	await expect(main.getByRole("heading", { name: "ユーザー" })).toBeVisible();
	await expect(
		main.getByText(e2eDisplayName, { exact: true }).first(),
	).toBeVisible();
	if (!userEditFlagOn) {
		await expect(main.getByRole("button", { name: "編集" })).toHaveCount(0);
	}

	await page.setViewportSize({ width: 390, height: 844 });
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
		await dialog.getByRole("button", { name: "キャンセル" }).click();
		await expect(dialog).toBeHidden();
	}

	await page.setViewportSize({ width: 1280, height: 800 });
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

test("ユーザーの利用を止めると、ログインできず、有効に戻すと再びログインできる @flag-on", async ({
	page,
	request,
}) => {
	test.skip(
		!userEditFlagOn,
		"runs only when E2E_FEATURE_FLAGS lists user-edit",
	);

	await logIn(page);
	const stopTestUserName = "E2E 利用停止確認";
	const stopTestLoginEmail = `e2e-stop-${Date.now()}@example.invalid`;
	const stopTestPassword = "e2e-stop-password-0005";
	const me = await page.request.get("/api/me");
	expect(me.status()).toBe(200);
	const { user: currentUser } = (await me.json()) as {
		user: { tenantId: string };
	};
	const created = await page.request.post("/api/users", {
		data: {
			tenantId: currentUser.tenantId,
			displayName: stopTestUserName,
			loginEmail: stopTestLoginEmail,
			password: stopTestPassword,
			roleIds: [],
			userOrganizationPositions: [],
		},
	});
	expect(created.status()).toBe(201);

	const usersListed = waitForUsersList(page);
	await openUsers(page);
	expect((await usersListed).status()).toBe(200);
	const main = page.locator("main");
	const stopTestRow = () =>
		main.locator("tbody tr").filter({ hasText: stopTestLoginEmail }).first();
	await stopTestRow().getByRole("button", { name: "編集" }).click();
	const dialog = page.getByRole("dialog");
	await dialog.getByLabel("状態", { exact: true }).selectOption("stopped");
	const stopped = waitForUserSave(page);
	await dialog.getByRole("button", { name: "保存" }).click();
	expect((await stopped).status()).toBe(200);
	await expect(dialog).toBeHidden();
	await expect(
		stopTestRow().getByText("停止中", { exact: true }),
	).toBeVisible();

	const refusedLogin = await request.post("/api/sessions", {
		data: { loginEmail: stopTestLoginEmail, password: stopTestPassword },
	});
	expect(refusedLogin.status()).toBe(401);

	await stopTestRow().getByRole("button", { name: "編集" }).click();
	await dialog.getByLabel("状態", { exact: true }).selectOption("active");
	const resumed = waitForUserSave(page);
	await dialog.getByRole("button", { name: "保存" }).click();
	expect((await resumed).status()).toBe(200);
	await expect(dialog).toBeHidden();
	await expect(stopTestRow().getByText("有効", { exact: true })).toBeVisible();

	const resumedLogin = await request.post("/api/sessions", {
		data: { loginEmail: stopTestLoginEmail, password: stopTestPassword },
	});
	expect(resumedLogin.status()).toBe(201);
});

test("ユーザーの利用の状態を変える操作は機能フラグが無効のとき出ない @flag-off", async ({
	page,
}) => {
	test.skip(
		userEditFlagOn,
		"runs only when E2E_FEATURE_FLAGS does not list user-edit",
	);

	await logIn(page);
	await openUsers(page);
	const main = page.locator("main");
	await expect(main.getByRole("heading", { name: "ユーザー" })).toBeVisible();
	await expect(main.getByRole("button", { name: "編集" })).toHaveCount(0);
	await expect(page.getByRole("dialog")).toHaveCount(0);
});
