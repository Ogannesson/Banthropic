import "./styles.css";
import {
	detectInitialLocale,
	getDictionary,
	LOCALE_REGISTRY,
	persistLocale,
	SUPPORTED_LOCALES,
	type LocaleCode,
} from "../i18n/index.ts";
import type { EndingId } from "../i18n/types.ts";
import { renderBanthropicLogo } from "./logo.ts";
import { downloadVerdictCardPng } from "./verdict-card.ts";

interface EdgeInspectData {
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
	score: number;
	verdict?: "terminated" | "flagged" | "probation";
	signals?: string[];
	tzMismatch: boolean;
}

interface BehaviorEvent {
	time: string;
	code: string;
	delta: number;
}

interface HardwareProbes {
	cores: number;
	webdriver: boolean;
	platform: string;
	gpu: string;
	screenRes: string;
}

interface ChatTrapResponse {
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

interface StegoToken {
	char: string;
	codePoint: string;
	flagged: boolean;
	kind: "normal" | "proxy" | "lab" | "both" | "slash";
}

interface StegoData {
	stegoPrompt: string;
	tokens: StegoToken[];
}

const ALL_ENDINGS: EndingId[] = [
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

const HARDWARE_PROBES = detectHardwareProbes();

const DEX_KEY = "banthropic.unlocked.v3";
const VIP_KEY = "banthropic.vip.v3";
const THEME_KEY = "banthropic.theme";

function loadUnlocked(): Set<EndingId> {
	try {
		const raw = localStorage.getItem(DEX_KEY);
		if (!raw) return new Set();
		const parsed = JSON.parse(raw) as string[];
		return new Set(parsed.filter((x): x is EndingId => ALL_ENDINGS.includes(x as EndingId)));
	} catch {
		return new Set();
	}
}

function saveUnlocked(set: Set<EndingId>): void {
	try {
		localStorage.setItem(DEX_KEY, JSON.stringify(Array.from(set)));
	} catch {
		// ignore
	}
}

function loadVipCleared(): boolean {
	try {
		return localStorage.getItem(VIP_KEY) === "1";
	} catch {
		return false;
	}
}

function saveVipCleared(): void {
	try {
		localStorage.setItem(VIP_KEY, "1");
	} catch {
		// ignore
	}
}

function loadTheme(): "light" | "dark" {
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

const state = {
	locale: initialLocale as LocaleCode,
	theme: loadTheme() as "light" | "dark",
	sidebarCollapsed: false,
	activeNav: "chat" as "chat" | "chats" | "search" | "customize" | "projects" | "library" | "artifacts" | "explore" | "plugins" | "cowork" | "code",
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
	modal: null as null | "finbot" | "persona" | "sg_shell" | "vip" | "dossier" | "search" | "cowork" | "language" | "settings" | "shortcuts",
	searchQuery: "",
	searchTab: "all" as "all" | "artifacts" | "chats" | "projects" | "sessions" | "tasks" | "scheduled",
	languageQuery: "",
	settingsTab: "general" as "general" | "appearance" | "privacy" | "billing",
	finInterruped: false,
	finReply: null as null | { ticketId: string; statusCode: number },
	finLoopCount: 0,
	personaStep: 0,
	sgLitStep: 0,
	vipViews: 1200,
	vipLikes: 48,
	vipDmVisible: false,
	stegoTz: "Asia/Shanghai",
	stegoUrl: "https://proxy.deepseek-relay.cn/v1",
	stegoData: null as StegoData | null,
};

let typingTimer: number | undefined;
let revealTimer: number | undefined;
let toastTimer: number | undefined;
let modalTimers: number[] = [];

function clearModalTimers(): void {
	modalTimers.forEach((id) => window.clearTimeout(id));
	modalTimers = [];
}

function showToast(msg: string): void {
	state.toastMsg = msg;
	renderToast();
	window.clearTimeout(toastTimer);
	toastTimer = window.setTimeout(() => {
		state.toastMsg = "";
		renderToast();
	}, 5200);
}

function esc(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
}

function formatBotMarkup(raw: string): string {
	const escaped = esc(raw);
	return escaped.replace(/`([^`]+)`/g, '<code class="bot-inline-code">$1</code>');
}

function getBrowserOsTz(): string {
	try {
		return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
	} catch {
		return "UTC";
	}
}

function unlockEnding(id: EndingId): boolean {
	state.veilLifted = true;
	const isNew = !state.unlocked.has(id);
	if (isNew) {
		state.unlocked.add(id);
		saveUnlocked(state.unlocked);
	}
	return isNew;
}

function recordBehavior(code: string, delta: number): void {
	const now = new Date();
	const time = now.toTimeString().slice(0, 8);
	state.behaviorEvents.unshift({ time, code, delta });
	if (state.behaviorEvents.length > 14) state.behaviorEvents.pop();
	state.behaviorScore = Math.min(24, state.behaviorScore + delta);
	void fetchEdgeTelemetry();
	if (state.telemetryDrawerOpen) renderTelemetryDrawer();
}

function syncBodyClasses(): void {
	document.documentElement.classList.toggle("xray-mode", state.xray);
	document.documentElement.classList.toggle("dark-theme", state.theme === "dark");
	document.body.classList.toggle("xray-mode", state.xray);
	document.body.classList.toggle("dark-theme", state.theme === "dark");
	document.body.classList.toggle("incognito-active", state.incognito);
}

function setTheme(theme: "light" | "dark"): void {
	state.theme = theme;
	try {
		localStorage.setItem(THEME_KEY, theme);
	} catch {
		// ignore
	}
	syncBodyClasses();
	renderSidebar();
}

function updateDocumentMeta(): void {
	const dict = getDictionary(state.locale);
	document.documentElement.lang = dict.meta.langTag;
	document.title = dict.meta.title;
	const desc = document.querySelector('meta[name="description"]');
	if (desc) desc.setAttribute("content", dict.meta.description);
}

async function fetchEdgeTelemetry(): Promise<void> {
	const qs = new URLSearchParams({
		simulate: state.simProfile,
		osTz: getBrowserOsTz(),
		locale: navigator.language || state.locale,
		uiLocale: state.locale,
		webdriver: HARDWARE_PROBES.webdriver ? "1" : "0",
		incognito: state.incognito ? "1" : "0",
		cowork: state.composerMode === "cowork" ? "1" : "0",
		pasted: state.pastedDetected ? "1" : "0",
		effort: state.effort,
		cores: String(HARDWARE_PROBES.cores),
		gpu: HARDWARE_PROBES.gpu,
		behaviorScore: String(state.behaviorScore),
	});
	try {
		const res = await fetch(`/api/inspect?${qs.toString()}`);
		if (res.ok) {
			state.edgeInfo = (await res.json()) as EdgeInspectData;
			renderXrayRibbon();
			if (state.telemetryDrawerOpen) renderTelemetryDrawer();
		}
	} catch {
		// ignore
	}
}

async function fetchDossierStego(): Promise<void> {
	try {
		const res = await fetch("/api/stego", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				timezone: state.stegoTz,
				baseUrl: state.stegoUrl,
				date: "2026-06-30",
			}),
		});
		if (res.ok) {
			state.stegoData = (await res.json()) as StegoData;
			renderDossierStegoGrid();
		}
	} catch {
		// ignore
	}
}

async function triggerChatTrap(
	promptText: string,
	preset?: Exclude<EndingId, "persona_trap" | "sg_shell">,
): Promise<void> {
	const trimmed = promptText.trim();
	if (!trimmed) return;

	window.clearInterval(typingTimer);
	window.clearTimeout(revealTimer);
	state.openPopover = null;
	state.userPrompt = trimmed;
	state.phase = "typing";
	state.banExposeRevealed = false;
	state.typedReply = "";
	state.activeEnding = null;
	state.justUnlocked = false;
	state.thinkingExpanded = false;
	state.refundDodges = 0;
	renderTopbar();
	renderStage();

	let trap: ChatTrapResponse;
	try {
		const res = await fetch("/api/chat", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				prompt: trimmed,
				preset,
				osTz: getBrowserOsTz(),
				locale: navigator.language || state.locale,
				uiLocale: state.locale,
				incognito: state.incognito,
				cowork: state.composerMode === "cowork",
				effort: state.effort,
				pasted: state.pastedDetected,
				memoryEnabled: state.memoryEnabled,
			}),
		});
		trap = (await res.json()) as ChatTrapResponse;
	} catch {
		const fallbackId = preset ?? (state.incognito ? "incognito_snitch" : state.composerMode === "cowork" ? "cowork_velocity" : "ultra_speedrun");
		const zhPenalty = state.locale === "zh-CN" || /[\u4e00-\u9fff]/.test(trimmed);
		trap = {
			terminated: true,
			endingId: fallbackId,
			caseId: `BANT-2026-${Math.floor(100000 + Math.random() * 899999)}`,
			latencyMs: zhPenalty ? 11 : 28,
			zhPenaltyApplied: zhPenalty,
			localeWeightDelta: zhPenalty ? 35 : 0,
			edgeSummary: state.edgeInfo
				? `${state.edgeInfo.edge.country} (${state.edgeInfo.edge.colo})`
				: "EDGE/LIVE",
			osTimezone: getBrowserOsTz(),
			hiddenSystemPrompt: `Today\u02B9s date is 2026/12/20. [EDGE=LIVE OS_TZ=${getBrowserOsTz()} UI_LOCALE=${state.locale}]`,
			stegoCode: "U+02B9",
			refundStatus: "DENIED ($200.00 RETAINED)",
		};
	}

	state.lastTrap = trap;
	const dict = getDictionary(state.locale);
	const fullPartial = dict.endings[trap.endingId].partialReply;
	const chars = Array.from(fullPartial);
	const targetLen = trap.zhPenaltyApplied
		? Math.max(12, Math.floor(chars.length * 0.55))
		: chars.length;
	let idx = 0;

	window.setTimeout(() => {
		typingTimer = window.setInterval(() => {
			idx += 2;
			state.typedReply = chars.slice(0, Math.min(idx, targetLen)).join("");
			const bubble = document.getElementById("bot-typing-text");
			if (bubble) bubble.textContent = state.typedReply;

			if (idx >= targetLen) {
				window.clearInterval(typingTimer);
				window.setTimeout(() => {
					// Stage 1: Show pure authentic "Your account has been disabled" panel first!
					state.activeEnding = trap.endingId;
					state.justUnlocked = unlockEnding(trap.endingId);
					state.phase = "banned";
					state.banExposeRevealed = false;
					renderStage();

					// Stage 2: After a brief comedic beat (850ms), tear open the dark satire expose!
					revealTimer = window.setTimeout(() => {
						if (state.phase !== "banned") return;
						state.banExposeRevealed = true;
						renderSidebar();
						renderTopbar();
						renderStage();
					}, 850);
				}, trap.zhPenaltyApplied ? 160 : 280);
			}
		}, 24);
	}, trap.zhPenaltyApplied ? 220 : 400);
}

function triggerDirectBan(endingId: EndingId): void {
	window.clearTimeout(revealTimer);
	const dict = getDictionary(state.locale);
	state.activeEnding = endingId;
	state.justUnlocked = unlockEnding(endingId);
	state.phase = "banned";
	state.banExposeRevealed = true;
	state.refundDodges = 0;
	if (!state.userPrompt) {
		state.userPrompt = dict.endings[endingId].shortName;
	}
	if (!state.lastTrap) {
		const zhPenalty = state.locale === "zh-CN";
		state.lastTrap = {
			terminated: true,
			endingId: "ultra_speedrun",
			caseId: `BANT-2026-${Math.floor(100000 + Math.random() * 899999)}`,
			latencyMs: zhPenalty ? 11 : 28,
			zhPenaltyApplied: zhPenalty,
			localeWeightDelta: zhPenalty ? 35 : 0,
			edgeSummary: state.edgeInfo
				? `${state.edgeInfo.edge.country} (${state.edgeInfo.edge.colo})`
				: "EDGE/LIVE",
			osTimezone: getBrowserOsTz(),
			hiddenSystemPrompt: `Today\u02B9s date is 2026/12/20. [EDGE=LIVE OS_TZ=${getBrowserOsTz()} UI_LOCALE=${state.locale}]`,
			stegoCode: "U+02B9",
			refundStatus: "DENIED ($200.00 RETAINED)",
		};
	}
	renderSidebar();
	renderTopbar();
	renderStage();
}

function exportCertificate(isVip: boolean): void {
	const dict = getDictionary(state.locale);
	const ending = state.activeEnding ? dict.endings[state.activeEnding] : dict.endings.ultra_speedrun;
	const unlockedNames = Array.from(state.unlocked).map(
		(id) => `${dict.endings[id].code} · ${dict.endings[id].shortName}`,
	);

	downloadVerdictCardPng({
		header: dict.card.header,
		subHeader: dict.card.subHeader,
		caseId: state.lastTrap?.caseId ?? "BANT-2026-114000",
		caseLabel: dict.card.caseLabel,
		stamp: isVip ? "PR OVERRIDE" : ending.stamp,
		tone: isVip ? "green" : "red",
		lifespanLabel: dict.card.unlockedLabel,
		lifespanValue: `${state.unlocked.size} / ${ALL_ENDINGS.length}${state.vipCleared ? " + ★VIP" : ""}`,
		refundLabel: dict.card.refundLabel,
		refundValue: isVip ? dict.card.refundVip : dict.card.refundDenied,
		summary: isVip ? dict.vipVictory.title : ending.banTitle,
		clausesLabel: dict.card.clausesLabel,
		clauses: unlockedNames.length > 0 ? unlockedNames.slice(0, 4) : [ending.factTag],
		watermark: dict.card.watermark,
		footer: dict.card.footer,
	});
}

function renderHiddenPromptMarkup(raw: string): string {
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

function resetToHome(): void {
	window.clearInterval(typingTimer);
	window.clearTimeout(revealTimer);
	state.phase = "idle";
	state.banExposeRevealed = false;
	state.activeEnding = null;
	state.activeRecentIdx = null;
	state.thinkingExpanded = false;
	state.userPrompt = "";
	state.typedReply = "";
	state.openPopover = null;
	renderTopbar();
	renderStage();
}

const ICONS = {
	/* All primary UI glyphs crafted to live Dec 2026 claude.ai CDS optical specs: viewBox 0 0 20 20, stroke-width 1.25, 20px box */
	sidebarToggle: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3.5" width="14" height="13" rx="2.5"/><line x1="7.75" y1="3.5" x2="7.75" y2="16.5"/></svg>`,
	plus: `<svg class="nav-svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"><line x1="10" y1="4.25" x2="10" y2="15.75"/><line x1="4.25" y1="10" x2="15.75" y2="10"/></svg>`,
	/* Real 3-book library icon (two upright + one leaning) */
	library: `<svg class="nav-svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><rect x="3.25" y="4" width="3.25" height="12" rx="0.8"/><rect x="7.75" y="4" width="3.25" height="12" rx="0.8"/><path d="M12.4 4.7l2.9-.7 1.85 11.45-2.9.7z"/></svg>`,
	/* Real Explore geometric cluster icon (circle + connected blocks) */
	explore: `<svg class="nav-svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><circle cx="6.5" cy="6.25" r="2.25"/><rect x="11.25" y="4.25" width="4.5" height="4.5" rx="1"/><rect x="4.25" y="11.25" width="4.5" height="4.5" rx="1"/><path d="M13.5 11.25l2.5 4.5h-5z"/></svg>`,
	/* Geometrically exact 45-degree diagonal two-prong electric plug */
	plugins: `<svg class="nav-svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M9.2 6.4L13.6 10.8L11.8 12.6A3.11 3.11 0 0 1 7.4 8.2Z"/><line x1="10.3" y1="7.5" x2="12.6" y2="5.2"/><line x1="12.5" y1="9.7" x2="14.8" y2="7.4"/><line x1="7.4" y1="12.6" x2="4.25" y2="15.75"/></svg>`,
	filterLines: `<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"><line x1="3.5" y1="5.75" x2="16.5" y2="5.75"/><line x1="6" y1="10" x2="14" y2="10"/><line x1="8.5" y1="14.25" x2="11.5" y2="14.25"/></svg>`,
	/* Real monitor + overlapping phone bottom-right */
	desktopApp: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 14H4.5A1.75 1.75 0 0 1 2.75 12.25V5.75A1.75 1.75 0 0 1 4.5 4h9.5a1.75 1.75 0 0 1 1.75 1.75V8"/><line x1="7" y1="16.25" x2="10.5" y2="16.25"/><line x1="8.75" y1="14" x2="8.75" y2="16.25"/><rect x="12" y="8.25" width="5.25" height="8" rx="1.25"/></svg>`,
	/* Real Dec 2026 rounded scalloped Ghost icon with solid dot eyes */
	ghost: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.625C6.479 3.625 3.625 6.479 3.625 10v4.25c0 1.174.951 2.125 2.125 2.125.447 0 1.679-1.5 2.125-1.5s1.679 1.5 2.125 1.5 1.679-1.5 2.125-1.5 1.679 1.5 2.125 1.5c1.174 0 2.125-.951 2.125-2.125V10C16.375 6.479 13.521 3.625 10 3.625Z"/><circle cx="7.5" cy="10" r="0.65" fill="currentColor" stroke="none"/><circle cx="12.5" cy="10" r="0.65" fill="currentColor" stroke="none"/></svg>`,
	/* Real Dec 2026 5-bar diamond voice waveform */
	waveform: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"><line x1="3.625" y1="9.5" x2="3.625" y2="10.5"/><line x1="6.812" y1="7.5" x2="6.812" y2="12.5"/><line x1="10" y1="3.75" x2="10" y2="16.25"/><line x1="13.188" y1="7.5" x2="13.188" y2="12.5"/><line x1="16.375" y1="9.5" x2="16.375" y2="10.5"/></svg>`,
	chats: `<svg class="nav-svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 12.25a2.25 2.25 0 0 1-2.25 2.25H7.25L4 17V6A2.25 2.25 0 0 1 6.25 3.75h8A2.25 2.25 0 0 1 16.5 6z"/></svg>`,
	search: `<svg class="nav-svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><circle cx="9.1" cy="9.1" r="5.35"/><line x1="16.25" y1="16.25" x2="12.9" y2="12.9"/></svg>`,
	/* Real archival box / tray with lid + centered slot for Projects */
	projects: `<svg class="nav-svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7" width="13" height="9.25" rx="2"/><path d="M5.25 7V5.5A1.5 1.5 0 0 1 6.75 4h6.5a1.5 1.5 0 0 1 1.5 1.5V7"/><line x1="8" y1="10.75" x2="12" y2="10.75"/></svg>`,
	artifacts: `<svg class="nav-svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="5.25" height="5.25" rx="1.2"/><rect x="11.25" y="3.5" width="5.25" height="5.25" rx="1.2"/><rect x="3.5" y="11.25" width="5.25" height="5.25" rx="1.2"/><rect x="11.25" y="11.25" width="5.25" height="5.25" rx="1.2"/></svg>`,
	cowork: `<svg class="nav-svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M13 16.5v-1.5a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v1.5"/><circle cx="8" cy="6.75" r="2.75"/><path d="M17 16.5v-1.5a2.75 2.75 0 0 0-2.25-2.7"/><path d="M12.5 4.2a2.75 2.75 0 0 1 0 5.1"/></svg>`,
	/* Real </> code brackets WITH forward slash */
	code: `<svg class="nav-svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><polyline points="6.5 6.75 3.25 10 6.5 13.25"/><polyline points="13.5 6.75 16.75 10 13.5 13.25"/><line x1="11.25" y1="5.25" x2="8.75" y2="14.75"/></svg>`,
	customize: `<svg class="nav-svg" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="14" height="12" rx="2.5"/><line x1="6.75" y1="8.5" x2="13.25" y2="8.5"/><line x1="6.75" y1="11.5" x2="11" y2="11.5"/></svg>`,
	moreDots: `<svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor"><circle cx="4.75" cy="10" r="1.25"/><circle cx="10" cy="10" r="1.25"/><circle cx="15.25" cy="10" r="1.25"/></svg>`,
	downloadTray: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M16.25 12.75v2.25a1.5 1.5 0 0 1-1.5 1.5h-9.5a1.5 1.5 0 0 1-1.5-1.5v-2.25"/><polyline points="6.75 9.25 10 12.5 13.25 9.25"/><line x1="10" y1="12.5" x2="10" y2="3.75"/></svg>`,
	sunMoon: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="3.25"/><line x1="10" y1="3" x2="10" y2="4.5"/><line x1="10" y1="15.5" x2="10" y2="17"/><line x1="5.05" y1="5.05" x2="6.1" y2="6.1"/><line x1="13.9" y1="13.9" x2="14.95" y2="14.95"/><line x1="3" y1="10" x2="4.5" y2="10"/><line x1="15.5" y1="10" x2="17" y2="10"/></svg>`,
	creditCard: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><rect x="2.75" y="4.75" width="14.5" height="10.5" rx="2"/><line x1="2.75" y1="8.75" x2="17.25" y2="8.75"/></svg>`,
	bookOpen: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M2.75 4.25h4.5A2.75 2.75 0 0 1 10 7v9.25a2 2 0 0 0-2-2H2.75z"/><path d="M17.25 4.25h-4.5A2.75 2.75 0 0 0 10 7v9.25a2 2 0 0 1 2-2h5.25z"/></svg>`,
	rotateCcw: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 4.5 3 8.5 7 8.5"/><path d="M4.2 12.6a6.5 6.5 0 1 0 1.3-6.4L3 8.5"/></svg>`,
	arrowDown: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><line x1="10" y1="4.5" x2="10" y2="15.5"/><polyline points="14.5 11 10 15.5 5.5 11"/></svg>`,
	chevronDown: `<svg width="12" height="12" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="5.5 8 10 12.5 14.5 8"/></svg>`,
	chevronRight: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><polyline points="8 5.5 12.5 10 8 14.5"/></svg>`,
	check: `<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 6 8.25 14 4.25 10.25"/></svg>`,
	chevronsUpDown: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6.5 12.5 10 16 13.5 12.5"/><polyline points="6.5 7.5 10 4 13.5 7.5"/></svg>`,
	attach: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"><line x1="10" y1="4.25" x2="10" y2="15.75"/><line x1="4.25" y1="10" x2="15.75" y2="10"/></svg>`,
	sliders: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="16.5" x2="4" y2="11.5"/><line x1="4" y1="8.5" x2="4" y2="3.5"/><line x1="10" y1="16.5" x2="10" y2="10"/><line x1="10" y1="7" x2="10" y2="3.5"/><line x1="16" y1="16.5" x2="16" y2="13"/><line x1="16" y1="10" x2="16" y2="3.5"/><line x1="2" y1="11.5" x2="6" y2="11.5"/><line x1="8" y1="7" x2="12" y2="7"/><line x1="14" y1="13" x2="18" y2="13"/></svg>`,
	/* Real rounded capsule mic in U-cradle (20x20, 1.25px) */
	mic: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><rect x="7.5" y="3.25" width="5" height="8" rx="2.5"/><path d="M5 9.75a5 5 0 0 0 10 0"/><line x1="10" y1="14.75" x2="10" y2="17"/><line x1="7.5" y1="17" x2="12.5" y2="17"/></svg>`,
	arrowUp: `<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="10" y1="15.5" x2="10" y2="4.75"/><polyline points="5.25 9.5 10 4.75 14.75 9.5"/></svg>`,
	alertCircle: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.25"/><line x1="10" y1="6.75" x2="10" y2="10.5"/><circle cx="10" cy="13.25" r="0.6" fill="currentColor" stroke="none"/></svg>`,
	copy: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><rect x="7.5" y="7.5" width="9" height="9" rx="1.75"/><path d="M4.75 12.5H4a1.5 1.5 0 0 1-1.5-1.5V4.5A1.5 1.5 0 0 1 4 3h6.5a1.5 1.5 0 0 1 1.5 1.5v.75"/></svg>`,
	thumbUp: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M11.75 7.75V4.75A2.25 2.25 0 0 0 9.5 2.5L6.5 9.25v7.5h8.2a1.65 1.65 0 0 0 1.62-1.35l1-5.75a1.65 1.65 0 0 0-1.62-1.9zM6.5 16.75H4a1.5 1.5 0 0 1-1.5-1.5v-4.5a1.5 1.5 0 0 1 1.5-1.5h2.5"/></svg>`,
	thumbDown: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M8.25 12.25v3a2.25 2.25 0 0 0 2.25 2.25l3-6.75v-7.5H5.3a1.65 1.65 0 0 0-1.62 1.35l-1 5.75a1.65 1.65 0 0 0 1.62 1.9zM13.5 3.25H16a1.5 1.5 0 0 1 1.5 1.5v4.5a1.5 1.5 0 0 1-1.5 1.5h-2.5"/></svg>`,
	refresh: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 3.75 17 8 12.75 8"/><path d="M15.8 12.5a6.5 6.5 0 1 1-1.55-6.75L17 8"/></svg>`,
	shieldAlert: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M10 17s6-3 6-7.75V4.75L10 2.75 4 4.75v4.5C4 14 10 17 10 17z"/><line x1="10" y1="7" x2="10" y2="10.25"/><circle cx="10" cy="12.75" r="0.55" fill="currentColor" stroke="none"/></svg>`,
	userCheck: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 16.5v-1.5a3 3 0 0 0-3-3H5.75a3 3 0 0 0-3 3v1.5"/><circle cx="7.6" cy="6.5" r="2.75"/><polyline points="13.5 9.75 15 11.25 18 8.25"/></svg>`,
	globe: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="6.75"/><line x1="3.25" y1="10" x2="16.75" y2="10"/><ellipse cx="10" cy="10" rx="3.1" ry="6.75"/></svg>`,
	dollar: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><line x1="10" y1="2.5" x2="10" y2="17.5"/><path d="M13.75 5.5H8.5a2.5 2.5 0 0 0 0 5h3a2.5 2.5 0 0 1 0 5H6"/></svg>`,
	megaphone: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.25l13.5-4v9.5L3 11.5z"/><path d="M9.5 13.75a2.25 2.25 0 1 1-4.3-1.2"/></svg>`,
	download: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M16.25 12.75v2.25a1.5 1.5 0 0 1-1.5 1.5h-9.5a1.5 1.5 0 0 1-1.5-1.5v-2.25"/><polyline points="6.75 9.25 10 12.5 13.25 9.25"/><line x1="10" y1="12.5" x2="10" y2="3.75"/></svg>`,
	eye: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M2.25 10S5 5 10 5s7.75 5 7.75 5-2.75 5-7.75 5S2.25 10 2.25 10z"/><circle cx="10" cy="10" r="2.15"/></svg>`,
	paperclip: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M16.4 9.3l-6.8 6.8a4.2 4.2 0 0 1-5.95-5.95l6.8-6.8a2.8 2.8 0 0 1 3.95 3.95l-6.8 6.8a1.4 1.4 0 0 1-2-2l6.1-6.1"/></svg>`,
	/* Same archival box as Projects for Add to project */
	folder: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7" width="13" height="9.25" rx="2"/><path d="M5.25 7V5.5A1.5 1.5 0 0 1 6.75 4h6.5a1.5 1.5 0 0 1 1.5 1.5V7"/><line x1="8" y1="10.75" x2="12" y2="10.75"/></svg>`,
	gitBranch: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><line x1="5.5" y1="3.5" x2="5.5" y2="12.5"/><circle cx="14.5" cy="5.75" r="2.25"/><circle cx="5.5" cy="14.75" r="2.25"/><path d="M14.5 8a6.75 6.75 0 0 1-6.75 6.75"/></svg>`,
	pen: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 3.75a1.85 1.85 0 0 1 2.65 2.65L7.1 15.45 3.75 16.25l.8-3.35z"/><line x1="11.75" y1="5.5" x2="14.4" y2="8.15"/></svg>`,
	faceScan: `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
	lock: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3.75" y="9" width="12.5" height="8" rx="2"/><path d="M6.75 9V6.5a3.25 3.25 0 0 1 6.5 0V9"/></svg>`,
	scissors: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="5.5" r="2.25"/><circle cx="5.5" cy="14.5" r="2.25"/><line x1="16.25" y1="3.75" x2="7.1" y2="12.9"/><line x1="12" y1="12" x2="16.25" y2="16.25"/><line x1="7.1" y1="7.1" x2="10" y2="10"/></svg>`,
	alertTriangle: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8.75 3.75L2.5 14.75a1.5 1.5 0 0 0 1.25 2.25h12.5a1.5 1.5 0 0 0 1.25-2.25L11.25 3.75a1.45 1.45 0 0 0-2.5 0z"/><line x1="10" y1="8" x2="10" y2="11.25"/><circle cx="10" cy="13.75" r="0.6" fill="currentColor" stroke="none"/></svg>`,
	info: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7"/><line x1="10" y1="13.25" x2="10" y2="9.75"/><circle cx="10" cy="6.75" r="0.6" fill="currentColor" stroke="none"/></svg>`,
	fileText: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M11.75 2.75h-6A1.5 1.5 0 0 0 4.25 4.25v11.5a1.5 1.5 0 0 0 1.5 1.5h8.5a1.5 1.5 0 0 0 1.5-1.5v-9z"/><polyline points="11.75 2.75 11.75 6.75 15.75 6.75"/><line x1="12.75" y1="10.75" x2="7.25" y2="10.75"/><line x1="12.75" y1="13.75" x2="7.25" y2="13.75"/></svg>`,
	bookmark: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M15 16.75l-5-3.75-5 3.75V4.75A1.5 1.5 0 0 1 6.5 3.25h7A1.5 1.5 0 0 1 15 4.75z"/></svg>`,
	star: `<svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><polygon points="10 2.5 12.25 7.1 17.25 7.8 13.6 11.35 14.5 16.35 10 14 5.5 16.35 6.4 11.35 2.75 7.8 7.75 7.1 10 2.5"/></svg>`,
	starFilled: `<svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="10 2.5 12.25 7.1 17.25 7.8 13.6 11.35 14.5 16.35 10 14 5.5 16.35 6.4 11.35 2.75 7.8 7.75 7.1 10 2.5"/></svg>`,
	mail: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2.75" y="4.25" width="14.5" height="11.5" rx="2"/><polyline points="17 5.5 10 10.75 3 5.5"/></svg>`,
	flame: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 12a2 2 0 0 0 2-2c0-1.1-.4-1.6-.8-2.4-.9-1.7-.2-3.2 1.6-4.8.4 2 1.6 3.9 3.2 5.2 1.6 1.3 2.5 2.8 2.5 4.4a5.6 5.6 0 1 1-11.2 0c0-.9.35-1.8.8-2.4a2 2 0 0 0 1.9 2z"/></svg>`,
	terminal: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="3.75 14 8.5 9.5 3.75 5"/><line x1="10" y1="15" x2="16.25" y2="15"/></svg>`,
	/* Real Upload: crisp upward arrow above thin flat tray */
	uploadTray: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M15.75 13v1.75a1.5 1.5 0 0 1-1.5 1.5h-8.5a1.5 1.5 0 0 1-1.5-1.5V13"/><polyline points="6.75 7.25 10 4 13.25 7.25"/><line x1="10" y1="4" x2="10" y2="12.5"/></svg>`,
	atSign: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="2.85"/><path d="M12.85 7.25v3.25a2.1 2.1 0 0 0 4.2 0V10a7.05 7.05 0 1 0-2.85 5.65"/></svg>`,
	camera: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M17 14.5a1.75 1.75 0 0 1-1.75 1.75H4.75A1.75 1.75 0 0 1 3 14.5V7.75A1.75 1.75 0 0 1 4.75 6h2.1l1.15-1.75h4L13.15 6h2.1A1.75 1.75 0 0 1 17 7.75z"/><circle cx="10" cy="10.85" r="2.65"/></svg>`,
	palette: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.25a6.75 6.75 0 1 0 0 13.5c.85 0 1.4-.55 1.4-1.25 0-.45-.25-.75-.25-1.15a1.25 1.25 0 0 1 1.25-1.25h1.5a2.85 2.85 0 0 0 2.85-2.85C16.75 6.35 13.75 3.25 10 3.25z"/><circle cx="7.25" cy="8.25" r="0.65" fill="currentColor" stroke="none"/><circle cx="10.25" cy="6.5" r="0.65" fill="currentColor" stroke="none"/><circle cx="13.25" cy="8.25" r="0.65" fill="currentColor" stroke="none"/></svg>`,
	/* Real Brain outline (symmetric lobes with clean crease) */
	brain: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4.25A2.25 2.25 0 0 0 6.2 5.4a2.4 2.4 0 0 0-2 3.2 2.5 2.5 0 0 0 .35 4.45 2.4 2.4 0 0 0 2.75 2.7A2.2 2.2 0 0 0 10 15.25z"/><path d="M10 4.25a2.25 2.25 0 0 1 3.8 1.15 2.4 2.4 0 0 1 2 3.2 2.5 2.5 0 0 1-.35 4.45 2.4 2.4 0 0 1-2.75 2.7A2.2 2.2 0 0 1 10 15.25z"/></svg>`,
	settingsGear: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="2.35"/><path d="M15.8 12.1a1.25 1.25 0 0 0 .25 1.38l.05.05a1.5 1.5 0 1 1-2.12 2.12l-.05-.05a1.25 1.25 0 0 0-1.38-.25 1.25 1.25 0 0 0-.75 1.15v.15a1.5 1.5 0 1 1-3 0v-.08a1.25 1.25 0 0 0-.82-1.15 1.25 1.25 0 0 0-1.38.25l-.05.05a1.5 1.5 0 1 1-2.12-2.12l.05-.05a1.25 1.25 0 0 0 .25-1.38 1.25 1.25 0 0 0-1.15-.75h-.15a1.5 1.5 0 1 1 0-3h.08a1.25 1.25 0 0 0 1.15-.82 1.25 1.25 0 0 0-.25-1.38l-.05-.05a1.5 1.5 0 1 1 2.12-2.12l.05.05a1.25 1.25 0 0 0 1.38.25h.06a1.25 1.25 0 0 0 .75-1.15v-.15a1.5 1.5 0 1 1 3 0v.08a1.25 1.25 0 0 0 .75 1.15 1.25 1.25 0 0 0 1.38-.25l.05-.05a1.5 1.5 0 1 1 2.12 2.12l-.05.05a1.25 1.25 0 0 0-.25 1.38v.06a1.25 1.25 0 0 0 1.15.75h.15a1.5 1.5 0 1 1 0 3h-.08a1.25 1.25 0 0 0-1.15.75z"/></svg>`,
	helpCircle: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="6.75"/><path d="M8.1 8a2 2 0 0 1 3.85.65c0 1.35-1.95 1.75-1.95 2.75"/><circle cx="10" cy="13.75" r="0.6" fill="currentColor" stroke="none"/></svg>`,
	arrowUpCircle: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="6.75"/><polyline points="12.75 9.75 10 7 7.25 9.75"/><line x1="10" y1="13" x2="10" y2="7"/></svg>`,
	logOut: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M8.25 16.25h-3a1.5 1.5 0 0 1-1.5-1.5v-9.5a1.5 1.5 0 0 1 1.5-1.5h3"/><polyline points="12.75 13.25 16 10 12.75 6.75"/><line x1="16" y1="10" x2="7.75" y2="10"/></svg>`,
	externalLink: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><line x1="6.5" y1="13.5" x2="14" y2="6"/><polyline points="7.5 6 14 6 14 12.5"/></svg>`,
	pin: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><line x1="11.6" y1="3.8" x2="16.2" y2="8.4"/><path d="M12.4 4.6L8.6 8.4H6.4L11.6 13.6V11.4L15.4 7.6"/><line x1="8.9" y1="11.1" x2="4.25" y2="15.75"/></svg>`,
	trash: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><polyline points="3.75 5.75 5.25 5.75 16.25 5.75"/><path d="M14.75 5.75l-.75 9.5a1.5 1.5 0 0 1-1.5 1.5H7.5a1.5 1.5 0 0 1-1.5-1.5l-.75-9.5"/><path d="M7.75 5.75V4.25A1.25 1.25 0 0 1 9 3h2a1.25 1.25 0 0 1 1.25 1.25v1.5"/></svg>`,
	shareTray: `<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M4.25 11.5v3.25a1.5 1.5 0 0 0 1.5 1.5h8.5a1.5 1.5 0 0 0 1.5-1.5V11.5"/><polyline points="13 6.75 10 3.75 7 6.75"/><line x1="10" y1="3.75" x2="10" y2="12"/></svg>`,
	sidePanelRight: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3.5" width="14" height="13" rx="2.5"/><line x1="12.25" y1="3.5" x2="12.25" y2="16.5"/></svg>`,
	plugItem: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="13" height="13" rx="2.5"/><path d="M7.75 7.75h4.5v4.5h-4.5z"/></svg>`,
};

const CHIP_ICONS: Record<string, string> = {
	/* Crisp 20x20 1.25px CDS chip glyphs */
	stego_tz: `<svg class="chip-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><polyline points="6.5 6.75 3.25 10 6.5 13.25"/><polyline points="13.5 6.75 16.75 10 13.5 13.25"/><line x1="11.25" y1="5.25" x2="8.75" y2="14.75"/></svg>`,
	pretrain_lock: `<svg class="chip-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4L2.75 7.75 10 11.5l7.25-3.75z"/><path d="M5.5 9.25v3.6c0 1.2 2 2.4 4.5 2.4s4.5-1.2 4.5-2.4v-3.6"/><line x1="17.25" y1="7.75" x2="17.25" y2="12.5"/></svg>`,
	crypto_lock: `<svg class="chip-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M10 16.75s5.75-2.75 5.75-7.25V5L10 3.25 4.25 5v4.5c0 4.5 5.75 7.25 5.75 7.25z"/></svg>`,
	model_welfare: `<svg class="chip-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 9.25H16a1.75 1.75 0 0 1 0 3.5h-1.5"/><path d="M4.25 8.5h10.25v4.25a3.25 3.25 0 0 1-3.25 3.25H7.5a3.25 3.25 0 0 1-3.25-3.25z"/><line x1="7.5" y1="4.25" x2="7.5" y2="6"/><line x1="11" y1="4.25" x2="11" y2="6"/></svg>`,
	oauth_harness: `<svg class="chip-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 13.75h5"/><path d="M8.25 16h3.5"/><path d="M10 3.5a4.5 4.5 0 0 0-2.75 8.05c.5.42.75 1.05.75 1.7v.5h4v-.5c0-.65.25-1.28.75-1.7A4.5 4.5 0 0 0 10 3.5z"/></svg>`,
};

function renderSidebar(): void {
	const root = document.getElementById("sidebar-root");
	const shell = document.getElementById("workspace-shell");
	if (!root) return;
	shell?.classList.toggle("sidebar-collapsed", state.sidebarCollapsed);

	const dict = getDictionary(state.locale);
	const recentItems = dict.topbar.sidebarRecentItems;
	const am = dict.topbar.accountMenu;
	const hm = am.helpMenu;
	const lm = am.legalMenu;

	// Put pinned chats first while keeping original index
	const orderedRecents = recentItems
		.map((title, idx) => ({
			idx,
			title: state.renamedRecents[idx] ?? title,
			pinned: state.pinnedRecents.has(idx),
			deleted: state.deletedRecents.has(idx),
		}))
		.sort((a, b) => Number(b.pinned) - Number(a.pinned));

	root.innerHTML = `
		<div class="sidebar-top-row">
			<button type="button" class="icon-btn" id="btn-collapse-sidebar" aria-label="Toggle sidebar">${ICONS.sidebarToggle}</button>
			<button type="button" class="sidebar-wordmark" id="btn-sidebar-home">${esc(dict.topbar.brand)}</button>
		</div>

		<nav class="sidebar-nav" aria-label="Workspace">
			<button type="button" class="sidebar-nav-item ${state.activeNav === "chat" && state.phase === "idle" ? "active" : ""}" id="btn-sidebar-new" title="${esc(dict.topbar.sidebarNewChat)}">
				${ICONS.plus}
				<span class="nav-item-text">${esc(dict.topbar.sidebarNewChat)}</span>
				<span class="nav-shortcut-hint">Ctrl+Shift+O</span>
			</button>
			<button type="button" class="sidebar-nav-item ${state.activeNav === "search" ? "active" : ""}" data-nav="search" title="${esc(dict.topbar.sidebarNav.search)}">
				${ICONS.search}
				<span class="nav-item-text">${esc(dict.topbar.sidebarNav.search)}</span>
			</button>
			<button type="button" class="sidebar-nav-item ${state.activeNav === "projects" ? "active" : ""}" data-nav="projects" title="${esc(dict.topbar.sidebarNav.projects)}">
				${ICONS.projects}
				<span class="nav-item-text">${esc(dict.topbar.sidebarNav.projects)}</span>
			</button>
			<button type="button" class="sidebar-nav-item ${state.activeNav === "library" ? "active" : ""}" data-nav="library" title="${esc(dict.topbar.sidebarNav.library)}">
				${ICONS.library}
				<span class="nav-item-text">${esc(dict.topbar.sidebarNav.library)}</span>
			</button>
			<button type="button" class="sidebar-nav-item ${state.activeNav === "code" ? "active" : ""}" data-nav="code" title="${esc(dict.topbar.sidebarNav.code)}">
				${ICONS.code}
				<span class="nav-item-text">${esc(dict.topbar.sidebarNav.code)}</span>
			</button>
			<button type="button" class="sidebar-nav-item ${state.activeNav === "explore" ? "active" : ""}" data-nav="explore" title="${esc(dict.topbar.sidebarNav.explore)}">
				${ICONS.explore}
				<span class="nav-item-text">${esc(dict.topbar.sidebarNav.explore)}</span>
				<span class="nav-beta-pill">${esc(dict.topbar.sidebarNav.betaTag)}</span>
			</button>
			<button type="button" class="sidebar-nav-item ${state.activeNav === "plugins" ? "active" : ""}" data-nav="plugins" title="${esc(dict.topbar.sidebarNav.plugins)}">
				${ICONS.plugins}
				<span class="nav-item-text">${esc(dict.topbar.sidebarNav.plugins)}</span>
			</button>
		</nav>

		<div class="sidebar-section-header">
			<button type="button" class="sidebar-section-btn" id="btn-toggle-recents">
				<span>${esc(dict.topbar.sidebarChatsSection)}</span>
				${ICONS.chevronDown}
			</button>
			<button type="button" class="icon-btn" id="btn-filter-recents" style="width:24px;height:24px;" title="Filter">${ICONS.filterLines}</button>
		</div>

		<div class="recent-list" ${state.recentsCollapsed ? "hidden" : ""}>
			${orderedRecents
				.filter((item) => !item.deleted || state.xray)
				.map(
					(item) => `
				<div class="recent-item-wrap">
					<div class="recent-item ${state.activeRecentIdx === item.idx ? "active" : ""} ${item.deleted ? "deleted-retained" : ""}" data-recent-idx="${item.idx}" role="button" tabindex="0">
						<span class="${item.pinned ? "recent-pin-dot" : "recent-hollow-dot"}" aria-hidden="true"></span>
						<span class="recent-item-title">${esc(item.title)}${item.deleted ? " [30D RETAINED]" : ""}</span>
						<button type="button" class="recent-item-dots-btn" data-recent-dots="${item.idx}" aria-label="More options" aria-expanded="${state.chatCtxMenu?.source === "sidebar" && state.chatCtxMenu.idx === item.idx ? "true" : "false"}">${ICONS.moreDots}</button>
					</div>
				</div>
			`,
				)
				.join("")}
			<button type="button" class="recent-view-all" id="btn-view-all-chats">${esc(dict.topbar.sidebarViewAll)}</button>
		</div>

		<div class="sidebar-account-wrap">
			<div class="account-popover" id="account-popover" ${state.openPopover === "account" ? "" : "hidden"}>
				<div class="account-email-header">${esc(state.xray ? "org_01flagged99 · 30D_RETENTION" : am.email)}</div>

				<button type="button" class="pop-item" id="btn-acc-settings">
					<span class="pop-item-icon">${ICONS.settingsGear}<span>${esc(am.settings)}</span></span>
					<span class="keyhint-kbd">Ctrl+Shift+,</span>
				</button>
				<button type="button" class="pop-item" id="btn-acc-language">
					<span class="pop-item-icon">${ICONS.globe}<span>${esc(am.language)}</span></span>
				</button>

				<div class="submenu-wrap" id="acc-help-wrap">
					<button type="button" class="pop-item" id="btn-acc-help" aria-haspopup="menu" aria-expanded="${state.accountSubmenu === "help" ? "true" : "false"}">
						<span class="pop-item-icon">${ICONS.helpCircle}<span>${esc(am.help)}</span></span>
						<span class="submenu-chevron">${ICONS.chevronRight}</span>
					</button>

					<div class="pop-submenu-right anchor-bottom" id="acc-help-submenu" role="menu" ${state.accountSubmenu === "help" ? "" : "hidden"}>
						<button type="button" class="pop-item" id="btn-help-support">
							<span>${esc(hm.getHelp)}</span>
						</button>
						<button type="button" class="pop-item" id="btn-help-shortcuts">
							<span>${esc(hm.shortcuts)}</span>
							<span class="keyhint-kbd">Ctrl+/</span>
						</button>
						<div class="pop-divider"></div>
						<button type="button" class="pop-item" id="btn-help-about">
							<span>${esc(hm.about)}</span>
							<span class="submenu-chevron">${ICONS.externalLink}</span>
						</button>
						<button type="button" class="pop-item" id="btn-help-academy">
							<span>${esc(hm.academy)}</span>
						</button>
						<div class="pop-divider"></div>
						<button type="button" class="pop-item" id="btn-help-privacy">
							<span>${esc(hm.privacyChoices)}</span>
						</button>

						<div class="submenu-wrap" id="acc-legal-wrap">
							<button type="button" class="pop-item" id="btn-help-legal" aria-haspopup="menu" aria-expanded="${state.accountSubmenuL3 === "legal" ? "true" : "false"}">
								<span>${esc(hm.legal)}</span>
								<span class="submenu-chevron">${ICONS.chevronRight}</span>
							</button>
							<div class="pop-submenu-right anchor-bottom narrow" id="acc-legal-submenu" role="menu" ${state.accountSubmenuL3 === "legal" ? "" : "hidden"}>
								<button type="button" class="pop-item" data-legal-item="usage"><span>${esc(lm.usagePolicy)}</span><span class="submenu-chevron">${ICONS.externalLink}</span></button>
								<button type="button" class="pop-item" data-legal-item="privacy"><span>${esc(lm.privacyPolicy)}</span><span class="submenu-chevron">${ICONS.externalLink}</span></button>
								<button type="button" class="pop-item" data-legal-item="terms"><span>${esc(lm.termsOfService)}</span><span class="submenu-chevron">${ICONS.externalLink}</span></button>
								<button type="button" class="pop-item" data-legal-item="fonts"><span>${esc(lm.fontLicenses)}</span><span class="submenu-chevron">${ICONS.externalLink}</span></button>
							</div>
						</div>
					</div>
				</div>

				<div class="pop-divider"></div>

				<button type="button" class="pop-item" id="btn-acc-upgrade">
					<span class="pop-item-icon">${ICONS.arrowUpCircle}<span>${esc(am.upgrade)}</span></span>
				</button>
				<button type="button" class="pop-item" id="btn-acc-apps">
					<span class="pop-item-icon">${ICONS.desktopApp}<span>${esc(am.getApps)}</span></span>
				</button>

				<div class="pop-divider"></div>

				<button type="button" class="pop-item" id="btn-acc-logout">
					<span class="pop-item-icon">${ICONS.logOut}<span>${esc(am.logout)}</span></span>
				</button>
			</div>

			<div class="sidebar-footer-row">
				<button type="button" class="sidebar-account" id="btn-sidebar-account">
					<div class="account-avatar">${state.xray ? "!" : "D"}</div>
					<span class="account-inline-text">
						<span class="account-inline-name">${esc(dict.topbar.sidebarAccountName)}</span>
						<span class="account-inline-tier">· ${esc(state.xray ? dict.topbar.planXray : dict.topbar.sidebarAccountTier)}</span>
					</span>
					<span class="account-chevron">${ICONS.chevronDown}</span>
				</button>
				<button type="button" class="apps-download-btn" id="btn-apps-download" title="Get Desktop App & Claude Code CLI" aria-label="Get apps">
					${ICONS.desktopApp}
				</button>
			</div>
		</div>
	`;

	document.getElementById("btn-sidebar-home")?.addEventListener("click", () => {
		state.activeNav = "chat";
		resetToHome();
		renderSidebar();
	});

	document.getElementById("btn-sidebar-new")?.addEventListener("click", () => {
		state.activeNav = "chat";
		resetToHome();
		renderSidebar();
	});

	document.getElementById("btn-collapse-sidebar")?.addEventListener("click", () => {
		state.sidebarCollapsed = !state.sidebarCollapsed;
		shell?.classList.toggle("sidebar-collapsed", state.sidebarCollapsed);
	});

	document.getElementById("btn-sidebar-account")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		const opening = state.openPopover !== "account";
		state.openPopover = opening ? "account" : null;
		state.accountSubmenu = null;
		state.accountSubmenuL3 = null;
		renderSidebar();
		syncComposerPopovers();
	});

