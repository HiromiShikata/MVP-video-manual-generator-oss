import { expect, type Page, test } from "@playwright/test";
import { expectNoVisibleOverflow } from "../../../scripts/e2e/assert-no-visible-overflow";
import {
	e2eDisplayName,
	e2eMemberDisplayName,
	e2eMemberLoginEmail,
	e2eMemberLoginPassword,
	e2eWorkName,
} from "../../e2e/loginFixture";

const flagNames = (process.env.E2E_FEATURE_FLAGS ?? "")
	.split(",")
	.map((name) => name.trim());
const skillMapFlagOn = flagNames.includes("skill-map");

const viewportWidths = [1280, 390];
const twoDigits = (value: number): string => String(value).padStart(2, "0");
const todayLabel = (): string => {
	const now = new Date();
	return `${now.getFullYear()}/${twoDigits(now.getMonth() + 1)}/${twoDigits(now.getDate())}`;
};

const assertNoOverflowAtBothWidths = async (page: Page) => {
	for (const width of viewportWidths) {
		await page.setViewportSize({ width, height: 800 });
		await expectNoVisibleOverflow(page);
	}
};

const openWorkSection = async (page: Page) => {
	await page
		.getByRole("navigation", { name: "メインメニュー" })
		.getByRole("link", { name: "業務" })
		.click();
};

const openManualSection = async (page: Page) => {
	await page
		.getByRole("navigation", { name: "メインメニュー" })
		.getByRole("link", { name: "マニュアル" })
		.click();
};

const openRequestSection = async (page: Page) => {
	await page
		.getByRole("navigation", { name: "メインメニュー" })
		.getByRole("link", { name: "依頼" })
		.click();
};

const openMainMenu = async (page: Page, label: string) => {
	await page
		.getByRole("navigation", { name: "メインメニュー" })
		.getByRole("link", { name: label })
		.click();
};

const signIn = async (
	page: Page,
	email: string,
	password: string,
	displayName: string,
) => {
	await page.goto("/");
	await page.getByLabel("メールアドレス").fill(email);
	await page.getByLabel("パスワード").fill(password);
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page.getByRole("banner")).toContainText(displayName);
};

const assertMainMenuFitsViewport = async (page: Page) => {
	const viewport = page.viewportSize();
	const mainMenu = page.getByRole("navigation", { name: "メインメニュー" });
	const links = mainMenu.getByRole("link");
	const mainMenuBox = await mainMenu.boundingBox();
	if (viewport === null || mainMenuBox === null) {
		throw new Error("The viewport and main menu must be measurable");
	}
	await expect(links).toHaveCount(6);
	const menuClientWidth = await mainMenu.evaluate(
		(element) => element.clientWidth,
	);
	await expect(mainMenu).toHaveJSProperty("scrollWidth", menuClientWidth);
	for (let index = 0; index < 6; index += 1) {
		const linkBox = await links.nth(index).boundingBox();
		if (linkBox === null)
			throw new Error("Every main menu link must be measurable");
		const textLineCount = await links.nth(index).evaluate((link) => {
			const textRange = document.createRange();
			textRange.selectNodeContents(link);
			return textRange.getClientRects().length;
		});
		expect(textLineCount).toBe(1);
		expect(linkBox.x).toBeGreaterThanOrEqual(mainMenuBox.x);
		expect(linkBox.x + linkBox.width).toBeLessThanOrEqual(
			mainMenuBox.x + mainMenuBox.width,
		);
		expect(linkBox.x + linkBox.width).toBeLessThanOrEqual(viewport.width);
	}
};

