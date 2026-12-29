// Evaluates the GitHub Actions expressions that the workflow tests check, the
// way the runner would for a given state, so tests assert on outcomes.

export type State = Record<string, unknown>;

function propertyValue(state: State, expression: string): unknown {
	const parts = expression.split(".");
	let value: unknown = state;
	for (const part of parts) {
		if (typeof value !== "object" || value === null) return "";
		value = (value as Record<string, unknown>)[part];
		if (value === undefined) return "";
	}
	return value;
}

function tokenize(expression: string): string[] {
	const tokens: string[] = [];
	let index = 0;
	while (index < expression.length) {
		if (/\s/.test(expression[index])) {
			index += 1;
			continue;
		}
		if (
			expression.startsWith("&&", index) ||
			expression.startsWith("||", index) ||
			expression.startsWith("==", index) ||
			expression.startsWith("!=", index)
		) {
			tokens.push(expression.slice(index, index + 2));
			index += 2;
			continue;
		}
		if ("()!,".includes(expression[index])) {
			tokens.push(expression[index]);
			index += 1;
			continue;
		}
		if (expression[index] === "'") {
			const end = expression.indexOf("'", index + 1);
			tokens.push(expression.slice(index, end + 1));
			index = end + 1;
			continue;
		}
		const match = /^[A-Za-z_][A-Za-z0-9_.-]*/.exec(expression.slice(index));
		if (!match) throw new Error(`Unexpected token at ${index}`);
		tokens.push(match[0]);
		index += match[0].length;
	}
	return tokens;
}

export function evaluateExpression(
	expression: string,
	state: State,
	applyImplicitSuccess = true,
): unknown {
	const tokens = tokenize(expression.replace(/^\s*\$\{\{\s*|\s*\}\}\s*$/g, ""));
	let index = 0;
	let hasStatusFunction = false;
	const parsePrimary = (): unknown => {
		const token = tokens[index++];
		if (token === "(") {
			const value = parseOr();
			if (tokens[index++] !== ")") throw new Error("Unclosed expression");
			return value;
		}
		if (token === "true") return true;
		if (token === "false") return false;
		if (token?.startsWith("'")) return token.slice(1, -1);
		if (token === "cancelled") {
			hasStatusFunction = true;
			if (tokens[index++] !== "(") throw new Error("Expected cancelled()");
			if (tokens[index++] !== ")") throw new Error("Expected cancelled()");
			return state.cancelled === true;
		}
		if (token === "format") {
			if (tokens[index++] !== "(") throw new Error("Expected format()");
			const template = parsePrimary() as string;
			const values: unknown[] = [];
			while (tokens[index] !== ")") {
				if (tokens[index] === ",") index += 1;
				values.push(parsePrimary());
			}
			index += 1;
			return template.replace(/\{(\d+)\}/g, (_, position: string) =>
				String(values[Number(position)] ?? ""),
			);
		}
		return propertyValue(state, token ?? "");
	};
	const parseUnary = (): unknown => {
		if (tokens[index] === "!") {
			index += 1;
			return !parseUnary();
		}
		return parsePrimary();
	};
	const parseEquality = (): unknown => {
		let value = parseUnary();
		while (tokens[index] === "==" || tokens[index] === "!=") {
			const operator = tokens[index++];
			const right = parseUnary();
			value = operator === "==" ? value === right : value !== right;
		}
		return value;
	};
	const parseAnd = (): unknown => {
		let value = parseEquality();
		while (tokens[index] === "&&") {
			index += 1;
			const right = parseEquality();
			value = Boolean(value) ? right : value;
		}
		return value;
	};
	function parseOr(): unknown {
		let value = parseAnd();
		while (tokens[index] === "||") {
			index += 1;
			const right = parseAnd();
			value = Boolean(value) ? value : right;
		}
		return value;
	}
	const result = parseOr();
	return hasStatusFunction || !applyImplicitSuccess
		? result
		: Boolean(state.success ?? true) && Boolean(result);
}
