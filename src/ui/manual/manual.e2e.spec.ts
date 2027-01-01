import { expect, type Page, test } from "@playwright/test";
import {
	e2eDisplayName,
	e2eTenantName,
	e2eWorkName,
} from "../../e2e/loginFixture";

const waitForManualList = (page: Page) =>
	page.waitForResponse(
		(response) =>
			new URL(response.url()).pathname === "/api/manuals" &&
			response.request().method() === "GET",
	);

const waitForManualDocument = (page: Page) =>
	page.waitForResponse(
		(response) =>
			new URL(response.url()).pathname === "/api/manuals/manual-e2e" &&
			response.request().method() === "GET",
	);

const openE2EManual = async (page: Page) => {
	await page.goto("/");
	await expect(page.getByRole("banner")).toContainText(e2eTenantName);
	await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
	const listed = waitForManualList(page);
	await page.getByRole("link", { name: "マニュアル" }).click();
	expect((await listed).status()).toBe(200);
	const manualList = page.getByRole("navigation", { name: "マニュアル一覧" });
	await expect(manualList).toBeVisible();
	const document = waitForManualDocument(page);
	await manualList.getByRole("button").first().click();
	expect((await document).status()).toBe(200);
	await expect(page.getByRole("heading", { name: "E2E 業務" })).toBeVisible();
	await expect(page).toHaveURL(/\/manuals\/manual-e2e$/);
};

test("manual route follows the manual feature flag", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByRole("banner")).toContainText(e2eTenantName);
	await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
	await page.getByRole("link", { name: "マニュアル" }).click();

	const manualEnabled = (process.env.E2E_FEATURE_FLAGS ?? "")
		.split(",")
		.map((flag) => flag.trim())
		.includes("manual");
	if (!manualEnabled) {
		await expect(
			page.getByRole("heading", { name: "マニュアル" }),
		).toBeVisible();
		await expect(
			page.getByRole("navigation", { name: "マニュアル一覧" }),
		).toHaveCount(0);
		return;
	}

	const manualList = page.getByRole("navigation", { name: "マニュアル一覧" });
	await expect(manualList).toBeVisible();
	const failureEnabled = (process.env.E2E_FEATURE_FLAGS ?? "")
		.split(",")
		.map((flag) => flag.trim())
		.includes("manual-regeneration-failure");
	const failedWork = manualList.getByRole("region", { name: e2eWorkName });
	if (failureEnabled) {
		const featureFlagsUrl = "**/api/feature-flags";
		await page.route(featureFlagsUrl, async (route) => {
			const response = await route.fetch();
			const body: { enabledFeatureFlags: string[] } = await response.json();
			await route.fulfill({
				response,
				json: {
					...body,
					enabledFeatureFlags: body.enabledFeatureFlags.filter(
						(flag) => flag !== "manual-regeneration-failure",
					),
				},
			});
		});
		const listedWithoutFailure = waitForManualList(page);
		await page.reload();
		expect((await listedWithoutFailure).status()).toBe(200);
		await expect(manualList.getByRole("button").first()).toBeVisible();
		await expect(failedWork).toHaveCount(0);
		await expect(manualList.getByText("作成に失敗")).toHaveCount(0);
		await page.unroute(featureFlagsUrl);
		const listedWithFailure = waitForManualList(page);
		await page.reload();
		expect((await listedWithFailure).status()).toBe(200);
		await expect(failedWork).toContainText("作成に失敗");
		await expect(failedWork).toContainText(
			"手順書を作れなかったため、少し時間をおいて、もう一度作ってください。",
		);
		await failedWork.getByRole("button", { name: "もう一度作る" }).click();
		await expect(failedWork).toContainText(
			"業務を説明する会話がないため、業務を共有してから、もう一度作ってください。",
		);
		await expect(
			failedWork.getByRole("button", { name: "もう一度作る" }),
		).toBeEnabled();
	} else {
		await expect(failedWork).toHaveCount(0);
		await expect(manualList.getByText("作成に失敗")).toHaveCount(0);
	}
	const documentOpened = waitForManualDocument(page);
	await manualList.getByRole("button").first().click();
	expect((await documentOpened).status()).toBe(200);
	await expect(page.getByRole("heading", { name: "E2E 業務" })).toBeVisible();
	await expect(page).toHaveURL(/\/manuals\/manual-e2e$/);
	const stepScenesEnabled = (process.env.E2E_FEATURE_FLAGS ?? "")
		.split(",")
		.map((flag) => flag.trim())
		.includes("manual-step-scenes");
	if (stepScenesEnabled) {
		await expect(
			page.getByRole("heading", { name: "電源を入れる" }),
		).toBeVisible();
	} else {
		await expect(page.getByText("電源を入れる")).toHaveCount(0);
		await expect(page.getByRole("heading", { name: "操作手順" })).toBeVisible();
	}
	await expect(
		page.getByText(
			"作り直しに失敗したため、少し時間をおいて、フィードバックをもう一度送信してください。",
		),
	).toHaveCount(0);
});

test("manual step image fills the width of the page @flag-on", async ({
	page,
}) => {
	await openE2EManual(page);
	const stepImage = page.getByRole("img", { name: "操作手順" });
	await expect(stepImage).toBeVisible();
	const stepImageBox = await stepImage.boundingBox();
	expect(stepImageBox?.width ?? 0).toBeGreaterThanOrEqual(
		(page.viewportSize()?.width ?? 0) >= 1280 ? 560 : 0,
	);
	await expect
		.poll(() =>
			stepImage.evaluate((image) => (image as HTMLImageElement).naturalWidth),
		)
		.toBeGreaterThan(0);
});

