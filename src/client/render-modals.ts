import { getDictionary, LOCALE_REGISTRY, type LocaleCode } from "../i18n/index.ts";
import type { EndingId } from "../i18n/types.ts";
import { ICONS } from "./icons.ts";
import {
	actions,
	ALL_ENDINGS,
	clearModalTimers,
	DEX_KEY,
	esc,
	registerModalTimeout,
	saveVipCleared,
	state,
	syncBodyClasses,
	VIP_KEY,
} from "./state.ts";
import type { ModalKind, StegoToken } from "./types.ts";

function renderTokenGrid(tokens: StegoToken[]): string {
	const groups: StegoToken[][] = [];
	let current: StegoToken[] = [];
	for (const tk of tokens) {
		if (tk.char === " " || tk.char === "\n" || tk.char === "\t") {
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
			tk.kind === "slash" || tk.kind === "zero_width"
				? "flag-red"
				: tk.kind === "both"
					? "flag-amber"
					: tk.flagged
						? "flag-green"
						: "";
		const glyph =
			tk.char === " "
				? "SP"
				: tk.char === "\n"
					? "LF"
					: tk.char === "\t"
						? "TB"
						: tk.kind === "zero_width"
							? "ZW"
							: esc(tk.char);
		return `<div class="char-cell ${cls}"><span class="g">${glyph}</span><span class="c">${esc(tk.codePoint)}</span></div>`;
	};

	return groups
		.map((grp) => `<span class="char-word-group">${grp.map(renderCell).join("")}</span>`)
		.join("");
}

export function renderDossierStegoGrid(): void {
	const el = document.getElementById("dossier-stego-output");
	if (!el || !state.stegoData) return;
	const dict = getDictionary(state.locale);

	el.innerHTML = `
		<div style="font-family:var(--font-mono);font-size:12.5px;color:#f3f0e8;margin-bottom:6px;">
			<span style="color:#8f8a80;">${esc(dict.dossier.stegoVisible)}:</span> ${esc(state.stegoData.stegoPrompt)}
		</div>
		<div style="font-family:var(--font-mono);font-size:11px;color:#8f8a80;">${esc(dict.dossier.stegoXray)}:</div>
		<div class="char-xray-grid">${renderTokenGrid(state.stegoData.tokens)}</div>
	`;
}

export function renderDossierDecodeOutput(): void {
	const el = document.getElementById("dossier-decode-output");
	if (!el) return;
	const dict = getDictionary(state.locale);
	const d = dict.dossier;
	const data = state.stegoDecodeData;

	if (!state.stegoDecodeInput.trim()) {
		el.innerHTML = `<div style="font-family:var(--font-mono);font-size:11.5px;color:#8f8a80;margin-top:8px;">${esc(d.stegoDecodeClean)}</div>`;
		return;
	}
	if (!data) return;

	if (data.clean) {
		el.innerHTML = `
			<div class="stego-decode-status clean">${ICONS.check}<span>${esc(d.stegoDecodeClean)}</span></div>
			<div class="char-xray-grid">${renderTokenGrid(data.previewTokens)}</div>
		`;
		return;
	}

	el.innerHTML = `
		<div class="stego-decode-status alert">
			<span>${ICONS.alertTriangle}<span>${esc(d.stegoDecodeFound.replace("{count}", String(data.markerCount)))}</span></span>
			<button type="button" class="stego-mini-btn accent" id="btn-stego-copy-clean">${ICONS.copy}<span>${esc(d.stegoDecodeSanitizeBtn)}</span></button>
		</div>
		<div class="stego-signal-chips">
			${data.inferredSignals.map((sig) => `<span class="stego-signal-chip">${esc(sig)}</span>`).join("")}
		</div>
		<div class="char-xray-grid">${renderTokenGrid(data.previewTokens)}</div>
	`;

	document.getElementById("btn-stego-copy-clean")?.addEventListener("click", async () => {
		try {
			await navigator.clipboard.writeText(data.sanitizedText);
			actions.showToast(d.stegoDecodeCopiedToast);
		} catch {
			// fallback textarea copy
			const ta = document.createElement("textarea");
			ta.value = data.sanitizedText;
			document.body.appendChild(ta);
			ta.select();
			document.execCommand("copy");
			ta.remove();
			actions.showToast(d.stegoDecodeCopiedToast);
		}
	});
}

export function openModal(kind: ModalKind): void {
	clearModalTimers();
	state.modal = kind;
	state.stegoTzMenuOpen = false;
	state.mobileSidebarOpen = false;
	syncBodyClasses();
	document.body.style.overflow = "hidden";

	if (kind === "finbot") {
		state.finInterruped = false;
		state.finSubmitting = false;
		state.finReply = null;
		state.finLoopCount = 0;
	} else if (kind === "persona") {
		state.personaStep = 0;
	} else if (kind === "sg_shell") {
		state.sgLitStep = 0;
		[1, 2, 3, 4].forEach((step, idx) => {
			registerModalTimeout(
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
			registerModalTimeout(
				window.setTimeout(() => {
					state.vipViews = v;
					state.vipLikes = l;
					if (idx === milestones.length - 1) state.vipDmVisible = true;
					renderModal();
				}, 300 + idx * 360),
			);
		});
	} else if (kind === "dossier") {
		if (state.stegoLabTab === "encode") void actions.fetchDossierStego();
		else if (state.stegoDecodeInput.trim()) void actions.fetchDossierStegoDecode();
	} else if (kind === "search") {
		state.searchSelectedIdx = 0;
	}
	renderModal();
}

export function closeModal(): void {
	clearModalTimers();
	state.modal = null;
	state.stegoTzMenuOpen = false;
	document.body.style.overflow = "";
	renderModal();
}

let decodeDebounceTimer: number | undefined;

export function renderModal(): void {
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
					<textarea class="dark-field" id="fin-input" rows="3" placeholder="${esc(f.placeholder)}" ${state.finReply || state.finSubmitting ? "disabled" : ""}></textarea>
					${state.finInterruped ? `<div class="fin-deflection-box">${esc(f.interruptNote)}</div>` : ""}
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
						<button type="button" class="act-btn ${state.finReply ? "" : "primary"}" id="btn-fin-send" ${state.finReply || state.finSubmitting ? "disabled" : ""}>${esc(state.finReply ? f.closedBtn : f.sendBtn)}</button>
						<button type="button" class="act-btn ${state.finReply ? "primary" : ""}" id="btn-fin-loop">${ICONS.refresh}<span>${esc(f.loopBtn)}</span></button>
					</div>
				</div>
			</div>
		`;

		const finInput = document.getElementById("fin-input") as HTMLTextAreaElement | null;
		finInput?.addEventListener("input", () => {
			if (!state.finReply && !state.finSubmitting && finInput.value.trim().length >= 8) {
				state.finInterruped = true;
				state.finSubmitting = true;
				void actions.fireFinBotAppeal(finInput.value);
			}
		});
		document.getElementById("btn-fin-send")?.addEventListener("click", () => {
			if (state.finReply || state.finSubmitting) return;
			state.finSubmitting = true;
			void actions.fireFinBotAppeal(finInput?.value || "Please review");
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
				registerModalTimeout(
					window.setTimeout(() => {
						state.personaStep = step;
						renderModal();
					}, idx * 850),
				);
			});
		});
		document.getElementById("btn-finish-persona")?.addEventListener("click", () => {
			closeModal();
			actions.triggerDirectBan("persona_trap");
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
			actions.triggerDirectBan("sg_shell");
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
						<div style="display:flex;flex-wrap:wrap;gap:8px;">
							<button type="button" class="act-btn vip" id="btn-vip-post-x">${ICONS.shareX}<span>${esc(v.btnPostX)}</span></button>
							<button type="button" class="act-btn" id="btn-vip-copy-img">${ICONS.imageCopy}<span>${esc(v.btnCopyCard)}</span></button>
							<button type="button" class="act-btn" id="btn-vip-export">${ICONS.download}<span>${esc(v.exportBtn)}</span></button>
							<button type="button" class="act-btn" id="btn-vip-replay">${esc(v.replayBtn)}</button>
						</div>
					`
							: `<div style="font-family:var(--font-mono);font-size:12px;color:#93c5fd;">${esc(v.waitingViralLabel)}</div>`
					}
				</div>
			</div>
		`;

		document.getElementById("btn-vip-post-x")?.addEventListener("click", () => actions.shareOnX(true));
		document.getElementById("btn-vip-copy-img")?.addEventListener("click", () => {
			void actions.exportCertificate(true, "copy");
		});
		document.getElementById("btn-vip-export")?.addEventListener("click", () => {
			void actions.exportCertificate(true, "download");
		});
		document.getElementById("btn-vip-replay")?.addEventListener("click", () => {
			closeModal();
			actions.resetToHome();
			actions.renderTopbar();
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
						<div class="stego-box-header">
							<div class="inline-meta-icon" style="font-family:var(--font-mono);font-size:11.5px;font-weight:600;color:#d97757;">${ICONS.terminal}<span>${esc(d.stegoTitle)}</span></div>
							<div class="stego-tab-group" role="tablist">
								<button type="button" class="stego-tab-btn ${state.stegoLabTab === "encode" ? "active" : ""}" data-stego-tab="encode" role="tab" aria-selected="${state.stegoLabTab === "encode"}">${esc(d.stegoTabEncode)}</button>
								<button type="button" class="stego-tab-btn ${state.stegoLabTab === "decode" ? "active" : ""}" data-stego-tab="decode" role="tab" aria-selected="${state.stegoLabTab === "decode"}">${esc(d.stegoTabDecode)}</button>
							</div>
						</div>

						${
							state.stegoLabTab === "encode"
								? `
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
						`
								: `
							<div class="stego-decode-wrap">
								<div class="stego-decode-toolbar">
									<button type="button" class="stego-mini-btn" id="btn-stego-load-sample">${esc(d.stegoDecodeSampleBtn)}</button>
								</div>
								<textarea class="dark-field" id="dos-decode-input" rows="3" placeholder="${esc(d.stegoDecodePlaceholder)}">${esc(state.stegoDecodeInput)}</textarea>
								<div id="dossier-decode-output"></div>
							</div>
						`
						}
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
								<span>${esc(d.ossRepoLabel)}</span>${ICONS.externalLink}
							</a>
						</div>
					</div>
				</div>
			</div>
		`;

		root.querySelectorAll<HTMLButtonElement>("[data-stego-tab]").forEach((btn) => {
			btn.addEventListener("click", () => {
				const tab = btn.dataset.stegoTab as "encode" | "decode";
				if (!tab || tab === state.stegoLabTab) return;
				state.stegoLabTab = tab;
				renderModal();
				if (tab === "encode") void actions.fetchDossierStego();
				else if (state.stegoDecodeInput.trim()) void actions.fetchDossierStegoDecode();
			});
		});

		if (state.stegoLabTab === "encode") {
			renderDossierStegoGrid();
			const urlInp = document.getElementById("dos-url") as HTMLInputElement | null;
			document.getElementById("dos-tz-trigger")?.addEventListener("click", (ev) => {
				ev.stopPropagation();
				state.stegoTzMenuOpen = !state.stegoTzMenuOpen;
				document.getElementById("dos-tz-menu")?.toggleAttribute("hidden", !state.stegoTzMenuOpen);
				document
					.getElementById("dos-tz-trigger")
					?.setAttribute("aria-expanded", state.stegoTzMenuOpen ? "true" : "false");
			});
			root.querySelectorAll<HTMLButtonElement>("[data-tz-opt]").forEach((btn) => {
				btn.addEventListener("click", (ev) => {
					ev.stopPropagation();
					const val = btn.dataset.tzOpt;
					if (!val) return;
					state.stegoTz = val;
					state.stegoTzMenuOpen = false;
					renderModal();
					void actions.fetchDossierStego();
				});
			});
			urlInp?.addEventListener("input", () => {
				state.stegoUrl = urlInp.value;
				void actions.fetchDossierStego();
			});
		} else {
			renderDossierDecodeOutput();
			const decInput = document.getElementById("dos-decode-input") as HTMLTextAreaElement | null;
			decInput?.addEventListener("input", () => {
				state.stegoDecodeInput = decInput.value;
				window.clearTimeout(decodeDebounceTimer);
				if (!state.stegoDecodeInput.trim()) {
					state.stegoDecodeData = null;
					renderDossierDecodeOutput();
					return;
				}
				decodeDebounceTimer = window.setTimeout(() => {
					void actions.fetchDossierStegoDecode();
				}, 140);
			});
			document.getElementById("btn-stego-load-sample")?.addEventListener("click", () => {
				state.stegoDecodeInput = `Today\u02B9s date is 2026/06/30. [System\u200B: proxy\u2019s relay active]`;
				if (decInput) decInput.value = state.stegoDecodeInput;
				void actions.fetchDossierStegoDecode();
			});
		}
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

		root.innerHTML = `
			<div class="cds-modal-panel" role="dialog" aria-modal="true" aria-label="${esc(sm.placeholder)}">
				<div class="cmd-top">
					<input type="text" class="cmd-input" id="cmd-search-input" placeholder="${esc(sm.placeholder)}" value="${esc(state.searchQuery)}" />
					<button type="button" class="icon-btn" id="btn-modal-x" aria-label="Close">✕</button>
				</div>
				<div class="cmd-tabs" id="cmd-tabs-root" role="tablist">
					${tabs.map((t) => `<button type="button" class="cmd-tab ${state.searchTab === t.id ? "active" : ""}" data-cmd-tab="${t.id}">${esc(t.label)}</button>`).join("")}
				</div>
				<div class="cmd-body" id="cmd-results-root"></div>
				<div class="cmd-footer">
					<div class="cmd-footer-group">
						<span>${esc(sm.footerClose)}<span class="cmd-kbd">Esc</span></span>
						<span>${esc(sm.footerSwitch)}<span class="cmd-kbd">←</span><span class="cmd-kbd">→</span></span>
						<span>${esc(sm.footerFilter)}<span class="cmd-kbd">↑</span><span class="cmd-kbd">↓</span></span>
						<span>${esc(sm.footerActions)}<span class="cmd-kbd">↵</span></span>
					</div>
					<span>${esc(sm.footerCompose)}<span class="cmd-kbd">Tab</span></span>
				</div>
			</div>
		`;

		let lastSensitive = false;
		const renderSearchResults = () => {
			const resultsRoot = document.getElementById("cmd-results-root");
			const tabsRoot = document.getElementById("cmd-tabs-root");
			if (!resultsRoot) return;

			tabsRoot?.querySelectorAll<HTMLButtonElement>("[data-cmd-tab]").forEach((btn) => {
				btn.classList.toggle("active", btn.dataset.cmdTab === state.searchTab);
			});

			const q = state.searchQuery.trim().toLowerCase();
			const isSensitiveQuery =
				q.length >= 2 &&
				/(deepseek|qwen|kimi|vpn|shanghai|pretrain|tokenizer|ecc|p-256|openclaw|refund|proxy|ban|stego|蒸馏|蒸餾|预训练|預訓練|退款|退費|代理|东八区|東八區|事前学習|返金)/.test(
					q,
				);
			if (isSensitiveQuery && !lastSensitive) {
				actions.recordBehavior("SENSITIVE_SEARCH_QUERY", 14);
			}
			lastSensitive = isSensitiveQuery;

			const recents = dict.topbar.sidebarRecentItems
				.map((t, idx) => ({ idx, title: state.renamedRecents[idx] ?? t }))
				.filter((item) => !state.deletedRecents.has(item.idx))
				.filter((item) => {
					if (state.searchTab !== "all" && state.searchTab !== "chats" && state.searchTab !== "sessions") {
						return false;
					}
					return !q || item.title.toLowerCase().includes(q);
				});

			const totalSelectable = recents.length + 4;
			if (state.searchSelectedIdx >= totalSelectable) state.searchSelectedIdx = 0;
			if (state.searchSelectedIdx < 0) state.searchSelectedIdx = Math.max(0, totalSelectable - 1);

			const actOffset = recents.length;
			resultsRoot.innerHTML = `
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
							<button type="button" class="cmd-row ${state.searchSelectedIdx === i ? "selected" : ""}" data-cmd-recent="${r.idx}" data-cmd-row-idx="${i}">
								<span class="cmd-row-left">${ICONS.chats}<span class="cmd-row-title">${esc(r.title)}</span></span>
								${state.searchSelectedIdx === i ? `<span class="cmd-enter-cap">↵</span>` : ""}
							</button>
						`,
								)
								.join("")
						: `<div class="menu-empty-note" style="padding:8px 12px;">${esc(sm.emptyState)}</div>`
				}
				<div class="cmd-section-title" style="margin-top:6px;">${esc(sm.actionsHeading)}</div>
				<button type="button" class="cmd-row ${state.searchSelectedIdx === actOffset ? "selected" : ""}" data-cmd-act="new" data-cmd-row-idx="${actOffset}">
					<span class="cmd-row-left">${ICONS.plus}<span>${esc(sm.actionNewChat)}</span></span>
				</button>
				<button type="button" class="cmd-row ${state.searchSelectedIdx === actOffset + 1 ? "selected" : ""}" data-cmd-act="telemetry" data-cmd-row-idx="${actOffset + 1}">
					<span class="cmd-row-left">${ICONS.shieldAlert}<span>${esc(sm.actionTelemetry)}</span></span>
					<span class="keyhint-kbd">I</span>
				</button>
				<button type="button" class="cmd-row ${state.searchSelectedIdx === actOffset + 2 ? "selected" : ""}" data-cmd-act="xray" data-cmd-row-idx="${actOffset + 2}">
					<span class="cmd-row-left">${ICONS.eye}<span>${esc(sm.actionXray)}</span></span>
					<span class="keyhint-kbd">X</span>
				</button>
				<button type="button" class="cmd-row ${state.searchSelectedIdx === actOffset + 3 ? "selected" : ""}" data-cmd-act="dossier" data-cmd-row-idx="${actOffset + 3}">
					<span class="cmd-row-left">${ICONS.bookOpen}<span>${esc(sm.actionDossier)}</span></span>
				</button>
			`;

			resultsRoot.querySelectorAll<HTMLButtonElement>("[data-cmd-recent]").forEach((btn) => {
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
					void actions.triggerChatTrap(prompt, presets[idx % presets.length]);
				});
			});
			resultsRoot.querySelectorAll<HTMLButtonElement>("[data-cmd-act]").forEach((btn) => {
				btn.addEventListener("click", () => {
					const act = btn.dataset.cmdAct;
					closeModal();
					if (act === "new") {
						actions.resetToHome();
					} else if (act === "telemetry") {
						state.veilLifted = true;
						state.telemetryDrawerOpen = true;
						actions.renderTopbar();
						actions.renderTelemetryDrawer();
					} else if (act === "xray") {
						state.xray = !state.xray;
						state.veilLifted = true;
						syncBodyClasses();
						actions.renderSidebar();
						actions.renderTopbar();
						actions.renderXrayRibbon();
						actions.renderStage();
					} else if (act === "dossier") {
						state.veilLifted = true;
						actions.renderTopbar();
						openModal("dossier");
					}
				});
			});
		};

		renderSearchResults();

		const cmdInput = document.getElementById("cmd-search-input") as HTMLInputElement | null;
		cmdInput?.focus();
		cmdInput?.setSelectionRange(cmdInput.value.length, cmdInput.value.length);
		cmdInput?.addEventListener("input", () => {
			state.searchQuery = cmdInput.value;
			state.searchSelectedIdx = 0;
			renderSearchResults();
		});
		cmdInput?.addEventListener("keydown", (ev) => {
			if (ev.isComposing) return;
			if (ev.key === "ArrowDown") {
				ev.preventDefault();
				state.searchSelectedIdx += 1;
				renderSearchResults();
			} else if (ev.key === "ArrowUp") {
				ev.preventDefault();
				state.searchSelectedIdx -= 1;
				renderSearchResults();
			} else if (ev.key === "Enter") {
				ev.preventDefault();
				const selected = document.querySelector<HTMLButtonElement>("#cmd-results-root .cmd-row.selected");
				selected?.click();
			} else if (
				ev.key === "Tab" ||
				((ev.key === "ArrowRight" || ev.key === "ArrowLeft") && (ev.altKey || !cmdInput.value))
			) {
				ev.preventDefault();
				const curIdx = tabs.findIndex((t) => t.id === state.searchTab);
				const dir = ev.key === "ArrowLeft" || (ev.key === "Tab" && ev.shiftKey) ? -1 : 1;
				const nextIdx = (curIdx + dir + tabs.length) % tabs.length;
				state.searchTab = tabs[nextIdx].id;
				state.searchSelectedIdx = 0;
				renderSearchResults();
			}
		});
		root.querySelectorAll<HTMLButtonElement>("[data-cmd-tab]").forEach((btn) => {
			btn.addEventListener("click", () => {
				state.searchTab = btn.dataset.cmdTab as typeof state.searchTab;
				state.searchSelectedIdx = 0;
				renderSearchResults();
				cmdInput?.focus();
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
			actions.renderStage();
			actions.recordBehavior("COWORK_MULTI_AGENT_ARMED", 14);
			actions.showToast(cw.activeBanner);
		});
	} else if (state.modal === "language") {
		const lm = dict.chat.languageModal;
		const catalog: Array<{ code: string; native: string; enName: string; supported?: LocaleCode; risk?: string }> = [
			{ code: "en", native: "English (US)", enName: "English", supported: "en" },
			{ code: "zh-CN", native: "中文（简体）", enName: "Simplified Chinese", supported: "zh-CN", risk: "+35%" },
			{ code: "zh-TW", native: "中文（繁體）", enName: "Traditional Chinese", supported: "zh-TW", risk: "+18%" },
			{ code: "ja", native: "日本語", enName: "Japanese", supported: "ja" },
			{ code: "zh-HK", native: "中文（香港）", enName: "Chinese (Hong Kong)", risk: "BLOCKED" },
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

		root.innerHTML = `
			<div class="cds-modal-panel lang-modal" role="dialog" aria-modal="true">
				<div class="cds-modal-head">
					<h3>${esc(lm.title)}</h3>
					<button type="button" class="icon-btn" id="btn-modal-x" aria-label="Close">✕</button>
				</div>
				<div class="lang-search-wrap">
					<input type="text" class="cds-input" id="inp-lang-modal-search" placeholder="${esc(lm.searchPlaceholder)}" value="${esc(state.languageQuery)}" />
				</div>
				<div class="lang-grid" id="lang-grid-root" role="radiogroup"></div>
			</div>
		`;

		const renderLangGrid = () => {
			const grid = document.getElementById("lang-grid-root");
			if (!grid) return;
			const q = state.languageQuery.trim().toLowerCase();
			const filtered = catalog.filter(
				(item) => !q || item.native.toLowerCase().includes(q) || item.enName.toLowerCase().includes(q),
			);
			grid.innerHTML = filtered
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
				.join("");

			grid.querySelectorAll<HTMLButtonElement>("[data-lang-card]").forEach((btn) => {
				btn.addEventListener("click", () => {
					const code = btn.dataset.langCard || "";
					const picked = catalog.find((c) => c.code === code);
					if (!picked) return;
					if (picked.supported) {
						closeModal();
						actions.switchLocale(picked.supported);
					} else if (picked.risk === "BLOCKED") {
						actions.recordBehavior(`SELECTED_RESTRICTED_LOCALE_${picked.code.toUpperCase()}`, 18);
						actions.showToast(lm.unsupportedToast.replace("{lang}", picked.native));
					} else {
						actions.showToast(lm.previewOnlyToast.replace("{lang}", picked.native));
					}
				});
			});
		};

		renderLangGrid();

		const langInput = document.getElementById("inp-lang-modal-search") as HTMLInputElement | null;
		langInput?.focus();
		langInput?.setSelectionRange(langInput.value.length, langInput.value.length);
		langInput?.addEventListener("input", () => {
			state.languageQuery = langInput.value;
			renderLangGrid();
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
				actions.setTheme(btn.dataset.setTheme as "light" | "dark");
				renderModal();
			});
		});
		document.getElementById("btn-set-open-lang")?.addEventListener("click", () => openModal("language"));
		document.getElementById("btn-set-archive")?.addEventListener("click", () => {
			state.veilLifted = true;
			actions.renderTopbar();
			openModal("dossier");
		});
		document.getElementById("btn-set-open-telemetry")?.addEventListener("click", () => {
			closeModal();
			state.veilLifted = true;
			state.telemetryDrawerOpen = true;
			actions.renderTopbar();
			actions.renderTelemetryDrawer();
		});
		document.getElementById("btn-set-refund")?.addEventListener("click", (ev) => {
			const btn = ev.currentTarget as HTMLButtonElement;
			btn.disabled = true;
			btn.textContent = sm.billingCheckingBtn;
			actions.recordBehavior("REQUESTED_PRORATED_REFUND_PREEMPT", 24);
			registerModalTimeout(
				window.setTimeout(() => {
					closeModal();
					void actions.triggerChatTrap(dict.chat.quickPrompts.refundSettings, "refund_preempt");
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
			actions.resetToHome();
			actions.renderSidebar();
			actions.renderTopbar();
			actions.renderTelemetryDrawer();
			actions.showToast(am.resetDoneToast);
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