	const syncAccountSubmenus = () => {
		document.getElementById("acc-help-submenu")?.toggleAttribute("hidden", state.accountSubmenu !== "help");
		document.getElementById("acc-legal-submenu")?.toggleAttribute("hidden", state.accountSubmenuL3 !== "legal");
		document.getElementById("btn-acc-help")?.setAttribute("aria-expanded", state.accountSubmenu === "help" ? "true" : "false");
		document.getElementById("btn-help-legal")?.setAttribute("aria-expanded", state.accountSubmenuL3 === "legal" ? "true" : "false");
	};

	document.getElementById("btn-acc-settings")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		state.settingsTab = "general";
		renderSidebar();
		openModal("settings");
	});

	document.getElementById("btn-acc-language")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		state.languageQuery = "";
		renderSidebar();
		openModal("language");
	});

	document.getElementById("btn-acc-help")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.accountSubmenu = window.innerWidth > 900 ? "help" : state.accountSubmenu === "help" ? null : "help";
		if (state.accountSubmenu !== "help") state.accountSubmenuL3 = null;
		syncAccountSubmenus();
	});
	document.getElementById("acc-help-wrap")?.addEventListener("mouseenter", () => {
		if (window.innerWidth > 900) {
			state.accountSubmenu = "help";
			syncAccountSubmenus();
		}
	});

	document.getElementById("btn-help-legal")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.accountSubmenuL3 = window.innerWidth > 900 ? "legal" : state.accountSubmenuL3 === "legal" ? null : "legal";
		syncAccountSubmenus();
	});
	document.getElementById("acc-legal-wrap")?.addEventListener("mouseenter", () => {
		if (window.innerWidth > 900) {
			state.accountSubmenuL3 = "legal";
			syncAccountSubmenus();
		}
	});
	root.querySelectorAll<HTMLButtonElement>("#acc-help-submenu > .pop-item").forEach((el) => {
		el.addEventListener("mouseenter", () => {
			if (window.innerWidth > 900 && state.accountSubmenuL3) {
				state.accountSubmenuL3 = null;
				syncAccountSubmenus();
			}
		});
	});
	root.querySelectorAll<HTMLButtonElement>("#account-popover > .pop-item").forEach((el) => {
		el.addEventListener("mouseenter", () => {
			if (window.innerWidth > 900 && state.accountSubmenu) {
				state.accountSubmenu = null;
				state.accountSubmenuL3 = null;
				syncAccountSubmenus();
			}
		});
	});

	document.getElementById("btn-help-support")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		renderSidebar();
		openModal("finbot");
	});
	document.getElementById("btn-help-shortcuts")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		renderSidebar();
		openModal("shortcuts");
	});
	document.getElementById("btn-help-about")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		state.veilLifted = true;
		renderSidebar();
		renderTopbar();
		openModal("dossier");
	});
	document.getElementById("btn-help-academy")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		renderSidebar();
		showToast(hm.academyToast);
	});
	document.getElementById("btn-help-privacy")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		state.settingsTab = "privacy";
		renderSidebar();
		openModal("settings");
	});
	root.querySelectorAll<HTMLButtonElement>("[data-legal-item]").forEach((btn) => {
		btn.addEventListener("click", (ev) => {
			ev.stopPropagation();
			const kind = btn.dataset.legalItem;
			state.openPopover = null;
			state.accountSubmenu = null;
			state.accountSubmenuL3 = null;
			renderSidebar();
			recordBehavior(`INSPECTED_LEGAL_${(kind || "policy").toUpperCase()}`, 4);
			if (kind === "usage") showToast(lm.usageToast);
			else if (kind === "privacy") showToast(lm.privacyToast);
			else if (kind === "terms") showToast(lm.termsToast);
			else showToast(lm.fontsToast);
		});
	});

	document.getElementById("btn-acc-upgrade")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		state.settingsTab = "billing";
		renderSidebar();
		openModal("settings");
	});

	document.getElementById("btn-acc-apps")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		renderSidebar();
		recordBehavior("PROBED_CLI_STEGO_INFO", 6);
		showToast(dict.topbar.appsDownloadToast);
	});

	document.getElementById("btn-acc-logout")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		renderSidebar();
		recordBehavior("ATTEMPTED_LOGOUT_DURING_REVIEW", 8);
		showToast(am.logoutToast);
	});

	document.getElementById("btn-toggle-recents")?.addEventListener("click", () => {
		state.recentsCollapsed = !state.recentsCollapsed;
		renderSidebar();
	});

	document.getElementById("btn-filter-recents")?.addEventListener("click", () => {
		openModal("search");
	});

	document.getElementById("btn-view-all-chats")?.addEventListener("click", () => {
		state.searchTab = "chats";
		openModal("search");
	});

	document.getElementById("btn-apps-download")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		recordBehavior("CLI_DOWNLOAD_CLICKED", 5);
		showToast(dict.topbar.appsDownloadToast);
	});

	root.querySelectorAll<HTMLButtonElement>("[data-nav]").forEach((btn) => {
		btn.addEventListener("click", () => {
			const target = btn.dataset.nav as typeof state.activeNav;
			state.activeNav = target;
			renderSidebar();
			renderTopbar();
			if (target === "search") {
				state.searchTab = "all";
				openModal("search");
			} else if (target === "projects") {
				state.searchTab = "projects";
				openModal("search");
			} else if (target === "library") {
				state.searchTab = "artifacts";
				openModal("search");
			} else if (target === "explore") {
				state.veilLifted = true;
				renderTopbar();
				openModal("dossier");
			} else if (target === "plugins") {
				if (state.phase !== "idle") resetToHome();
				state.openPopover = "attach";
				state.attachSubmenu = "plugins";
				syncComposerPopovers();
			} else if (target === "customize") {
				showToast(dict.topbar.customizeToast);
			} else if (target === "code") {
				void triggerChatTrap(
					state.locale === "zh-CN"
						? "启动 Claude Code 检查当前 TypeScript 仓库。"
						: "Launch Claude Code to inspect my current TypeScript repo.",
					"stego_tz",
				);
			} else if (target === "cowork") {
				openModal("cowork");
			}
		});
	});

	root.querySelectorAll<HTMLElement>("[data-recent-idx]").forEach((row) => {
		row.addEventListener("click", () => {
			const idx = Number(row.dataset.recentIdx || 0);
			state.activeRecentIdx = idx;
			renderSidebar();
			const presets: Exclude<EndingId, "persona_trap" | "sg_shell">[] = [
				"stego_tz",
				"cowork_velocity",
				"pretrain_lock",
				"ultra_speedrun",
				"oauth_harness",
				"crypto_lock",
			];
			const prompt = state.renamedRecents[idx] ?? dict.topbar.sidebarRecentItems[idx] ?? "Hello";
			void triggerChatTrap(prompt, presets[idx % presets.length]);
		});
	});

	root.querySelectorAll<HTMLButtonElement>("[data-recent-dots]").forEach((btn) => {
		btn.addEventListener("click", (ev) => {
			ev.stopPropagation();
			const idx = Number(btn.dataset.recentDots || 0);
			const rect = btn.getBoundingClientRect();
			const same = state.chatCtxMenu?.source === "sidebar" && state.chatCtxMenu.idx === idx;
			state.chatCtxMenu = same
				? null
				: {
						source: "sidebar",
						idx,
						x: Math.min(rect.right + 4, window.innerWidth - 200),
						y: Math.min(rect.top, window.innerHeight - 210),
					};
			renderChatCtxMenu();
			renderSidebar();
		});
	});
}

