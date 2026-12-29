export type SecurityUser = {
	userId: string;
	displayName: string;
	loginEmail: string;
	enrollmentCode?: string;
};
export type SettingsPanelProps = {
	required: boolean;
	disabled: boolean;
	users: SecurityUser[];
	errorMessage: string | null;
	onChange: (required: boolean) => void;
	onIssue: (userId: string) => void;
};
export function SettingsPanel(props: SettingsPanelProps) {
	return (
		<>
			<label>
				<input
					type="checkbox"
					checked={props.required}
					disabled={props.disabled}
					onChange={(event) => props.onChange(event.target.checked)}
				/>{" "}
				全ユーザーに二要素認証を必須にする
			</label>
			{props.required ? (
				<ul>
					{props.users.map((user) => (
						<li key={user.userId}>
							<span>{user.displayName}</span>（{user.loginEmail}）
							<button type="button" onClick={() => props.onIssue(user.userId)}>
								登録コードを発行
							</button>
							{user.enrollmentCode ? <code>{user.enrollmentCode}</code> : null}
						</li>
					))}
				</ul>
			) : null}
			{props.errorMessage ? <p role="alert">{props.errorMessage}</p> : null}
		</>
	);
}
