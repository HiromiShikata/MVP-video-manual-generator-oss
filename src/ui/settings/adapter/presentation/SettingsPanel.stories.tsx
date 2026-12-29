import { SettingsPanel } from "./SettingsPanel";
export default { title: "Settings/SettingsPanel", component: SettingsPanel };
export const Required = {
	args: {
		required: true,
		users: [
			{
				userId: "user-01",
				displayName: "山田 太郎",
				loginEmail: "taro@example.com",
			},
		],
		errorMessage: null,
		onChange: () => undefined,
		onIssue: () => undefined,
	},
};