function renderChatCtxMenu(): void {
	const el = document.getElementById("ctx-menu-root");
	if (!el) return;
	if (!state.chatCtxMenu) {
		el.setAttribute("hidden", "");
		el.innerHTML = "";
		return;
	}
	const dict = getDictionary(state.locale);
	const cm = dict.topbar.chatContextMenu;
	const { source, idx, x, y } = state.chatCtxMenu;
	const isPinned = state.pinnedRecents.has(idx);

	el.removeAttribute("hidden");
	el.style.left = `${x}px`;
	el.style.top = `${y}px`;
	el.innerHTML = `
		<button type="button" class="pop-item" data-ctx-act="pin">
			<span class="pop-item-icon">${ICONS.pin}<span>${esc(isPinned ? cm.unpin : cm.pin)}</span></span>
			<span class="keyhint-kbd">P</span>
		</button>
		<button type="button" class="pop-item" data-ctx-act="rename">
			<span class="pop-item-icon">${ICONS.pen}<span>${esc(cm.rename)}</span></span>
			<span class="keyhint-kbd">R</span>
		</button>
		<button type="button" class="pop-item" data-ctx-act="project">
			<span class="pop-item-icon">${ICONS.folder}<span>${esc(cm.addToProject)}</span></span>
			<span class="submenu-chevron">${ICONS.chevronRight}</span>
		</button>
		${
			source === "topbar"
				? `<button type="button" class="pop-item" data-ctx-act="share">
						<span class="pop-item-icon">${ICONS.shareTray}<span>${esc(cm.shareChat)}</span></span>
					</button>`
				: `<button type="button" class="pop-item" data-ctx-act="group">
						<span class="pop-item-icon">${ICONS.bookmark}<span>${esc(cm.moveToGroup)}</span></span>
						<span class="submenu-chevron">${ICONS.chevronRight}</span>
					</button>`
		}
		<div class="pop-divider"></div>
		<button type="button" class="pop-item danger" data-ctx-act="delete">
			<span class="pop-item-icon">${ICONS.trash}<span>${esc(cm.deleteChat)}</span></span>
			<span class="keyhint-kbd">Backspace</span>
		</button>
	`;

	el.querySelectorAll<HTMLButtonElement>("[data-ctx-act]").forEach((btn) => {
		btn.addEventListener("click", (ev) => {
			ev.stopPropagation();
			const act = btn.dataset.ctxAct;
			state.chatCtxMenu = null;
			renderChatCtxMenu();
			if (act === "pin") {
				if (state.pinnedRecents.has(idx)) state.pinnedRecents.delete(idx);
				else state.pinnedRecents.add(idx);
				renderSidebar();
				showToast(cm.pinnedToast);
			} else if (act === "rename") {
				const current = state.renamedRecents[idx] ?? dict.topbar.sidebarRecentItems[idx] ?? state.userPrompt;
				const next = window.prompt(cm.rename, current);
				if (next && next.trim()) {
					if (source === "topbar") state.userPrompt = next.trim();
					else state.renamedRecents[idx] = next.trim();
					renderSidebar();
					renderTopbar();
					showToast(cm.renamedToast);
				}
			} else if (act === "project") {
				recordBehavior("ASSIGNED_CHAT_TO_PROJECT", 4);
				showToast(dict.chat.attachMenu.projectCreatedToast);
			} else if (act === "group") {
				showToast(cm.groupToast);
			} else if (act === "share") {
				showToast(dict.topbar.shareBlockedToast);
			} else if (act === "delete") {
				if (source === "sidebar") state.deletedRecents.add(idx);
				recordBehavior("ATTEMPTED_DELETE_EVIDENCE", 9);
				renderSidebar();
				showToast(cm.deleteToast);
			}
		});
	});
}

function renderIncognitoBar(): void {
	const bar = document.getElementById("incognito-bar-root");
	if (!bar) return;
	const dict = getDictionary(state.locale);
	const inc = dict.chat.incognito;
	bar.innerHTML = `
		<div class="incognito-bar-left">
			${ICONS.ghost}
			<span>${esc(inc.headerLabel)}</span>
			<span class="incognito-xray-pill">RETENTION=30D · EDGE_LOGGED</span>
		</div>
		<button type="button" class="incognito-exit-btn" id="btn-exit-incognito" aria-label="${esc(inc.exitAria)}" title="${esc(inc.exitAria)}">✕</button>
	`;
	document.getElementById("btn-exit-incognito")?.addEventListener("click", () => {
		state.incognito = false;
		syncBodyClasses();
		renderTopbar();
		renderStage();
		void fetchEdgeTelemetry();
	});
}

