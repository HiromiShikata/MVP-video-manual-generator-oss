import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { type BulkImportReply, BulkUploadPanel } from "./BulkUploadPanel";
import { bulkDisplayColumns } from "./bulkDisplayColumns";

const columns = [
	"displayName",
	"loginEmail",
	"password",
	"roleName",
	"organizationName",
	"positionName",
];

const csvFile = (text: string) =>
	Object.assign(new File([text], "users.csv", { type: "text/csv" }), {
		text: async () => text,
	});

const replyWithRows = (
	rows: { rowNumber: number; status: "valid" | "error"; message?: string }[],
	displayValues: Record<string, string>[],
): BulkImportReply => ({
	status: rows.some((row) => row.status === "error") ? 422 : 200,
	body: {
		fileErrors: [],
		rows: rows.map((row, index) => ({
			rowNumber: row.rowNumber,
			status: row.status,
			errors:
				row.status === "error"
					? [
							{
								column: "loginEmail",
								code: "invalidFormat",
								message: row.message ?? "メールアドレスの形式が不正です",
							},
						]
					: [],
			displayValues: displayValues[index],
		})),
		registered: false,
	},
});

const renderPanel = (
	onValidate: () => Promise<BulkImportReply>,
	onRegister = vi.fn(async () => ({
		status: 201,
		body: { registered: true },
	})),
) => {
	const onRegistered = vi.fn();
	render(
		<BulkUploadPanel
			resource="users"
			columns={columns}
			displayColumns={bulkDisplayColumns.users}
			onValidate={onValidate}
			onRegister={onRegister}
			onRegistered={onRegistered}
		/>,
	);
	return { onRegister, onRegistered };
};

const selectFile = async (text: string) => {
	const input = screen.getByLabelText("CSVファイル") as HTMLInputElement;
	fireEvent.change(input, { target: { files: [csvFile(text)] } });
	await waitFor(() =>
		expect(
			(screen.getByRole("button", { name: "検査する" }) as HTMLButtonElement)
				.disabled,
		).toBe(false),
	);
};

