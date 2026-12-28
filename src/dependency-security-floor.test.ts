import { readFileSync } from "node:fs";
import { URL, fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const lockfile = readFileSync(
	new URL("../pnpm-lock.yaml", `file://${fileURLToPath(import.meta.url)}`),
	"utf8",
);

const dependencyFloors = [
	["vitest", "4.1.12"],
	["@vitest/mocker", "4.1.12"],
	["tinypool", "2.1.2"],
	["undici", "6.29.1"],
	["ws", "8.23.0"],
	["zod", "4.6.6"],
	["sharp", "0.35.5"],
	["esbuild", "0.25.0"],
	["@fastify/busboy", "3.2.2"],
	["minimatch", "11.0.10"],
	["glob", "14.0.6"],
	["parse5", "8.1.1"],
] as const;

const versionNumbers = (version: string): number[] =>
	version.split(".").map((part) => Number(part));

const isVersionAtLeast = (version: string, floor: string): boolean => {
	const versionParts = versionNumbers(version);
	const floorParts = versionNumbers(floor);

	for (let index = 0; index < 3; index += 1) {
		const versionPart = versionParts[index] ?? 0;
		const floorPart = floorParts[index] ?? 0;
		if (versionPart !== floorPart) {
			return versionPart > floorPart;
		}
	}

	return true;
};

describe("dependency security floors", () => {
	it.each(dependencyFloors)(
		"requires every recorded %s version to be at least %s",
		(packageName, floorVersion) => {
			const packagePattern = packageName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
			const versionPattern = new RegExp(
				`^  ['"]?${packagePattern}@(\\d+(?:\\.\\d+){1,2})(?:\\([^\\n]*\\))?['"]?:`,
				"gm",
			);
			const recordedVersions = [...lockfile.matchAll(versionPattern)].map(
				(match) => match[1],
			);

			const belowFloor = recordedVersions.filter(
				(version) => !isVersionAtLeast(version, floorVersion),
			);

			expect(
				belowFloor,
				`${packageName} versions below ${floorVersion}`,
			).toEqual([]);
		},
	);
});