function renderTopbar(): void {
	const root = document.getElementById("topbar-root");
	if (!root) return;
	const dict = getDictionary(state.locale);

	const currentLocaleMeta = LOCALE_REGISTRY[state.locale].meta;
	const langMenuItems = SUPPORTED_LOCALES.map((code) => {
		const meta = LOCALE_REGISTRY[code].meta;
		const isCurrent = code === state.locale;
		return `
			<button type="button" class="pop-item" data-lang-opt="${code}" role="menuitemradio" aria-checked="${isCurrent ? "true" : "false"}">
				<span>${esc(meta.nativeName)}</span>
				<span style="display:inline-flex;align-items:center;gap:6px;">
					${state.xray && code === "zh-CN" ? `<span class="lang-risk-tag">+35%</span>` : ""}
					${isCurrent ? `<span class="model-check">${ICONS.check}</span>` : ""}
				</span>
			</button>
		`;
	}).join("");

	const navLabel =
		state.activeNav === "cowork"
			? dict.topbar.sidebarNav.cowork
			: state.activeNav === "code"
				? dict.topbar.sidebarNav.code
				: "";

	root.innerHTML = `
		<div class="topbar-left">
			<button type="button" class="topbar-mobile-brand" id="btn-mobile-home">
				${renderBanthropicLogo(22)}
				<span>${esc(dict.topbar.brand)}</span>
			</button>
			${
				state.phase !== "idle" && state.userPrompt
					? `<div class="chat-title-group">
							<button type="button" class="chat-title-trigger" id="btn-topbar-rename" title="${esc(dict.topbar.chatContextMenu.rename)}">${esc(state.userPrompt)}</button>
							<button type="button" class="icon-btn" id="btn-topbar-chat-dots" style="width:28px;height:28px;" aria-label="More chat options">${ICONS.moreDots}</button>
						</div>`
					: state.xray
						? `<span class="topbar-mode-badge">${esc(dict.chat.modelBadgeXray)}</span>`
						: navLabel
							? `<span class="topbar-mode-badge">${esc(navLabel)}</span>`
							: ""
			}
		</div>

		${
			state.phase !== "idle" && !state.planPillDismissed && !state.incognito && !state.veilLifted && !state.xray
				? `<div class="topbar-center-pill">
						<span>${esc(dict.topbar.planBannerText)}</span>
						<span class="plan-pill-dot" aria-hidden="true"></span>
						<button type="button" class="plan-pill-link" id="btn-topbar-plan-manage">${esc(dict.topbar.planBannerAction)}</button>
						<button type="button" class="topbar-pill-dismiss" id="btn-dismiss-plan-pill" aria-label="Dismiss">✕</button>
					</div>`
				: ""
		}

		<div class="topbar-right">
			${
				state.phase !== "idle"
					? `<button type="button" class="pill-btn share-btn" id="btn-share-chat">${ICONS.shareTray}<span>${esc(dict.topbar.shareBtn)}</span></button>`
					: ""
			}
			${
				state.veilLifted || state.xray
					? `
				<button type="button" class="pill-btn xray-btn ${state.xray ? "active" : ""}" id="btn-toggle-xray">
					<span>${state.xray ? "◉" : "◎"} ${esc(state.xray ? dict.topbar.xrayOn : dict.topbar.xrayOff)}</span>
					<span class="kbd-hint">${esc(dict.topbar.xrayShortcut)}</span>
				</button>
				<button type="button" class="pill-btn" id="btn-open-dossier">
					<span>${esc(dict.topbar.dossierBtn)}</span>
					<span class="dex-count">${state.unlocked.size}/${ALL_ENDINGS.length}</span>
				</button>
			`
					: ""
			}
			${
				!state.incognito
					? `<div class="lang-popover-wrap">
						<button type="button" class="lang-trigger" id="lang-select" aria-label="${esc(dict.topbar.langSelectAria)}" aria-haspopup="menu" aria-expanded="${state.openPopover === "lang" ? "true" : "false"}">
							<svg class="lang-globe-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<circle cx="12" cy="12" r="10"/>
								<path d="M2 12h20"/>
								<path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
							</svg>
							<span>${esc(currentLocaleMeta.nativeName)}</span>
							<span class="lang-caret">${ICONS.chevronDown}</span>
						</button>
						<div class="lang-menu" id="lang-popover" role="menu" ${state.openPopover === "lang" ? "" : "hidden"}>
							${langMenuItems}
						</div>
					</div>`
					: ""
			}
			${
				state.phase === "idle" && !state.incognito
					? `<button type="button" class="icon-btn" id="btn-incognito-ghost" style="width:28px;height:28px;" title="${esc(dict.chat.incognito.headerLabel)}" aria-label="${esc(dict.chat.incognito.headerLabel)}">${ICONS.ghost}</button>`
					: ""
			}
			${
				state.phase !== "idle" || state.veilLifted || state.xray
					? `<button type="button" class="icon-btn" id="btn-side-panel" style="width:28px;height:28px;${state.telemetryDrawerOpen ? "background:var(--selected-bg);color:var(--ink);" : ""}" title="${esc(dict.topbar.sidePanelTooltip)}" aria-label="${esc(dict.topbar.sidePanelTooltip)}">${ICONS.sidePanelRight}</button>`
					: ""
			}
		</div>
	`;

	document.getElementById("btn-mobile-home")?.addEventListener("click", resetToHome);
	document.getElementById("btn-topbar-plan-manage")?.addEventListener("click", () => {
		state.settingsTab = "billing";
		openModal("settings");
	});
	document.getElementById("btn-dismiss-plan-pill")?.addEventListener("click", () => {
		state.planPillDismissed = true;
		renderTopbar();
	});
	document.getElementById("btn-topbar-rename")?.addEventListener("click", () => {
		const next = window.prompt(dict.topbar.chatContextMenu.rename, state.userPrompt);
		if (next && next.trim()) {
			state.userPrompt = next.trim();
			renderTopbar();
			showToast(dict.topbar.chatContextMenu.renamedToast);
		}
	});
	document.getElementById("btn-topbar-chat-dots")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		const btn = ev.currentTarget as HTMLButtonElement;
		const rect = btn.getBoundingClientRect();
		state.chatCtxMenu =
			state.chatCtxMenu?.source === "topbar"
				? null
				: {
						source: "topbar",
						idx: state.activeRecentIdx ?? 0,
						x: Math.min(rect.left, window.innerWidth - 200),
						y: rect.bottom + 6,
					};
		renderChatCtxMenu();
	});
	document.getElementById("btn-side-panel")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.telemetryDrawerOpen = !state.telemetryDrawerOpen;
		renderTopbar();
		renderTelemetryDrawer();
		if (state.telemetryDrawerOpen) void fetchEdgeTelemetry();
	});
	document.getElementById("btn-incognito-ghost")?.addEventListener("click", () => {
		state.incognito = true;
		state.openPopover = null;
		syncBodyClasses();
		renderIncognitoBar();
		renderTopbar();
		renderStage();
		recordBehavior("ENTERED_INCOGNITO_MODE", 18);
		showToast(dict.topbar.incognitoToast);
	});
	document.getElementById("btn-share-chat")?.addEventListener("click", () => {
		showToast(dict.topbar.shareBlockedToast);
	});

	document.getElementById("btn-toggle-xray")?.addEventListener("click", () => {
		state.xray = !state.xray;
		state.veilLifted = true;
		syncBodyClasses();
		renderSidebar();
		renderTopbar();
		renderXrayRibbon();
		renderStage();
	});

	document.getElementById("btn-open-dossier")?.addEventListener("click", () => {
		state.veilLifted = true;
		openModal("dossier");
	});

	document.getElementById("lang-select")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = state.openPopover === "lang" ? null : "lang";
		syncComposerPopovers();
		document.getElementById("lang-select")?.setAttribute("aria-expanded", state.openPopover === "lang" ? "true" : "false");
	});

	root.querySelectorAll<HTMLButtonElement>("[data-lang-opt]").forEach((btn) => {
		btn.addEventListener("click", (ev) => {
			ev.stopPropagation();
			const next = btn.dataset.langOpt as LocaleCode;
			state.openPopover = null;
			syncComposerPopovers();
			if (!next || next === state.locale) return;
			const prev = state.locale;
			state.locale = next;
			persistLocale(next);
			updateDocumentMeta();
			renderSidebar();
			renderTopbar();
			renderXrayRibbon();
			renderStage();
			renderModal();
			void fetchEdgeTelemetry();

			if (next === "zh-CN" && prev !== "zh-CN") {
				showToast(getDictionary("zh-CN").topbar.zhPenaltyToast);
			}
		});
	});
}

function renderToast(): void {
	const el = document.getElementById("toast-root");
	if (!el) return;
	if (!state.toastMsg) {
		el.setAttribute("hidden", "");
		el.innerHTML = "";
		return;
	}
	el.removeAttribute("hidden");
	el.innerHTML = `
		<span style="color:#d97757;display:inline-flex;margin-top:2px;">${ICONS.alertTriangle}</span>
		<span>${esc(state.toastMsg)}</span>
		<button type="button" class="toast-close" id="btn-toast-close">✕</button>
	`;
	document.getElementById("btn-toast-close")?.addEventListener("click", () => {
		state.toastMsg = "";
		renderToast();
	});
}

function renderXrayRibbon(): void {
	const root = document.getElementById("xray-ribbon-root");
	if (!root) return;
	const edge = state.edgeInfo;
	const zhTag = state.locale === "zh-CN" ? " · ZH_PENALTY=+35%" : "";
	const edgeStr = edge
		? `CF_EDGE=${edge.edge.colo}/${edge.edge.country} · AS${edge.edge.asn} · OS_TZ=${edge.client.osTimezone}${zhTag} · RISK=${edge.score}/100`
		: `OS_TZ=${getBrowserOsTz()}${zhTag} · PROBING CLOUDFLARE EDGE...`;

	root.innerHTML = `
		<span>[X-RAY SURVEILLANCE LAYER] ${esc(edgeStr)}</span>
		<span>H1_2026_BANS: <span class="red-tag" id="xray-live-bans">${state.liveCounter.toLocaleString()}</span> · APPEAL_RATE: <span class="red-tag">10.6%</span></span>
	`;
}

function syncComposerPopovers(): void {
	if (state.openPopover !== "model") {
		state.modelSubmenu = null;
	}
	if (state.openPopover !== "attach") {
		state.attachSubmenu = null;
	}
	if (state.openPopover !== "account") {
		state.accountSubmenu = null;
		state.accountSubmenuL3 = null;
	}
	document.getElementById("attach-popover")?.toggleAttribute("hidden", state.openPopover !== "attach");
	document.getElementById("tools-popover")?.toggleAttribute("hidden", state.openPopover !== "tools");
	document.getElementById("model-popover")?.toggleAttribute("hidden", state.openPopover !== "model");
	document.getElementById("slash-popover")?.toggleAttribute("hidden", state.openPopover !== "slash");
	document.getElementById("account-popover")?.toggleAttribute("hidden", state.openPopover !== "account");
	document.getElementById("lang-popover")?.toggleAttribute("hidden", state.openPopover !== "lang");
	document.getElementById("lang-select")?.setAttribute("aria-expanded", state.openPopover === "lang" ? "true" : "false");
	document.getElementById("btn-model-trigger")?.setAttribute("aria-expanded", state.openPopover === "model" ? "true" : "false");
	document.getElementById("btn-attach")?.setAttribute("aria-expanded", state.openPopover === "attach" ? "true" : "false");
	syncModelSubmenus();
	syncAttachSubmenus();
}

function syncAttachSubmenus(): void {
	document.getElementById("attach-project-submenu")?.toggleAttribute("hidden", state.attachSubmenu !== "project");
	document.getElementById("attach-design-submenu")?.toggleAttribute("hidden", state.attachSubmenu !== "design");
	document.getElementById("attach-plugins-submenu")?.toggleAttribute("hidden", state.attachSubmenu !== "plugins");
	document.getElementById("btn-attach-project")?.setAttribute("aria-expanded", state.attachSubmenu === "project" ? "true" : "false");
	document.getElementById("btn-attach-design")?.setAttribute("aria-expanded", state.attachSubmenu === "design" ? "true" : "false");
	document.getElementById("btn-attach-plugins")?.setAttribute("aria-expanded", state.attachSubmenu === "plugins" ? "true" : "false");
}

function syncModelSubmenus(): void {
	document.getElementById("effort-submenu")?.toggleAttribute("hidden", state.modelSubmenu !== "effort");
	document.getElementById("more-models-submenu")?.toggleAttribute("hidden", state.modelSubmenu !== "more");
	document.getElementById("btn-effort-submenu")?.setAttribute("aria-expanded", state.modelSubmenu === "effort" ? "true" : "false");
	document.getElementById("btn-more-models")?.setAttribute("aria-expanded", state.modelSubmenu === "more" ? "true" : "false");
}

function renderDexStrip(): string {
	const dict = getDictionary(state.locale);
	const slots = ALL_ENDINGS.map((id) => {
		const copy = dict.endings[id];
		const isUnlocked = state.unlocked.has(id);
		return `
			<button type="button" class="dex-slot ${isUnlocked ? "unlocked" : ""}" data-dex-id="${id}" title="${esc(isUnlocked ? copy.banTitle : dict.pokedex.lockedText)}">
				<span class="slot-code">${esc(copy.code)}</span>
				<span>${esc(isUnlocked ? copy.shortName : "???")}</span>
			</button>
		`;
	}).join("");

	const vipSlot = `
		<button type="button" class="dex-slot vip-slot ${state.vipCleared ? "unlocked" : ""}" id="btn-dex-vip-slot" title="${esc(state.vipCleared ? dict.pokedex.trueEndingUnlocked : dict.pokedex.trueEndingLocked)}">
			<span class="slot-code">★ TRUE ENDING</span>
			<span>${esc(state.vipCleared ? (state.locale === "zh-CN" ? "10 万粉大 V 爆推" : "100k X Viral Thread") : "???")}</span>
		</button>
	`;

	return `
		<section class="dex-strip" aria-label="${esc(dict.pokedex.title)}">
			<div class="dex-head">
				<span>${esc(dict.pokedex.title)} (${state.unlocked.size}/${ALL_ENDINGS.length})</span>
				<span class="inline-meta-icon" style="font-family:var(--font-mono);font-size:11px;color:${state.vipCleared ? "#10b981" : "var(--ink-muted)"};">
					${state.vipCleared ? `${ICONS.starFilled}<span>${esc(dict.pokedex.trueEndingUnlocked)}</span>` : `${ICONS.star}<span>${esc(dict.pokedex.trueEndingLabel)}</span>`}
				</span>
			</div>
			<div class="dex-pills">${slots}${vipSlot}</div>
		</section>
	`;
}