test.describe("existing screens with the skill-map feature flag on", () => {
	test.skip(
		!skillMapFlagOn,
		"runs only when E2E_FEATURE_FLAGS lists skill-map",
	);

	test("@skill-map-on keeps all six main menu links visible at 390px on skill screens and manuals", async ({
		page,
	}) => {
		await page.goto("/");
		await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
		await page.setViewportSize({ width: 390, height: 800 });

		await openMainMenu(page, "スキルマップ");
		await expect(
			page.getByRole("link", { name: "スキルマップ" }),
		).toHaveAttribute("aria-current", "page");
		await assertMainMenuFitsViewport(page);

		await openMainMenu(page, "自分のスキル");
		await expect(
			page.getByRole("link", { name: "自分のスキル" }),
		).toHaveAttribute("aria-current", "page");
		await assertMainMenuFitsViewport(page);

		await openMainMenu(page, "マニュアル");
		await expect(
			page.getByRole("link", { name: "マニュアル" }),
		).toHaveAttribute("aria-current", "page");
		await assertMainMenuFitsViewport(page);
	});

	test("@skill-map-on a supervisor adds a work to a skill, a person reads the manual, asks a question and sees the answer under the step", async ({
		page,
		browser,
	}) => {
		const skillName = "E2E 棚卸し手順のスキル";
		const questionText = "E2E 締め日はいつですか";
		const answerText = "E2E 毎月末日です";

		await page.goto("/");
		await openWorkSection(page);
		await page.getByRole("checkbox", { name: `${e2eWorkName}を選ぶ` }).check();
		await page.getByRole("button", { name: "スキルマップに追加" }).click();
		await page
			.getByRole("combobox", { name: "スキル", exact: true })
			.selectOption("new");
		await page.getByLabel("スキル名", { exact: true }).fill(skillName);
		await page.getByRole("button", { name: "追加", exact: true }).click();
		const workCheckbox = page.getByRole("checkbox", {
			name: `${e2eWorkName}を選ぶ`,
		});
		await expect(workCheckbox).not.toBeChecked();
		const workName = page.getByText(e2eWorkName, { exact: true }).first();
		for (const width of viewportWidths) {
			await page.setViewportSize({ width, height: 800 });
			const checkboxBox = await workCheckbox.boundingBox();
			const workNameBox = await workName.boundingBox();
			expect(checkboxBox).not.toBeNull();
			expect(workNameBox).not.toBeNull();
			expect(workNameBox?.x).toBe(
				(checkboxBox?.x ?? 0) + (checkboxBox?.width ?? 0) + 8,
			);
		}
		await assertNoOverflowAtBothWidths(page);

		const memberContext = await browser.newContext({
			baseURL: test.info().project.use.baseURL,
			storageState: { cookies: [], origins: [] },
		});
		try {
			const member = await memberContext.newPage();
			await signIn(
				member,
				e2eMemberLoginEmail,
				e2eMemberLoginPassword,
				e2eMemberDisplayName,
			);

			await openManualSection(member);
			await member
				.getByRole("navigation", { name: "マニュアル一覧" })
				.getByRole("button")
				.first()
				.click();
			await expect(
				member.getByRole("heading", { name: "E2E 業務" }),
			).toBeVisible();
			await member.setViewportSize({ width: 1280, height: 800 });
			const stepImage = member.locator("img").first();
			const stepImageBox = await stepImage.boundingBox();
			expect(stepImageBox?.width).toBeGreaterThanOrEqual(560);
			await member.setViewportSize({ width: 390, height: 800 });
			const manualTitleBox = await member
				.getByRole("heading", { name: "E2E 業務" })
				.boundingBox();
			const manualControlsBox = await member
				.getByRole("button", { name: "読み終えた" })
				.boundingBox();
			expect(manualTitleBox?.y).not.toBeUndefined();
			expect(manualControlsBox?.y).not.toBeUndefined();
			expect(
				(manualTitleBox?.y ?? 0) + (manualTitleBox?.height ?? 0),
			).toBeLessThanOrEqual(manualControlsBox?.y ?? 0);
			await member.getByRole("button", { name: "読み終えた" }).click();
			await expect(
				member.getByText(`読了 ${todayLabel()}`, { exact: true }),
			).toBeVisible();

			await member.getByRole("button", { name: "質問する" }).first().click();
			await member
				.getByRole("textbox", { name: "質問", exact: true })
				.fill(questionText);
			await member.getByRole("button", { name: "質問する" }).first().click();
			await expect(
				member.getByText(questionText, { exact: true }),
			).toBeVisible();

			await openRequestSection(page);
			const questionRow = page.getByRole("row", {
				name: new RegExp(questionText),
			});
			await expect(questionRow).toHaveCount(1);
			await expect(questionRow).toContainText("E2E 業務");
			await expect(questionRow).toContainText("操作手順");
			await expect(questionRow).toContainText(e2eMemberDisplayName);
			await questionRow.getByRole("button", { name: "答える" }).click();
			await page
				.getByRole("textbox", { name: "回答", exact: true })
				.fill(answerText);
			await page.getByRole("button", { name: "送信", exact: true }).click();
			await expect(questionRow).toHaveCount(0);
			await assertNoOverflowAtBothWidths(page);

			await member.reload();
			await expect(member.getByText(answerText, { exact: true })).toBeVisible();
			await expect(
				member.getByRole("heading", { name: "E2E 業務" }),
			).toBeVisible();
			await expect(member.getByText("操作手順", { exact: true })).toBeVisible();
			await expect(
				member
					.getByText(`${e2eMemberDisplayName} ・`, { exact: false })
					.first(),
			).toBeVisible();
			await expect(
				member.getByText(`${e2eDisplayName} ・`, { exact: false }).first(),
			).toBeVisible();
			await assertNoOverflowAtBothWidths(member);

			await page
				.getByRole("navigation", { name: "管理メニュー" })
				.getByRole("link", { name: "ロール" })
				.click();
			await assertNoOverflowAtBothWidths(page);
		} finally {
			await memberContext.close();
		}
	});
});

const existingScreenFlagsOn = ["manual", "work-list", "work-sharing"].every(
	(name) => flagNames.includes(name),
);

test.describe("existing screens with the skill-map feature flag off", () => {
	test.skip(
		skillMapFlagOn || !existingScreenFlagsOn,
		"runs only when E2E_FEATURE_FLAGS lists manual, work-list and work-sharing but not skill-map",
	);

	test("@skill-map-off the work, manual and request screens keep today's controls and stay within 1280 and 390 wide", async ({
		page,
	}) => {
		await page.goto("/");
		await expect(page.getByRole("banner")).toContainText(e2eDisplayName);

		await openWorkSection(page);
		await expect(
			page.getByRole("button", { name: "スキルマップに追加" }),
		).toHaveCount(0);
		await assertNoOverflowAtBothWidths(page);

		await openManualSection(page);
		await page
			.getByRole("navigation", { name: "マニュアル一覧" })
			.getByRole("button")
			.first()
			.click();
		await expect(page.getByRole("heading", { name: "E2E 業務" })).toBeVisible();
		await expect(page.getByRole("button", { name: "読み終えた" })).toHaveCount(
			0,
		);
		await expect(page.getByRole("button", { name: "質問する" })).toHaveCount(0);
		await assertNoOverflowAtBothWidths(page);

		await openRequestSection(page);
		await expect(page.getByText("未回答の質問")).toHaveCount(0);
		await assertNoOverflowAtBothWidths(page);
	});
});
