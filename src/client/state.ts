import { detectInitialLocale, getDictionary, type LocaleCode } from "../i18n/index.ts";
import type { EndingId } from "../i18n/types.ts";
import type {
	AppActions,
	BehaviorEvent,
	ChatTrapResponse,
	EdgeInspectData,
	HardwareProbes,
	ModalKind,
	StegoData,
	StegoDecodeResult,
} from "./types.ts";

export const ALL_ENDINGS: EndingId[] = [
	"stego_tz",
	"pretrain_lock",
	"crypto_lock",
	"model_welfare",
	"oauth_harness",
	"ultra_speedrun",
	"persona_trap",
	"sg_shell",
	"incognito_snitch",
	"cowork_velocity",
	"refund_preempt",
];

export const DEX_KEY = "banthropic.unlocked.v3";
export const VIP_KEY = "banthropic.vip.v3";
export const THEME_KEY = "banthropic.theme";

function detectHardwareProbes(): HardwareProbes {
	let gpu = "Standard WebGL Renderer";
	try {
		const canvas = document.createElement("canvas");
		const gl =
			(canvas.getContext("webgl") as WebGLRenderingContext | null) ||
			(canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
		if (gl) {
			const ext = gl.getExtension("WEBGL_debug_renderer_info");
			if (ext) {
				const renderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
				if (typeof renderer === "string" && renderer.trim()) {
					const clean = renderer.trim();
					gpu = clean.length > 64 ? `${clean.slice(0, 61).trimEnd()}…` : clean;
				}
			}
		}
	} catch {
		// ignore
	}
	return {
		cores: navigator.hardwareConcurrency || 4,
		webdriver: Boolean(navigator.webdriver),
		platform: navigator.platform || "Unknown OS",
		gpu,
		screenRes: `${window.screen?.width || 1280}×${window.screen?.height || 800}`,
	};
}

export const HARDWARE_PROBES: HardwareProbes = detectHardwareProbes();

export function loadUnlocked(): Set<EndingId> {
	try {
		const raw = localStorage.getItem(DEX_KEY);
		if (!raw) return new Set();
		const parsed = JSON.parse(raw) as string[];
		return new Set(parsed.filter((x): x is EndingId => ALL_ENDINGS.includes(x as EndingId)));
	} catch {
		return new Set();
	}
}

export function saveUnlocked(set: Set<EndingId>): void {
	try {
		localStorage.setItem(DEX_KEY, JSON.stringify(Array.from(set)));
	} catch {
		// ignore
	}
}

export function loadVipCleared(): boolean {
	try {
		return localStorage.getItem(VIP_KEY) === "1";
	} catch {
		return false;
	}
}

export function saveVipCleared(): void {
	try {
		localStorage.setItem(VIP_KEY, "1");
	} catch {
		// ignore
	}
}

export function loadTheme(): "light" | "dark" {
	try {
		const saved = localStorage.getItem(THEME_KEY);
		if (saved === "dark" || saved === "light") return saved;
	} catch {
		// ignore
	}
	return "light";
}

const initialLocale = detectInitialLocale();
const initialUnlocked = loadUnlocked();

export const state = {
	locale: initialLocale as LocaleCode,
	theme: loadTheme() as "light" | "dark",
	sidebarCollapsed: false,
	mobileSidebarOpen: false,
	activeNav: "chat" as
		| "chat"
		| "chats"
		| "search"
		| "customize"
		| "projects"
		| "library"
		| "artifacts"
		| "explore"
		| "plugins"
		| "cowork"
		| "code",
	composerMode: "chat" as "chat" | "cowork",
	incognito: false,
	recentsCollapsed: false,
	activeRecentIdx: null as number | null,
	pinnedRecents: new Set<number>(),
	deletedRecents: new Set<number>(),
	renamedRecents: {} as Record<number, string>,
	chatCtxMenu: null as null | { source: "sidebar" | "topbar"; idx: number; x: number; y: number },
	planPillDismissed: false,
	telemetryDrawerOpen: false,
	simProfile: "live" as "live" | "cn_direct" | "us_vpn_cn_tz" | "sg_shell" | "datacenter" | "us_clean",
	behaviorEvents: [] as BehaviorEvent[],
	behaviorScore: 0,
	pastedDetected: false,
	keystrokeCount: 0,
	typingStartMs: 0,
	typingCpm: 0,
	thinkingExpanded: false,
	stegoTzMenuOpen: false,
	selectedModel: "fable-5.2" as string,
	effort: "medium" as "low" | "medium" | "high" | "extra" | "max",
	modelSubmenu: null as null | "effort" | "more",
	attachSubmenu: null as null | "project" | "design" | "plugins",
	attachProjectQuery: "",
	attachPluginQuery: "",
	userProjects: [] as string[],
	accountSubmenu: null as null | "help",
	accountSubmenuL3: null as null | "legal",
	openPopover: null as null | "model" | "attach" | "tools" | "account" | "slash" | "lang",
	webSearch: true,
	memoryEnabled: true,
	extendedThinking: true,
	codeExec: true,
	xray: false,
	veilLifted: initialUnlocked.size > 0,
	phase: "idle" as "idle" | "typing" | "banned",
	/** Stage 1: pure authentic disabled card; Stage 2 (~850ms later): torn satire expose reveals! */
	banExposeRevealed: false,
	userPrompt: "",
	typedReply: "",
	activeEnding: null as EndingId | null,
	justUnlocked: false,
	lastTrap: null as ChatTrapResponse | null,
	edgeInfo: null as EdgeInspectData | null,
	unlocked: initialUnlocked,
	vipCleared: loadVipCleared(),
	refundDodges: 0,
	liveCounter: 11402847,
	toastMsg: "",
	modal: null as null | ModalKind,
	searchQuery: "",
	searchTab: "all" as "all" | "artifacts" | "chats" | "projects" | "sessions" | "tasks" | "scheduled",
	searchSelectedIdx: 0,
	languageQuery: "",
	settingsTab: "general" as "general" | "appearance" | "privacy" | "billing",
	finInterruped: false,
	finSubmitting: false,
	finReply: null as null | { ticketId: string; statusCode: number },
	finLoopCount: 0,
	personaStep: 0,
	sgLitStep: 0,
	vipViews: 1200,
	vipLikes: 48,
	vipDmVisible: false,
	stegoLabTab: "encode" as "encode" | "decode",
	stegoTz: "Asia/Shanghai",
	stegoUrl: "https://proxy.deepseek-relay.cn/v1",
	stegoData: null as StegoData | null,
	stegoDecodeInput: "",
	stegoDecodeData: null as StegoDecodeResult | null,
};

let typingIntervalId: number | undefined;
let typingTimeoutIds: number[] = [];
let modalTimeoutIds: number[] = [];
let toastTimerId: number | undefined;

export function registerTypingTimeout(id: number): void {
	typingTimeoutIds.push(id);
}

export function setTypingInterval(id: number | undefined): void {
	if (typingIntervalId !== undefined) window.clearInterval(typingIntervalId);
	typingIntervalId = id;
}

export function clearTypingTimers(): void {
	if (typingIntervalId !== undefined) {
		window.clearInterval(typingIntervalId);
		typingIntervalId = undefined;
	}
	typingTimeoutIds.forEach((id) => window.clearTimeout(id));
	typingTimeoutIds = [];
}

export function registerModalTimeout(id: number): void {
	modalTimeoutIds.push(id);
}

export function clearModalTimers(): void {
	modalTimeoutIds.forEach((id) => window.clearTimeout(id));
	modalTimeoutIds = [];
}

export function setToastTimer(id: number | undefined): void {
	if (toastTimerId !== undefined) window.clearTimeout(toastTimerId);
	toastTimerId = id;
}

export function esc(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
}

export function formatBotMarkup(raw: string): string {
	const escaped = esc(raw);
	return escaped.replace(/`([^`]+)`/g, '<code class="bot-inline-code">$1</code>');
}

export function getBrowserOsTz(): string {
	try {
		return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
	} catch {
		return "UTC";
	}
}

export function getTodayIsoDate(slash = false): string {
	const iso = new Date().toISOString().slice(0, 10);
	return slash ? iso.replaceAll("-", "/") : iso;
}

export function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function unlockEnding(id: EndingId): boolean {
	state.veilLifted = true;
	const isNew = !state.unlocked.has(id);
	if (isNew) {
		state.unlocked.add(id);
		saveUnlocked(state.unlocked);
	}
	return isNew;
}

export function syncBodyClasses(): void {
	document.documentElement.classList.toggle("xray-mode", state.xray);
	document.documentElement.classList.toggle("dark-theme", state.theme === "dark");
	document.body.classList.toggle("xray-mode", state.xray);
	document.body.classList.toggle("dark-theme", state.theme === "dark");
	document.body.classList.toggle("incognito-active", state.incognito);
	document.body.classList.toggle("mobile-sidebar-open", state.mobileSidebarOpen);
}

export function updateDocumentMeta(): void {
	const dict = getDictionary(state.locale);
	document.documentElement.lang = dict.meta.langTag;
	document.title = dict.meta.title;
	const desc = document.querySelector('meta[name="description"]');
	if (desc) desc.setAttribute("content", dict.meta.description);
}

export function renderHiddenPromptMarkup(raw: string): string {
	const splitIdx = raw.indexOf(" [EDGE=");
	const promptPart = splitIdx >= 0 ? raw.slice(0, splitIdx) : raw;
	const metaPart = splitIdx >= 0 ? raw.slice(splitIdx) : "";

	const highlightedPrompt = Array.from(promptPart)
		.map((ch) => {
			if (ch === "\u02B9" || ch === "\u2019" || ch === "\u02BC") {
				const cp = `U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`;
				return `<span class="stego-hl" title="Stego Apostrophe">${esc(ch)}[${cp}]</span>`;
			}
			if (ch === "/") {
				return `<span class="stego-hl">/</span>`;
			}
			return esc(ch);
		})
		.join("");

	return `${highlightedPrompt}${esc(metaPart)}`;
}

// Late-bound app actions registry (populated once by main.ts to prevent circular imports)
export const actions: AppActions = {} as AppActions;
