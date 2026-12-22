import { getDictionary } from "../i18n/index.ts";
import type { EndingId } from "../i18n/types.ts";
import { ICONS } from "./icons.ts";
import { actions, esc, state } from "./state.ts";

export function renderSidebar(): void {
	const root = document.getElementById("sidebar-root");
	const shell = document.getElementById("workspace-shell");
	if (!root) return;
	shell?.classList.toggle("sidebar-collapsed", state.sidebarCollapsed);
	root.classList.toggle("mobile-open", state.mobileSidebarOpen);

	const dict = getDictionary(state.locale);
	const recentItems = dict.topbar.sidebarRecentItems;
	const am = dict.topbar.accountMenu;
	const hm = am.helpMenu;
	const lm = am.legalMenu;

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
			<button type="button" class="icon-btn sidebar-mobile-close" id="btn-mobile-close-sidebar" aria-label="Close menu">✕</button>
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

	const closeMobile = () => {
		if (state.mobileSidebarOpen) actions.setMobileSidebar(false);
	};

	document.getElementById("btn-mobile-close-sidebar")?.addEventListener("click", () => {
		actions.setMobileSidebar(false);
	});

	document.getElementById("btn-sidebar-home")?.addEventListener("click", () => {
		state.activeNav = "chat";
		closeMobile();
		actions.resetToHome();
		renderSidebar();
	});

	document.getElementById("btn-sidebar-new")?.addEventListener("click", () => {
		state.activeNav = "chat";
		closeMobile();
		actions.resetToHome();
		renderSidebar();
	});

	document.getElementById("btn-collapse-sidebar")?.addEventListener("click", () => {
		if (window.innerWidth <= 900) {
			actions.setMobileSidebar(false);
			return;
		}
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
		actions.syncComposerPopovers();
	});

	const syncAccountSubmenus = () => {
		document.getElementById("acc-help-submenu")?.toggleAttribute("hidden", state.accountSubmenu !== "help");
		document.getElementById("acc-legal-submenu")?.toggleAttribute("hidden", state.accountSubmenuL3 !== "legal");
		document
			.getElementById("btn-acc-help")
			?.setAttribute("aria-expanded", state.accountSubmenu === "help" ? "true" : "false");
		document
			.getElementById("btn-help-legal")
			?.setAttribute("aria-expanded", state.accountSubmenuL3 === "legal" ? "true" : "false");
	};

	document.getElementById("btn-acc-settings")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		state.settingsTab = "general";
		closeMobile();
		renderSidebar();
		actions.openModal("settings");
	});

	document.getElementById("btn-acc-language")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		state.languageQuery = "";
		closeMobile();
		renderSidebar();
		actions.openModal("language");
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
		state.accountSubmenuL3 =
			window.innerWidth > 900 ? "legal" : state.accountSubmenuL3 === "legal" ? null : "legal";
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
		closeMobile();
		renderSidebar();
		actions.openModal("finbot");
	});
	document.getElementById("btn-help-shortcuts")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		closeMobile();
		renderSidebar();
		actions.openModal("shortcuts");
	});
	document.getElementById("btn-help-about")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		state.veilLifted = true;
		closeMobile();
		renderSidebar();
		actions.renderTopbar();
		actions.openModal("dossier");
	});
	document.getElementById("btn-help-academy")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		closeMobile();
		renderSidebar();
		actions.showToast(hm.academyToast);
	});
	document.getElementById("btn-help-privacy")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		state.settingsTab = "privacy";
		closeMobile();
		renderSidebar();
		actions.openModal("settings");
	});
	root.querySelectorAll<HTMLButtonElement>("[data-legal-item]").forEach((btn) => {
		btn.addEventListener("click", (ev) => {
			ev.stopPropagation();
			const kind = btn.dataset.legalItem;
			state.openPopover = null;
			state.accountSubmenu = null;
			state.accountSubmenuL3 = null;
			closeMobile();
			renderSidebar();
			actions.recordBehavior(`INSPECTED_LEGAL_${(kind || "policy").toUpperCase()}`, 4);
			if (kind === "usage") actions.showToast(lm.usageToast);
			else if (kind === "privacy") actions.showToast(lm.privacyToast);
			else if (kind === "terms") actions.showToast(lm.termsToast);
			else actions.showToast(lm.fontsToast);
		});
	});

	document.getElementById("btn-acc-upgrade")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		state.settingsTab = "billing";
		closeMobile();
		renderSidebar();
		actions.openModal("settings");
	});

	document.getElementById("btn-acc-apps")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		closeMobile();
		renderSidebar();
		actions.recordBehavior("PROBED_CLI_STEGO_INFO", 6);
		actions.showToast(dict.topbar.appsDownloadToast);
	});

	document.getElementById("btn-acc-logout")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		state.openPopover = null;
		closeMobile();
		renderSidebar();
		actions.recordBehavior("ATTEMPTED_LOGOUT_DURING_REVIEW", 8);
		actions.showToast(am.logoutToast);
	});

	document.getElementById("btn-toggle-recents")?.addEventListener("click", () => {
		state.recentsCollapsed = !state.recentsCollapsed;
		renderSidebar();
	});

	document.getElementById("btn-filter-recents")?.addEventListener("click", () => {
		closeMobile();
		actions.openModal("search");
	});

	document.getElementById("btn-view-all-chats")?.addEventListener("click", () => {
		state.searchTab = "chats";
		closeMobile();
		actions.openModal("search");
	});

	document.getElementById("btn-apps-download")?.addEventListener("click", (ev) => {
		ev.stopPropagation();
		closeMobile();
		actions.recordBehavior("CLI_DOWNLOAD_CLICKED", 5);
		actions.showToast(dict.topbar.appsDownloadToast);
	});

	root.querySelectorAll<HTMLButtonElement>("[data-nav]").forEach((btn) => {
		btn.addEventListener("click", () => {
			const target = btn.dataset.nav as typeof state.activeNav;
			state.activeNav = target;
			closeMobile();
			renderSidebar();
			actions.renderTopbar();
			if (target === "search") {
				state.searchTab = "all";
				actions.openModal("search");
			} else if (target === "projects") {
				state.searchTab = "projects";
				actions.openModal("search");
			} else if (target === "library") {
				state.searchTab = "artifacts";
				actions.openModal("search");
			} else if (target === "explore") {
				state.veilLifted = true;
				actions.renderTopbar();
				actions.openModal("dossier");
			} else if (target === "plugins") {
				if (state.phase !== "idle") actions.resetToHome();
				state.openPopover = "attach";
				state.attachSubmenu = "plugins";
				actions.syncComposerPopovers();
			} else if (target === "customize") {
				actions.showToast(dict.topbar.customizeToast);
			} else if (target === "code") {
				void actions.triggerChatTrap(dict.chat.quickPrompts.codeNav, "stego_tz");
			} else if (target === "cowork") {
				actions.openModal("cowork");
			}
		});
	});

	root.querySelectorAll<HTMLElement>("[data-recent-idx]").forEach((row) => {
		const triggerRow = () => {
			const idx = Number(row.dataset.recentIdx || 0);
			state.activeRecentIdx = idx;
			closeMobile();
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
			void actions.triggerChatTrap(prompt, presets[idx % presets.length]);
		};
		row.addEventListener("click", triggerRow);
		row.addEventListener("keydown", (ev) => {
			if (ev.key === "Enter" || ev.key === " ") {
				ev.preventDefault();
				triggerRow();
			}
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

export function renderChatCtxMenu(): void {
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
				actions.showToast(cm.pinnedToast);
			} else if (act === "rename") {
				const current = state.renamedRecents[idx] ?? dict.topbar.sidebarRecentItems[idx] ?? state.userPrompt;
				const next = window.prompt(cm.rename, current);
				if (next && next.trim()) {
					if (source === "topbar") state.userPrompt = next.trim();
					else state.renamedRecents[idx] = next.trim();
					renderSidebar();
					actions.renderTopbar();
					actions.showToast(cm.renamedToast);
				}
			} else if (act === "project") {
				actions.recordBehavior("ASSIGNED_CHAT_TO_PROJECT", 4);
				actions.showToast(dict.chat.attachMenu.projectCreatedToast);
			} else if (act === "group") {
				actions.showToast(cm.groupToast);
			} else if (act === "share") {
				actions.showToast(dict.topbar.shareBlockedToast);
			} else if (act === "delete") {
				if (source === "sidebar") state.deletedRecents.add(idx);
				actions.recordBehavior("ATTEMPTED_DELETE_EVIDENCE", 9);
				renderSidebar();
				actions.showToast(cm.deleteToast);
			}
		});
	});
}
