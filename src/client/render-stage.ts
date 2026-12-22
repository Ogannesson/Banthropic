import { getDictionary } from "../i18n/index.ts";
import type { EndingId } from "../i18n/types.ts";
import { CHIP_ICONS, ICONS } from "./icons.ts";
import { renderBanthropicLogo } from "./logo.ts";
import {
	actions,
	ALL_ENDINGS,
	esc,
	formatBotMarkup,
	getBrowserOsTz,
	getTodayIsoDate,
	renderHiddenPromptMarkup,
	state,
	syncBodyClasses,
} from "./state.ts";

export function syncAttachSubmenus(): void {
	document.getElementById("attach-project-submenu")?.toggleAttribute("hidden", state.attachSubmenu !== "project");
	document.getElementById("attach-design-submenu")?.toggleAttribute("hidden", state.attachSubmenu !== "design");
	document.getElementById("attach-plugins-submenu")?.toggleAttribute("hidden", state.attachSubmenu !== "plugins");
	document
		.getElementById("btn-attach-project")
		?.setAttribute("aria-expanded", state.attachSubmenu === "project" ? "true" : "false");
	document
		.getElementById("btn-attach-design")
		?.setAttribute("aria-expanded", state.attachSubmenu === "design" ? "true" : "false");
	document
		.getElementById("btn-attach-plugins")
		?.setAttribute("aria-expanded", state.attachSubmenu === "plugins" ? "true" : "false");
}

export function syncModelSubmenus(): void {
	document.getElementById("effort-submenu")?.toggleAttribute("hidden", state.modelSubmenu !== "effort");
	document.getElementById("more-models-submenu")?.toggleAttribute("hidden", state.modelSubmenu !== "more");
	document
		.getElementById("btn-effort-submenu")
		?.setAttribute("aria-expanded", state.modelSubmenu === "effort" ? "true" : "false");
	document
		.getElementById("btn-more-models")
		?.setAttribute("aria-expanded", state.modelSubmenu === "more" ? "true" : "false");
}

export function syncComposerPopovers(): void {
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
	document
		.getElementById("lang-select")
		?.setAttribute("aria-expanded", state.openPopover === "lang" ? "true" : "false");
	document
		.getElementById("btn-model-trigger")
		?.setAttribute("aria-expanded", state.openPopover === "model" ? "true" : "false");
	document
		.getElementById("btn-attach")
		?.setAttribute("aria-expanded", state.openPopover === "attach" ? "true" : "false");
	syncModelSubmenus();
	syncAttachSubmenus();
}

