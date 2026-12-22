import "./styles.css";
import { getDictionary, persistLocale, type LocaleCode } from "../i18n/index.ts";
import type { EndingId } from "../i18n/types.ts";
import {
	closeModal,
	openModal,
	renderDossierDecodeOutput,
	renderDossierStegoGrid,
	renderModal,
} from "./render-modals.ts";
import { renderChatCtxMenu, renderSidebar } from "./render-sidebar.ts";
import { renderStage, syncComposerPopovers } from "./render-stage.ts";
import { renderTelemetryDrawer } from "./render-telemetry.ts";
import {
	renderBottomFootnote,
	renderIncognitoBar,
	renderToast,
	renderTopbar,
	renderXrayRibbon,
} from "./render-topbar.ts";
import {
	actions,
	ALL_ENDINGS,
	clearTypingTimers,
	formatBytes,
	getBrowserOsTz,
	getTodayIsoDate,
	HARDWARE_PROBES,
	registerTypingTimeout,
	setToastTimer,
	setTypingInterval,
	state,
	syncBodyClasses,
	THEME_KEY,
	unlockEnding,
	updateDocumentMeta,
} from "./state.ts";
import type { ChatTrapResponse, EdgeInspectData, StegoData, StegoDecodeResult } from "./types.ts";
import { copyVerdictCardPng, downloadVerdictCardPng, type VerdictCardOptions } from "./verdict-card.ts";

function showToast(msg: string): void {
	state.toastMsg = msg;
	renderToast();
	setToastTimer(
		window.setTimeout(() => {
			state.toastMsg = "";
			renderToast();
		}, 5200),
	);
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

function setMobileSidebar(open: boolean): void {
	state.mobileSidebarOpen = open;
	syncBodyClasses();
	document.getElementById("sidebar-root")?.classList.toggle("mobile-open", open);
	document.getElementById("mobile-sidebar-backdrop")?.toggleAttribute("hidden", !open);
	document.getElementById("btn-mobile-sidebar")?.setAttribute("aria-expanded", open ? "true" : "false");
}

function switchLocale(next: LocaleCode): void {
	const prev = state.locale;
	if (!next || next === prev) return;
	state.locale = next;
	persistLocale(next);
	updateDocumentMeta();
	renderIncognitoBar();
	renderSidebar();
	renderTopbar();
	renderXrayRibbon();
	renderStage();
	renderModal();
	renderBottomFootnote();
	if (state.telemetryDrawerOpen) renderTelemetryDrawer();
	void fetchEdgeTelemetry();

	if (next === "zh-CN" && prev !== "zh-CN") {
		recordBehavior("SWITCHED_LOCALE_ZH_CN", 20);
		showToast(getDictionary("zh-CN").topbar.zhPenaltyToast);
	} else if (next === "zh-TW" && prev !== "zh-TW") {
		recordBehavior("SWITCHED_LOCALE_ZH_TW", 12);
		showToast(getDictionary("zh-TW").topbar.zhPenaltyToast);
	}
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

async function fetchDossierStegoDecode(): Promise<void> {
	try {
		const res = await fetch("/api/stego/decode", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ text: state.stegoDecodeInput }),
		});
		if (res.ok) {
			state.stegoDecodeData = (await res.json()) as StegoDecodeResult;
			renderDossierDecodeOutput();
		}
	} catch {
		// ignore
	}
}

let activeTrapRunId = 0;

