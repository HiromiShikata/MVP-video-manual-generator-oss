import { stringify } from "smol-toml";
import {
	type EnvironmentName,
	parseWranglerConfig,
	resourceNamesFor,
	withD1DatabaseId,
	withAssetsDirectoryRelativeTo,
	withEntryRelativeTo,
	withMigrationsDirectoryRelativeTo,
} from "./deploy-config";
import {
	findD1DatabaseIdByName,
	hasR2BucketNamed,
	planResourceCreation,
} from "./resource-lookup";

export type RunWrangler = (argumentsList: string[]) => { stdout: string };

export function renderEnsuredConfig(
	environmentName: EnvironmentName,
	configText: string,
	runWrangler: RunWrangler,
): string {
	const config = parseWranglerConfig(configText);
	const resourceNames = resourceNamesFor(environmentName, config);
	const d1List = runWrangler(["d1", "list", "--json"]).stdout;
	const r2List = runWrangler(["r2", "bucket", "list"]).stdout;
	const existingD1Id = findD1DatabaseIdByName(
		d1List,
		resourceNames.d1DatabaseName,
	);
	const plan = planResourceCreation(
		{
			d1: existingD1Id,
			r2: hasR2BucketNamed(r2List, resourceNames.r2BucketName),
		},
		{ d1: resourceNames.d1DatabaseName, r2: resourceNames.r2BucketName },
	);
	let d1DatabaseId = existingD1Id;
	if (plan.d1 === "create") {
		runWrangler(["d1", "create", resourceNames.d1DatabaseName]);
		const listedAfterCreate = runWrangler(["d1", "list", "--json"]).stdout;
		d1DatabaseId = findD1DatabaseIdByName(
			listedAfterCreate,
			resourceNames.d1DatabaseName,
		);
	}
	if (d1DatabaseId === null)
		throw new Error(
			`D1 database lookup did not return a uuid for ${resourceNames.d1DatabaseName}`,
		);
	if (plan.r2 === "create")
		runWrangler(["r2", "bucket", "create", resourceNames.r2BucketName]);
	return stringify(
		withAssetsDirectoryRelativeTo(
			withMigrationsDirectoryRelativeTo(
				withEntryRelativeTo(
					withD1DatabaseId(config, environmentName, d1DatabaseId),
					".wrangler-generated",
				),
				".wrangler-generated",
			),
			".wrangler-generated",
		),
	);
}
