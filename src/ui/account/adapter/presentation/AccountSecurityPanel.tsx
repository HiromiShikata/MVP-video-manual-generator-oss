import { useState } from "react";
import { RecoveryCodeList } from "./RecoveryCodeList";
import { TotpEnrollmentForm } from "./TotpEnrollmentForm";
export type AccountSecurityPanelProps = {
	status: { enrolled: boolean } | null;
	enrollment: { secret: string; otpauthUri: string } | null;
	recoveryCodes: string[] | null;
	errorMessage: string | null;
	onStart: () => void;
	onConfirm: (code: string) => void;
	onDisable: (code: string) => void;
	onCloseRecoveryCodes: () => void;
};
export function AccountSecurityPanel(props: AccountSecurityPanelProps) {
	const [disableCode, setDisableCode] = useState("");
	return (
		<section>
			<h2 className="mb-4 text-xl font-semibold">二要素認証</h2>
			{props.enrollment ? (
				<TotpEnrollmentForm
					secret={props.enrollment.secret}
					otpauthUri={props.enrollment.otpauthUri}
					onSubmit={props.onConfirm}
					errorMessage={props.errorMessage}
				/>
			) : props.recoveryCodes ? (
				<RecoveryCodeList
					recoveryCodes={props.recoveryCodes}
					onClose={props.onCloseRecoveryCodes}
				/>
			) : props.status?.enrolled ? (
				<div>
					<p>有効</p>
					<label htmlFor="disable-code">認証コードまたはリカバリーコード</label>
					<input
						id="disable-code"
						className="ml-2 border"
						value={disableCode}
						onChange={(event) => setDisableCode(event.target.value)}
					/>
					<button type="button" onClick={() => props.onDisable(disableCode)}>
						無効にする
					</button>
					{props.errorMessage ? <p role="alert">{props.errorMessage}</p> : null}
				</div>
			) : (
				<button type="button" onClick={props.onStart}>
					設定する
				</button>
			)}
		</section>
	);
}
