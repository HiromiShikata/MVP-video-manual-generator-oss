// Writes the skill map sample company for a disposable local D1 and R2 into an output directory:
// seed.sql for `wrangler d1 execute --local`, and r2/ plus manifest.tsv for `wrangler r2 object put --local`.
// The shell runner seed-local-skill-map-sample.sh applies them; this script never talks to a remote.
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { hashPassword } from "../../src/domain/account/hashPassword";
import {
	buildSkillMapSampleObjects,
	buildSkillMapSampleSqlChunks,
	buildSkillMapSampleStatements,
	sampleLoginPassword,
} from "./skill-map-sample/sampleCompany";

const repositoryRoot = join(
	dirname(fileURLToPath(import.meta.url)),
	"..",
	"..",
);
const outputDirectory = process.argv[2];
if (outputDirectory === undefined || outputDirectory.length === 0)
	throw new Error("usage: seed-local-skill-map-sample.ts <output-directory>");

const passwordHash = await hashPassword(sampleLoginPassword);
const statementCount = buildSkillMapSampleStatements(passwordHash).length;
const sql = buildSkillMapSampleSqlChunks(passwordHash, statementCount).join(
	"\n",
);
mkdirSync(outputDirectory, { recursive: true });
writeFileSync(join(outputDirectory, "seed.sql"), `${sql}\n`);

const manifest: string[] = [];
for (const object of buildSkillMapSampleObjects()) {
	const destination = join(outputDirectory, "r2", object.key);
	mkdirSync(dirname(destination), { recursive: true });
	if ("text" in object.source) writeFileSync(destination, object.source.text);
	else copyFileSync(join(repositoryRoot, object.source.file), destination);
	manifest.push(`${object.key}\t${destination}`);
}
writeFileSync(
	join(outputDirectory, "manifest.tsv"),
	`${manifest.join("\n")}\n`,
);
process.stdout.write(
	`statements=${statementCount} objects=${manifest.length} output=${outputDirectory}\n`,
);