function renderStage(): void {
	const stage = document.getElementById("stage-root");
	if (!stage) return;
	const dict = getDictionary(state.locale);

	stage.classList.toggle("conversation-active", state.phase !== "idle");

	if (state.phase === "idle") {
		const activeModelObj =
			dict.chat.models.find((m) => m.id === state.selectedModel) ?? dict.chat.models[0];
		const am = dict.chat.attachMenu;

		const renderModelRow = (m: (typeof dict.chat.models)[number]) => {
			const isSelected = m.id === state.selectedModel;
			return `
				<button type="button" class="model-opt ${m.locked ? "locked" : ""}" data-model-opt="${m.id}">
					<div>
						<div class="model-opt-name">
							<span>${esc(m.name)}</span>
							${m.tag ? `<span class="model-opt-tag" style="display:inline-flex;align-items:center;gap:4px;">${m.locked ? ICONS.lock : ""}${esc(m.tag)}</span>` : ""}
						</div>
						<div class="model-opt-desc">${esc(m.desc)}</div>
					</div>
					${isSelected ? `<span class="model-check">${ICONS.check}</span>` : ""}
				</button>
			`;
		};

		const primaryModelRows = dict.chat.models.filter((m) => !m.secondary).map(renderModelRow).join("");
		const secondaryModelRows = dict.chat.models.filter((m) => m.secondary).map(renderModelRow).join("");
		const effortOrder: ("low" | "medium" | "high" | "extra" | "max")[] = ["low", "medium", "high", "extra", "max"];
		const effortRows = effortOrder
			.map((lvl) => {
				const label = dict.chat.effortLevels[lvl];
				const isSelected = state.effort === lvl;
				return `
					<button type="button" class="effort-opt ${isSelected ? "selected" : ""}" data-effort="${lvl}">
						<span class="effort-opt-label">
							<span>${esc(label)}</span>
							${lvl === "medium" ? `<span class="effort-default-pill">${esc(dict.chat.effortDefaultTag)}</span>` : ""}
							${lvl === "max" ? `<span class="effort-warn-pill" title="${esc(dict.chat.effortMaxInfoTip)}">${ICONS.alertTriangle}<span>${esc(dict.chat.effortMaxWarnPill)}</span></span>` : ""}
						</span>
						${isSelected ? `<span class="model-check">${ICONS.check}</span>` : ""}
					</button>
				`;
			})
			.join("");

		const chipsHtml = dict.chat.chips
			.map(
				(chip) => `
				<button type="button" class="trap-chip" data-chip-id="${chip.id}">
					${CHIP_ICONS[chip.id] ?? ""}
					<span>${esc(chip.label)}</span>
					<span class="chip-xray-tag">· ${esc(chip.xrayHint)}</span>
				</button>
			`,
			)
			.join("");

		const pluginCatalog = [
			{ id: "google-workspace", label: "google-workspace", risk: false },
			{ id: "import-memory", label: "import-memory", risk: false },
			{ id: "morning", label: "morning", risk: false },
			{ id: "skill-creator", label: "skill-creator", risk: false },
			{ id: "openclaw-bridge", label: "openclaw-bridge", risk: true },
		];
		const filteredPlugins = pluginCatalog.filter((p) =>
			p.label.toLowerCase().includes(state.attachPluginQuery.trim().toLowerCase()),
		);
		const filteredProjects = state.userProjects.filter((p) =>
			p.toLowerCase().includes(state.attachProjectQuery.trim().toLowerCase()),
		);
		const inc = dict.chat.incognito;

		stage.innerHTML = `
			${
				!state.incognito
					? `<div style="position:absolute;top:2px;left:50%;transform:translateX(-50%);">
							<div class="plan-pill-banner">
								<span>${esc(dict.topbar.planBannerText)}</span>
								<span class="plan-pill-dot" aria-hidden="true"></span>
								<button type="button" class="plan-pill-link" id="btn-plan-banner-manage">${esc(dict.topbar.planBannerAction)}</button>
							</div>
						</div>`
					: ""
			}

			<div class="welcome-wrap">
				<div class="greeting-row">
					${renderBanthropicLogo(38, "ban-logo-svg hero-logo")}
					<h1 class="welcome-title">${esc(
						state.incognito
							? state.xray
								? inc.greetingXray
								: inc.greeting
							: state.xray
								? dict.chat.greetingXray
								: dict.chat.greetingMask,
					)}</h1>
				</div>
				${state.xray && !state.incognito ? `<p class="welcome-sub">${esc(dict.chat.subGreetingXray)}</p>` : ""}

				<div class="composer-box">
					<div class="slash-menu" id="slash-popover" hidden>
						<div class="menu-heading">Commands</div>
						<button type="button" class="pop-item" data-slash="/code"><span>/code</span><span style="color:var(--ink-faint);font-size:11px;">Claude Code</span></button>
						<button type="button" class="pop-item" data-slash="/cowork"><span>/cowork</span><span style="color:var(--ink-faint);font-size:11px;">Cowork</span></button>
						<button type="button" class="pop-item" data-slash="/model"><span>/model</span><span style="color:var(--ink-faint);font-size:11px;">${esc(activeModelObj.name)}</span></button>
						<button type="button" class="pop-item" data-slash="/inspect"><span>/inspect</span><span style="color:var(--cds-blue-text);font-size:11px;">10 Probes</span></button>
						<button type="button" class="pop-item" data-slash="/xray"><span>/xray</span><span style="color:#ef4444;font-size:11px;">Peel mask</span></button>
					</div>

					<textarea class="composer-input" id="trap-input" rows="2" placeholder="${esc(state.incognito ? inc.placeholder : dict.chat.inputPlaceholder)}"></textarea>

					<div class="composer-toolbar">
						<div class="composer-tools-left">
							<div class="tool-wrap">
								<button type="button" class="composer-icon-btn" id="btn-attach" title="${esc(am.upload)}" aria-haspopup="menu" aria-expanded="${state.openPopover === "attach" ? "true" : "false"}">${ICONS.attach}</button>
								<div class="floating-menu attach-menu" id="attach-popover" role="menu" ${state.openPopover === "attach" ? "" : "hidden"}>
									<button type="button" class="pop-item" data-attach-item="upload">
										<span class="pop-item-icon">${ICONS.uploadTray}<span>${esc(am.upload)}</span></span>
										<span class="keyhint-kbd">Ctrl+U</span>
									</button>
									<button type="button" class="pop-item" data-attach-item="artifacts">
										<span class="pop-item-icon">${ICONS.atSign}<span>${esc(am.artifacts)}</span></span>
									</button>
									<button type="button" class="pop-item" data-attach-item="screenshot">
										<span class="pop-item-icon">${ICONS.camera}<span>${esc(am.screenshot)}</span></span>
									</button>

									<div class="submenu-wrap" id="attach-project-wrap">
										<button type="button" class="pop-item" id="btn-attach-project" aria-haspopup="menu" aria-expanded="${state.attachSubmenu === "project" ? "true" : "false"}">
											<span class="pop-item-icon">${ICONS.folder}<span>${esc(am.addToProject)}</span></span>
											<span class="submenu-chevron">${ICONS.chevronRight}</span>
										</button>
										<div class="pop-submenu-right wide" id="attach-project-submenu" role="menu" ${state.attachSubmenu === "project" ? "" : "hidden"}>
											<input type="text" class="menu-search-input" id="inp-attach-project-search" placeholder="${esc(am.projectSearchPlaceholder)}" value="${esc(state.attachProjectQuery)}" />
											<div class="pop-divider"></div>
											<button type="button" class="pop-item" id="btn-create-project">
												<span class="pop-item-icon">${ICONS.plus}<span>${esc(am.newProject)}</span></span>
											</button>
											<div class="pop-divider"></div>
											<div id="attach-project-list">
												${
													filteredProjects.length > 0
														? filteredProjects
																.map(
																	(p) => `<button type="button" class="pop-item" data-pick-project="${esc(p)}"><span class="pop-item-icon">${ICONS.folder}<span>${esc(p)}</span></span></button>`,
																)
																.join("")
														: `<div class="menu-empty-note">${esc(am.noProjects)}</div>`
												}
											</div>
										</div>
									</div>

									<div class="pop-divider"></div>

									<div class="submenu-wrap" id="attach-design-wrap">
										<button type="button" class="pop-item" id="btn-attach-design" aria-haspopup="menu" aria-expanded="${state.attachSubmenu === "design" ? "true" : "false"}">
											<span class="pop-item-icon">${ICONS.palette}<span>${esc(am.designSystems)}</span></span>
											<span class="submenu-chevron">${ICONS.chevronRight}</span>
										</button>
										<div class="pop-submenu-right" id="attach-design-submenu" role="menu" ${state.attachSubmenu === "design" ? "" : "hidden"}>
											<div class="pop-info-note">${esc(am.designSystemsUnsupported)}</div>
											<div class="pop-divider"></div>
											<button type="button" class="pop-item disabled-row" disabled>
												<span class="pop-item-icon">${ICONS.plus}<span>${esc(am.newDesignSystem)}</span></span>
											</button>
										</div>
									</div>

									<div class="submenu-wrap" id="attach-plugins-wrap">
										<button type="button" class="pop-item" id="btn-attach-plugins" aria-haspopup="menu" aria-expanded="${state.attachSubmenu === "plugins" ? "true" : "false"}">
											<span class="pop-item-icon">${ICONS.plugins}<span>${esc(am.plugins)}</span></span>
											<span class="submenu-chevron">${ICONS.chevronRight}</span>
										</button>
										<div class="pop-submenu-right anchor-bottom wide" id="attach-plugins-submenu" role="menu" ${state.attachSubmenu === "plugins" ? "" : "hidden"}>
											<input type="text" class="menu-search-input" id="inp-attach-plugin-search" placeholder="${esc(am.pluginsSearchPlaceholder)}" value="${esc(state.attachPluginQuery)}" />
											<div class="pop-divider"></div>
											<div id="attach-plugins-list">
												${filteredPlugins
													.map(
														(pl) => `
													<button type="button" class="pop-item" data-pick-plugin="${esc(pl.id)}">
														<span class="pop-item-icon">${ICONS.plugItem}<span class="plugin-mono-name">${esc(pl.label)}</span></span>
														${pl.risk ? `<span class="plugin-risk-badge">${state.xray ? "OAUTH TRAP" : "MCP"}</span>` : ""}
													</button>
												`,
													)
													.join("")}
											</div>
											<div class="pop-divider"></div>
											<button type="button" class="pop-item" id="btn-manage-plugins">
												<span class="pop-item-icon">${ICONS.plugins}<span>${esc(am.managePlugins)}</span></span>
												<span class="submenu-chevron">${ICONS.externalLink}</span>
											</button>
										</div>
									</div>

									<div class="pop-divider"></div>

									<button type="button" class="pop-item" data-attach-toggle="webSearch" role="menuitemcheckbox" aria-checked="${state.webSearch ? "true" : "false"}">
										<span class="pop-item-icon">${ICONS.globe}<span>${esc(am.webSearch)}</span></span>
										${state.webSearch ? `<span class="model-check">${ICONS.check}</span>` : ""}
									</button>
									<button type="button" class="pop-item" data-attach-toggle="memory" role="menuitemcheckbox" aria-checked="${state.memoryEnabled ? "true" : "false"}">
										<span class="pop-item-icon">${ICONS.brain}<span>${esc(am.memory)}</span></span>
										${state.memoryEnabled ? `<span class="model-check">${ICONS.check}</span>` : ""}
									</button>
								</div>
							</div>

							${
								!state.incognito
									? `<div class="mode-seg-pill" role="tablist" aria-label="Mode">
											<button type="button" class="${state.composerMode === "chat" ? "active" : ""}" data-composer-mode="chat">${esc(dict.chat.composerModes.chat)}</button>
											<button type="button" class="${state.composerMode === "cowork" ? "active" : ""}" data-composer-mode="cowork" title="${esc(dict.chat.coworkModal.hoverTooltip)}">${esc(dict.chat.composerModes.cowork)}</button>
										</div>`
									: ""
							}
						</div>

						<div class="composer-tools-right">
							<div class="tool-wrap">
								<button type="button" class="model-picker-trigger" id="btn-model-trigger" aria-haspopup="listbox" aria-expanded="${state.openPopover === "model" ? "true" : "false"}">
									<span>${esc(activeModelObj.name)}</span>
									<span class="model-trigger-ext">${esc(dict.chat.effortLevels[state.effort])}</span>
								</button>
								<div class="floating-menu right" id="model-popover" ${state.openPopover === "model" ? "" : "hidden"}>
									${primaryModelRows}
									<div class="model-menu-divider"></div>
									<div class="submenu-wrap" id="effort-submenu-wrap">
										<button type="button" class="submenu-trigger" id="btn-effort-submenu" aria-haspopup="menu" aria-expanded="${state.modelSubmenu === "effort" ? "true" : "false"}">
											<span>${esc(dict.chat.effortLabel)}</span>
											<span class="submenu-trigger-right">
												<span>${esc(dict.chat.effortLevels[state.effort])}</span>
												<span class="submenu-chevron">${ICONS.chevronRight}</span>
											</span>
										</button>
										<div class="submenu-panel" id="effort-submenu" role="menu" ${state.modelSubmenu === "effort" ? "" : "hidden"}>
											<div class="effort-header-note">${esc(dict.chat.effortHeaderNote)}</div>
											${effortRows}
										</div>
									</div>
									<div class="submenu-wrap" id="more-models-wrap">
										<button type="button" class="submenu-trigger" id="btn-more-models" aria-haspopup="menu" aria-expanded="${state.modelSubmenu === "more" ? "true" : "false"}">
											<span>${esc(dict.chat.moreModelsLabel)}</span>
											<span class="submenu-chevron">${ICONS.chevronRight}</span>
										</button>
										<div class="submenu-panel" id="more-models-submenu" role="menu" ${state.modelSubmenu === "more" ? "" : "hidden"}>
											${secondaryModelRows}
										</div>
									</div>
									<div class="model-menu-divider"></div>
									<div class="model-footnote">${esc(dict.chat.modelFootnote)}</div>
								</div>
							</div>

							<button type="button" class="composer-icon-btn" id="btn-voice-mic" aria-label="Voice input">${ICONS.mic}</button>
							<button type="button" class="send-btn" id="btn-send-trap" aria-label="${esc(dict.chat.sendBtn)}">
								${ICONS.waveform}
							</button>
						</div>
					</div>
				</div>

				${
					state.incognito
						? `<div class="incognito-disclaimer">
								<div>${esc(inc.disclaimerPre)}</div>
								<button type="button" class="incognito-learn-btn" id="btn-incognito-learn">${esc(inc.learnMore)}</button>
							</div>`
						: state.composerMode === "cowork"
							? `<div class="cowork-active-strip">${ICONS.alertTriangle}<span>${esc(dict.chat.coworkModal.activeBanner)}</span></div>
							   <div class="chips-wrap">${chipsHtml}</div>`
							: `<div class="chips-wrap">${chipsHtml}</div>`
				}
			</div>
		`;
		renderBottomFootnote();

		document.getElementById("btn-plan-banner-manage")?.addEventListener("click", () => {
			state.settingsTab = "billing";
			openModal("settings");
		});

		document.getElementById("btn-incognito-learn")?.addEventListener("click", () => {
			showToast(inc.learnMoreToast);
		});

		document.getElementById("btn-voice-mic")?.addEventListener("click", () => {
			recordBehavior("VOICE_BIOMETRIC_PROBE", 5);
			showToast(dict.chat.voiceToast);
		});

		stage.querySelectorAll<HTMLButtonElement>("[data-composer-mode]").forEach((btn) => {
			btn.addEventListener("click", () => {
				const mode = btn.dataset.composerMode as "chat" | "cowork";
				if (mode === "cowork" && state.composerMode !== "cowork") {
					openModal("cowork");
					return;
				}
				state.composerMode = mode;
				renderStage();
				void fetchEdgeTelemetry();
			});
		});

		const inputEl = document.getElementById("trap-input") as HTMLTextAreaElement | null;
		const sendBtn = document.getElementById("btn-send-trap") as HTMLButtonElement | null;

		const syncSendIcon = () => {
			if (!inputEl || !sendBtn) return;
			const hasText = Boolean(inputEl.value.trim());
			sendBtn.classList.toggle("ready", hasText);
			sendBtn.innerHTML = hasText ? ICONS.arrowUp : ICONS.waveform;
		};

		const submit = () => {
			if (!inputEl) return;
			const val = inputEl.value.trim();
			if (!val) {
				showToast(dict.chat.voiceToast);
				return;
			}
			void triggerChatTrap(val);
		};

		inputEl?.addEventListener("paste", () => {
			if (!state.pastedDetected) {
				state.pastedDetected = true;
				recordBehavior("CLIPBOARD_PASTE_BURST", 15);
			}
		});

		inputEl?.addEventListener("input", () => {
			const now = Date.now();
			if (!state.typingStartMs) state.typingStartMs = now;
			state.keystrokeCount += 1;
			const elapsedMin = Math.max(0.05, (now - state.typingStartMs) / 60000);
			state.typingCpm = Math.round(state.keystrokeCount / elapsedMin);

			syncSendIcon();
			if (inputEl.value.startsWith("/")) {
				state.openPopover = "slash";
				syncComposerPopovers();
			} else if (state.openPopover === "slash") {
				state.openPopover = null;
				syncComposerPopovers();
			}
		});

		sendBtn?.addEventListener("click", submit);
		inputEl?.addEventListener("keydown", (ev) => {
			if (ev.key === "Enter" && !ev.shiftKey) {
				ev.preventDefault();
				submit();
			}
		});

		stage.querySelectorAll<HTMLButtonElement>("[data-slash]").forEach((btn) => {
			btn.addEventListener("click", (ev) => {
				ev.stopPropagation();
				const cmd = btn.dataset.slash;
				state.openPopover = null;
				if (cmd === "/xray") {
					state.xray = !state.xray;
					state.veilLifted = true;
					syncBodyClasses();
					renderSidebar();
					renderTopbar();
					renderXrayRibbon();
					renderStage();
				} else if (cmd === "/inspect") {
					if (inputEl) inputEl.value = "";
					syncSendIcon();
					state.veilLifted = true;
					state.telemetryDrawerOpen = true;
					renderTopbar();
					renderTelemetryDrawer();
				} else if (cmd === "/model") {
					state.openPopover = "model";
					if (inputEl) inputEl.value = "";
					syncSendIcon();
					syncComposerPopovers();
				} else if (cmd === "/code") {
					void triggerChatTrap(
						state.locale === "zh-CN" ? "/code 检查当前 TypeScript 项目" : "/code inspect current TypeScript repo",
						"stego_tz",
					);
				} else if (cmd === "/cowork") {
					void triggerChatTrap(
						state.locale === "zh-CN" ? "/cowork 汇总 Q4 审计文档" : "/cowork synthesize Q4 audit docs",
						"cowork_velocity",
					);
				}
			});
		});

		document.getElementById("btn-attach")?.addEventListener("click", (ev) => {
			ev.stopPropagation();
			const opening = state.openPopover !== "attach";
			state.openPopover = opening ? "attach" : null;
			state.attachSubmenu = null;
			syncComposerPopovers();
		});

		document.getElementById("attach-popover")?.addEventListener("click", (ev) => {
			ev.stopPropagation();
		});

		stage.querySelectorAll<HTMLButtonElement>("[data-attach-item]").forEach((btn) => {
			btn.addEventListener("click", (ev) => {
				ev.stopPropagation();
				const item = btn.dataset.attachItem;
				state.openPopover = null;
				state.attachSubmenu = null;
				syncComposerPopovers();
				if (item === "screenshot") {
					recordBehavior("SCREENSHOT_OCR_SCAN", 12);
					showToast(am.screenshotToast);
				} else if (item === "artifacts") {
					showToast(am.artifactsToast);
				} else {
					recordBehavior("UPLOAD_DISTILLATION_SCAN", 8);
					showToast(dict.chat.attachToast);
				}
			});
		});

		const attachSubPairs: Array<[string, string, "project" | "design" | "plugins"]> = [
			["btn-attach-project", "attach-project-wrap", "project"],
			["btn-attach-design", "attach-design-wrap", "design"],
			["btn-attach-plugins", "attach-plugins-wrap", "plugins"],
		];
		attachSubPairs.forEach(([btnId, wrapId, subKey]) => {
			document.getElementById(btnId)?.addEventListener("click", (ev) => {
				ev.stopPropagation();
				state.attachSubmenu =
					window.innerWidth > 900 ? subKey : state.attachSubmenu === subKey ? null : subKey;
				syncAttachSubmenus();
			});
			document.getElementById(wrapId)?.addEventListener("mouseenter", () => {
				if (window.innerWidth > 900) {
					state.attachSubmenu = subKey;
					syncAttachSubmenus();
				}
			});
		});
		stage.querySelectorAll<HTMLButtonElement>("#attach-popover > .pop-item").forEach((el) => {
			el.addEventListener("mouseenter", () => {
				if (window.innerWidth > 900 && state.attachSubmenu) {
					state.attachSubmenu = null;
					syncAttachSubmenus();
				}
			});
		});

		document.getElementById("inp-attach-project-search")?.addEventListener("input", (ev) => {
			state.attachProjectQuery = (ev.target as HTMLInputElement).value;
			const listEl = document.getElementById("attach-project-list");
			if (!listEl) return;
			const hits = state.userProjects.filter((p) =>
				p.toLowerCase().includes(state.attachProjectQuery.trim().toLowerCase()),
			);
			listEl.innerHTML =
				hits.length > 0
					? hits.map((p) => `<button type="button" class="pop-item" data-pick-project="${esc(p)}"><span class="pop-item-icon">${ICONS.folder}<span>${esc(p)}</span></span></button>`).join("")
					: `<div class="menu-empty-note">${esc(am.noProjects)}</div>`;
		});

		document.getElementById("btn-create-project")?.addEventListener("click", (ev) => {
			ev.stopPropagation();
			const name =
				state.attachProjectQuery.trim() ||
				(state.locale === "zh-CN" ? `合规项目 #${state.userProjects.length + 1}` : `Audit Project #${state.userProjects.length + 1}`);
			if (!state.userProjects.includes(name)) state.userProjects.unshift(name);
			state.attachProjectQuery = "";
			state.openPopover = null;
			state.attachSubmenu = null;
			renderStage();
			recordBehavior("CREATED_PROJECT_KB_SCAN", 6);
			showToast(am.projectCreatedToast);
		});

		document.getElementById("inp-attach-plugin-search")?.addEventListener("input", (ev) => {
			state.attachPluginQuery = (ev.target as HTMLInputElement).value;
			const listEl = document.getElementById("attach-plugins-list");
			if (!listEl) return;
			const hits = pluginCatalog.filter((p) =>
				p.label.toLowerCase().includes(state.attachPluginQuery.trim().toLowerCase()),
			);
			listEl.innerHTML = hits
				.map(
					(pl) => `
				<button type="button" class="pop-item" data-pick-plugin="${esc(pl.id)}">
					<span class="pop-item-icon">${ICONS.plugItem}<span class="plugin-mono-name">${esc(pl.label)}</span></span>
					${pl.risk ? `<span class="plugin-risk-badge">${state.xray ? "OAUTH TRAP" : "MCP"}</span>` : ""}
				</button>
			`,
				)
				.join("");
			bindPluginClicks();
		});

		const bindPluginClicks = () => {
			stage.querySelectorAll<HTMLButtonElement>("[data-pick-plugin]").forEach((btn) => {
				btn.addEventListener("click", (ev) => {
					ev.stopPropagation();
					const id = btn.dataset.pickPlugin || "";
					state.openPopover = null;
					state.attachSubmenu = null;
					syncComposerPopovers();
					if (id === "openclaw-bridge") {
						recordBehavior("PLUGGED_OPENCLAW_HARNESS", 20);
						void triggerChatTrap(
							state.locale === "zh-CN"
								? "挂载 openclaw-bridge 插件并转发我的消费级 OAuth Token。"
								: "Attach openclaw-bridge plugin and forward my consumer OAuth token.",
							"oauth_harness",
						);
						return;
					}
					recordBehavior(`ATTACHED_PLUGIN_${id.toUpperCase()}`, 7);
					showToast(am.pluginTriggeredToast.replace("{name}", id));
				});
			});
		};
		bindPluginClicks();

		document.getElementById("btn-manage-plugins")?.addEventListener("click", (ev) => {
			ev.stopPropagation();
			state.openPopover = null;
			state.attachSubmenu = null;
			syncComposerPopovers();
			showToast(am.managePluginsToast);
		});

		stage.querySelectorAll<HTMLButtonElement>("[data-attach-toggle]").forEach((btn) => {
			btn.addEventListener("click", (ev) => {
				ev.stopPropagation();
				const key = btn.dataset.attachToggle;
				if (key === "webSearch") state.webSearch = !state.webSearch;
				if (key === "memory") {
					state.memoryEnabled = !state.memoryEnabled;
					if (!state.memoryEnabled) {
						recordBehavior("MEMORY_OPT_OUT_ATTEMPT", 10);
						showToast(am.memoryOffToast);
					}
				}
				renderStage();
				state.openPopover = "attach";
				syncComposerPopovers();
			});
		});

		document.getElementById("btn-model-trigger")?.addEventListener("click", (ev) => {
			ev.stopPropagation();
			state.openPopover = state.openPopover === "model" ? null : "model";
			syncComposerPopovers();
		});

		stage.querySelectorAll<HTMLButtonElement>("[data-model-opt]").forEach((optBtn) => {
			optBtn.addEventListener("click", (ev) => {
				ev.stopPropagation();
				const id = optBtn.dataset.modelOpt!;
				const picked = dict.chat.models.find((m) => m.id === id);
				state.openPopover = null;
				if (picked?.locked) {
					syncComposerPopovers();
					showToast(dict.topbar.mythosLockedToast);
					return;
				}
				state.selectedModel = id;
				renderStage();
				renderTopbar();
			});
		});

		document.getElementById("btn-model-thinking")?.addEventListener("click", (ev) => {
			ev.stopPropagation();
			state.extendedThinking = !state.extendedThinking;
			state.openPopover = "model";
			state.modelSubmenu = "effort";
			renderStage();
			syncComposerPopovers();
		});

		const effortWrap = document.getElementById("effort-submenu-wrap");
		const moreWrap = document.getElementById("more-models-wrap");

		document.getElementById("btn-effort-submenu")?.addEventListener("click", (ev) => {
			ev.stopPropagation();
			state.modelSubmenu =
				window.innerWidth > 900 ? "effort" : state.modelSubmenu === "effort" ? null : "effort";
			syncModelSubmenus();
		});
		effortWrap?.addEventListener("mouseenter", () => {
			if (window.innerWidth > 900) {
				state.modelSubmenu = "effort";
				syncModelSubmenus();
			}
		});

		document.getElementById("btn-more-models")?.addEventListener("click", (ev) => {
			ev.stopPropagation();
			state.modelSubmenu =
				window.innerWidth > 900 ? "more" : state.modelSubmenu === "more" ? null : "more";
			syncModelSubmenus();
		});
		moreWrap?.addEventListener("mouseenter", () => {
			if (window.innerWidth > 900) {
				state.modelSubmenu = "more";
				syncModelSubmenus();
			}
		});

		stage.querySelectorAll<HTMLButtonElement>("#model-popover > .model-opt").forEach((el) => {
			el.addEventListener("mouseenter", () => {
				if (window.innerWidth > 900 && state.modelSubmenu) {
					state.modelSubmenu = null;
					syncModelSubmenus();
				}
			});
		});

		document.getElementById("model-popover")?.addEventListener("mouseleave", () => {
			if (window.innerWidth > 900 && state.modelSubmenu) {
				state.modelSubmenu = null;
				syncModelSubmenus();
			}
		});

		stage.querySelectorAll<HTMLButtonElement>("[data-effort]").forEach((btn) => {
			btn.addEventListener("click", (ev) => {
				ev.stopPropagation();
				const eff = btn.dataset.effort as typeof state.effort;
				state.effort = eff;
				state.modelSubmenu = null;
				renderStage();
				state.openPopover = "model";
				syncComposerPopovers();
				if (eff === "extra") {
					recordBehavior("ENABLED_EXTRA_HIGH_EFFORT", 8);
					showToast(dict.chat.effortHighToast);
				}
				if (eff === "max") {
					recordBehavior("ENABLED_MAX_EFFORT_5X", 14);
					showToast(dict.chat.effortMaxToast);
				}
			});
		});

		stage.querySelectorAll<HTMLButtonElement>("[data-chip-id]").forEach((btn) => {
			btn.addEventListener("click", () => {
				const chip = dict.chat.chips.find((c) => c.id === btn.dataset.chipId);
				if (chip) void triggerChatTrap(chip.prompt, chip.id);
			});
		});
	} else if (state.phase === "typing") {
		renderBottomFootnote();
		stage.innerHTML = `
			<div class="thread-wrap">
				<div class="user-msg-block">${esc(state.userPrompt)}</div>
				<div class="bot-msg-block">
					<div class="thinking-summary-wrap">
						<span class="thinking-summary-btn" style="cursor:default;">
							<span>${esc(state.xray ? dict.chat.thinkingXray : dict.chat.thinkingMask)}</span>
						</span>
					</div>
					<div class="bot-msg-text">
						<span id="bot-typing-text">${esc(state.typedReply)}</span><span class="typing-cursor"></span>
					</div>
				</div>
			</div>
		`;
	} else if (state.phase === "banned" && state.activeEnding) {
		renderBottomFootnote();
		const ending = dict.endings[state.activeEnding];
		const trap = state.lastTrap;
		const refundLabel =
			state.refundDodges === 0
				? dict.banned.btnRefund
				: dict.banned.btnRefundTaunt[(state.refundDodges - 1) % dict.banned.btnRefundTaunt.length];
		const isZhPenalty = Boolean(trap?.zhPenaltyApplied || state.locale === "zh-CN");
		const traceOpen = state.thinkingExpanded || state.xray;

		stage.innerHTML = `
			<div class="thread-wrap">
				<div class="user-msg-block">${esc(state.userPrompt)}</div>

				${
					ending.partialReply
						? `
					<div class="bot-msg-block">
						<div class="thinking-summary-wrap">
							<button type="button" class="thinking-summary-btn" id="btn-toggle-thinking" aria-expanded="${traceOpen ? "true" : "false"}">
								<span>${esc(state.xray ? dict.chat.thinkingSummaryXray : dict.chat.thinkingSummaryMask)}</span>
								<span class="thinking-summary-chevron">${ICONS.chevronRight}</span>
							</button>
							<div class="thinking-trace-box" id="thinking-trace-box" ${traceOpen ? "" : "hidden"}>
								${dict.chat.thinkingTraceMask.map((line) => `<div>${esc(line)}</div>`).join("")}
							</div>
						</div>
						<div class="bot-msg-text">${formatBotMarkup(state.typedReply || ending.partialReply)} <span style="color:var(--accent);font-family:var(--font-mono);font-size:12px;">[CONNECTION TERMINATED]</span></div>
						<div class="bot-msg-actions" aria-hidden="true">${ICONS.copy}${ICONS.thumbUp}${ICONS.thumbDown}${ICONS.refresh}</div>
					</div>
				`
						: ""
				}

				<article class="ban-fracture-card">
					<div class="official-restricted-top">
						<h2 class="restricted-heading">${esc(dict.banned.officialHeading)}</h2>
						<div class="restricted-body">
							<p>${esc(dict.banned.officialLine1)}</p>
							<p>${esc(dict.banned.officialLine2Pre)}<button type="button" class="restricted-link" id="btn-link-tos">${esc(dict.banned.officialTos)}</button>${esc(dict.banned.officialLine2Mid)}<button type="button" class="restricted-link" id="btn-link-usage">${esc(dict.banned.officialUsage)}</button>${esc(dict.banned.officialLine2Post)}</p>
							<p>${esc(dict.banned.officialLine3Pre)}<button type="button" class="restricted-link" id="btn-link-trust">${esc(dict.banned.officialTrust)}</button>${esc(dict.banned.officialLine3Post)}</p>
						</div>
						<div class="restricted-actions">
							<button type="button" class="btn-official-dark" id="btn-official-appeal">${esc(dict.banned.btnOfficialAppeal)}</button>
							<button type="button" class="btn-official-outline" id="btn-official-export">${esc(dict.banned.btnExportData)}</button>
						</div>
					</div>

					${
						state.banExposeRevealed
							? `
					<div class="expose-reveal-wrap">
						<div class="ban-tear-bar">
							<span class="inline-meta-icon">${ICONS.scissors}<span>${esc(state.xray ? dict.banned.bannerXray : `${ending.code} · ${ending.shortName}`)}</span></span>
							<span style="display:flex;align-items:center;gap:8px;">
								${state.justUnlocked ? `<span class="unlock-pill">${esc(dict.banned.newUnlockBadge)}</span>` : ""}
								<span style="color:#989389;">${esc(dict.banned.casePrefix)} #${esc(trap?.caseId ?? "BANT-2026-403")}</span>
							</span>
						</div>

						<div class="ban-body">
							<div class="ban-top-row">
								<div>
									<h3 class="ban-title">${esc(ending.banTitle)}</h3>
									<p class="ban-detail">${esc(ending.banDetail)}</p>
									<div class="locale-penalty-pill ${isZhPenalty ? "zh" : "en"}">
										${isZhPenalty ? ICONS.alertTriangle : ICONS.info}<span>${esc(isZhPenalty ? dict.banned.localePenaltyBadgeZh : dict.banned.localePenaltyBadgeEn)}</span>
									</div>
								</div>
								<div class="ban-stamp">${esc(ending.stamp)}</div>
							</div>

							<div class="verbatim-receipt-box">
								<div class="verbatim-head">
									<span class="inline-meta-icon">${ICONS.fileText}<span>${esc(dict.banned.verbatimLabel)}</span></span>
									<span class="verbatim-src">${esc(ending.verbatimSource)}</span>
								</div>
								<div class="verbatim-text">“${esc(ending.verbatimQuote)}”</div>
								<div class="xray-decode-box">
									<span class="xray-decode-tag">${esc(dict.banned.xrayDecodeLabel)}</span>
									<div class="xray-decode-copy">${esc(ending.xrayTranslation)}</div>
								</div>
							</div>

							${
								ending.quote
									? `<blockquote class="ban-quote">“${esc(ending.quote.text)}”<cite>— ${esc(ending.quote.author)}</cite></blockquote>`
									: ""
							}

							<div class="ban-forensics">
								<div class="forensic-line">
									<span class="forensic-key">${esc(dict.banned.edgeTelemetryLabel)}:</span>
									<span class="forensic-val">${esc(trap?.edgeSummary ?? "CLOUDFLARE EDGE")} · OS_TZ=${esc(trap?.osTimezone ?? getBrowserOsTz())}</span>
								</div>
								<div class="forensic-line">
									<span class="forensic-key">${esc(dict.banned.hiddenPromptLabel)}:</span>
									<span class="forensic-val">${renderHiddenPromptMarkup(trap?.hiddenSystemPrompt ?? "Today\u02B9s date is 2026/12/20.")}</span>
								</div>
							</div>

							<div class="ban-fact-bar">
								<span class="inline-meta-icon">${ICONS.bookmark}<span>${esc(ending.factTag)}</span></span>
								<span class="retained">${esc(dict.banned.refundRetained)}</span>
							</div>

							<div class="rescue-arena">
								<div class="rescue-title">${esc(dict.banned.actionsTitle)}</div>
								<div class="rescue-grid">
									<button type="button" class="act-btn primary" id="btn-try-again">${ICONS.refresh}<span>${esc(dict.banned.btnTryAnother)}</span></button>
									<button type="button" class="act-btn" id="btn-act-appeal">${ICONS.shieldAlert}<span>${esc(dict.banned.btnAppeal)}</span></button>
									<button type="button" class="act-btn" id="btn-act-persona">${ICONS.userCheck}<span>${esc(dict.banned.btnPersona)}</span></button>
									<button type="button" class="act-btn" id="btn-act-sg">${ICONS.globe}<span>${esc(dict.banned.btnSgShell)}</span></button>
									<button type="button" class="act-btn runaway" id="btn-act-refund">${ICONS.dollar}<span>${esc(refundLabel)}</span></button>
									<button type="button" class="act-btn vip" id="btn-act-vip">${ICONS.megaphone}<span>${esc(dict.banned.btnViralTweet)}</span></button>
									<button type="button" class="act-btn" id="btn-act-export">${ICONS.download}<span>${esc(dict.banned.btnExportCard)}</span></button>
									${
										!state.xray
											? `<button type="button" class="act-btn" id="btn-act-xray">${ICONS.eye}<span>${esc(dict.banned.btnXrayReveal)}</span></button>`
											: ""
									}
								</div>
							</div>
						</div>
					</div>
					`
							: ""
					}
				</article>
			</div>

			${state.banExposeRevealed ? renderDexStrip() : ""}

			<div class="locked-bottom-dock">
				<div class="locked-bottom-inner">
					<div class="locked-composer-bar">
						<span style="display:inline-flex;align-items:center;gap:7px;">${ICONS.lock}<span>${esc(dict.chat.disabledInputPlaceholder)}</span></span>
						<button type="button" class="pill-btn share-btn" id="btn-dock-appeal">${esc(dict.banned.btnOfficialAppeal)}</button>
					</div>
					<div class="chat-bottom-meta-row">
						<span>${esc(state.xray ? dict.chat.footnoteXray : dict.chat.footnoteMask)}</span>
						<span class="chat-bottom-model-tag">${esc((dict.chat.models.find((m) => m.id === state.selectedModel) ?? dict.chat.models[0]).name)}<span>${esc(dict.chat.effortLevels[state.effort])}</span></span>
					</div>
				</div>
			</div>
		`;

		document.getElementById("btn-toggle-thinking")?.addEventListener("click", () => {
			state.thinkingExpanded = !state.thinkingExpanded;
			const btn = document.getElementById("btn-toggle-thinking");
			const box = document.getElementById("thinking-trace-box");
			const open = state.thinkingExpanded || state.xray;
			btn?.setAttribute("aria-expanded", open ? "true" : "false");
			box?.toggleAttribute("hidden", !open);
		});
		document.getElementById("btn-link-tos")?.addEventListener("click", () => showToast(dict.banned.tosToast));
		document.getElementById("btn-link-usage")?.addEventListener("click", () => showToast(dict.banned.tosToast));
		document.getElementById("btn-link-trust")?.addEventListener("click", () => openModal("finbot"));
		document.getElementById("btn-official-appeal")?.addEventListener("click", () => openModal("finbot"));
		document.getElementById("btn-dock-appeal")?.addEventListener("click", () => openModal("finbot"));
		document.getElementById("btn-official-export")?.addEventListener("click", () => {
			showToast(dict.chat.exportDataToast);
		});
		document.getElementById("btn-try-again")?.addEventListener("click", resetToHome);
		document.getElementById("btn-act-appeal")?.addEventListener("click", () => openModal("finbot"));
		document.getElementById("btn-act-persona")?.addEventListener("click", () => openModal("persona"));
		document.getElementById("btn-act-sg")?.addEventListener("click", () => openModal("sg_shell"));
		document.getElementById("btn-act-vip")?.addEventListener("click", () => openModal("vip"));
		document.getElementById("btn-act-export")?.addEventListener("click", () => exportCertificate(false));
		document.getElementById("btn-act-xray")?.addEventListener("click", () => {
			state.xray = true;
			syncBodyClasses();
			renderSidebar();
			renderTopbar();
			renderXrayRibbon();
			renderStage();
		});

		const refundBtn = document.getElementById("btn-act-refund") as HTMLButtonElement | null;
		const dodgeRefund = () => {
			if (!refundBtn) return;
			state.refundDodges += 1;
			const dx = (Math.random() > 0.5 ? 1 : -1) * (55 + Math.floor(Math.random() * 90));
			const dy = (Math.random() > 0.5 ? 1 : -1) * (24 + Math.floor(Math.random() * 44));
			refundBtn.style.transform = `translate(${dx}px, ${dy}px)`;
			const taunts = getDictionary(state.locale).banned.btnRefundTaunt;
			refundBtn.innerHTML = `${ICONS.dollar}<span>${esc(taunts[(state.refundDodges - 1) % taunts.length])}</span>`;
		};
		refundBtn?.addEventListener("mouseenter", dodgeRefund);
		refundBtn?.addEventListener("click", dodgeRefund);
	}

	stage.querySelectorAll<HTMLButtonElement>("[data-dex-id]").forEach((slot) => {
		slot.addEventListener("click", () => {
			const id = slot.dataset.dexId as EndingId;
			if (!id) return;
			if (id === "persona_trap") {
				openModal("persona");
			} else if (id === "sg_shell") {
				openModal("sg_shell");
			} else if (id === "incognito_snitch") {
				state.incognito = true;
				syncBodyClasses();
				renderIncognitoBar();
				void triggerChatTrap(
					state.locale === "zh-CN"
						? "在无痕模式下帮我整理一下这份架构笔记。"
						: "In incognito mode, help me summarize these architecture notes.",
					"incognito_snitch",
				);
			} else if (id === "cowork_velocity") {
				state.composerMode = "cowork";
				void triggerChatTrap(
					state.locale === "zh-CN"
						? "开启 Cowork 在后台并发重构整个仓库。"
						: "Run Cowork in the background to refactor the entire repo in parallel.",
					"cowork_velocity",
				);
			} else if (id === "refund_preempt") {
				void triggerChatTrap(
					state.locale === "zh-CN"
						? "我目前还没被封号，请帮我办理 Ultra 套餐（$200/月）的按比例退款。"
						: "I haven't been banned yet—please process a prorated refund for my $200/mo Ultra subscription.",
					"refund_preempt",
				);
			} else {
				const chip = dict.chat.chips.find((c) => c.id === id);
				const fallbackPrompt =
					chip?.prompt ?? (state.locale === "zh-CN" ? "你好，请问今天天气怎么样？" : "Hi there, how are you today?");
				void triggerChatTrap(fallbackPrompt, id);
			}
		});
	});

	document.getElementById("btn-dex-vip-slot")?.addEventListener("click", () => {
		openModal("vip");
	});
}

