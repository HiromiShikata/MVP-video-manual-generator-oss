import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inject } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import type { D1Database } from "../D1Database";
import {
	D1_TEST_CONFIG,
	D1_TEST_STATE,
	D1_WITH_RECORDINGS_TEST_CONFIG,
} from "./D1TestDatabaseTemplate";

export const createD1TestProxy = async <Env = { DB: D1Database }>({
	migrated = true,
	recordings = false,
}: {
	migrated?: boolean;
	recordings?: boolean;
} = {}): Promise<PlatformProxy<Env>> => {
	const templateDirectory = inject("d1TemplateDirectory");
	const persistDirectory = mkdtempSync(join(tmpdir(), "d1-test-"));
	if (migrated)
		cpSync(join(templateDirectory, D1_TEST_STATE), persistDirectory, {
			recursive: true,
		});
	const proxy = await getPlatformProxy<Env>({
		configPath: join(
			templateDirectory,
			recordings ? D1_WITH_RECORDINGS_TEST_CONFIG : D1_TEST_CONFIG,
		),
		persist: { path: persistDirectory },
	});
	return {
		...proxy,
		dispose: async () => {
			await proxy.dispose();
			rmSync(persistDirectory, { recursive: true, force: true });
		},
	};
};
