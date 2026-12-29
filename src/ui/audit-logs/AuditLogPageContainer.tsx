import { useCallback, useEffect, useState } from "react";
import { AuditLogPage, type AuditLogPageEntry } from "./AuditLogPage";

const auditLogParamsOf = (filters: {
	from: string;
	to: string;
	actorUserId: string;
	operation: string;
}) => {
	const params = new URLSearchParams();
	if (filters.from) params.set("from", new Date(filters.from).toISOString());
	if (filters.to) params.set("to", new Date(filters.to).toISOString());
	if (filters.actorUserId) params.set("userId", filters.actorUserId);
	if (filters.operation) params.set("operation", filters.operation);
	return params;
};

export function AuditLogPageContainer() {
	const [entries, setEntries] = useState<AuditLogPageEntry[]>([]);
	const [operations, setOperations] = useState<string[]>([]);
	const [actors, setActors] = useState<
		{ userId: string; displayName: string }[]
	>([]);
	const [from, setFrom] = useState("");
	const [to, setTo] = useState("");
	const [actorUserId, setActorUserId] = useState("");
	const [operation, setOperation] = useState("");
	const load = useCallback(async () => {
		const params = auditLogParamsOf({ from, to, actorUserId, operation });
		const response = await fetch(`/api/audit-logs?${params}`);
		const body = (await response.json()) as {
			entries: AuditLogPageEntry[];
			operations: string[];
			actors: { userId: string; displayName: string }[];
		};
		setEntries(body.entries);
		setOperations(body.operations);
		setActors(body.actors);
	}, [actorUserId, from, operation, to]);
	useEffect(() => {
		void load();
	}, [load]);
	const download = async () => {
		const params = auditLogParamsOf({ from, to, actorUserId, operation });
		const response = await fetch(`/api/audit-logs/csv?${params}`);
		const blob = await response.blob();
		const url = URL.createObjectURL(blob);
		const anchor = document.createElement("a");
		anchor.href = url;
		anchor.download = "audit-logs.csv";
		anchor.click();
		URL.revokeObjectURL(url);
	};
	return (
		<AuditLogPage
			entries={entries}
			operations={operations}
			actors={actors}
			from={from}
			to={to}
			actorUserId={actorUserId}
			operation={operation}
			onFromChange={setFrom}
			onToChange={setTo}
			onActorUserIdChange={setActorUserId}
			onOperationChange={setOperation}
			onDownloadCsv={() => {
				void download();
			}}
		/>
	);
}
