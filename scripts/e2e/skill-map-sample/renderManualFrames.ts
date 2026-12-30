// Renders the four drawn clerical screens of manuals.html (the design file, given as the argument) to
// the JPEG frames the invoice manual's steps refer to. Run once when the drawing changes:
// pnpm exec tsx scripts/e2e/skill-map-sample/renderManualFrames.ts <path to manuals.html>
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const here = dirname(fileURLToPath(import.meta.url));
const framesDirectory = join(here, "manual-frames");
// Step offsets in seconds, in the order of the four `.mk` screens of manuals.html.
const stepOffsetSeconds = [10, 70, 130, 190];

mkdirSync(framesDirectory, { recursive: true });
const browser = await chromium.launch();
try {
	const page = await browser.newPage({
		viewport: { width: 1280, height: 900 },
		deviceScaleFactor: 1,
	});
	const source = process.argv[2];
	if (source === undefined)
		throw new Error("usage: renderManualFrames.ts <manuals.html>");
	await page.goto(pathToFileURL(source).href);
	const screens = page.locator(".mk");
	const count = await screens.count();
	if (count !== stepOffsetSeconds.length)
		throw new Error(
			`expected ${stepOffsetSeconds.length} screens, found ${count}`,
		);
	for (const [index, offsetSeconds] of stepOffsetSeconds.entries())
		await screens.nth(index).screenshot({
			path: join(
				framesDirectory,
				`${String(offsetSeconds).padStart(6, "0")}.jpg`,
			),
			type: "jpeg",
			quality: 90,
		});
} finally {
	await browser.close();
}
