import { getDictionary } from "../i18n/index.ts";
import { actions, esc, getBrowserOsTz, HARDWARE_PROBES, state } from "./state.ts";

export function renderTelemetryDrawer(): void {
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

	const stegoChar =
		edge?.stegoChar ??
		(signals.has("datacenter_asn") && signals.has("restricted_timezone")
			? "U+02B9"
			: signals.has("datacenter_asn")
				? "U+2019"
				: signals.has("restricted_timezone")
					? "U+02BC"
					: "U+0027");

	const stegoDetail =
		stegoChar === "U+02B9"
			? "U+02B9 + Slash Date (PROXY + CN TZ)"
			: stegoChar === "U+2019"
				? "U+2019 (Datacenter / Proxy ASN)"
				: stegoChar === "U+02BC"
					? "U+02BC + Slash Date (CN TZ)"
					: "U+0027 (Baseline Armed)";

	const localeDelta =
		edge?.localeWeightDelta ?? (state.locale === "zh-CN" ? 35 : state.locale === "zh-TW" ? 18 : 0);

	const probes: Array<{ label: string; status: "ok" | "warn" | "crit"; detail: string }> = [
		{
			label: td.checkLabels.edgeGeo,
			status: signals.has("restricted_country") ? "crit" : "ok",
			detail: edge
				? `${edge.edge.country} · ${edge.edge.city} (${edge.edge.colo})`
				: "Probing Cloudflare Edge…",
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
			status: localeDelta >= 35 ? "crit" : localeDelta > 0 ? "warn" : "ok",
			detail: `UI=${state.locale} · Browser=${navigator.language || "en"} (${localeDelta > 0 ? `+${localeDelta}% PENALTY` : "+0%"})`,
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
			status: stegoChar === "U+02B9" ? "crit" : stegoChar !== "U+0027" ? "warn" : "ok",
			detail: stegoDetail,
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
							(p) =>
								`<button type="button" class="profile-pill ${state.simProfile === p.id ? "active" : ""}" data-sim-profile="${p.id}">${esc(p.label)}</button>`,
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
										(ev) =>
											`<div class="ledger-item"><span>${esc(ev.time)} · ${esc(ev.code)}</span><span style="color:#dc2626;font-weight:600;">+${ev.delta}</span></div>`,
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
		actions.renderTopbar();
		renderTelemetryDrawer();
	});
	root.querySelectorAll<HTMLButtonElement>("[data-sim-profile]").forEach((btn) => {
		btn.addEventListener("click", () => {
			state.simProfile = btn.dataset.simProfile as typeof state.simProfile;
			void actions.fetchEdgeTelemetry();
			renderTelemetryDrawer();
		});
	});
}