test("本人の声の許可は保存され、再読み込みしても残り、戻すと外れる @flag-on", async ({
	page,
}) => {
	await openE2EManual(page);
	const voicePermission = page.getByRole("button", { name: "本人の声" });
	await expect(voicePermission).toHaveAttribute("aria-pressed", "false");
	await voicePermission.click();
	await expect(voicePermission).toHaveAttribute("aria-pressed", "true");
	const manualLoaded = page.waitForResponse(
		(response) =>
			new URL(response.url()).pathname === "/api/manuals/manual-e2e" &&
			response.request().method() === "GET",
	);
	await page.reload();
	expect((await manualLoaded).status()).toBe(200);
	await expect(page.getByRole("heading", { name: "E2E 業務" })).toBeVisible();
	await expect(page.getByRole("button", { name: "本人の声" })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await expect(
		page.getByRole("navigation", { name: "マニュアル一覧" }),
	).toHaveCount(0);
	await expect(
		page.getByRole("button", { name: "ドキュメント" }),
	).toHaveAttribute("aria-pressed", "true");
	await page.getByRole("button", { name: "本人の声" }).click();
	await expect(page.getByRole("button", { name: "本人の声" })).toHaveAttribute(
		"aria-pressed",
		"false",
	);
});

test("編集した動画は本人の声を含み、マニュアル一覧に戻れる @flag-on", async ({
	page,
}) => {
	const recordingMetadataResponse = page.waitForResponse(
		(response) =>
			response.request().method() === "GET" &&
			response.url().endsWith("/api/recordings/recording-e2e/video"),
	);
	await openE2EManual(page);
	const voicePermission = page.getByRole("button", { name: "本人の声" });
	await expect(voicePermission).toHaveAttribute("aria-pressed", "false");
	await voicePermission.click();
	await expect(voicePermission).toHaveAttribute("aria-pressed", "true");
	await page.getByRole("button", { name: "動画", exact: true }).click();
	await page.getByLabel("開始").fill("00:01");
	await page.getByLabel("終了").fill("00:02");
	await recordingMetadataResponse;
	await page.getByRole("button", { name: "黒塗り" }).click();
	await page.getByRole("button", { name: "指示する" }).click();
	await expect(page.getByText("1版 00:01–00:02 黒塗り")).toBeVisible();
	const editedVideoUploadResponse = page.waitForResponse(
		(response) =>
			response.request().method() === "POST" &&
			response
				.url()
				.endsWith(
					"/api/manuals/manual-e2e/versions/1/edited-video?voiceIncluded=true",
				),
	);
	await page.getByRole("button", { name: "編集した動画を作る" }).click();
	const uploadResponse = await editedVideoUploadResponse;
	expect(uploadResponse.status()).toBe(201);
	const editedVideo = page.getByLabel("手順の動画");
	await expect(editedVideo).toHaveAttribute(
		"src",
		"/api/manuals/manual-e2e/versions/2/video",
	);
	await expect
		.poll(() =>
			editedVideo.evaluate((video) => (video as HTMLVideoElement).readyState),
		)
		.toBeGreaterThanOrEqual(1);
	await page.getByRole("button", { name: "本人の声" }).click();
	await expect(page.getByRole("button", { name: "本人の声" })).toHaveAttribute(
		"aria-pressed",
		"false",
	);
	await page.goBack();
	await expect(page).toHaveURL(/\/manuals$/);
	await expect(page.getByRole("heading", { name: "E2E 業務" })).toHaveCount(0);
	await expect(
		page.getByRole("navigation", { name: "マニュアル一覧" }),
	).toBeVisible();
});

test("manual step headings follow the manual-step-scenes feature flag", async ({
	page,
}) => {
	let serverFeatureFlags: string[] | undefined;
	await page.route("**/api/feature-flags", async (route) => {
		const response = await route.fetch();
		const body = (await response.json()) as {
			enabledFeatureFlags: string[];
		};
		serverFeatureFlags = body.enabledFeatureFlags;
		if (
			!serverFeatureFlags.includes("manual") ||
			!serverFeatureFlags.includes("manual-step-scenes")
		) {
			await route.fulfill({ response });
			return;
		}
		await route.fulfill({
			response,
			json: {
				...body,
				enabledFeatureFlags: body.enabledFeatureFlags.filter(
					(flag) => flag !== "manual-step-scenes",
				),
			},
		});
	});

	const featureFlagsResponse = page.waitForResponse(
		(response) =>
			response.request().method() === "GET" &&
			response.url().endsWith("/api/feature-flags"),
	);
	await page.goto("/");
	await featureFlagsResponse;
	test.skip(
		!serverFeatureFlags?.includes("manual") ||
			!serverFeatureFlags.includes("manual-step-scenes"),
		"manual and manual-step-scenes must be enabled on the server",
	);
	expect(serverFeatureFlags).toContain("manual-step-scenes");
	await expect(page.getByRole("banner")).toContainText(e2eTenantName);
	await expect(page.getByRole("banner")).toContainText(e2eDisplayName);
	const listedForSteps = waitForManualList(page);
	await page.getByRole("link", { name: "マニュアル" }).click();
	expect((await listedForSteps).status()).toBe(200);
	const manualList = page.getByRole("navigation", { name: "マニュアル一覧" });
	await expect(manualList).toBeVisible();
	const documentForSteps = waitForManualDocument(page);
	await manualList.getByRole("button").first().click();
	expect((await documentForSteps).status()).toBe(200);
	await expect(page.getByRole("heading", { name: "E2E 業務" })).toBeVisible();
	await expect(page.getByRole("heading", { name: "電源を入れる" })).toHaveCount(
		0,
	);
	await expect(page.getByRole("heading", { name: "操作手順" })).toBeVisible();
});
