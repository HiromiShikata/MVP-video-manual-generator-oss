export function RecoveryCodeList({
	recoveryCodes,
	onClose,
}: { recoveryCodes: string[]; onClose: () => void }) {
	return (
		<section>
			<h2>リカバリーコード</h2>
			<p>コードを安全な場所に保管してください。</p>
			<ul>
				{recoveryCodes.map((code) => (
					<li key={code}>{code}</li>
				))}
			</ul>
			<button type="button" onClick={onClose}>
				保管しました
			</button>
		</section>
	);
}
