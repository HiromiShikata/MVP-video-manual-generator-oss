import { type BulkImportResponse, BulkUploadPanel } from "./BulkUploadPanel";
import { bulkDisplayColumns } from "./bulkDisplayColumns";

const columns = [
	"displayName",
	"loginEmail",
	"password",
	"roleName",
	"organizationName",
	"positionName",
];
const sampleCsvText =
	"displayName,loginEmail,password,roleName,organizationName,positionName\r\nサンプル 太郎,taro@example.invalid,example-pass,管理者,サンプル組織,サンプル役職\r\nサンプル 花子,hanako@example.invalid,example-pass,利用者,サンプル組織,サンプル役職\r\n";

const validRowsResponse: BulkImportResponse = {
	fileErrors: [],
	rows: [
		{
			rowNumber: 1,
			status: "valid",
			errors: [],
			displayValues: {
				displayName: "サンプル 太郎",
				loginEmail: "taro@example.invalid",
				organizationName: "サンプル組織",
				roleName: "管理者",
			},
		},
		{
			rowNumber: 2,
			status: "valid",
			errors: [],
			displayValues: {
				displayName: "サンプル 花子",
				loginEmail: "hanako@example.invalid",
				organizationName: "サンプル組織",
				roleName: "利用者",
			},
		},
	],
};

const validationWithErrorsResponse: BulkImportResponse = {
	fileErrors: [],
	rows: [
		validRowsResponse.rows?.[0] ?? {
			rowNumber: 1,
			status: "valid",
			errors: [],
			displayValues: {},
		},
		{
			rowNumber: 2,
			status: "error",
			errors: [
				{
					column: "loginEmail",
					code: "invalidFormat",
					message: "メールアドレスの形式が不正です",
				},
			],
			displayValues: {
				displayName: "サンプル 花子",
				loginEmail: "hanako-at-example",
				organizationName: "サンプル組織",
				roleName: "利用者",
			},
		},
	],
};

const waitUntil = async (condition: () => boolean) => {
	for (let i = 0; i < 100 && !condition(); i++) {
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
};

const findButton = (canvasElement: HTMLElement, label: string) =>
	Array.from(canvasElement.querySelectorAll("button")).find(
		(button) => button.textContent === label,
	);

const openPanel = async (canvasElement: HTMLElement) => {
	findButton(canvasElement, "CSVで一括登録")?.click();
	await waitUntil(
		() => canvasElement.querySelector('[role="dialog"]') !== null,
	);
};

const inspectSampleFile = async (canvasElement: HTMLElement) => {
	await openPanel(canvasElement);
	const input =
		canvasElement.querySelector<HTMLInputElement>('input[type="file"]');
	if (input === null) throw new Error("CSV file input not found");
	const transfer = new DataTransfer();
	transfer.items.add(
		new File([sampleCsvText], "sample-users.csv", { type: "text/csv" }),
	);
	input.files = transfer.files;
	input.dispatchEvent(new Event("change", { bubbles: true }));
	await waitUntil(
		() => findButton(canvasElement, "検査する")?.disabled === false,
	);
	findButton(canvasElement, "検査する")?.click();
	await waitUntil(
		() => canvasElement.textContent?.includes("登録できる") === true,
	);
};

const argsReplying = (body: BulkImportResponse) => ({
	resource: "users",
	columns,
	displayColumns: bulkDisplayColumns.users,
	onValidate: async () => ({ status: 200, body }),
	onRegister: async () => ({ status: 201, body: { registered: true } }),
	onRegistered: () => undefined,
});

export default {
	title: "Bulk Upload/BulkUploadPanel",
	component: BulkUploadPanel,
};

export const Closed = {
	args: argsReplying(validRowsResponse),
};

export const ValidRows = {
	args: argsReplying(validRowsResponse),
	play: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
		await inspectSampleFile(canvasElement);
	},
};

export const ValidationWithErrors = {
	args: argsReplying(validationWithErrorsResponse),
	play: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
		await inspectSampleFile(canvasElement);
	},
};
