import { readFileSync } from "node:fs";
import { hashPassword } from "../src/domain/account/hashPassword.ts";
import {
	buildInitialAccountStatements,
	type InitialAccountInput,
} from "../src/application/initialAccount.ts";

const inputPath = process.argv[2];
if (inputPath === undefined) throw new TypeError("input JSON path is required");
const input = JSON.parse(readFileSync(inputPath, "utf8")) as Omit<
	InitialAccountInput,
	"passwordHash"
>;
const password = readFileSync(0, "utf8").replace(/\r?\n$/, "");
const statements = buildInitialAccountStatements({
	...input,
	passwordHash: await hashPassword(password),
});

const sqlLiteral = (value: unknown): string => {
	if (value === null) return "NULL";
	if (typeof value === "number") return String(value);
	return `'${String(value).replaceAll("'", "''")}'`;
};
for (const statement of statements) {
	let valueIndex = 0;
	const query = statement.query.replaceAll("?", () =>
		sqlLiteral(statement.values[valueIndex++]),
	);
	process.stdout.write(`${query};\n`);
}