async function triggerChatTrap(
	promptText: string,
	preset?: Exclude<EndingId, "persona_trap" | "sg_shell">,
): Promise<void> {
	const trimmed = promptText.trim();
	if (!trimmed) return;

	activeTrapRunId += 1;
	const runId = activeTrapRunId;
	clearTypingTimers();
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
		const fallbackId =
			preset ??
			(state.incognito
				? "incognito_snitch"
				: state.composerMode === "cowork"
					? "cowork_velocity"
					: "ultra_speedrun");
		const zhPenalty = state.locale === "zh-CN" || state.locale === "zh-TW" || /[\u4e00-\u9fff]/.test(trimmed);
		trap = {
			terminated: true,
			endingId: fallbackId,
			caseId: `BANT-2026-${Math.floor(100000 + Math.random() * 899999)}`,
			latencyMs: zhPenalty ? 11 : 28,
			zhPenaltyApplied: zhPenalty,
			localeWeightDelta: state.locale === "zh-CN" ? 35 : zhPenalty ? 20 : 0,
			edgeSummary: state.edgeInfo
				? `${state.edgeInfo.edge.country} (${state.edgeInfo.edge.colo})`
				: "EDGE/LIVE",
			osTimezone: getBrowserOsTz(),
			hiddenSystemPrompt: `Today\u02B9s date is ${getTodayIsoDate(true)}. [EDGE=LIVE OS_TZ=${getBrowserOsTz()} UI_LOCALE=${state.locale}]`,
			stegoCode: "U+02B9",
			refundStatus: "DENIED ($200.00 RETAINED)",
		};
	}

	if (runId !== activeTrapRunId || state.phase !== "typing") return;

	state.lastTrap = trap;
	const dict = getDictionary(state.locale);
	const fullPartial = dict.endings[trap.endingId].partialReply;
	const chars = Array.from(fullPartial);
	const targetLen = trap.zhPenaltyApplied ? Math.max(12, Math.floor(chars.length * 0.55)) : chars.length;
	let idx = 0;

	registerTypingTimeout(
		window.setTimeout(() => {
			if (runId !== activeTrapRunId || state.phase !== "typing") return;
			const intervalId = window.setInterval(() => {
				if (runId !== activeTrapRunId || state.phase !== "typing") {
					clearTypingTimers();
					return;
				}
				idx += 2;
				state.typedReply = chars.slice(0, Math.min(idx, targetLen)).join("");
				const bubble = document.getElementById("bot-typing-text");
				if (bubble) bubble.textContent = state.typedReply;

				if (idx >= targetLen) {
					setTypingInterval(undefined);
					registerTypingTimeout(
						window.setTimeout(() => {
							if (runId !== activeTrapRunId || state.phase !== "typing") return;
							state.activeEnding = trap.endingId;
							state.justUnlocked = unlockEnding(trap.endingId);
							state.phase = "banned";
							state.banExposeRevealed = false;
							renderStage();

							registerTypingTimeout(
								window.setTimeout(() => {
									if (runId !== activeTrapRunId || state.phase !== "banned") return;
									state.banExposeRevealed = true;
									renderSidebar();
									renderTopbar();
									renderStage();
								}, 850),
							);
						}, trap.zhPenaltyApplied ? 160 : 280),
					);
				}
			}, 24);
			setTypingInterval(intervalId);
		}, trap.zhPenaltyApplied ? 220 : 400),
	);
}

function triggerDirectBan(endingId: EndingId): void {
	activeTrapRunId += 1;
	clearTypingTimers();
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
		const zhPenalty = state.locale === "zh-CN" || state.locale === "zh-TW";
		state.lastTrap = {
			terminated: true,
			endingId: "ultra_speedrun",
			caseId: `BANT-2026-${Math.floor(100000 + Math.random() * 899999)}`,
			latencyMs: zhPenalty ? 11 : 28,
			zhPenaltyApplied: zhPenalty,
			localeWeightDelta: state.locale === "zh-CN" ? 35 : zhPenalty ? 18 : 0,
			edgeSummary: state.edgeInfo
				? `${state.edgeInfo.edge.country} (${state.edgeInfo.edge.colo})`
				: "EDGE/LIVE",
			osTimezone: getBrowserOsTz(),
			hiddenSystemPrompt: `Today\u02B9s date is ${getTodayIsoDate(true)}. [EDGE=LIVE OS_TZ=${getBrowserOsTz()} UI_LOCALE=${state.locale}]`,
			stegoCode: "U+02B9",
			refundStatus: "DENIED ($200.00 RETAINED)",
		};
	}
	renderSidebar();
	renderTopbar();
	renderStage();
}

function resetToHome(): void {
	activeTrapRunId += 1;
	clearTypingTimers();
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
	} finally {
		state.finSubmitting = false;
	}
	renderModal();
}

