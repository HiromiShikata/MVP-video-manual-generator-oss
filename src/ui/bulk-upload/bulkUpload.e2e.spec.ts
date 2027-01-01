import { expect, type Page, test } from "@playwright/test";
import { e2eDisplayName } from "../../e2e/loginFixture";

const logIn = async (page: Page) => {
	await page.goto("/");
	await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
};

const openOrganizations = async (page: Page) => {
	await page
		.getByRole("navigation", { name: "管理メニュー" })
		.getByRole("link", { name: "組織" })
		.click();
	await expect(
		page.locator("main").getByRole("heading", { name: "組織" }),
	).toBeVisible();
};

const openBulkUploadDialog = async (page: Page) => {
	await page.getByRole("button", { name: "CSVで一括登録" }).click();
	await expect(
		page.getByRole("dialog").getByRole("heading", { name: "CSVで一括登録" }),
	).toBeVisible();
};

const uniqueName = (prefix: string) =>
	`${prefix}-${Date.now()}-${Math.floor(Math.random() * 100000)}`;

test("@flag-off the CSV upload panel is not shown and the import endpoints return 404", async ({
	page,
}) => {
	await logIn(page);
	await openOrganizations(page);

	await expect(page.getByRole("button", { name: "CSVで一括登録" })).toHaveCount(
		0,
	);
	await expect(
		page.getByRole("link", { name: "テンプレートをダウンロード" }),
	).toHaveCount(0);

	for (const path of [
		"/api/users/import",
		"/api/organizations/import",
		"/api/positions/import",
	]) {
		const response = await page.request.post(path, {
			data: { csvText: "organizationName\nSales", commit: false },
		});
		expect(response.status()).toBe(404);
	}
});

test("@flag-on the users page offers the users template download", async ({
	page,
}) => {
	await logIn(page);
	await page
		.getByRole("navigation", { name: "管理メニュー" })
		.getByRole("link", { name: "ユーザー" })
		.click();

	await expect(
		page.getByRole("button", { name: "CSVで一括登録" }),
	).toBeVisible();
	await openBulkUploadDialog(page);
	const downloadPromise = page.waitForEvent("download");
	await page.getByRole("link", { name: "テンプレートをダウンロード" }).click();
	const download = await downloadPromise;
	expect(download.suggestedFilename()).toBe("users-template.csv");
});

test("@flag-on a valid organizations CSV is validated per row and registered", async ({
	page,
}) => {
	await logIn(page);
	await openOrganizations(page);
	await openBulkUploadDialog(page);

	const organizationName = uniqueName("E2E一括組織");
	await page.getByLabel("CSVファイル").setInputFiles({
		name: "organizations.csv",
		mimeType: "text/csv",
		buffer: Buffer.from(`organizationName\r\n${organizationName}\r\n`, "utf8"),
	});
	await page.getByRole("button", { name: "検査する" }).click();

	await expect(
		page.getByRole("cell", { name: "登録できる", exact: true }),
	).toBeVisible();
	await page.getByRole("button", { name: "登録する" }).click();
	await expect(page.getByText("登録しました")).toBeVisible();
	await page.getByRole("button", { name: "閉じる" }).click();
	await expect(
		page.locator("main").getByText(organizationName, { exact: true }),
	).toBeVisible();
});

test("@flag-on a CSV with an error shows per-row errors and disables registration", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await logIn(page);
	await openOrganizations(page);
	await openBulkUploadDialog(page);

	await page.getByLabel("CSVファイル").setInputFiles({
		name: "organizations-error.csv",
		mimeType: "text/csv",
		buffer: Buffer.from("organizationName\r\n,\r\n", "utf8"),
	});
	await page.getByRole("button", { name: "検査する" }).click();

	await expect(page.getByText("直す: 組織名は必須です")).toBeVisible();
	const dialogBox = await page.getByRole("dialog").boundingBox();
	expect(dialogBox?.width).toBeGreaterThan(700);
	expect(dialogBox?.width).toBeLessThanOrEqual(896);
	await expect(page.getByRole("button", { name: "登録する" })).toBeDisabled();
});
