import { AccountSecurityPanel } from "./adapter/presentation/AccountSecurityPanel";
import { useAccountSecurity } from "./adapter/repository/useAccountSecurity";
export function AccountPage() {
	const security = useAccountSecurity();
	return (
		<div>
			<h1 className="mb-6 text-2xl font-semibold">アカウント</h1>
			<AccountSecurityPanel
				status={security.status}
				enrollment={security.enrollment}
				recoveryCodes={security.recoveryCodes}
				errorMessage={security.error}
				onStart={() => void security.start()}
				onConfirm={(code) => void security.confirm(code)}
				onDisable={(code) => void security.disable(code)}
				onCloseRecoveryCodes={() => security.setRecoveryCodes(null)}
			/>
		</div>
	);
}