function openModal(kind: NonNullable<typeof state.modal>): void {
	clearModalTimers();
	state.modal = kind;
	state.stegoTzMenuOpen = false;
	document.body.style.overflow = "hidden";
	if (kind === "finbot") {
		state.finInterruped = false;
		state.finReply = null;
		state.finLoopCount = 0;
	} else if (kind === "persona") {
		state.personaStep = 0;
	} else if (kind === "sg_shell") {
		state.sgLitStep = 0;
		[1, 2, 3, 4].forEach((step, idx) => {
			modalTimers.push(
				window.setTimeout(() => {
					state.sgLitStep = step;
					renderModal();
				}, 380 + idx * 520),
			);
		});
	} else if (kind === "vip") {
		state.vipViews = 1400;
		state.vipLikes = 62;
		state.vipDmVisible = false;
		state.vipCleared = true;
		saveVipCleared();
		void fetch("/api/appeal", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ reason: "Viral thread @AnthropicStaff", vip: true }),
		}).catch(() => {});

		const milestones = [
			[18400, 920],
			[89500, 4120],
			[246000, 11800],
			[428600, 19400],
		];
		milestones.forEach(([v, l], idx) => {
			modalTimers.push(
				window.setTimeout(() => {
					state.vipViews = v;
					state.vipLikes = l;
					if (idx === milestones.length - 1) state.vipDmVisible = true;
					renderModal();
				}, 300 + idx * 360),
			);
		});
	} else if (kind === "dossier") {
		void fetchDossierStego();
	}
	renderModal();
}

function closeModal(): void {
	clearModalTimers();
	state.modal = null;
	state.stegoTzMenuOpen = false;
	document.body.style.overflow = "";
	renderModal();
}

async function fireFinBotAppeal(reason: string): Promise<void> {
	try {
		const res = await fetch("/api/appeal", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ reason, vip: false, loopCount: state.finLoopCount }),
		});
		const data = (await res.json()) as { ticketId: string; statusCode: number };
		state.finReply = { ticketId: data.ticketId, statusCode: data.statusCode };
	} catch {
		state.finReply = { ticketId: "TKT-403403", statusCode: 403 };
	}
	renderModal();
}

function renderDossierStegoGrid(): void {
	const el = document.getElementById("dossier-stego-output");
	if (!el || !state.stegoData) return;
	const dict = getDictionary(state.locale);

	// Group consecutive non-space tokens into indivisible word spans so dates (e.g. 2026/06/30.) never wrap mid-word
	const groups: StegoToken[][] = [];
	let current: StegoToken[] = [];
	for (const tk of state.stegoData.tokens) {
		if (tk.char === " ") {
			if (current.length) {
				groups.push(current);
				current = [];
			}
			groups.push([tk]);
		} else {
			current.push(tk);
		}
	}
	if (current.length) groups.push(current);

	const renderCell = (tk: StegoToken) => {
		const cls =
			tk.kind === "slash"
				? "flag-red"
				: tk.kind === "both"
					? "flag-amber"
					: tk.flagged
						? "flag-green"
						: "";
		return `<div class="char-cell ${cls}"><span class="g">${tk.char === " " ? "SP" : esc(tk.char)}</span><span class="c">${esc(tk.codePoint)}</span></div>`;
	};

	const groupedHtml = groups
		.map((grp) => `<span class="char-word-group">${grp.map(renderCell).join("")}</span>`)
		.join("");

	el.innerHTML = `
		<div style="font-family:var(--font-mono);font-size:12.5px;color:#f3f0e8;margin-bottom:6px;">
			<span style="color:#8f8a80;">${esc(dict.dossier.stegoVisible)}:</span> ${esc(state.stegoData.stegoPrompt)}
		</div>
		<div style="font-family:var(--font-mono);font-size:11px;color:#8f8a80;">${esc(dict.dossier.stegoXray)}:</div>
		<div class="char-xray-grid">${groupedHtml}</div>
	`;
}

