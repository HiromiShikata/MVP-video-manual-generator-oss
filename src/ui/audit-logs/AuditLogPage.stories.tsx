import { AuditLogPage } from "./AuditLogPage";
export default { title: "Pages/AuditLogPage", component: AuditLogPage };
export const Default = {
	args: {
		entries: [],
		operations: [],
		actors: [],
		from: "",
		to: "",
		actorUserId: "",
		operation: "",
		onFromChange: () => {},
		onToChange: () => {},
		onActorUserIdChange: () => {},
		onOperationChange: () => {},
		onDownloadCsv: () => {},
		pageOffset: 0,
		hasNextPage: false,
		onPageOffsetChange: () => {},
	},
};
