export function buildCsvTemplate(columns: readonly string[]): string {
	return `\uFEFF${columns.join(",")}\r\n`;
}
export const bulkTemplateFileName: Record<
	"users" | "organizations" | "positions",
	string
> = {
	users: "users-template.csv",
	organizations: "organizations-template.csv",
	positions: "positions-template.csv",
};