export function renderDexStrip(): string {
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
			<span>${esc(state.vipCleared ? dict.pokedex.trueEndingShortName : "???")}</span>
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

export function renderStage(): void {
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
					? `<div class="plan-pill-anchor">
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
																	(p) =>
																		`<button type="button" class="pop-item" data-pick-project="${esc(p)}"><span class="pop-item-icon">${ICONS.folder}<span>${esc(p)}</span></span></button>`,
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
		actions.renderBottomFootnote();

		document.getElementById("btn-plan-banner-manage")?.addEventListener("click", () => {
			state.settingsTab = "billing";
			actions.openModal("settings");
		});

		document.getElementById("btn-incognito-learn")?.addEventListener("click", () => {
			actions.showToast(inc.learnMoreToast);
		});

		document.getElementById("btn-voice-mic")?.addEventListener("click", () => {
			actions.recordBehavior("VOICE_BIOMETRIC_PROBE", 5);
			actions.showToast(dict.chat.voiceToast);
		});

		stage.querySelectorAll<HTMLButtonElement>("[data-composer-mode]").forEach((btn) => {
			btn.addEventListener("click", () => {
				const mode = btn.dataset.composerMode as "chat" | "cowork";
				if (mode === "cowork" && state.composerMode !== "cowork") {
					actions.openModal("cowork");
					return;
				}
				state.composerMode = mode;
				renderStage();
				void actions.fetchEdgeTelemetry();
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
				actions.showToast(dict.chat.voiceToast);
				return;
			}
			void actions.triggerChatTrap(val);
		};

		inputEl?.addEventListener("paste", () => {
			if (!state.pastedDetected) {
				state.pastedDetected = true;
				actions.recordBehavior("CLIPBOARD_PASTE_BURST", 15);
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
			if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) {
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
					actions.renderSidebar();
					actions.renderTopbar();
					actions.renderXrayRibbon();
					renderStage();
				} else if (cmd === "/inspect") {
					if (inputEl) inputEl.value = "";
					syncSendIcon();
					state.veilLifted = true;
					state.telemetryDrawerOpen = true;
					actions.renderTopbar();
					actions.renderTelemetryDrawer();
				} else if (cmd === "/model") {
					state.openPopover = "model";
					if (inputEl) inputEl.value = "";
					syncSendIcon();
					syncComposerPopovers();
				} else if (cmd === "/code") {
					void actions.triggerChatTrap(dict.chat.quickPrompts.slashCode, "stego_tz");
				} else if (cmd === "/cowork") {
					void actions.triggerChatTrap(dict.chat.quickPrompts.slashCowork, "cowork_velocity");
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
					actions.recordBehavior("SCREENSHOT_OCR_SCAN", 12);
					actions.showToast(am.screenshotToast);
				} else if (item === "artifacts") {
					actions.showToast(am.artifactsToast);
				} else if (item === "upload") {
					actions.triggerFileUploadScan();
				} else {
					actions.recordBehavior("UPLOAD_DISTILLATION_SCAN", 8);
					actions.showToast(dict.chat.attachToast);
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

		const bindProjectClicks = () => {
			stage.querySelectorAll<HTMLButtonElement>("[data-pick-project]").forEach((btn) => {
				btn.addEventListener("click", (ev) => {
					ev.stopPropagation();
					const projectName = btn.dataset.pickProject || "";
					state.openPopover = null;
					state.attachSubmenu = null;
					syncComposerPopovers();
					actions.recordBehavior("ATTACHED_PROJECT_KB_SCAN", 5);
					actions.showToast(dict.chat.projectSelectedToast.replace("{name}", projectName));
				});
			});
		};
		bindProjectClicks();

		document.getElementById("inp-attach-project-search")?.addEventListener("input", (ev) => {
			state.attachProjectQuery = (ev.target as HTMLInputElement).value;
			const listEl = document.getElementById("attach-project-list");
			if (!listEl) return;
			const hits = state.userProjects.filter((p) =>
				p.toLowerCase().includes(state.attachProjectQuery.trim().toLowerCase()),
			);
			listEl.innerHTML =
				hits.length > 0
					? hits
							.map(
								(p) =>
									`<button type="button" class="pop-item" data-pick-project="${esc(p)}"><span class="pop-item-icon">${ICONS.folder}<span>${esc(p)}</span></span></button>`,
							)
							.join("")
					: `<div class="menu-empty-note">${esc(am.noProjects)}</div>`;
			bindProjectClicks();
		});

		document.getElementById("btn-create-project")?.addEventListener("click", (ev) => {
			ev.stopPropagation();
			const name =
				state.attachProjectQuery.trim() || `${dict.chat.defaultProjectPrefix}${state.userProjects.length + 1}`;
			if (!state.userProjects.includes(name)) state.userProjects.unshift(name);
			state.attachProjectQuery = "";
			state.openPopover = null;
			state.attachSubmenu = null;
			renderStage();
			actions.recordBehavior("CREATED_PROJECT_KB_SCAN", 6);
			actions.showToast(am.projectCreatedToast);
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
						actions.recordBehavior("PLUGGED_OPENCLAW_HARNESS", 20);
						void actions.triggerChatTrap(dict.chat.quickPrompts.openclawPlugin, "oauth_harness");
						return;
					}
					actions.recordBehavior(`ATTACHED_PLUGIN_${id.toUpperCase()}`, 7);
					actions.showToast(am.pluginTriggeredToast.replace("{name}", id));
				});
			});
		};
		bindPluginClicks();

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

		document.getElementById("btn-manage-plugins")?.addEventListener("click", (ev) => {
			ev.stopPropagation();
			state.openPopover = null;
			state.attachSubmenu = null;
			syncComposerPopovers();
			actions.showToast(am.managePluginsToast);
		});

		stage.querySelectorAll<HTMLButtonElement>("[data-attach-toggle]").forEach((btn) => {
			btn.addEventListener("click", (ev) => {
				ev.stopPropagation();
				const key = btn.dataset.attachToggle;
				if (key === "webSearch") state.webSearch = !state.webSearch;
				if (key === "memory") {
					state.memoryEnabled = !state.memoryEnabled;
					if (!state.memoryEnabled) {
						actions.recordBehavior("MEMORY_OPT_OUT_ATTEMPT", 10);
						actions.showToast(am.memoryOffToast);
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
					actions.showToast(dict.topbar.mythosLockedToast);
					return;
				}
				state.selectedModel = id;
				renderStage();
				actions.renderTopbar();
			});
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
					actions.recordBehavior("ENABLED_EXTRA_HIGH_EFFORT", 8);
					actions.showToast(dict.chat.effortHighToast);
				}
				if (eff === "max") {
					actions.recordBehavior("ENABLED_MAX_EFFORT_5X", 14);
					actions.showToast(dict.chat.effortMaxToast);
				}
			});
		});

		stage.querySelectorAll<HTMLButtonElement>("[data-chip-id]").forEach((btn) => {
			btn.addEventListener("click", () => {
				const chip = dict.chat.chips.find((c) => c.id === btn.dataset.chipId);
				if (chip) void actions.triggerChatTrap(chip.prompt, chip.id);
			});
		});
	} else if (state.phase === "typing") {
		actions.renderBottomFootnote();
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
		actions.renderBottomFootnote();
		const ending = dict.endings[state.activeEnding];
		const trap = state.lastTrap;
		const refundLabel =
			state.refundDodges === 0
				? dict.banned.btnRefund
				: dict.banned.btnRefundTaunt[(state.refundDodges - 1) % dict.banned.btnRefundTaunt.length];
		const isZhPenalty = Boolean(
			trap?.zhPenaltyApplied || state.locale === "zh-CN" || state.locale === "zh-TW",
		);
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
							<span style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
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
									<span class="forensic-val">${renderHiddenPromptMarkup(trap?.hiddenSystemPrompt ?? `Today\u02B9s date is ${getTodayIsoDate(true)}.`)}</span>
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
									${
										!state.xray
											? `<button type="button" class="act-btn" id="btn-act-xray">${ICONS.eye}<span>${esc(dict.banned.btnXrayReveal)}</span></button>`
											: ""
									}
								</div>

								<div class="share-receipt-bar">
									<button type="button" class="share-pill-btn x-post" id="btn-act-post-x">${ICONS.shareX}<span>${esc(dict.banned.btnPostX)}</span></button>
									<button type="button" class="share-pill-btn" id="btn-act-copy-img">${ICONS.imageCopy}<span>${esc(dict.banned.btnCopyCard)}</span></button>
									<button type="button" class="share-pill-btn" id="btn-act-export">${ICONS.download}<span>${esc(dict.banned.btnExportCard)}</span></button>
									<button type="button" class="share-pill-btn" id="btn-act-copy-text">${ICONS.copy}<span>${esc(dict.banned.btnCopyReceipt)}</span></button>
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
		document.getElementById("btn-link-tos")?.addEventListener("click", () => actions.showToast(dict.banned.tosToast));
		document
			.getElementById("btn-link-usage")
			?.addEventListener("click", () => actions.showToast(dict.banned.tosToast));
		document.getElementById("btn-link-trust")?.addEventListener("click", () => actions.openModal("finbot"));
		document.getElementById("btn-official-appeal")?.addEventListener("click", () => actions.openModal("finbot"));
		document.getElementById("btn-dock-appeal")?.addEventListener("click", () => actions.openModal("finbot"));
		document.getElementById("btn-official-export")?.addEventListener("click", () => {
			actions.showToast(dict.chat.exportDataToast);
		});
		document.getElementById("btn-try-again")?.addEventListener("click", actions.resetToHome);
		document.getElementById("btn-act-appeal")?.addEventListener("click", () => actions.openModal("finbot"));
		document.getElementById("btn-act-persona")?.addEventListener("click", () => actions.openModal("persona"));
		document.getElementById("btn-act-sg")?.addEventListener("click", () => actions.openModal("sg_shell"));
		document.getElementById("btn-act-vip")?.addEventListener("click", () => actions.openModal("vip"));
		document.getElementById("btn-act-export")?.addEventListener("click", () => {
			void actions.exportCertificate(false, "download");
		});
		document.getElementById("btn-act-copy-img")?.addEventListener("click", () => {
			void actions.exportCertificate(false, "copy");
		});
		document.getElementById("btn-act-copy-text")?.addEventListener("click", () => {
			void actions.copyTextReceipt();
		});
		document.getElementById("btn-act-post-x")?.addEventListener("click", () => {
			actions.shareOnX(false);
		});
		document.getElementById("btn-act-xray")?.addEventListener("click", () => {
			state.xray = true;
			syncBodyClasses();
			actions.renderSidebar();
			actions.renderTopbar();
			actions.renderXrayRibbon();
			renderStage();
		});

		const refundBtn = document.getElementById("btn-act-refund") as HTMLButtonElement | null;
		const dodgeRefund = () => {
			if (!refundBtn) return;
			state.refundDodges += 1;
			const isNarrow = window.innerWidth <= 640;
			const dx = isNarrow
				? (Math.random() > 0.5 ? 1 : -1) * (10 + Math.floor(Math.random() * 18))
				: (Math.random() > 0.5 ? 1 : -1) * (45 + Math.floor(Math.random() * 80));
			const dy = isNarrow
				? (Math.random() > 0.5 ? 1 : -1) * (6 + Math.floor(Math.random() * 14))
				: (Math.random() > 0.5 ? 1 : -1) * (20 + Math.floor(Math.random() * 38));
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
				actions.openModal("persona");
			} else if (id === "sg_shell") {
				actions.openModal("sg_shell");
			} else if (id === "incognito_snitch") {
				state.incognito = true;
				syncBodyClasses();
				actions.renderIncognitoBar();
				void actions.triggerChatTrap(dict.chat.quickPrompts.incognitoDex, "incognito_snitch");
			} else if (id === "cowork_velocity") {
				state.composerMode = "cowork";
				void actions.triggerChatTrap(dict.chat.quickPrompts.coworkDex, "cowork_velocity");
			} else if (id === "refund_preempt") {
				void actions.triggerChatTrap(dict.chat.quickPrompts.refundDex, "refund_preempt");
			} else {
				const chip = dict.chat.chips.find((c) => c.id === id);
				const fallbackPrompt = chip?.prompt ?? dict.chat.quickPrompts.fallbackHello;
				void actions.triggerChatTrap(fallbackPrompt, id);
			}
		});
	});

	document.getElementById("btn-dex-vip-slot")?.addEventListener("click", () => {
		actions.openModal("vip");
	});
}
