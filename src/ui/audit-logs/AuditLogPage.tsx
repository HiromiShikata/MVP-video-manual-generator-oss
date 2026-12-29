export type AuditLogPageEntry = {
	auditLogEntryId: string;
	occurredAt: string;
	actorUserId: string | null;
	actorDisplayName: string | null;
	operation: string;
	targetKind: string | null;
	targetId: string | null;
	result: string;
	clientIpAddress: string | null;
};
export type AuditLogPageProps = {
	entries: AuditLogPageEntry[];
	operations: string[];
	actors: { userId: string; displayName: string }[];
	from: string;
	to: string;
	actorUserId: string;
	operation: string;
	onFromChange: (value: string) => void;
	onToChange: (value: string) => void;
	onActorUserIdChange: (value: string) => void;
	onOperationChange: (value: string) => void;
	onDownloadCsv: () => void;
	pageOffset: number;
	hasNextPage: boolean;
	onPageOffsetChange: (offset: number) => void;
	errorMessage?: string;
};
export function AuditLogPage(props: AuditLogPageProps) {
	return (
		<section>
			<h1 className="mb-6 text-2xl font-semibold">監査ログ</h1>
			{props.errorMessage ? <div role="alert">{props.errorMessage}</div> : null}
			<div className="mb-6 grid gap-3 md:grid-cols-4">
				<label>
					開始
					<input
						aria-label="開始"
						type="datetime-local"
						value={props.from}
						onChange={(event) => props.onFromChange(event.target.value)}
					/>
				</label>
				<label>
					終了
					<input
						aria-label="終了"
						type="datetime-local"
						value={props.to}
						onChange={(event) => props.onToChange(event.target.value)}
					/>
				</label>
				<label>
					利用者
					<select
						aria-label="利用者"
						value={props.actorUserId}
						onChange={(event) => props.onActorUserIdChange(event.target.value)}
					>
						<option value="">すべて</option>
						{props.actors.map((actor) => (
							<option key={actor.userId} value={actor.userId}>
								{actor.displayName}
							</option>
						))}
					</select>
				</label>
				<label>
					操作の種類
					<select
						aria-label="操作の種類"
						value={props.operation}
						onChange={(event) => props.onOperationChange(event.target.value)}
					>
						<option value="">すべて</option>
						{props.operations.map((value) => (
							<option key={value} value={value}>
								{value}
							</option>
						))}
					</select>
				</label>
			</div>
			<button type="button" onClick={props.onDownloadCsv}>
				CSVをダウンロード
			</button>
			<div>
				<button
					type="button"
					disabled={props.pageOffset === 0}
					onClick={() =>
						props.onPageOffsetChange(Math.max(0, props.pageOffset - 50))
					}
				>
					前のページ
				</button>
				<button
					type="button"
					disabled={!props.hasNextPage}
					onClick={() => props.onPageOffsetChange(props.pageOffset + 50)}
				>
					次のページ
				</button>
			</div>
			<table>
				<thead>
					<tr>
						<th>日時</th>
						<th>利用者</th>
						<th>操作</th>
						<th>結果</th>
						<th>接続元IP</th>
					</tr>
				</thead>
				<tbody>
					{props.entries.map((entry) => (
						<tr key={entry.auditLogEntryId}>
							<td>{entry.occurredAt}</td>
							<td>{entry.actorDisplayName ?? "-"}</td>
							<td>{entry.operation}</td>
							<td>{entry.result}</td>
							<td>{entry.clientIpAddress ?? "-"}</td>
						</tr>
					))}
				</tbody>
			</table>
		</section>
	);
}
