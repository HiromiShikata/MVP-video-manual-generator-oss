import { useEffect, useState } from "react";
import { buildCsvTemplate, bulkTemplateFileName } from "./csvTemplate";

type BulkFileError = { code: string; message: string };
type BulkRowError = { column: string; code: string; message: string };
type BulkRowResult = {
	rowNumber: number;
	status: "valid" | "error";
	errors: BulkRowError[];
	displayValues: Record<string, string>;
};
export type BulkImportResponse = {
	fileErrors?: BulkFileError[];
	rows?: BulkRowResult[];
	registered?: boolean;
	error?: string;
};
export type BulkImportReply = {
	status: number;
	body: BulkImportResponse;
};
export type BulkDisplayColumn = { column: string; label: string };

export function BulkUploadPanel({
	resource,
	columns,
	displayColumns,
	onValidate,
	onRegister,
	onRegistered,
}: {
	resource: "users" | "organizations" | "positions";
	columns: readonly string[];
	displayColumns: readonly BulkDisplayColumn[];
	onValidate: (csvText: string) => Promise<BulkImportReply>;
	onRegister: (csvText: string) => Promise<BulkImportReply>;
	onRegistered: () => void;
}) {
	const [isOpen, setIsOpen] = useState(false);
	const [fileName, setFileName] = useState<string | null>(null);
	const [csvText, setCsvText] = useState<string | null>(null);
	const [result, setResult] = useState<BulkImportResponse | null>(null);
	const [message, setMessage] = useState<string | null>(null);

	const close = () => {
		setIsOpen(false);
		setFileName(null);
		setCsvText(null);
		setResult(null);
		setMessage(null);
	};

	useEffect(() => {
		if (!isOpen) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") close();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	});

	const send = async (commit: boolean) => {
		if (csvText === null) return;
		setMessage(null);
		const { status, body } = await (commit ? onRegister : onValidate)(csvText);
		if (commit && body.registered) {
			setResult(null);
			setCsvText(null);
			setFileName(null);
			setMessage("登録しました。一覧に反映されています。");
			onRegistered();
			return;
		}
		if (status === 401 || status === 403 || status === 404) {
			setMessage("この操作を行う権限がありません");
			return;
		}
		if (commit && status !== 422) {
			setMessage("登録できませんでした。時間をおいて再度お試しください。");
			return;
		}
		setResult(body);
	};

	const rows = result?.rows ?? [];
	const fileErrors = result?.fileErrors ?? [];
	const validCount = rows.filter((row) => row.status === "valid").length;
	const errorCount = rows.length - validCount;
	const canRegister =
		result !== null &&
		fileErrors.length === 0 &&
		rows.length > 0 &&
		errorCount === 0;
	const templateHref = `data:text/csv;charset=utf-8,${encodeURIComponent(buildCsvTemplate(columns))}`;

	if (!isOpen) {
		return (
			<button
				type="button"
				onClick={() => setIsOpen(true)}
				className="whitespace-nowrap rounded-md border border-neutral-400 bg-white px-4 py-2 text-sm text-neutral-900"
			>
				CSVで一括登録
			</button>
		);
	}

	return (
		<dialog
			open
			aria-labelledby="bulk-upload-title"
			className="fixed inset-0 z-50 m-0 flex h-full max-h-none w-full max-w-none items-start justify-center overflow-y-auto bg-neutral-900/50 p-4"
		>
			<section className="w-full max-w-4xl rounded-lg bg-white p-5 shadow-lg">
				<div className="mb-3 flex items-center justify-between gap-3">
					<h2 id="bulk-upload-title" className="text-lg font-semibold">
						CSVで一括登録
					</h2>
					<button type="button" onClick={close} className="underline">
						閉じる
					</button>
				</div>
				<p className="mb-3 text-sm text-neutral-600">
					テンプレートに従ってCSVを作成し、検査してから登録してください。1回に100行までです。
				</p>
				<a
					href={templateHref}
					download={bulkTemplateFileName[resource]}
					className="mb-4 inline-block underline"
				>
					テンプレートをダウンロード
				</a>
				<div className="mb-3 flex flex-wrap items-center gap-3">
					<label className="cursor-pointer rounded border border-neutral-400 px-3 py-2 text-sm">
						ファイルを選ぶ
						<input
							type="file"
							accept=".csv,text/csv"
							aria-label="CSVファイル"
							className="sr-only"
							onChange={async (event) => {
								const selected = event.target.files?.[0] ?? null;
								setResult(null);
								setMessage(null);
								setFileName(selected?.name ?? null);
								setCsvText(selected ? await selected.text() : null);
							}}
						/>
					</label>
					<span className="text-sm">{fileName ?? "選択されていません"}</span>
					<button
						type="button"
						disabled={csvText === null}
						onClick={() => void send(false)}
						className="rounded bg-neutral-800 px-3 py-2 text-white disabled:opacity-40"
					>
						検査する
					</button>
				</div>
				{fileErrors.map((error) => (
					<p key={error.code} className="mb-2 text-sm text-red-700">
						{error.message}
					</p>
				))}
				{result !== null && fileErrors.length === 0 ? (
					<div className="mt-4">
						<p className="mb-2 text-sm">
							<span className="mr-4">登録できる {validCount} 件</span>
							<span>直す {errorCount} 件</span>
						</p>
						<div>
							<table className="w-full text-left text-sm max-sm:block">
								<thead className="max-sm:hidden">
									<tr className="border-b border-neutral-300">
										<th className="px-2 py-1">行</th>
										{displayColumns.map((displayColumn) => (
											<th key={displayColumn.column} className="px-2 py-1">
												{displayColumn.label}
											</th>
										))}
										<th className="px-2 py-1">結果</th>
									</tr>
								</thead>
								<tbody className="max-sm:block">
									{rows.map((row) => (
										<tr
											key={row.rowNumber}
											className="border-b border-neutral-200 align-top max-sm:block max-sm:py-2"
										>
											<td
												data-label="行"
												className="px-2 py-1 max-sm:block max-sm:px-0 max-sm:py-0.5 max-sm:before:mr-2 max-sm:before:text-neutral-500 max-sm:before:content-[attr(data-label)]"
											>
												{row.rowNumber}
											</td>
											{displayColumns.map((displayColumn) => (
												<td
													key={displayColumn.column}
													data-label={displayColumn.label}
													className="break-all px-2 py-1 max-sm:block max-sm:px-0 max-sm:py-0.5 max-sm:before:mr-2 max-sm:before:text-neutral-500 max-sm:before:content-[attr(data-label)]"
												>
													{row.displayValues[displayColumn.column] ?? ""}
												</td>
											))}
											<td
												data-label="結果"
												className="px-2 py-1 max-sm:block max-sm:px-0 max-sm:py-0.5 max-sm:before:mr-2 max-sm:before:text-neutral-500 max-sm:before:content-[attr(data-label)]"
											>
												{row.status === "valid" ? (
													"登録できる"
												) : (
													<span className="text-red-700">
														直す: {row.errors.map((e) => e.message).join("、")}
													</span>
												)}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
						<button
							type="button"
							disabled={!canRegister}
							onClick={() => void send(true)}
							className="mt-4 rounded bg-neutral-800 px-3 py-2 text-white disabled:opacity-40"
						>
							登録する
						</button>
						{!canRegister ? (
							<p className="mt-2 text-sm text-neutral-600">
								直す行をすべて直すと登録できます。
							</p>
						) : null}
					</div>
				) : null}
				{message !== null ? <p className="mt-3 text-sm">{message}</p> : null}
			</section>
		</dialog>
	);
}
