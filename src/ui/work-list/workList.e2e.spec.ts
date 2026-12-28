import { type Page, expect, test } from "@playwright/test";
import { expectNoVisibleOverflow } from "../../../scripts/e2e/assert-no-visible-overflow";
import {
	e2eDisplayName,
	e2eLoginEmail,
	e2eLoginPassword,
} from "../../e2e/loginFixture";

const workListFlagOn = (process.env.E2E_FEATURE_FLAGS ?? "")
	.split(",")
	.map((name) => name.trim())
	.includes("work-list");

const logIn = async (page: Page) => {
	await page.goto("/");
	await page.getByLabel("メールアドレス").fill(e2eLoginEmail);
	await page.getByLabel("パスワード").fill(e2eLoginPassword);
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
};

const openWorkSection = async (page: Page) => {
	await page
		.getByRole("navigation", { name: "メインメニュー" })
		.getByRole("link", { name: "業務" })
		.click();
};

const assertNarrowMainList = async (
	main: ReturnType<Page["locator"]>,
	labels: string[],
	rowText: string,
) => {
	await expect(main.getByText(rowText, { exact: true }).first()).toBeVisible();
	const layout = await main.evaluate((mainElement, expectedLabels) => {
		const viewportWidth = 390;
		const isVisible = (element: HTMLElement) => {
			const style = getComputedStyle(element);
			const rect = element.getBoundingClientRect();
			return (
				style.display !== "none" &&
				style.visibility !== "hidden" &&
				rect.width > 0 &&
				rect.height > 0
			);
		};
		const hasPaintedLabel = (element: HTMLElement, label: string) => {
			if (element.textContent?.trim() === label) return true;
			return (["::before", "::after"] as const).some((pseudoElement) => {
				const style = getComputedStyle(element, pseudoElement);
				return (
					style.display !== "none" &&
					style.visibility !== "hidden" &&
					style.content !== "none" &&
					style.content !== '""' &&
					style.content !== "''" &&
					style.content.includes(label)
				);
			});
		};
		const visibleElements = Array.from(
			mainElement.querySelectorAll<HTMLElement>("*"),
		).filter(isVisible);
		const labelValues = expectedLabels.map((label) => {
			const labelCandidates = visibleElements.filter((element) =>
				hasPaintedLabel(element, label),
			);
			const labelElement =
				labelCandidates.find(
					(element) =>
						element.matches("th, dt") ||
						element.parentElement?.children.length === 2,
				) ?? labelCandidates.at(-1);
			if (labelElement === undefined) return { label, valueVisible: false };

			let valueElement: HTMLElement | null = null;
			const parentRow = labelElement.closest("tr");
			if (labelElement.matches("th") && parentRow !== null) {
				const headerIndex = Array.from(parentRow.children).indexOf(
					labelElement,
				);
				valueElement = mainElement.querySelector(
					`tbody tr td:nth-child(${headerIndex + 1})`,
				);
			}
			if (valueElement === null && labelElement.tagName === "DT")
				valueElement = labelElement.nextElementSibling as HTMLElement | null;
			if (valueElement === null && hasPaintedLabel(labelElement, label))
				valueElement = labelElement;
			if (valueElement === null && labelElement.parentElement !== null) {
				const siblings = Array.from(labelElement.parentElement.children);
				if (siblings.length === 2)
					valueElement = siblings.find(
						(element) => element !== labelElement,
					) as HTMLElement | null;
			}
			return {
				label,
				valueVisible:
					valueElement !== null &&
					isVisible(valueElement) &&
					valueElement.textContent?.trim() !== "" &&
					valueElement.getBoundingClientRect().left >= 0 &&
					valueElement.getBoundingClientRect().right <= viewportWidth,
			};
		});
		const offenders = [mainElement, ...visibleElements]
			.map((element) => {
				const rect = element.getBoundingClientRect();
				return {
					right: rect.right,
					scrollWidth: element.scrollWidth,
					clientWidth: element.clientWidth,
				};
			})
			.filter(
				({ right, scrollWidth, clientWidth }) =>
					right > viewportWidth || scrollWidth > clientWidth,
			);
		return { labelValues, offenders };
	}, labels);

	expect(layout.labelValues.every(({ valueVisible }) => valueVisible)).toBe(
		true,
	);
	expect(layout.offenders).toEqual([]);
};

test.describe("work list with the work-list feature flag on", () => {
	test.skip(
		!workListFlagOn,
		"runs only when E2E_FEATURE_FLAGS lists work-list",
	);

	test("業務 opens the analyzed work list", async ({ page }) => {
		await logIn(page);
		await openWorkSection(page);
		await expect(page.getByRole("heading", { name: "業務" })).toBeVisible();
		await expect(page.getByText("最終分析")).toBeVisible();
		await expect(page.getByText("分析した録画")).toBeVisible();
		await expect(page.getByText("録画した人")).toBeVisible();
		await expect(page.getByText("E2E 月次締め処理")).toBeVisible();
	});

	test("業務 keeps every table value within a 390px viewport", async ({
		page,
	}) => {
		await logIn(page);
		await page.setViewportSize({ width: 390, height: 844 });
		await openWorkSection(page);

		const main = page.locator("main");
		await assertNarrowMainList(
			main,
			[
				"業務",
				"1日の回数",
				"1日の時間",
				"作業時間に占める割合",
				"担当者",
				"マニュアル",
			],
			"E2E 月次締め処理",
		);
		const workName = main
			.getByText("E2E 月次締め処理", { exact: true })
			.first();
		const workNameWidth = await workName.evaluate(
			(element) => element.getBoundingClientRect().width,
		);
		expect(workNameWidth).toBeGreaterThanOrEqual(120);
	});
});

test.describe("work list with the work-list feature flag off", () => {
	test.skip(
		workListFlagOn,
		"runs only when E2E_FEATURE_FLAGS does not list work-list",
	);

	test("業務 stays a placeholder page without the work list", async ({
		page,
	}) => {
		await logIn(page);
		await openWorkSection(page);
		await expect(page.getByRole("heading", { name: "業務" })).toBeVisible();
		await expect(page.getByText("最終分析")).toHaveCount(0);
		await expect(page.getByText("分析した録画")).toHaveCount(0);
		await expect(page.getByText("録画した人")).toHaveCount(0);
		await expect(page.getByText("E2E 月次締め処理")).toHaveCount(0);
	});
});