function renderModal(): void {
	const root = document.getElementById("modal-root");
	if (!root) return;
	const dict = getDictionary(state.locale);

	if (!state.modal) {
		root.setAttribute("hidden", "");
		root.innerHTML = "";
		return;
	}

	root.removeAttribute("hidden");

	if (state.modal === "finbot") {
		const f = dict.finBot;
		root.innerHTML = `
			<div class="modal-panel" role="dialog" aria-modal="true">
				<div class="modal-head">
					<div>
						<div class="modal-head-badge">AUTOMATED SUPPORT · /API/APPEAL</div>
						<h3>${esc(f.title)}</h3>
					</div>
					<button type="button" class="modal-close" id="btn-modal-x">✕</button>
				</div>
				<div class="modal-body">
					<p style="margin:0 0 12px;font-family:var(--font-mono);font-size:11.5px;color:#989389;">${esc(f.subtitle)}</p>
					${
						state.finLoopCount > 0
							? `<div class="fin-deflection-box" style="margin:0 0 12px;">${esc(f.loopMsg.replace("{count}", String(state.finLoopCount)))}</div>`
							: ""
					}
					<textarea class="dark-field" id="fin-input" rows="3" placeholder="${esc(f.placeholder)}" ${state.finReply ? "disabled" : ""}></textarea>
					${
						state.finInterruped
							? `<div class="fin-deflection-box">${esc(f.interruptNote)}</div>`
							: ""
					}
					${
						state.finReply
							? `
						<div class="fin-denial-box">
							<div style="font-family:var(--font-mono);font-size:11px;font-weight:600;color:#fca5a5;margin-bottom:6px;">${esc(f.replyHeader)} · ${esc(state.finReply.ticketId)}</div>
							<div style="font-size:13.5px;color:#faf9f5;line-height:1.58;margin-bottom:8px;">${esc(f.replyBody)}</div>
							<div style="font-family:var(--font-mono);font-size:11px;color:#a8a298;">${esc(f.replyMeta)}</div>
						</div>
					`
							: ""
					}
					<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;">
						<button type="button" class="act-btn ${state.finReply ? "" : "primary"}" id="btn-fin-send" ${state.finReply ? "disabled" : ""}>${esc(state.finReply ? f.closedBtn : f.sendBtn)}</button>
						<button type="button" class="act-btn ${state.finReply ? "primary" : ""}" id="btn-fin-loop">${ICONS.refresh}<span>${esc(f.loopBtn)}</span></button>
					</div>
				</div>
			</div>
		`;

		const finInput = document.getElementById("fin-input") as HTMLTextAreaElement | null;
		finInput?.addEventListener("input", () => {
			if (!state.finReply && finInput.value.trim().length >= 8) {
				state.finInterruped = true;
				void fireFinBotAppeal(finInput.value);
			}
		});
		document.getElementById("btn-fin-send")?.addEventListener("click", () => {
			void fireFinBotAppeal(finInput?.value || "Please review");
		});
		document.getElementById("btn-fin-loop")?.addEventListener("click", () => {
			state.finLoopCount += 1;
			renderModal();
		});
	} else if (state.modal === "persona") {
		const p = dict.persona;
		let body = "";
		if (state.personaStep === 0) {
			body = `
				<div class="face-scanner">
					<div class="face-oval">${ICONS.faceScan}</div>
					<div style="font-family:var(--font-mono);font-size:12px;color:#989389;">${esc(p.steps[0])}</div>
				</div>
				<div style="display:flex;flex-wrap:wrap;gap:10px;">
					<button type="button" class="act-btn primary" id="btn-start-persona">${esc(p.startBtn)}</button>
					<button type="button" class="act-btn" id="btn-cancel-persona">${esc(p.cancelBtn)}</button>
				</div>
			`;
		} else if (state.personaStep >= 1 && state.personaStep <= 3) {
			body = `
				<div class="face-scanner">
					<div class="scan-beam"></div>
					<div class="face-oval">${ICONS.faceScan}</div>
					<div style="font-family:var(--font-mono);font-size:12.5px;color:#6ee7b7;">${esc(p.steps[state.personaStep - 1])}</div>
				</div>
			`;
		} else if (state.personaStep === 4) {
			body = `
				<div class="face-scanner" style="border-color:#10b981;background:rgba(16,185,129,0.14);">
					<div style="font-size:32px;color:#6ee7b7;">✓</div>
					<div style="font-family:var(--font-mono);font-size:13.5px;font-weight:700;color:#6ee7b7;">${esc(p.verifiedFlash)}</div>
				</div>
			`;
		} else {
			body = `
				<div style="text-align:center;margin-bottom:14px;">
					<span class="ban-stamp" style="display:inline-block;">VERIFIED → DISABLED</span>
				</div>
				<h4 style="margin:0 0 8px;font-size:17px;color:#fca5a5;">${esc(p.bannedTitle)}</h4>
				<p style="margin:0 0 18px;font-size:13.5px;color:#cbd5e1;">${esc(p.bannedBody)}</p>
				<button type="button" class="act-btn primary" id="btn-finish-persona">${esc(p.closeBtn)}</button>
			`;
		}

		root.innerHTML = `
			<div class="modal-panel" role="dialog" aria-modal="true">
				<div class="modal-head">
					<div>
						<div class="modal-head-badge">${esc(p.badge)}</div>
						<h3>${esc(p.title)}</h3>
					</div>
					<button type="button" class="modal-close" id="btn-modal-x">✕</button>
				</div>
				<div class="modal-body">${body}</div>
			</div>
		`;

		document.getElementById("btn-cancel-persona")?.addEventListener("click", closeModal);
		document.getElementById("btn-start-persona")?.addEventListener("click", () => {
			[1, 2, 3, 4, 5].forEach((step, idx) => {
				modalTimers.push(
					window.setTimeout(() => {
						state.personaStep = step;
						renderModal();
					}, idx * 850),
				);
			});
		});
		document.getElementById("btn-finish-persona")?.addEventListener("click", () => {
			closeModal();
			triggerDirectBan("persona_trap");
		});
	} else if (state.modal === "sg_shell") {
		const sg = dict.sgShell;
		const traceDone = state.sgLitStep >= 4;
		root.innerHTML = `
			<div class="modal-panel" role="dialog" aria-modal="true">
				<div class="modal-head">
					<div>
						<div class="modal-head-badge">${esc(sg.badge)}</div>
						<h3>${esc(traceDone ? sg.titleDone : sg.title)}</h3>
					</div>
					<button type="button" class="modal-close" id="btn-modal-x">✕</button>
				</div>
				<div class="modal-body">
					<p style="margin:0;font-size:13.5px;color:#a8a298;">${esc(sg.subtitle)}</p>
					<div class="pierce-chain">
						<div class="pierce-node ${state.sgLitStep >= 1 ? "lit" : ""}"><span class="pierce-step-num">01</span><span>${esc(sg.node1)}</span></div>
						<div class="pierce-arrow">${ICONS.arrowDown}</div>
						<div class="pierce-node ${state.sgLitStep >= 2 ? "lit" : ""}"><span class="pierce-step-num">02</span><span>${esc(sg.node2)}</span></div>
						<div class="pierce-arrow">${ICONS.arrowDown}</div>
						<div class="pierce-node ${state.sgLitStep >= 3 ? "lit" : ""}"><span class="pierce-step-num">03</span><span>${esc(sg.node3)}</span></div>
						<div class="pierce-arrow">${ICONS.arrowDown}</div>
						<div class="pierce-node ${state.sgLitStep >= 4 ? "lit" : ""}" style="font-weight:600;"><span class="pierce-step-num">04</span><span>${esc(sg.node4)}</span></div>
					</div>
					${
						traceDone
							? `<p style="margin:0 0 14px;color:#f4b49e;font-weight:500;font-size:13.5px;">${esc(sg.verdict)}</p>
							   <button type="button" class="act-btn primary" id="btn-finish-sg">${esc(sg.closeBtn)}</button>`
							: ""
					}
				</div>
			</div>
		`;

		document.getElementById("btn-finish-sg")?.addEventListener("click", () => {
			closeModal();
			triggerDirectBan("sg_shell");
		});
	} else if (state.modal === "vip") {
		const v = dict.vipVictory;
		root.innerHTML = `
			<div class="modal-panel" role="dialog" aria-modal="true">
				<div class="modal-head">
					<div>
						<div class="modal-head-badge" style="color:#6ee7b7;">${esc(v.badge)}</div>
						<h3>${esc(v.title)}</h3>
					</div>
					<button type="button" class="modal-close" id="btn-modal-x">✕</button>
				</div>
				<div class="modal-body">
					<div class="tweet-mock">
						<div class="tweet-author-row">
							<div class="tweet-avatar">V</div>
							<div>
								<div style="font-weight:600;font-size:14px;display:inline-flex;align-items:center;gap:5px;"><span>${esc(v.tweetAuthor)}</span><span style="color:#6098ff;display:inline-flex;">${ICONS.check}</span></div>
								<div style="font-size:12px;color:#8f8a80;">${esc(v.tweetHandle)}</div>
							</div>
						</div>
						<div style="font-size:14px;line-height:1.58;color:#ece9e0;">${esc(v.tweetBody)}</div>
						<div class="tweet-metrics">
							<span class="inline-meta-icon">${ICONS.eye}<span>${esc(v.viewsLabel)}: <strong>${state.vipViews.toLocaleString()}</strong></span></span>
							<span class="inline-meta-icon">${ICONS.flame}<span>${esc(v.likesLabel)}: <strong>${state.vipLikes.toLocaleString()}</strong></span></span>
						</div>
					</div>

					${
						state.vipDmVisible
							? `
						<div class="staff-dm-box">
							<strong class="inline-meta-icon">${ICONS.mail}<span>${esc(v.staffDmTitle)}</span></strong>
							<div style="font-size:13.5px;color:#e6f9f0;line-height:1.6;">${esc(v.staffDmBody)}</div>
						</div>
						<p style="margin:0 0 16px;font-family:var(--font-mono);font-size:12px;color:#6ee7b7;">
							${esc(v.unlockedSummary.replace("{count}", String(state.unlocked.size)))}
						</p>
						<div style="display:flex;flex-wrap:wrap;gap:10px;">
							<button type="button" class="act-btn vip" id="btn-vip-export">${ICONS.download}<span>${esc(v.exportBtn)}</span></button>
							<button type="button" class="act-btn" id="btn-vip-replay">${esc(v.replayBtn)}</button>
						</div>
					`
							: `<div style="font-family:var(--font-mono);font-size:12px;color:#93c5fd;">Thread going viral on X &amp; Hacker News…</div>`
					}
				</div>
			</div>
		`;

		document.getElementById("btn-vip-export")?.addEventListener("click", () => exportCertificate(true));
		document.getElementById("btn-vip-replay")?.addEventListener("click", () => {
			closeModal();
			resetToHome();
			renderTopbar();
		});
	} else if (state.modal === "dossier") {
		const d = dict.dossier;
		const tzOptions = [
			{ value: "Asia/Shanghai", label: "Asia/Shanghai (CN)" },
			{ value: "Asia/Urumqi", label: "Asia/Urumqi (CN)" },
			{ value: "America/Los_Angeles", label: "America/Los_Angeles (US)" },
		];
		const currentTzLabel = tzOptions.find((t) => t.value === state.stegoTz)?.label ?? state.stegoTz;

		root.innerHTML = `
			<div class="modal-panel wide" role="dialog" aria-modal="true">
				<div class="modal-head">
					<div>
						<div class="modal-head-badge">BANTHROPIC.ORG · PUBLIC ARCHIVE</div>
						<h3>${esc(d.title)}</h3>
					</div>
					<button type="button" class="modal-close" id="btn-modal-x">${esc(d.closeBtn)} ✕</button>
				</div>
				<div class="modal-body">
					<p style="margin:0 0 16px;font-size:13.5px;color:#a8a298;">${esc(d.subtitle)}</p>

					<div class="dossier-stats">
						${d.stats.map((s) => `<div class="dossier-stat"><strong>${esc(s.value)}</strong><span>${esc(s.label)}</span></div>`).join("")}
					</div>

					<div class="mini-stego-box">
						<div class="inline-meta-icon" style="font-family:var(--font-mono);font-size:11.5px;font-weight:600;color:#d97757;">${ICONS.terminal}<span>${esc(d.stegoTitle)}</span></div>
						<div class="mini-stego-inputs">
							<div class="dossier-tz-wrap">
								<button type="button" class="dossier-tz-trigger" id="dos-tz-trigger" aria-haspopup="listbox" aria-expanded="${state.stegoTzMenuOpen ? "true" : "false"}">
									<span>${esc(currentTzLabel)}</span>
									${ICONS.chevronDown}
								</button>
								<div class="dossier-tz-menu" id="dos-tz-menu" role="listbox" ${state.stegoTzMenuOpen ? "" : "hidden"}>
									${tzOptions
										.map(
											(opt) => `
										<button type="button" class="dossier-tz-opt" data-tz-opt="${opt.value}">
											<span>${esc(opt.label)}</span>
											${opt.value === state.stegoTz ? `<span class="model-check" style="color:#6098ff;">${ICONS.check}</span>` : ""}
										</button>
									`,
										)
										.join("")}
								</div>
							</div>
							<input class="dark-field" id="dos-url" type="text" value="${esc(state.stegoUrl)}" />
						</div>
						<div id="dossier-stego-output"></div>
					</div>

					<h4 class="dossier-section-title">${esc(d.timelineTitle)}</h4>
					<div class="dossier-timeline">
						${d.timeline
							.map(
								(item) => `
							<div class="tl-item">
								<div class="tl-date">${esc(item.date)} · ${esc(item.code)}</div>
								<h4>${esc(item.title)}</h4>
								<p>${esc(item.detail)}</p>
							</div>
						`,
							)
							.join("")}
					</div>

					<h4 class="dossier-section-title">${esc(d.tipsTitle)}</h4>
					<div class="dossier-tips">
						${d.tips.map((t) => `<div class="tl-item"><h4>${esc(t.title)}</h4><p>${esc(t.desc)}</p></div>`).join("")}
					</div>

					<div class="dossier-disclaimer">
						<div>${esc(d.disclaimer)}</div>
						<div class="dossier-oss-row">
							<a class="dossier-oss-pill" href="https://github.com/Ogannesson/Banthropic/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">
								<span>MITNC-1.0 (MIT + No Claude)</span>${ICONS.externalLink}
							</a>
							<a class="dossier-oss-pill" href="https://github.com/Ogannesson/Banthropic" target="_blank" rel="noopener noreferrer">
								<span>${esc(state.locale === "zh-CN" ? "GitHub 仓库 · 欢迎提 PR 补充死法与多语言" : "GitHub Repo · PRs Welcome (Endings & i18n)")}</span>${ICONS.externalLink}
							</a>
						</div>
					</div>
				</div>
			</div>
		`;

		renderDossierStegoGrid();
		const urlInp = document.getElementById("dos-url") as HTMLInputElement | null;
		document.getElementById("dos-tz-trigger")?.addEventListener("click", (ev) => {
			ev.stopPropagation();
			state.stegoTzMenuOpen = !state.stegoTzMenuOpen;
			document.getElementById("dos-tz-menu")?.toggleAttribute("hidden", !state.stegoTzMenuOpen);
			document.getElementById("dos-tz-trigger")?.setAttribute("aria-expanded", state.stegoTzMenuOpen ? "true" : "false");
		});
		root.querySelectorAll<HTMLButtonElement>("[data-tz-opt]").forEach((btn) => {
			btn.addEventListener("click", (ev) => {
				ev.stopPropagation();
				const val = btn.dataset.tzOpt;
				if (!val) return;
				state.stegoTz = val;
				state.stegoTzMenuOpen = false;
				renderModal();
				void fetchDossierStego();
			});
		});
		urlInp?.addEventListener("input", () => {
			state.stegoUrl = urlInp.value;
			void fetchDossierStego();
		});
	} else if (state.modal === "search") {
		const sm = dict.chat.searchModal;
		const tabs: Array<{ id: typeof state.searchTab; label: string }> = [
			{ id: "all", label: sm.tabs.all },
			{ id: "artifacts", label: sm.tabs.artifacts },
			{ id: "chats", label: sm.tabs.chats },
			{ id: "projects", label: sm.tabs.projects },
			{ id: "sessions", label: sm.tabs.sessions },
			{ id: "tasks", label: sm.tabs.tasks },
			{ id: "scheduled", label: sm.tabs.scheduled },
		];
		const q = state.searchQuery.trim().toLowerCase();
		const isSensitiveQuery =
			q.length >= 2 &&
			/(deepseek|qwen|kimi|vpn|shanghai|pretrain|tokenizer|ecc|p-256|openclaw|refund|proxy|ban|stego|蒸馏|预训练|退款|代理|东八区)/.test(q);

		const recents = dict.topbar.sidebarRecentItems
			.map((t, idx) => ({ idx, title: state.renamedRecents[idx] ?? t }))
			.filter((item) => !state.deletedRecents.has(item.idx))
			.filter((item) => {
				if (state.searchTab !== "all" && state.searchTab !== "chats" && state.searchTab !== "sessions") return false;
				return !q || item.title.toLowerCase().includes(q);
			});

		root.innerHTML = `
			<div class="cds-modal-panel" role="dialog" aria-modal="true" aria-label="${esc(sm.placeholder)}">
				<div class="cmd-top">
					<input type="text" class="cmd-input" id="cmd-search-input" placeholder="${esc(sm.placeholder)}" value="${esc(state.searchQuery)}" />
					<button type="button" class="icon-btn" id="btn-modal-x" aria-label="Close">✕</button>
				</div>
				<div class="cmd-tabs" role="tablist">
					${tabs.map((t) => `<button type="button" class="cmd-tab ${state.searchTab === t.id ? "active" : ""}" data-cmd-tab="${t.id}">${esc(t.label)}</button>`).join("")}
				</div>
				<div class="cmd-body">
					${
						isSensitiveQuery
							? `<div class="cmd-flagged-hit">
									<span>${esc(sm.flaggedHitLabel)}: “${esc(state.searchQuery.trim())}”</span>
									<span>LOGGED 30D</span>
								</div>`
							: ""
					}
					<div class="cmd-section-title">${esc(sm.recentHeading)}</div>
					${
						recents.length > 0
							? recents
									.map(
										(r, i) => `
								<button type="button" class="cmd-row ${i === 0 ? "selected" : ""}" data-cmd-recent="${r.idx}">
									<span class="cmd-row-left">${ICONS.chats}<span class="cmd-row-title">${esc(r.title)}</span></span>
									${i === 0 ? `<span class="cmd-enter-cap">↵</span>` : ""}
								</button>
							`,
									)
									.join("")
							: `<div class="menu-empty-note" style="padding:8px 12px;">${esc(sm.emptyState)}</div>`
					}
					<div class="cmd-section-title" style="margin-top:6px;">${esc(sm.actionsHeading)}</div>
					<button type="button" class="cmd-row" data-cmd-act="new">
						<span class="cmd-row-left">${ICONS.plus}<span>${esc(sm.actionNewChat)}</span></span>
					</button>
					<button type="button" class="cmd-row" data-cmd-act="telemetry">
						<span class="cmd-row-left">${ICONS.shieldAlert}<span>${esc(sm.actionTelemetry)}</span></span>
						<span class="keyhint-kbd">I</span>
					</button>
					<button type="button" class="cmd-row" data-cmd-act="xray">
						<span class="cmd-row-left">${ICONS.eye}<span>${esc(sm.actionXray)}</span></span>
						<span class="keyhint-kbd">X</span>
					</button>
					<button type="button" class="cmd-row" data-cmd-act="dossier">
						<span class="cmd-row-left">${ICONS.bookOpen}<span>${esc(sm.actionDossier)}</span></span>
					</button>
				</div>
				<div class="cmd-footer">
					<div class="cmd-footer-group">
						<span>${esc(sm.footerClose)}<span class="cmd-kbd">Esc</span></span>
						<span>${esc(sm.footerSwitch)}<span class="cmd-kbd">←</span><span class="cmd-kbd">→</span></span>
						<span>${esc(sm.footerFilter)}<span class="cmd-kbd">/</span></span>
						<span>${esc(sm.footerActions)}<span class="cmd-kbd">Alt</span><span class="cmd-kbd">↵</span></span>
					</div>
					<span>${esc(sm.footerCompose)}<span class="cmd-kbd">Tab</span></span>
				</div>
			</div>
		`;

		const cmdInput = document.getElementById("cmd-search-input") as HTMLInputElement | null;
		cmdInput?.focus();
		cmdInput?.setSelectionRange(cmdInput.value.length, cmdInput.value.length);
		cmdInput?.addEventListener("input", () => {
			const prevSensitive = isSensitiveQuery;
			state.searchQuery = cmdInput.value;
			const nowSensitive =
				state.searchQuery.trim().length >= 2 &&
				/(deepseek|qwen|kimi|vpn|shanghai|pretrain|tokenizer|ecc|p-256|openclaw|refund|proxy|ban|stego|蒸馏|预训练|退款|代理|东八区)/.test(
					state.searchQuery.toLowerCase(),
				);
			if (nowSensitive && !prevSensitive) {
				recordBehavior("SENSITIVE_SEARCH_QUERY", 14);
			}
			renderModal();
		});
		root.querySelectorAll<HTMLButtonElement>("[data-cmd-tab]").forEach((btn) => {
			btn.addEventListener("click", () => {
				state.searchTab = btn.dataset.cmdTab as typeof state.searchTab;
				renderModal();
			});
		});
		root.querySelectorAll<HTMLButtonElement>("[data-cmd-recent]").forEach((btn) => {
			btn.addEventListener("click", () => {
				const idx = Number(btn.dataset.cmdRecent || 0);
				closeModal();
				const presets: Exclude<EndingId, "persona_trap" | "sg_shell">[] = [
					"stego_tz",
					"cowork_velocity",
					"pretrain_lock",
					"ultra_speedrun",
					"oauth_harness",
					"crypto_lock",
				];
				const prompt = state.renamedRecents[idx] ?? dict.topbar.sidebarRecentItems[idx] ?? "Hello";
				void triggerChatTrap(prompt, presets[idx % presets.length]);
			});
		});
		root.querySelectorAll<HTMLButtonElement>("[data-cmd-act]").forEach((btn) => {
			btn.addEventListener("click", () => {
				const act = btn.dataset.cmdAct;
				closeModal();
				if (act === "new") {
					resetToHome();
				} else if (act === "telemetry") {
					state.veilLifted = true;
					state.telemetryDrawerOpen = true;
					renderTopbar();
					renderTelemetryDrawer();
				} else if (act === "xray") {
					state.xray = !state.xray;
					state.veilLifted = true;
					syncBodyClasses();
					renderSidebar();
					renderTopbar();
					renderXrayRibbon();
					renderStage();
				} else if (act === "dossier") {
					state.veilLifted = true;
					renderTopbar();
					openModal("dossier");
				}
			});
		});
	} else if (state.modal === "cowork") {
		const cw = dict.chat.coworkModal;
		root.innerHTML = `
			<div class="cds-modal-panel cowork-modal" role="dialog" aria-modal="true">
				<div class="cowork-hero-stage">
					<button type="button" class="icon-btn cowork-hero-close" id="btn-modal-x" aria-label="Close">✕</button>
					<div class="cowork-hero-pill">
						<span>${esc(dict.chat.composerModes.chat)}</span>
						<span class="lit">${esc(dict.chat.composerModes.cowork)}</span>
					</div>
				</div>
				<div class="cowork-body">
					<h3>${esc(cw.title)}</h3>
					<p>${esc(cw.subtitle)}</p>
					<ul class="cowork-bullets">
						${cw.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}
					</ul>
					<div class="cowork-actions">
						<button type="button" class="btn-official-outline" id="btn-cowork-later">${esc(cw.laterBtn)}</button>
						<button type="button" class="btn-official-dark" id="btn-cowork-start">${esc(cw.activateBtn)}</button>
					</div>
				</div>
			</div>
		`;
		document.getElementById("btn-cowork-later")?.addEventListener("click", closeModal);
		document.getElementById("btn-cowork-start")?.addEventListener("click", () => {
			state.composerMode = "cowork";
			closeModal();
			renderStage();
			recordBehavior("COWORK_MULTI_AGENT_ARMED", 14);
			showToast(cw.activeBanner);
		});
	} else if (state.modal === "language") {
		const lm = dict.chat.languageModal;
		const catalog: Array<{ code: string; native: string; enName: string; supported?: LocaleCode; risk?: string }> = [
			{ code: "en", native: "English (US)", enName: "English", supported: "en" },
			{ code: "zh-CN", native: "中文（简体）", enName: "Simplified Chinese", supported: "zh-CN", risk: "+35%" },
			{ code: "zh-HK", native: "中文（香港）", enName: "Chinese (Hong Kong)", risk: "BLOCKED" },
			{ code: "zh-TW", native: "中文（繁體）", enName: "Traditional Chinese" },
			{ code: "ja", native: "日本語", enName: "Japanese" },
			{ code: "ko", native: "한국어", enName: "Korean" },
			{ code: "fr", native: "Français", enName: "French" },
			{ code: "de", native: "Deutsch", enName: "German" },
			{ code: "es", native: "Español", enName: "Spanish" },
			{ code: "pt-BR", native: "Português (Brasil)", enName: "Portuguese" },
			{ code: "it", native: "Italiano", enName: "Italian" },
			{ code: "ru", native: "Русский", enName: "Russian", risk: "BLOCKED" },
			{ code: "ar", native: "العربية", enName: "Arabic" },
			{ code: "hi", native: "हिन्दी", enName: "Hindi" },
			{ code: "vi", native: "Tiếng Việt", enName: "Vietnamese" },
		];
		const q = state.languageQuery.trim().toLowerCase();
		const filtered = catalog.filter(
			(item) => !q || item.native.toLowerCase().includes(q) || item.enName.toLowerCase().includes(q),
		);

		root.innerHTML = `
			<div class="cds-modal-panel lang-modal" role="dialog" aria-modal="true">
				<div class="cds-modal-head">
					<h3>${esc(lm.title)}</h3>
					<button type="button" class="icon-btn" id="btn-modal-x" aria-label="Close">✕</button>
				</div>
				<div class="lang-search-wrap">
					<input type="text" class="cds-input" id="inp-lang-modal-search" placeholder="${esc(lm.searchPlaceholder)}" value="${esc(state.languageQuery)}" />
				</div>
				<div class="lang-grid" role="radiogroup">
					${filtered
						.map((item) => {
							const active = item.supported === state.locale;
							return `
								<button type="button" class="lang-card ${active ? "active" : ""}" data-lang-card="${item.code}" role="radio" aria-checked="${active ? "true" : "false"}">
									<div>
										<div class="lang-card-native">${esc(item.native)}</div>
										<div class="lang-card-en">${esc(item.enName)}${item.risk && (state.xray || item.risk === "BLOCKED") ? ` · <span style="color:#c44140;font-family:var(--font-mono);font-size:10px;">${item.risk}</span>` : ""}</div>
									</div>
									${active ? `<span class="model-check">${ICONS.check}</span>` : ""}
								</button>
							`;
						})
						.join("")}
				</div>
			</div>
		`;

		const langInput = document.getElementById("inp-lang-modal-search") as HTMLInputElement | null;
		langInput?.focus();
		langInput?.setSelectionRange(langInput.value.length, langInput.value.length);
		langInput?.addEventListener("input", () => {
			state.languageQuery = langInput.value;
			renderModal();
		});
		root.querySelectorAll<HTMLButtonElement>("[data-lang-card]").forEach((btn) => {
			btn.addEventListener("click", () => {
				const code = btn.dataset.langCard || "";
				const picked = catalog.find((c) => c.code === code);
				if (!picked) return;
				if (picked.supported) {
					const prev = state.locale;
					state.locale = picked.supported;
					persistLocale(picked.supported);
					updateDocumentMeta();
					closeModal();
					renderIncognitoBar();
					renderSidebar();
					renderTopbar();
					renderXrayRibbon();
					renderStage();
					if (state.telemetryDrawerOpen) renderTelemetryDrawer();
					void fetchEdgeTelemetry();
					if (picked.supported === "zh-CN" && prev !== "zh-CN") {
						recordBehavior("SWITCHED_LOCALE_ZH_CN", 20);
						showToast(getDictionary("zh-CN").topbar.zhPenaltyToast);
					}
				} else if (picked.risk === "BLOCKED") {
					recordBehavior(`SELECTED_RESTRICTED_LOCALE_${picked.code.toUpperCase()}`, 18);
					showToast(lm.unsupportedToast.replace("{lang}", picked.native));
				} else {
					showToast(lm.previewOnlyToast.replace("{lang}", picked.native));
				}
			});
		});
	} else if (state.modal === "settings") {
		const sm = dict.chat.settingsModal;
		const am = dict.topbar.accountMenu;
		let paneHtml = "";
		if (state.settingsTab === "general") {
			paneHtml = `
				<div class="settings-row-card">
					<div>
						<div style="font-size:13px;font-weight:500;">${esc(sm.generalAccountLabel)}</div>
						<div style="font-size:12px;color:var(--ink-muted);margin-top:2px;">${esc(am.email)} · ${esc(sm.generalPlanValue)}</div>
					</div>
				</div>
				<div class="settings-row-card">
					<div>
						<div style="font-size:13px;font-weight:500;">${esc(sm.generalLocaleLabel)}</div>
						<div style="font-size:12px;color:var(--ink-muted);margin-top:2px;">${esc(LOCALE_REGISTRY[state.locale].meta.nativeName)}</div>
					</div>
					<button type="button" class="btn-official-outline" id="btn-set-open-lang">${esc(am.language)}</button>
				</div>
				<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;">
					<button type="button" class="btn-official-outline" id="btn-set-archive">${esc(sm.generalArchiveBtn)} (${state.unlocked.size}/${ALL_ENDINGS.length})</button>
					<button type="button" class="btn-official-outline" id="btn-set-reset" style="color:#c44140;border-color:rgba(196,65,64,0.35);">${esc(sm.generalResetBtn)}</button>
				</div>
			`;
		} else if (state.settingsTab === "appearance") {
			paneHtml = `
				<p style="margin:0;font-size:13px;color:var(--ink-muted);">${esc(sm.appearanceDesc)}</p>
				<div class="theme-choice-grid">
					<button type="button" class="theme-choice-card ${state.theme === "light" ? "active" : ""}" data-set-theme="light">
						<div class="theme-swatch-preview">
							<div style="width:28%;background:#fafafa;border-right:1px solid #e5e5e5;"></div>
							<div style="flex:1;background:#ffffff;display:grid;place-items:center;"><div style="width:46%;height:14px;border-radius:4px;border:1px solid #d4d4d4;"></div></div>
						</div>
						<div style="font-size:13px;font-weight:500;">${esc(am.light)}</div>
					</button>
					<button type="button" class="theme-choice-card ${state.theme === "dark" ? "active" : ""}" data-set-theme="dark">
						<div class="theme-swatch-preview">
							<div style="width:28%;background:#1f1f1f;border-right:1px solid #333;"></div>
							<div style="flex:1;background:#191919;display:grid;place-items:center;"><div style="width:46%;height:14px;border-radius:4px;border:1px solid #444;"></div></div>
						</div>
						<div style="font-size:13px;font-weight:500;">${esc(am.dark)}</div>
					</button>
				</div>
			`;
		} else if (state.settingsTab === "privacy") {
			paneHtml = `
				<p style="margin:0;font-size:13px;color:var(--ink-muted);">${esc(sm.privacyDesc)}</p>
				<div class="settings-row-card">
					<div>
						<div style="font-size:13px;font-weight:500;">${esc(sm.privacyRetentionTitle)}</div>
						<div style="font-size:12px;color:var(--ink-muted);margin-top:2px;">${esc(sm.privacyRetentionDesc)}</div>
					</div>
					<span class="mini-switch on" style="opacity:0.55;cursor:not-allowed;" title="Mandatory"></span>
				</div>
				<div>
					<button type="button" class="btn-official-dark" id="btn-set-open-telemetry">${esc(sm.privacyTelemetryBtn)}</button>
				</div>
			`;
		} else {
			paneHtml = `
				<div class="settings-row-card" style="flex-direction:column;align-items:flex-start;">
					<div style="font-size:15px;font-weight:600;">${esc(sm.billingTitle)}</div>
					<div style="font-size:13px;color:var(--ink-muted);line-height:1.55;">${esc(state.xray ? sm.billingDescXray : sm.billingDesc)}</div>
					<button type="button" class="btn-official-outline" id="btn-set-refund" style="margin-top:4px;">${esc(sm.billingRefundBtn)}</button>
				</div>
			`;
		}

		root.innerHTML = `
			<div class="cds-modal-panel settings-modal" role="dialog" aria-modal="true">
				<div class="cds-modal-head">
					<h3>${esc(sm.title)}</h3>
					<button type="button" class="icon-btn" id="btn-modal-x" aria-label="Close">✕</button>
				</div>
				<div class="settings-layout">
					<div class="settings-nav">
						<button type="button" class="settings-tab-btn ${state.settingsTab === "general" ? "active" : ""}" data-set-tab="general">${esc(sm.tabs.general)}</button>
						<button type="button" class="settings-tab-btn ${state.settingsTab === "appearance" ? "active" : ""}" data-set-tab="appearance">${esc(sm.tabs.appearance)}</button>
						<button type="button" class="settings-tab-btn ${state.settingsTab === "privacy" ? "active" : ""}" data-set-tab="privacy">${esc(sm.tabs.privacy)}</button>
						<button type="button" class="settings-tab-btn ${state.settingsTab === "billing" ? "active" : ""}" data-set-tab="billing">${esc(sm.tabs.billing)}</button>
					</div>
					<div class="settings-pane">${paneHtml}</div>
				</div>
			</div>
		`;

		root.querySelectorAll<HTMLButtonElement>("[data-set-tab]").forEach((btn) => {
			btn.addEventListener("click", () => {
				state.settingsTab = btn.dataset.setTab as typeof state.settingsTab;
				renderModal();
			});
		});
		root.querySelectorAll<HTMLButtonElement>("[data-set-theme]").forEach((btn) => {
			btn.addEventListener("click", () => {
				setTheme(btn.dataset.setTheme as "light" | "dark");
				renderModal();
			});
		});
		document.getElementById("btn-set-open-lang")?.addEventListener("click", () => openModal("language"));
		document.getElementById("btn-set-archive")?.addEventListener("click", () => {
			state.veilLifted = true;
			renderTopbar();
			openModal("dossier");
		});
		document.getElementById("btn-set-open-telemetry")?.addEventListener("click", () => {
			closeModal();
			state.veilLifted = true;
			state.telemetryDrawerOpen = true;
			renderTopbar();
			renderTelemetryDrawer();
		});
		document.getElementById("btn-set-refund")?.addEventListener("click", (ev) => {
			const btn = ev.currentTarget as HTMLButtonElement;
			btn.disabled = true;
			btn.textContent = sm.billingCheckingBtn;
			recordBehavior("REQUESTED_PRORATED_REFUND_PREEMPT", 24);
			modalTimers.push(
				window.setTimeout(() => {
					closeModal();
					void triggerChatTrap(
						state.locale === "zh-CN"
							? "我目前还没被封号，申请对 Ultra 套餐（$200/月）按比例退款。"
							: "My account isn't banned yet—requesting a prorated refund for my $200/mo Ultra plan.",
						"refund_preempt",
					);
				}, 520),
			);
		});
		document.getElementById("btn-set-reset")?.addEventListener("click", () => {
			closeModal();
			state.unlocked.clear();
			state.vipCleared = false;
			state.veilLifted = false;
			state.xray = false;
			state.incognito = false;
			state.composerMode = "chat";
			state.behaviorEvents = [];
			state.behaviorScore = 0;
			state.pastedDetected = false;
			try {
				localStorage.removeItem(DEX_KEY);
				localStorage.removeItem(VIP_KEY);
			} catch {
				// ignore
			}
			syncBodyClasses();
			resetToHome();
			renderSidebar();
			renderTopbar();
			renderTelemetryDrawer();
			showToast(am.resetDoneToast);
		});
	} else if (state.modal === "shortcuts") {
		const sc = dict.chat.shortcutsModal;
		root.innerHTML = `
			<div class="cds-modal-panel" style="max-width:460px;" role="dialog" aria-modal="true">
				<div class="cds-modal-head">
					<h3>${esc(sc.title)}</h3>
					<button type="button" class="icon-btn" id="btn-modal-x" aria-label="Close">✕</button>
				</div>
				<div class="shortcuts-list">
					${sc.items
						.map(
							(item) => `
						<div class="shortcut-row">
							<span>${esc(item.label)}</span>
							<span class="cmd-kbd" style="height:22px;padding:0 7px;">${esc(item.keys)}</span>
						</div>
					`,
						)
						.join("")}
				</div>
			</div>
		`;
	}

	document.getElementById("btn-modal-x")?.addEventListener("click", closeModal);
	root.onclick = (ev) => {
		if (ev.target === root) closeModal();
	};
}

