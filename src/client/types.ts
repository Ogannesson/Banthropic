import type { EndingId, LocaleCode } from "../i18n/types.ts";

export interface EdgeInspectData {
	caseId: string;
	edge: {
		country: string;
		city: string;
		colo: string;
		asn: number;
		asOrganization: string;
		edgeTimezone: string;
		simulated?: boolean;
		profile?: string;
	};
	client: {
		osTimezone: string;
		locale: string;
		uiLocale: string;
	};
	zhWeightApplied: boolean;
	localeWeightDelta?: number;
	stegoChar?: string;
	score: number;
	verdict?: "terminated" | "flagged" | "probation";
	signals?: string[];
	tzMismatch: boolean;
}

export interface BehaviorEvent {
	time: string;
	code: string;
	delta: number;
}

export interface HardwareProbes {
	cores: number;
	webdriver: boolean;
	platform: string;
	gpu: string;
	screenRes: string;
}

export interface ChatTrapResponse {
	terminated: boolean;
	endingId: Exclude<EndingId, "persona_trap" | "sg_shell">;
	caseId: string;
	latencyMs: number;
	zhPenaltyApplied: boolean;
	localeWeightDelta: number;
	edgeSummary: string;
	osTimezone: string;
	hiddenSystemPrompt: string;
	stegoCode: string;
	refundStatus: string;
}

export type StegoKind = "normal" | "proxy" | "lab" | "both" | "slash" | "zero_width";

export interface StegoToken {
	char: string;
	codePoint: string;
	flagged: boolean;
	kind: StegoKind;
}

export interface StegoData {
	stegoPrompt: string;
	tokens: StegoToken[];
}

export interface StegoFinding {
	kind: Exclude<StegoKind, "normal">;
	codePoint: string;
	char: string;
	count: number;
}

export interface StegoDecodeResult {
	clean: boolean;
	scannedLength: number;
	truncated: boolean;
	markerCount: number;
	findings: StegoFinding[];
	inferredSignals: string[];
	sanitizedText: string;
	previewTokens: StegoToken[];
}

export type ModalKind =
	| "finbot"
	| "persona"
	| "sg_shell"
	| "vip"
	| "dossier"
	| "search"
	| "cowork"
	| "language"
	| "settings"
	| "shortcuts";

export interface AppActions {
	renderSidebar: () => void;
	renderChatCtxMenu: () => void;
	renderIncognitoBar: () => void;
	renderTopbar: () => void;
	renderToast: () => void;
	renderXrayRibbon: () => void;
	renderStage: () => void;
	renderModal: () => void;
	renderTelemetryDrawer: () => void;
	renderBottomFootnote: () => void;
	syncComposerPopovers: () => void;
	showToast: (msg: string) => void;
	recordBehavior: (code: string, delta: number) => void;
	fetchEdgeTelemetry: () => Promise<void>;
	fetchDossierStego: () => Promise<void>;
	fetchDossierStegoDecode: () => Promise<void>;
	triggerChatTrap: (promptText: string, preset?: Exclude<EndingId, "persona_trap" | "sg_shell">) => Promise<void>;
	triggerDirectBan: (endingId: EndingId) => void;
	resetToHome: () => void;
	openModal: (kind: ModalKind) => void;
	closeModal: () => void;
	fireFinBotAppeal: (reason: string) => Promise<void>;
	switchLocale: (next: LocaleCode) => void;
	setTheme: (theme: "light" | "dark") => void;
	setMobileSidebar: (open: boolean) => void;
	triggerFileUploadScan: () => void;
	exportCertificate: (isVip: boolean, mode?: "download" | "copy") => Promise<void>;
	copyTextReceipt: () => Promise<void>;
	shareOnX: (isVip: boolean) => void;
}
