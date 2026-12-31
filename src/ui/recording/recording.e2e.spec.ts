import { expect, type Page, test } from "@playwright/test";
import { expectNoVisibleOverflow } from "../../../scripts/e2e/assert-no-visible-overflow";

const fakeCaptureDevices = () => {
	const width = 640;
	const height = 360;
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext("2d");
	if (context !== null)
		window.setInterval(() => {
			context.fillStyle = `hsl(${Date.now() % 360} 80% 50%)`;
			context.fillRect(0, 0, width, height);
		}, 100);
	navigator.mediaDevices.getDisplayMedia = async () => canvas.captureStream(10);
	navigator.mediaDevices.getUserMedia = async () => {
		const audioContext = new AudioContext();
		await audioContext.resume();
		const destination = audioContext.createMediaStreamDestination();
		const oscillator = audioContext.createOscillator();
		const gain = audioContext.createGain();
		gain.gain.value = 0;
		oscillator.connect(gain).connect(destination);
		oscillator.start();
		return destination.stream;
	};
};

const login = async (page: Page) => {
	await page.addInitScript(fakeCaptureDevices);
	await page.goto("/");
	await expect(page.getByRole("banner")).toContainText("AIマニュアル自動作成");
};

const recordShortClipAndOpen = async (page: Page) => {
	const openRecordingList = async () => {
		await page
			.getByRole("navigation", { name: "メインメニュー" })
			.getByRole("link", { name: "録画" })
			.click();
		await expect(page.getByRole("heading", { name: "録画" })).toBeVisible();
	};
	await openRecordingList();
	await expect(
		page.getByRole("row").filter({ hasText: "保存済み" }).first(),
	).toBeVisible();
	const savedBefore = await page
		.getByRole("row")
		.filter({ hasText: "保存済み" })
		.count();
	await page.getByRole("button", { name: "録画を開始" }).click();
	await expect(page.getByRole("banner").getByText("録画中")).toBeVisible();
	await expect(page.getByText("00:00:02")).toBeVisible({ timeout: 3_000 });
	await page.getByRole("button", { name: "停止" }).click();
	await expect(page.getByRole("banner").getByText("録画中")).toHaveCount(0);
	await openRecordingList();
	const savedRows = page.getByRole("row").filter({ hasText: "保存済み" });
	await expect(savedRows).toHaveCount(savedBefore + 1);
	await savedRows.first().getByRole("link").first().click();
	await expect(page).toHaveURL(/\/recordings\/[^/]+$/);
	const video = page.locator("video");
	await expect(video).toBeVisible();
	return video;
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

test("@flag-off with the recording feature off, 録画 shows the placeholder screen and no recording control", async ({
	page,
}) => {
	await login(page);

	const mainMenu = page.getByRole("navigation", { name: "メインメニュー" });
	await mainMenu.getByRole("link", { name: "録画" }).click();
	await expect(page.getByRole("heading", { name: "録画" })).toBeVisible();
	await expect(page.getByRole("button", { name: "録画を開始" })).toHaveCount(0);
	await expect(page.getByRole("row")).toHaveCount(0);
});

test("@flag-off keeps the recording route empty and hides its header control", async ({
	page,
}) => {
	await login(page);
	await page
		.getByRole("navigation", { name: "メインメニュー" })
		.getByRole("link", { name: "録画" })
		.click();

	await expect(page.getByRole("heading", { name: "録画" })).toBeVisible();
	await expect(page.getByRole("button", { name: "録画を開始" })).toHaveCount(0);
	await expect(page.getByRole("row")).toHaveCount(0);
});

test("@flag-on the recording golden path: start, stop, the saved recording is listed and plays back", async ({
	page,
}) => {
	await login(page);
	await recordShortClipAndOpen(page);
	await page.reload();
	await expect(page.locator("video")).toBeVisible();
	await page.goBack();
	await expect(page.getByRole("heading", { name: "録画" })).toBeVisible();
});

test("@flag-on playback uses one custom toolbar and supports fullscreen", async ({
	page,
}) => {
	await login(page);
	const video = await recordShortClipAndOpen(page);
	await expect(page.getByRole("toolbar", { name: "動画操作" })).toHaveCount(1);
	await expect(video).not.toHaveAttribute("controls");
	await expect(page.getByRole("button", { name: /全画面/ })).toHaveCount(0);
	const initialTime = await video.evaluate(
		(element: HTMLVideoElement) => element.currentTime,
	);
	await page.getByRole("button", { name: "再生" }).click();
	await expect
		.poll(() =>
			video.evaluate((element: HTMLVideoElement) => element.currentTime),
		)
		.toBeGreaterThan(initialTime);
	await page.getByRole("button", { name: "一時停止" }).click();
	for (const viewport of [
		{ width: 1280, height: 720 },
		{ width: 390, height: 844 },
	]) {
		await page.setViewportSize(viewport);
		await video.dblclick({ position: { x: 40, y: 40 } });
		await expect
			.poll(() => page.evaluate(() => document.fullscreenElement !== null))
			.toBe(true);
		const centers = await page.evaluate(() => {
			const videoElement = document.querySelector("video");
			const playButton = document.querySelector(
				'[data-testid="video-center-play"]',
			);
			if (!(videoElement instanceof HTMLVideoElement))
				throw new Error("video element was not rendered");
			if (!(playButton instanceof HTMLElement))
				throw new Error("center play button was not rendered");
			const videoBounds = videoElement.getBoundingClientRect();
			const playButtonBounds = playButton.getBoundingClientRect();
			return {
				videoCenterX: videoBounds.left + videoBounds.width / 2,
				videoCenterY: videoBounds.top + videoBounds.height / 2,
				playButtonCenterX: playButtonBounds.left + playButtonBounds.width / 2,
				playButtonCenterY: playButtonBounds.top + playButtonBounds.height / 2,
			};
		});
		expect(
			Math.abs(centers.playButtonCenterX - centers.videoCenterX),
		).toBeLessThanOrEqual(2);
		expect(
			Math.abs(centers.playButtonCenterY - centers.videoCenterY),
		).toBeLessThanOrEqual(2);
		await page.keyboard.press("F");
		await expect
			.poll(() => page.evaluate(() => document.fullscreenElement === null))
			.toBe(true);
	}
});

test("@flag-on playback uses the native video controls with only recording-player removed from the served flags", async ({
	page,
}) => {
	await page.route("**/api/feature-flags", async (route) => {
		const response = await route.fetch();
		const served: { enabledFeatureFlags: string[] } = await response.json();
		await route.fulfill({
			response,
			json: {
				...served,
				enabledFeatureFlags: served.enabledFeatureFlags.filter(
					(flag) => flag !== "recording-player",
				),
			},
		});
	});
	await login(page);
	const video = await recordShortClipAndOpen(page);
	await expect(video).toHaveAttribute("controls");
	await expect(page.getByRole("toolbar", { name: "動画操作" })).toHaveCount(0);
	const initialTime = await video.evaluate(
		(element: HTMLVideoElement) => element.currentTime,
	);
	await video.evaluate((element: HTMLVideoElement) => element.play());
	await expect
		.poll(() =>
			video.evaluate((element: HTMLVideoElement) => element.currentTime),
		)
		.toBeGreaterThan(initialTime);
});

test("@flag-on opens a recording directly and keeps every list column visible on a narrow viewport", async ({
	page,
}) => {
	await login(page);
	await page
		.getByRole("navigation", { name: "メインメニュー" })
		.getByRole("link", { name: "録画" })
		.click();
	const row = page.getByRole("row").filter({ hasText: "保存済み" }).first();
	await expect(row).toBeVisible();
	const href = await row.getByRole("link").first().getAttribute("href");
	if (href === null) throw new Error("recording link was not rendered");
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(href);
	await expect(page.locator("video")).toBeVisible();
	await expectNoVisibleOverflow(page);
	await page.goto("/recordings");
	const main = page.locator("main");
	await assertNarrowMainList(
		main,
		["日付", "録画した人", "開始", "終了", "長さ", "状態", "業務"],
		"保存済み",
	);
});

test("@flag-on keeps every target screen within a 390px viewport", async ({
	page,
}) => {
	await login(page);
	await page.setViewportSize({ width: 390, height: 844 });
	for (const route of ["/works", "/requests", "/recordings"]) {
		await page.goto(route);
		await expectNoVisibleOverflow(page);
	}
	await page.goto("/requests");
	await page
		.getByRole("button", { name: /E2E 月次締め処理/ })
		.nth(1)
		.click();
	await page.getByRole("button", { name: "話して共有する" }).click();
	await expect(page.getByRole("heading", { name: "話して共有" })).toBeVisible();
	await expectNoVisibleOverflow(page);
	await page.goto("/recordings");
	await assertNarrowMainList(
		page.locator("main"),
		["日付", "録画した人", "開始", "終了", "長さ", "状態", "業務"],
		"保存済み",
	);
});

test("@flag-off keeps every target screen within a 390px viewport", async ({
	page,
}) => {
	await login(page);
	await page.setViewportSize({ width: 390, height: 844 });
	const mainMenu = page.getByRole("navigation", { name: "メインメニュー" });
	for (const label of ["業務", "依頼", "録画"]) {
		await mainMenu.getByRole("link", { name: label }).click();
		await expectNoVisibleOverflow(page);
	}
});