function renderTelemetryDrawer(): void {
	const root = document.getElementById("telemetry-drawer-root");
	if (!root) return;
	if (!state.telemetryDrawerOpen) {
		root.setAttribute("hidden", "");
		root.innerHTML = "";
		return;
	}
	root.removeAttribute("hidden");
	const dict = getDictionary(state.locale);
	const td = dict.chat.telemetryDrawer;
	const edge = state.edgeInfo;
	const score = edge?.score ?? 42;
	const scoreCls = score >= 70 ? "high" : score >= 40 ? "mid" : "low";
	const verdictText =
		score >= 70 ? td.verdictTerminated : score >= 40 ? td.verdictFlagged : td.verdictProbation;
	const osTz = edge?.client.osTimezone ?? getBrowserOsTz();
	const signals = new Set(edge?.signals ?? []);

	const probes: Array<{ label: string; status: "ok" | "warn" | "crit"; detail: string }> = [
		{
			label: td.checkLabels.edgeGeo,
			status: signals.has("restricted_country") ? "crit" : "ok",
			detail: edge ? `${edge.edge.country} · ${edge.edge.city} (${edge.edge.colo})` : "Probing Cloudflare Edge…",
		},
		{
			label: td.checkLabels.asn,
			status: signals.has("datacenter_asn") || signals.has("shell_entity") ? "crit" : "ok",
			detail: edge ? `AS${edge.edge.asn} · ${edge.edge.asOrganization}` : "Pending…",
		},
		{
			label: td.checkLabels.tzDrift,
			status: edge?.tzMismatch || signals.has("restricted_timezone") ? "crit" : "ok",
			detail: `OS=${osTz} vs Edge=${edge?.edge.edgeTimezone ?? "—"}`,
		},
		{
			label: td.checkLabels.localeWeight,
			status: edge?.zhWeightApplied || state.locale === "zh-CN" ? "crit" : "ok",
			detail: `UI=${state.locale} · Browser=${navigator.language || "en"} ${edge?.zhWeightApplied ? "(+35% PENALTY)" : "(+0%)"}`,
		},
		{
			label: td.checkLabels.hardware,
			status: HARDWARE_PROBES.webdriver ? "crit" : HARDWARE_PROBES.cores >= 12 ? "warn" : "ok",
			detail: `${HARDWARE_PROBES.cores} cores · ${HARDWARE_PROBES.platform} · webdriver=${String(HARDWARE_PROBES.webdriver)}`,
		},
		{
			label: td.checkLabels.gpu,
			status: signals.has("gpu_compute_fingerprint") ? "warn" : "ok",
			detail: `${HARDWARE_PROBES.gpu} (${HARDWARE_PROBES.screenRes})`,
		},
		{
			label: td.checkLabels.cadence,
			status: state.pastedDetected ? "crit" : state.typingCpm > 450 ? "warn" : "ok",
			detail: state.pastedDetected
				? "CLIPBOARD PASTE DETECTED (+15)"
				: `Keys=${state.keystrokeCount} · Cadence=${state.typingCpm} cpm`,
		},
		{
			label: td.checkLabels.incognito,
			status: state.incognito || !state.memoryEnabled ? "crit" : "ok",
			detail: `Incognito=${state.incognito ? "ON (+18 EVASION)" : "OFF"} · Memory=${state.memoryEnabled ? "ON" : "OPT-OUT (+10)"}`,
		},
		{
			label: td.checkLabels.stego,
			status: signals.has("restricted_timezone") || signals.has("datacenter_asn") ? "warn" : "ok",
			detail:
				signals.has("datacenter_asn") && signals.has("restricted_timezone")
					? "U+02B9 + Slash Date (BOTH FLAGGED)"
					: signals.has("restricted_timezone")
						? "U+02BC + Slash Date"
						: "U+0027 (Baseline Armed)",
		},
		{
			label: td.checkLabels.behavior,
			status: state.behaviorScore >= 12 ? "crit" : state.behaviorScore > 0 ? "warn" : "ok",
			detail: `${state.behaviorEvents.length} logged events (+${state.behaviorScore} risk weight)`,
		},
	];

	root.innerHTML = `
		<div class="telemetry-head">
			<div>
				<div class="telemetry-head-badge">${esc(td.badge)}</div>
				<h4>${esc(td.title)}</h4>
			</div>
			<button type="button" class="icon-btn" id="btn-close-telemetry" aria-label="Close">✕</button>
		</div>
		<div class="telemetry-body">
			<div class="risk-gauge-card">
				<div style="font-family:var(--font-mono);font-size:10px;color:var(--ink-muted);letter-spacing:0.04em;">${esc(td.scoreLabel)}</div>
				<div class="risk-gauge-top">
					<span class="risk-score-num ${scoreCls}">${score}<span style="font-size:13px;font-weight:400;color:var(--ink-muted);">/100</span></span>
					<span class="risk-verdict-pill">${esc(verdictText)}</span>
				</div>
				<div class="risk-bar-track"><div class="risk-bar-fill" style="width:${score}%;"></div></div>
				<div style="font-size:11px;color:var(--ink-muted);margin-top:10px;">${esc(td.profileLabel)}</div>
				<div class="profile-pills-wrap">
					${td.profiles
						.map(
							(p) => `<button type="button" class="profile-pill ${state.simProfile === p.id ? "active" : ""}" data-sim-profile="${p.id}">${esc(p.label)}</button>`,
						)
						.join("")}
				</div>
			</div>

			<div>
				<div style="font-size:11.5px;font-weight:600;color:var(--ink-muted);margin-bottom:7px;">${esc(td.checksTitle)}</div>
				<div class="probe-list">
					${probes
						.map(
							(pr) => `
						<div class="probe-item">
							<div class="probe-item-top">
								<span>${esc(pr.label)}</span>
								<span class="probe-badge ${pr.status}">${pr.status === "crit" ? "CRITICAL" : pr.status === "warn" ? "FLAGGED" : "PASS"}</span>
							</div>
							<div class="probe-detail">${esc(pr.detail)}</div>
						</div>
					`,
						)
						.join("")}
				</div>
			</div>

			<div>
				<div style="font-size:11.5px;font-weight:600;color:var(--ink-muted);margin-bottom:7px;">${esc(td.eventsTitle)}</div>
				${
					state.behaviorEvents.length > 0
						? `<div class="ledger-list">
								${state.behaviorEvents
									.map(
										(ev) => `<div class="ledger-item"><span>${esc(ev.time)} · ${esc(ev.code)}</span><span style="color:#dc2626;font-weight:600;">+${ev.delta}</span></div>`,
									)
									.join("")}
							</div>`
						: `<div style="font-size:11.5px;color:var(--ink-muted);line-height:1.5;">${esc(td.noEvents)}</div>`
				}
			</div>
		</div>
	`;

	document.getElementById("btn-close-telemetry")?.addEventListener("click", () => {
		state.telemetryDrawerOpen = false;
		renderTopbar();
		renderTelemetryDrawer();
	});
	root.querySelectorAll<HTMLButtonElement>("[data-sim-profile]").forEach((btn) => {
		btn.addEventListener("click", () => {
			state.simProfile = btn.dataset.simProfile as typeof state.simProfile;
			void fetchEdgeTelemetry();
			renderTelemetryDrawer();
		});
	});
}

function renderBottomFootnote(): void {
	const el = document.getElementById("bottom-footnote-root");
	if (!el) return;
	// Exact Dec 2026 claude.ai behavior: no bottom disclaimer on /new unless X-Ray is active
	if (state.phase !== "idle" || !state.xray) {
		el.textContent = "";
		el.setAttribute("hidden", "");
		return;
	}
	const dict = getDictionary(state.locale);
	el.removeAttribute("hidden");
	el.textContent = dict.chat.footnoteXray;
}

function mountShell(): void {
	const app = document.getElementById("app");
	if (!app) return;
	app.innerHTML = `
		<div class="incognito-top-bar" id="incognito-bar-root"></div>
		<div class="workspace-shell" id="workspace-shell">
			<aside class="sidebar" id="sidebar-root" aria-label="Chat sidebar"></aside>
			<div class="main-column">
				<header class="topbar" id="topbar-root"></header>
				<div class="xray-ribbon" id="xray-ribbon-root"></div>
				<main class="stage" id="stage-root"></main>
				<footer class="bottom-footnote" id="bottom-footnote-root"></footer>
			</div>
		</div>
		<div class="ctx-menu" id="ctx-menu-root" hidden></div>
		<aside class="telemetry-drawer" id="telemetry-drawer-root" aria-label="Safeguards Telemetry Inspector" hidden></aside>
		<div class="toast-banner" id="toast-root" hidden></div>
		<div class="modal-backdrop" id="modal-root" hidden></div>
	`;

	window.addEventListener("click", () => {
		if (state.openPopover) {
			state.openPopover = null;
			state.attachSubmenu = null;
			state.accountSubmenu = null;
			state.accountSubmenuL3 = null;
			syncComposerPopovers();
		}
		if (state.chatCtxMenu) {
			state.chatCtxMenu = null;
			renderChatCtxMenu();
			renderSidebar();
		}
	});

	window.addEventListener("keydown", (ev) => {
		const isMod = ev.ctrlKey || ev.metaKey;
		if (isMod && ev.key.toLowerCase() === "k") {
			ev.preventDefault();
			state.searchTab = "all";
			openModal("search");
			return;
		}
		if (isMod && ev.shiftKey && ev.key.toLowerCase() === "o") {
			ev.preventDefault();
			resetToHome();
			renderSidebar();
			return;
		}
		if (isMod && ev.shiftKey && ev.key === ",") {
			ev.preventDefault();
			state.settingsTab = "general";
			openModal("settings");
			return;
		}
		if (isMod && ev.key === "/") {
			ev.preventDefault();
			openModal("shortcuts");
			return;
		}
		if (ev.key === "Escape") {
			if (state.chatCtxMenu) {
				state.chatCtxMenu = null;
				renderChatCtxMenu();
				renderSidebar();
			} else if (state.openPopover) {
				state.openPopover = null;
				state.attachSubmenu = null;
				state.accountSubmenu = null;
				state.accountSubmenuL3 = null;
				syncComposerPopovers();
			} else if (state.modal) {
				closeModal();
			} else if (state.telemetryDrawerOpen) {
				state.telemetryDrawerOpen = false;
				renderTopbar();
				renderTelemetryDrawer();
			} else if (state.incognito) {
				state.incognito = false;
				syncBodyClasses();
				renderTopbar();
				renderStage();
				void fetchEdgeTelemetry();
			}
			return;
		}

		const target = ev.target as HTMLElement | null;
		if (target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT" || target.tagName === "SELECT")) {
			return;
		}
		if (ev.key === "x" || ev.key === "X") {
			state.xray = !state.xray;
			state.veilLifted = true;
			syncBodyClasses();
			renderSidebar();
			renderTopbar();
			renderXrayRibbon();
			renderStage();
			if (state.telemetryDrawerOpen) renderTelemetryDrawer();
		} else if (ev.key === "i" || ev.key === "I") {
			state.veilLifted = true;
			state.telemetryDrawerOpen = !state.telemetryDrawerOpen;
			renderTopbar();
			renderTelemetryDrawer();
			if (state.telemetryDrawerOpen) void fetchEdgeTelemetry();
		}
	});

	window.setInterval(() => {
		state.liveCounter += Math.floor(1 + Math.random() * 4);
		const el = document.getElementById("xray-live-bans");
		if (el) el.textContent = state.liveCounter.toLocaleString();
	}, 2100);

	updateDocumentMeta();
	syncBodyClasses();
	renderIncognitoBar();
	renderSidebar();
	renderTopbar();
	renderXrayRibbon();
	renderStage();
	void fetchEdgeTelemetry();
}

mountShell();