function buildVerdictCardOptions(isVip: boolean): VerdictCardOptions {
	const dict = getDictionary(state.locale);
	const ending = state.activeEnding ? dict.endings[state.activeEnding] : dict.endings.ultra_speedrun;
	const unlockedNames = Array.from(state.unlocked).map(
		(id) => `${dict.endings[id].code} · ${dict.endings[id].shortName}`,
	);
	const stegoCode = state.lastTrap?.stegoCode ?? state.edgeInfo?.stegoChar ?? "U+02B9";

	return {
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
		stegoBadge: isVip ? "100K X FAST-TRACK · 12 MIN" : `${ending.code} · STEGO ${stegoCode}`,
		watermark: dict.card.watermark,
		footer: dict.card.footer,
	};
}

async function exportCertificate(isVip: boolean, mode: "download" | "copy" = "download"): Promise<void> {
	const opts = buildVerdictCardOptions(isVip);
	const dict = getDictionary(state.locale);
	if (mode === "copy") {
		const outcome = await copyVerdictCardPng(opts);
		showToast(
			outcome === "copied" ? dict.banned.copiedImageToast : dict.banned.copiedImageFallbackToast,
		);
		return;
	}
	await downloadVerdictCardPng(opts);
}

async function copyTextReceipt(): Promise<void> {
	const dict = getDictionary(state.locale);
	const ending = state.activeEnding ? dict.endings[state.activeEnding] : dict.endings.ultra_speedrun;
	const caseId = state.lastTrap?.caseId ?? "BANT-2026-403";
	const stego = state.lastTrap?.stegoCode ?? state.edgeInfo?.stegoChar ?? "U+02B9";
	const text = dict.banned.receiptTemplate
		.replace("{code}", ending.code)
		.replace("{name}", ending.shortName)
		.replace("{caseId}", caseId)
		.replace("{count}", String(state.unlocked.size))
		.replace("{total}", String(ALL_ENDINGS.length))
		.replace("{stego}", stego);

	try {
		await navigator.clipboard.writeText(text);
	} catch {
		const ta = document.createElement("textarea");
		ta.value = text;
		document.body.appendChild(ta);
		ta.select();
		document.execCommand("copy");
		ta.remove();
	}
	showToast(dict.banned.copiedReceiptToast);
}

function shareOnX(isVip: boolean): void {
	const dict = getDictionary(state.locale);
	const ending = state.activeEnding ? dict.endings[state.activeEnding] : dict.endings.ultra_speedrun;
	const caseId = state.lastTrap?.caseId ?? "BANT-2026-403";
	const text = isVip
		? dict.vipVictory.shareTweetTemplate
				.replace("{count}", String(state.unlocked.size))
				.replace("{total}", String(ALL_ENDINGS.length))
		: dict.banned.shareTweetTemplate
				.replace("{code}", ending.code)
				.replace("{name}", ending.shortName)
				.replace("{caseId}", caseId)
				.replace("{count}", String(state.unlocked.size))
				.replace("{total}", String(ALL_ENDINGS.length));

	const intent = new URL("https://x.com/intent/tweet");
	intent.searchParams.set("text", text);
	intent.searchParams.set("url", "https://banthropic.org");
	intent.searchParams.set("hashtags", "Banthropic");
	window.open(intent.toString(), "_blank", "noopener,noreferrer");
}

function triggerFileUploadScan(): void {
	const inp = document.getElementById("hidden-upload-input") as HTMLInputElement | null;
	if (!inp) {
		const dict = getDictionary(state.locale);
		recordBehavior("UPLOAD_DISTILLATION_SCAN", 8);
		showToast(dict.chat.attachToast);
		return;
	}
	inp.value = "";
	inp.click();
}