describe("BulkUploadPanel", () => {
	it("shows the CSV trigger as an outline button, not a filled one", () => {
		renderPanel(async () => replyWithRows([], []));

		const trigger = screen.getByRole("button", { name: "CSVで一括登録" });
		expect(trigger).toHaveClass("border", "border-neutral-400", "bg-white");
		expect(trigger).not.toHaveClass("bg-neutral-800");
	});

	it("shows only the trigger until CSVで一括登録 is pressed, then opens a dialog", () => {
		renderPanel(async () => replyWithRows([], []));

		expect(screen.queryByRole("dialog")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "CSVで一括登録" }));
		expect(screen.getByRole("dialog")).toBeTruthy();
		expect(screen.queryByText("Choose File")).toBeNull();
		expect(screen.getByText("ファイルを選ぶ")).toBeTruthy();
	});

	it("opens the CSV dialog centred with a × close button named 閉じる, like the user edit dialog", () => {
		renderPanel(async () => replyWithRows([], []));
		fireEvent.click(screen.getByRole("button", { name: "CSVで一括登録" }));
		const dialog = screen.getByRole("dialog");
		expect(dialog.parentElement).toHaveClass("items-stretch", "justify-center");
		expect(
			screen.getByRole("heading", { name: "CSVで一括登録" }),
		).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "閉じる" })).toHaveClass(
			"absolute",
		);
	});

	it("closes on Escape and on 閉じる without calling the API", () => {
		const onValidate = vi.fn(async () => replyWithRows([], []));
		const { onRegister } = renderPanel(onValidate);

		fireEvent.click(screen.getByRole("button", { name: "CSVで一括登録" }));
		fireEvent.keyDown(window, { key: "Escape" });
		expect(screen.queryByRole("dialog")).toBeNull();

		fireEvent.click(screen.getByRole("button", { name: "CSVで一括登録" }));
		fireEvent.click(screen.getByRole("button", { name: "閉じる" }));
		expect(screen.queryByRole("dialog")).toBeNull();
		expect(onValidate).not.toHaveBeenCalled();
		expect(onRegister).not.toHaveBeenCalled();
	});

	it("shows counts and each row's name, email, organization and role", async () => {
		const onValidate = vi.fn(async () =>
			replyWithRows(
				[
					{ rowNumber: 1, status: "valid" },
					{ rowNumber: 2, status: "error" },
				],
				[
					{
						displayName: "サンプル 次郎",
						loginEmail: "taro@example.invalid",
						organizationName: "本社",
						roleName: "管理者",
					},
					{
						displayName: "サンプル 桜子",
						loginEmail: "hanako-at-example",
						organizationName: "支店",
						roleName: "利用者",
					},
				],
			),
		);
		renderPanel(onValidate);
		fireEvent.click(screen.getByRole("button", { name: "CSVで一括登録" }));
		await selectFile("x");
		fireEvent.click(screen.getByRole("button", { name: "検査する" }));

		expect(await screen.findByText("登録できる 1 件")).toBeTruthy();
		expect(screen.getByText("直す 1 件")).toBeTruthy();
		expect(screen.getByText("サンプル 次郎")).toBeTruthy();
		expect(screen.getByText("taro@example.invalid")).toBeTruthy();
		expect(screen.getByText("本社")).toBeTruthy();
		expect(screen.getByText("管理者")).toBeTruthy();
		expect(screen.getByText("サンプル 桜子")).toBeTruthy();
		expect(
			screen.getByText(/直す: メールアドレスの形式が不正です/),
		).toBeTruthy();
	});

	it("keeps 登録する disabled while any row needs a fix and never calls the register API", async () => {
		const onRegister = vi.fn(async () => ({
			status: 201,
			body: { registered: true },
		}));
		const onValidate = vi.fn(async () =>
			replyWithRows(
				[
					{ rowNumber: 1, status: "valid" },
					{ rowNumber: 2, status: "error" },
				],
				[
					{
						displayName: "A",
						loginEmail: "a@example.invalid",
						organizationName: "本社",
						roleName: "管理者",
					},
					{
						displayName: "B",
						loginEmail: "b",
						organizationName: "本社",
						roleName: "利用者",
					},
				],
			),
		);
		renderPanel(onValidate, onRegister);
		fireEvent.click(screen.getByRole("button", { name: "CSVで一括登録" }));
		await selectFile("x");
		fireEvent.click(screen.getByRole("button", { name: "検査する" }));

		const register = (await screen.findByRole("button", {
			name: "登録する",
		})) as HTMLButtonElement;
		expect(register.disabled).toBe(true);
		fireEvent.click(register);
		expect(onRegister).not.toHaveBeenCalled();
	});

	it("registers when every row is valid and reports success", async () => {
		const onRegister = vi.fn(async () => ({
			status: 201,
			body: { registered: true },
		}));
		const onValidate = vi.fn(async () =>
			replyWithRows(
				[{ rowNumber: 1, status: "valid" }],
				[
					{
						displayName: "A",
						loginEmail: "a@example.invalid",
						organizationName: "本社",
						roleName: "管理者",
					},
				],
			),
		);
		const { onRegistered } = renderPanel(onValidate, onRegister);
		fireEvent.click(screen.getByRole("button", { name: "CSVで一括登録" }));
		await selectFile("x");
		fireEvent.click(screen.getByRole("button", { name: "検査する" }));
		fireEvent.click(await screen.findByRole("button", { name: "登録する" }));

		await waitFor(() => expect(onRegistered).toHaveBeenCalledTimes(1));
		expect(onRegister).toHaveBeenCalledTimes(1);
		expect(
			await screen.findByText("登録しました。一覧に反映されています。"),
		).toBeTruthy();
	});
});
