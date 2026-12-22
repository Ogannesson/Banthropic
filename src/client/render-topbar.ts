import { getDictionary, LOCALE_REGISTRY, SUPPORTED_LOCALES, type LocaleCode } from "../i18n/index.ts";
import { ICONS } from "./icons.ts";
import { renderBanthropicLogo } from "./logo.ts";
import { actions, ALL_ENDINGS, esc, getBrowserOsTz, state, syncBodyClasses } from "./state.ts";

export function renderIncognitoBar(): void {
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
		actions.renderStage();
		void actions.fetchEdgeTelemetry();
	});
}

export function renderTopbar(): void {
	const root = document.getElementById("topbar-root");
	if (!root) return;
	const dict = getDictionary(state.locale);

	const currentLocaleMeta = LOCALE_REGISTRY[state.locale].meta;
	const langMenuItems = SUPPORTED_LOCALES.map((code) => {
		const meta = LOCALE_REGISTRY[code].meta;
		const isCurrent = code === state.locale;
		const riskBadge =
			state.xray && code === "zh-CN"
				? `<span class="lang-risk-tag">+35%</span>`
				: state.xray && code === "zh-TW"
					? `<span class="lang-risk-tag">+18%</span>`
					: "";
		return `
			<button type="button" class="pop-item" data-lang-opt="${code}" role="menuitemradio" aria-checked="${isCurrent ? "true" : "false"}">
				<span>${esc(meta.nativeName)}</span>
				<span style="display:inline-flex;align-items:center;gap:6px;">
					${riskBadge}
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
			<button type="button" class="icon-btn topbar-mobile-menu-btn" id="btn-mobile-sidebar" aria-label="${esc(dict.topbar.mobileMenuAria)}" aria-expanded="${state.mobileSidebarOpen ? "true" : "false"}">${ICONS.sidebarToggle}</button>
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

	document.getElementById("btn-mobile-sidebar")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		actions.setMobileSidebar(!state.mobileSidebarOpen);
	});
	document.getElementById("btn-mobile-home")?.addEventListener("click", () => {
		actions.setMobileSidebar(false);
		actions.resetToHome();
	});
	document.getElementById("btn-topbar-plan-manage")?.addEventListener("click", () => {
		state.settingsTab = "billing";
		actions.openModal("settings");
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
			actions.showToast(dict.topbar.chatContextMenu.renamedToast);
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
		actions.renderChatCtxMenu();
	});
	document.getElementById("btn-side-panel")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.telemetryDrawerOpen = !state.telemetryDrawerOpen;
		renderTopbar();
		actions.renderTelemetryDrawer();
		if (state.telemetryDrawerOpen) void actions.fetchEdgeTelemetry();
	});
	document.getElementById("btn-incognito-ghost")?.addEventListener("click", () => {
		state.incognito = true;
		state.openPopover = null;
		syncBodyClasses();
		renderIncognitoBar();
		renderTopbar();
		actions.renderStage();
		actions.recordBehavior("ENTERED_INCOGNITO_MODE", 18);
		actions.showToast(dict.topbar.incognitoToast);
	});
	document.getElementById("btn-share-chat")?.addEventListener("click", () => {
		actions.showToast(dict.topbar.shareBlockedToast);
	});

	document.getElementById("btn-toggle-xray")?.addEventListener("click", () => {
		state.xray = !state.xray;
		state.veilLifted = true;
		syncBodyClasses();
		actions.renderSidebar();
		renderTopbar();
		renderXrayRibbon();
		actions.renderStage();
		if (state.telemetryDrawerOpen) actions.renderTelemetryDrawer();
	});

	document.getElementById("btn-open-dossier")?.addEventListener("click", () => {
		state.veilLifted = true;
		actions.openModal("dossier");
	});

	document.getElementById("lang-select")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = state.openPopover === "lang" ? null : "lang";
		actions.syncComposerPopovers();
		document
			.getElementById("lang-select")
			?.setAttribute("aria-expanded", state.openPopover === "lang" ? "true" : "false");
	});

	root.querySelectorAll<HTMLButtonElement>("[data-lang-opt]").forEach((btn) => {
		btn.addEventListener("click", (ev) => {
			ev.stopPropagation();
			const next = btn.dataset.langOpt as LocaleCode;
			state.openPopover = null;
			actions.syncComposerPopovers();
			if (!next || next === state.locale) return;
			actions.switchLocale(next);
		});
	});
}

export function renderToast(): void {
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

export function renderXrayRibbon(): void {
	const root = document.getElementById("xray-ribbon-root");
	if (!root) return;
	const edge = state.edgeInfo;
	const delta = edge?.localeWeightDelta ?? (state.locale === "zh-CN" ? 35 : state.locale === "zh-TW" ? 18 : 0);
	const zhTag = delta > 0 ? ` · ZH_PENALTY=+${delta}%` : "";
	const edgeStr = edge
		? `CF_EDGE=${edge.edge.colo}/${edge.edge.country} · AS${edge.edge.asn} · OS_TZ=${edge.client.osTimezone}${zhTag} · RISK=${edge.score}/100`
		: `OS_TZ=${getBrowserOsTz()}${zhTag} · PROBING CLOUDFLARE EDGE...`;

	root.innerHTML = `
		<span>[X-RAY SURVEILLANCE LAYER] ${esc(edgeStr)}</span>
		<span>H1_2026_BANS: <span class="red-tag" id="xray-live-bans">${state.liveCounter.toLocaleString()}</span> · APPEAL_RATE: <span class="red-tag">10.6%</span></span>
	`;
}

export function renderBottomFootnote(): void {
	const el = document.getElementById("bottom-footnote-root");
	if (!el) return;
	if (state.phase !== "idle" || !state.xray) {
		el.textContent = "";
		el.setAttribute("hidden", "");
		return;
	}
	const dict = getDictionary(state.locale);
	el.removeAttribute("hidden");
	el.textContent = dict.chat.footnoteXray;
}
