import { relative } from "node:path";
import { parse } from "smol-toml";

export type EnvironmentName = "staging" | "production";

type WranglerEnvironment = {
	name: string;
	assets?: WranglerAssets;
	d1_databases: Array<{
		binding: string;
		database_name: string;
		database_id: string;
		migrations_dir?: string;
	}>;
	r2_buckets: Array<{ binding: string; bucket_name: string }>;
};

type WranglerAssets = {
	directory: string;
	[key: string]: unknown;
};

export type WranglerConfig = {
	name: string;
	main: string;
	compatibility_date: string;
	assets?: WranglerAssets;
	env: Record<EnvironmentName, WranglerEnvironment>;
};

export type ResourceNames = {
	d1DatabaseName: string;
	r2BucketName: string;
	workerName: string;
};

export function parseEnvironmentName(value: string): EnvironmentName {
	if (value === "staging" || value === "production") return value;
	throw new Error(`Invalid environment name: ${value}`);
}

export function withD1DatabaseId(
	config: WranglerConfig,
	environmentName: EnvironmentName,
	databaseId: string,
): WranglerConfig {
	return {
		...config,
		env: {
			...config.env,
			[environmentName]: {
				...config.env[environmentName],
				d1_databases: config.env[environmentName].d1_databases.map(
					(database, index) =>
						index === 0 ? { ...database, database_id: databaseId } : database,
				),
			},
		},
	};
}

export function withEntryRelativeTo(
	config: WranglerConfig,
	generatedDirectory: string,
): WranglerConfig {
	return {
		...config,
		main: relative(generatedDirectory, "src/worker/index.ts"),
	};
}

export function withMigrationsDirectoryRelativeTo(
	config: WranglerConfig,
	generatedDirectory: string,
): WranglerConfig {
	const migrationsDirectory = relative(generatedDirectory, "migrations");
	return {
		...config,
		env: Object.fromEntries(
			Object.entries(config.env).map(([environmentName, environment]) => [
				environmentName,
				{
					...environment,
					d1_databases: environment.d1_databases.map((database) => ({
						...database,
						migrations_dir: migrationsDirectory,
					})),
				},
			]),
		) as WranglerConfig["env"],
	};
}

export function withAssetsDirectoryRelativeTo(
	config: WranglerConfig,
	generatedDirectory: string,
): WranglerConfig {
	const assetsDirectory = relative(generatedDirectory, "dist");
	return {
		...config,
		...(config.assets
			? { assets: { ...config.assets, directory: assetsDirectory } }
			: {}),
		env: Object.fromEntries(
			Object.entries(config.env).map(([environmentName, environment]) => [
				environmentName,
				{
					...environment,
					...(environment.assets
						? { assets: { ...environment.assets, directory: assetsDirectory } }
						: {}),
				},
			]),
		) as WranglerConfig["env"],
	};
}

export function resourceNamesFor(
	environmentName: EnvironmentName,
	config: WranglerConfig,
): ResourceNames {
	const environment = config.env[environmentName];
	return {
		d1DatabaseName: environment.d1_databases[0].database_name,
		r2BucketName: environment.r2_buckets[0].bucket_name,
		workerName: environment.name,
	};
}

export function parseWranglerConfig(tomlText: string): WranglerConfig {
	return parse(tomlText) as unknown as WranglerConfig;
}
