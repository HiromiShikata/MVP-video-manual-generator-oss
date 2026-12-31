const finishLine = (
	rows: string[][],
	row: string[],
	field: string,
	rawLine: string,
): void => {
	const value = field.endsWith("\r") ? field.slice(0, -1) : field;
	const rawText = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
	if (row.length > 0 || rawText !== "") rows.push([...row, value]);
};

export function parseCsv(text: string): string[][] {
	const source = text.startsWith("\uFEFF") ? text.slice(1) : text;
	const rows: string[][] = [];
	let row: string[] = [];
	let field = "";
	let quoted = false;
	let lineStart = 0;
	for (let index = 0; index < source.length; index += 1) {
		const character = source[index];
		if (quoted) {
			if (character === '"' && source[index + 1] === '"') {
				field += '"';
				index += 1;
			} else if (character === '"') quoted = false;
			else field += character;
		} else if (character === '"' && field === "") quoted = true;
		else if (character === ",") {
			row.push(field);
			field = "";
		} else if (character === "\n") {
			finishLine(rows, row, field, source.slice(lineStart, index));
			row = [];
			field = "";
			lineStart = index + 1;
		} else field += character;
	}
	finishLine(rows, row, field, source.slice(lineStart));
	return rows;
}
