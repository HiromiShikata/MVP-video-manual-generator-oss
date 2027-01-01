const leadingListNumber = /^\s*[0-9０-９]+(?:\.(?=\s)\s*|[．)）]\s*)/;

export const stripLeadingListNumber = (text: string): string =>
	text.replace(leadingListNumber, "");