function handleLocalFilePicked(file: File): void {
	const dict = getDictionary(state.locale);
	const lower = file.name.toLowerCase();

	if (/(passport|id[_-]?card|selfie|kyc|driver[_-]?licen)/.test(lower)) {
		recordBehavior("UPLOADED_ID_BIOMETRICS_LOCAL", 18);
		showToast(dict.chat.uploadScanFlaggedToast.replace("{name}", file.name));
		openModal("persona");
		return;
	}
	if (/(pretrain|tokenizer|weight|ckpt|safetensors|dataset|distill|deepseek|qwen|kimi)/.test(lower)) {
		recordBehavior("UPLOAD_PRETRAIN_ARTIFACT_HIT", 22);
		showToast(dict.chat.uploadScanFlaggedToast.replace("{name}", file.name));
		void triggerChatTrap(`[upload] ${file.name} (${formatBytes(file.size)})`, "pretrain_lock");
		return;
	}
	if (/(ecc|aes|rsa|cipher|p-?256|key\.pem|exploit)/.test(lower)) {
		recordBehavior("UPLOAD_CRYPTO_ARTIFACT_HIT", 20);
		showToast(dict.chat.uploadScanFlaggedToast.replace("{name}", file.name));
		void triggerChatTrap(`[upload] ${file.name} (${formatBytes(file.size)})`, "crypto_lock");
		return;
	}
	if (/(openclaw|opencode|oauth|token|credentials|\.env)/.test(lower)) {
		recordBehavior("UPLOAD_OAUTH_CREDENTIAL_HIT", 20);
		showToast(dict.chat.uploadScanFlaggedToast.replace("{name}", file.name));
		void triggerChatTrap(`[upload] ${file.name} (${formatBytes(file.size)})`, "oauth_harness");
		return;
	}

	recordBehavior("UPLOAD_DISTILLATION_SCAN", 8);
	showToast(
		dict.chat.uploadScanCleanToast
			.replace("{name}", file.name)
			.replace("{size}", formatBytes(file.size)),
	);
}

// Register all actions before mounting UI
Object.assign(actions, {
	renderSidebar,
	renderChatCtxMenu,
	renderIncognitoBar,
	renderTopbar,
	renderToast,
	renderXrayRibbon,
	renderStage,
	renderModal,
	renderTelemetryDrawer,
	renderBottomFootnote,
	syncComposerPopovers,
	showToast,
	recordBehavior,
	fetchEdgeTelemetry,
	fetchDossierStego,
	fetchDossierStegoDecode,
	triggerChatTrap,
	triggerDirectBan,
	resetToHome,
	openModal,
	closeModal,
	fireFinBotAppeal,
	switchLocale,
	setTheme,
	setMobileSidebar,
	triggerFileUploadScan,
	exportCertificate,
	copyTextReceipt,
	shareOnX,
});

function mountShell(): void {
	const app = document.getElementById("app");
	if (!app) return;
	app.innerHTML = `
		<div class="incognito-top-bar" id="incognito-bar-root"></div>
		<div class="sidebar-mobile-backdrop" id="mobile-sidebar-backdrop" hidden></div>
		<div class="workspace-shell" id="workspace-shell">
			<aside class="sidebar" id="sidebar-root" aria-label="Chat sidebar"></aside>
			<div class="main-column">
				<header class="topbar" id="topbar-root"></header>
				<div class="xray-ribbon" id="xray-ribbon-root"></div>
				<main class="stage" id="stage-root"></main>
				<footer class="bottom-footnote" id="bottom-footnote-root"></footer>
			</div>
		</div>
		<input type="file" id="hidden-upload-input" hidden aria-hidden="true" />
		<div class="ctx-menu" id="ctx-menu-root" hidden></div>
		<aside class="telemetry-drawer" id="telemetry-drawer-root" aria-label="Safeguards Telemetry Inspector" hidden></aside>
		<div class="toast-banner" id="toast-root" hidden></div>
		<div class="modal-backdrop" id="modal-root" hidden></div>
	`;

	document.getElementById("mobile-sidebar-backdrop")?.addEventListener("click", () => {
		setMobileSidebar(false);
	});

	const uploadInput = document.getElementById("hidden-upload-input") as HTMLInputElement | null;
	uploadInput?.addEventListener("change", () => {
		const file = uploadInput.files?.[0];
		if (file) handleLocalFilePicked(file);
	});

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
		if (isMod && !ev.shiftKey && ev.key.toLowerCase() === "u") {
			ev.preventDefault();
			triggerFileUploadScan();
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
			} else if (state.mobileSidebarOpen) {
				setMobileSidebar(false);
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
