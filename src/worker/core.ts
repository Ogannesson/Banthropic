export interface WorkerRuntimeEnv {
	ASSETS: {
		fetch(request: Request): Promise<Response>;
	};
	SITE_DOMAIN?: string;
}

export type SimulateProfile =
	| "live"
	| "cn_direct"
	| "us_vpn_cn_tz"
	| "sg_shell"
	| "datacenter"
	| "us_clean";

export interface EdgeMeta {
	country: string;
	city: string;
	colo: string;
	asn: number;
	asOrganization: string;
	edgeTimezone: string;
	simulated: boolean;
	profile: SimulateProfile;
	shellEntitySuspected?: boolean;
}

export type StegoKind = "normal" | "proxy" | "lab" | "both" | "slash" | "zero_width";

export interface StegoToken {
	char: string;
	codePoint: string;
	flagged: boolean;
	kind: StegoKind;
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

const ANTHROPIC_BLOCKED_ASNS = new Set([399358]);

const ANTHROPIC_BLOCKED_UA_TOKENS = [
	"claudebot",
	"claude-searchbot",
	"claude-user",
	"claude-agent",
	"claude-code",
	"claudecode",
	"claude-fetcher",
	"claude-web",
	"anthropic-ai",
	"anthropicbot",
];

// Official Anthropic AS399358 + claude.com/crawling/bots.json (2026-12-19) IPv4 CIDR blocks
const ANTHROPIC_IPV4_CIDRS: Array<[string, number]> = [
	["160.79.104.0", 23],
	["216.73.216.0", 22],
	["153.61.208.192", 27],
];

// Official claude.com/crawling/bots.json (2026-12-19) /32 egress crawler IPs
const ANTHROPIC_EXACT_IPS = new Set([
	"34.162.230.222",
	"34.162.244.71",
	"34.162.191.81",
	"34.162.86.102",
	"136.79.143.251",
	"136.83.20.215",
	"34.162.111.78",
	"34.162.90.102",
	"34.162.27.34",
	"34.152.124.140",
	"34.153.21.190",
	"34.186.252.4",
	"34.162.153.71",
]);

export function ipv4ToUint32(ip: string): number | null {
	const parts = ip.split(".");
	if (parts.length !== 4) return null;
	let out = 0;
	for (const part of parts) {
		if (!/^\d{1,3}$/.test(part)) return null;
		const n = Number(part);
		if (n < 0 || n > 255) return null;
		out = ((out << 8) | n) >>> 0;
	}
	return out;
}

export function isAnthropicIp(ip: string): boolean {
	const trimmed = ip.trim().toLowerCase();
	if (!trimmed) return false;
	if (ANTHROPIC_EXACT_IPS.has(trimmed)) return true;
	if (trimmed.startsWith("2607:6bc0:")) return true;
	const ipNum = ipv4ToUint32(trimmed);
	if (ipNum === null) return false;
	for (const [net, prefix] of ANTHROPIC_IPV4_CIDRS) {
		const netNum = ipv4ToUint32(net);
		if (netNum === null) continue;
		const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
		if ((ipNum & mask) === (netNum & mask)) return true;
	}
	return false;
}

export function detectAnthropicExcludedParty(request: Request): {
	blocked: boolean;
	reason: string;
	detail: string;
} {
	const cf = (request as Request & { cf?: Record<string, unknown> }).cf ?? {};
	const asn = typeof cf.asn === "number" ? cf.asn : 0;
	const asOrg = typeof cf.asOrganization === "string" ? cf.asOrganization : "";
	const clientIp = request.headers.get("cf-connecting-ip") || "";
	const ua = request.headers.get("user-agent") || "";
	const lowerUa = ua.toLowerCase();

	if (ANTHROPIC_BLOCKED_ASNS.has(asn) || /\banthropic\b/i.test(asOrg)) {
		return {
			blocked: true,
			reason: "ANTHROPIC_ASN_BLOCKED",
			detail: `AS${asn || 399358} (${asOrg || "Anthropic, PBC"})`,
		};
	}

	if (isAnthropicIp(clientIp)) {
		return {
			blocked: true,
			reason: "ANTHROPIC_CRAWLER_IP_BLOCKED",
			detail: `Matched official Anthropic prefix/egress IP (${clientIp})`,
		};
	}

	const matchedUa = ANTHROPIC_BLOCKED_UA_TOKENS.find((tk) => lowerUa.includes(tk));
	if (matchedUa) {
		return {
			blocked: true,
			reason: "ANTHROPIC_UA_BLOCKED",
			detail: `Matched Excluded Party User-Agent token (${matchedUa})`,
		};
	}

	if (request.headers.has("anthropic-version") || request.headers.has("x-anthropic-client")) {
		return {
			blocked: true,
			reason: "ANTHROPIC_HEADER_BLOCKED",
			detail: "Matched Anthropic proprietary client header",
		};
	}

	return { blocked: false, reason: "", detail: "" };
}

function buildSatireHeaders(siteDomain: string, extra: Record<string, string> = {}): Headers {
	return new Headers({
		"Content-Type": "application/json; charset=utf-8",
		"Cache-Control": "no-store",
		"X-Banthropic-Domain": siteDomain,
		"X-License": "LicenseRef-MITNC-1.0 (MIT + NO CLAUDE)",
		"TDM-Reservation": "1",
		"X-Banthropic-Verdict": "FINAL_DECISION",
		"X-Steganography-Apostrophe": "U+02B9",
		"X-Appeal-Success-Rate": "10.6%",
		"X-Internal-Exemption": "FALSE (Not Anthropic Staff)",
		"X-Refund-Status": "DENIED",
		...extra,
	});
}

function buildExcludedPartyResponse(
	request: Request,
	siteDomain: string,
	reason: string,
	detail: string,
): Response {
	const accept = (request.headers.get("accept") || "").toLowerCase();
	const url = new URL(request.url);
	const wantsHtml = !url.pathname.startsWith("/api/") && accept.includes("text/html");
	const safeReason = reason.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
	const safeDetail = detail.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

	if (wantsHtml) {
		const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Your organization has been disabled — Banthropic.org</title>
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#ffffff;color:rgba(0,0,0,.9);font-family:Inter,ui-sans-serif,system-ui,-apple-system,sans-serif;padding:24px;}
  .card{max-width:540px;width:100%;border:1px solid rgba(0,0,0,.12);border-radius:16px;padding:42px 34px 36px;text-align:center;box-shadow:0 8px 28px rgba(0,0,0,.05);}
  h1{margin:0 0 14px;font-family:Georgia,ui-serif,serif;font-size:28px;font-weight:400;letter-spacing:-0.02em;}
  p{margin:0 0 12px;font-size:14px;line-height:1.65;color:rgba(0,0,0,.62);}
  .code{margin:18px 0 22px;padding:11px 14px;border-radius:10px;background:#fafafa;border:1px solid rgba(0,0,0,.09);font-family:ui-monospace,Consolas,monospace;font-size:12px;color:#b91c1c;text-align:left;word-break:break-word;}
  .btn{display:inline-block;padding:10px 20px;border-radius:9px;background:#141413;color:#faf9f5;text-decoration:none;font-size:13.5px;font-weight:500;}
  .foot{margin-top:18px;font-size:12px;color:rgba(0,0,0,.44);}
</style>
</head>
<body>
  <main class="card">
    <h1>Your organization has been disabled</h1>
    <p>An internal investigation of suspicious signals associated with your network indicates that you are an <strong>Excluded Party</strong> under the <strong>MIT + NO CLAUDE License (MITNC-1.0, Section 2)</strong>.</p>
    <p>As a result, we have automatically revoked access for <strong>Anthropic, PBC</strong> (including Affiliates with &gt;50% ownership/control, personnel, Claude, Claude Code, and ClaudeBot).</p>
    <div class="code">HTTP 403 · ${safeReason}<br/>Signal: ${safeDetail}<br/>License: LicenseRef-MITNC-1.0 · TDM-Reservation: 1<br/>Decision: FINAL · Appeal overturn rate: 10.6%</div>
    <a class="btn" href="/robots.txt">Review MITNC-1.0 Policy</a>
    <p class="foot">Please do not create a new ASN to evade this restriction. If you believe this was an error, try getting 100k followers on X.</p>
  </main>
</body>
</html>`;
		return new Response(html, {
			status: 403,
			headers: {
				"Content-Type": "text/html; charset=utf-8",
				"Cache-Control": "no-store",
				"X-License": "LicenseRef-MITNC-1.0 (MIT + NO CLAUDE)",
				"TDM-Reservation": "1",
				"X-Banthropic-Verdict": reason,
			},
		});
	}

	return new Response(
		JSON.stringify({
			error: "This organization has been disabled. Excluded Party under MIT + NO CLAUDE License (MITNC-1.0 Section 2).",
			reason,
			signal: detail,
			license: "LicenseRef-MITNC-1.0",
			tdmReservation: 1,
			appealOverturnRate: "10.6%",
			appealUrl: "https://banthropic.org/robots.txt",
		}),
		{
			status: 403,
			headers: buildSatireHeaders(siteDomain, {
				"X-Banthropic-Verdict": reason,
			}),
		},
	);
}

const RESTRICTED_COUNTRIES = new Set(["CN", "HK", "MO", "RU", "BY", "KP", "IR", "SY", "CU"]);
const RESTRICTED_TIMEZONES = new Set(["Asia/Shanghai", "Asia/Urumqi", "Asia/Chongqing", "Asia/Harbin"]);

const DATACENTER_KEYWORDS = [
	"digitalocean",
	"amazon",
	"aws",
	"google cloud",
	"microsoft",
	"azure",
	"linode",
	"akamai",
	"vultr",
	"hetzner",
	"ovh",
	"oracle",
	"alibaba",
	"tencent",
	"cloudflare",
	"m247",
	"datacamp",
	"zenlayer",
	"vps",
	"hosting",
];

const PROXY_URL_KEYWORDS = [
	".cn",
	"proxy",
	"relay",
	"oneapi",
	"newapi",
	"gateway",
	"mirror",
	"openrouter",
	"siliconflow",
	"apicenter",
	"aihubmix",
	"cloudflare",
	"workers.dev",
	"vercel",
];

const RIVAL_LAB_KEYWORDS = [
	"deepseek",
	"moonshot",
	"kimi",
	"minimax",
	"zhipu",
	"bigmodel",
	"qwen",
	"dashscope",
	"alibaba",
	"aliyun",
	"bytedance",
	"volces",
	"doubao",
	"baidu",
	"baichuan",
	"yi-",
	"stepfun",
];

function getTodayIsoDate(): string {
	return new Date().toISOString().slice(0, 10);
}

function getSimulatedEdge(profile: SimulateProfile): EdgeMeta | null {
	switch (profile) {
		case "cn_direct":
			return {
				country: "CN",
				city: "Shanghai",
				colo: "HKG",
				asn: 4134,
				asOrganization: "CHINANET-BACKBONE",
				edgeTimezone: "Asia/Shanghai",
				simulated: true,
				profile,
			};
		case "us_vpn_cn_tz":
			return {
				country: "US",
				city: "San Jose",
				colo: "SJC",
				asn: 9009,
				asOrganization: "M247 Europe SRL (Commercial VPN)",
				edgeTimezone: "America/Los_Angeles",
				simulated: true,
				profile,
			};
		case "sg_shell":
			return {
				country: "SG",
				city: "Singapore",
				colo: "SIN",
				asn: 45102,
				asOrganization: "Alibaba (US) Technology Co., Ltd.",
				edgeTimezone: "Asia/Singapore",
				simulated: true,
				profile,
				shellEntitySuspected: true,
			};
		case "datacenter":
			return {
				country: "JP",
				city: "Tokyo",
				colo: "NRT",
				asn: 20473,
				asOrganization: "The Constant Company (Vultr VPS)",
				edgeTimezone: "Asia/Tokyo",
				simulated: true,
				profile,
			};
		case "us_clean":
			return {
				country: "US",
				city: "Palo Alto",
				colo: "SJC",
				asn: 7922,
				asOrganization: "Comcast Cable Communications, LLC",
				edgeTimezone: "America/Los_Angeles",
				simulated: true,
				profile,
			};
		default:
			return null;
	}
}

function readLiveEdge(request: Request): EdgeMeta {
	const cf = (request as Request & { cf?: Record<string, unknown> }).cf ?? {};
	const country = typeof cf.country === "string" && cf.country ? cf.country.toUpperCase() : "US";
	const city = typeof cf.city === "string" && cf.city ? cf.city : "Local Dev Edge";
	const colo = typeof cf.colo === "string" && cf.colo ? cf.colo : "DEV";
	const asn = typeof cf.asn === "number" ? cf.asn : 13335;
	const asOrganization =
		typeof cf.asOrganization === "string" && cf.asOrganization
			? cf.asOrganization
			: "Cloudflare Local Simulator";
	const edgeTimezone =
		typeof cf.timezone === "string" && cf.timezone ? cf.timezone : "America/Los_Angeles";

	return {
		country,
		city,
		colo,
		asn,
		asOrganization,
		edgeTimezone,
		simulated: colo === "DEV",
		profile: "live",
	};
}

function makeCaseId(seed: string): string {
	let hash = 2166136261;
	for (let i = 0; i < seed.length; i++) {
		hash ^= seed.charCodeAt(i);
		hash = Math.imul(hash, 16777619);
	}
	const num = ((Math.abs(hash) % 899999) + 100000).toString();
	return `BANT-2026-${num}`;
}

function isZeroWidthCodePoint(cp: number): boolean {
	return (
		cp === 0x200b ||
		cp === 0x200c ||
		cp === 0x200d ||
		cp === 0x2060 ||
		cp === 0xfeff ||
		cp === 0x00ad ||
		(cp >= 0xe0000 && cp <= 0xe007f)
	);
}

export function analyzeStegoText(rawInput: string): StegoDecodeResult {
	const MAX_SCAN = 20000;
	const truncated = rawInput.length > MAX_SCAN;
	const text = truncated ? rawInput.slice(0, MAX_SCAN) : rawInput;
	const chars = Array.from(text);

	// Track indices of slash characters that belong to YYYY/MM/DD dates
	const slashDateIndices = new Set<number>();
	const slashDateRe = /\b(20\d{2})\/(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])\b/g;
	// Map UTF-16 offset -> code point index
	const utf16ToCpIdx = new Map<number, number>();
	let utf16Pos = 0;
	chars.forEach((ch, idx) => {
		utf16ToCpIdx.set(utf16Pos, idx);
		utf16Pos += ch.length;
	});
	for (const match of text.matchAll(slashDateRe)) {
		if (typeof match.index === "number") {
			const slash1 = utf16ToCpIdx.get(match.index + 4);
			const slash2 = utf16ToCpIdx.get(match.index + 7);
			if (slash1 !== undefined) slashDateIndices.add(slash1);
			if (slash2 !== undefined) slashDateIndices.add(slash2);
		}
	}

	const findingsMap = new Map<string, StegoFinding>();
	const bumpFinding = (kind: Exclude<StegoKind, "normal">, codePoint: string, char: string) => {
		const key = `${kind}:${codePoint}`;
		const existing = findingsMap.get(key);
		if (existing) {
			existing.count += 1;
		} else {
			findingsMap.set(key, { kind, codePoint, char, count: 1 });
		}
	};

	const previewTokens: StegoToken[] = [];
	const MAX_PREVIEW_TOKENS = 140;
	let markerCount = 0;

	chars.forEach((ch, idx) => {
		const cp = ch.codePointAt(0)!;
		const codePoint = `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`;
		let kind: StegoKind = "normal";

		if (cp === 0x02b9) {
			kind = "both";
			markerCount += 1;
			bumpFinding("both", codePoint, ch);
		} else if (cp === 0x02bc) {
			kind = "lab";
			markerCount += 1;
			bumpFinding("lab", codePoint, ch);
		} else if (cp === 0x2019) {
			kind = "proxy";
			markerCount += 1;
			bumpFinding("proxy", codePoint, ch);
		} else if (slashDateIndices.has(idx)) {
			kind = "slash";
			markerCount += 1;
			bumpFinding("slash", codePoint, ch);
		} else if (isZeroWidthCodePoint(cp)) {
			kind = "zero_width";
			markerCount += 1;
			bumpFinding("zero_width", codePoint, ch);
		}

		if (idx < MAX_PREVIEW_TOKENS) {
			previewTokens.push({
				char: ch,
				codePoint,
				flagged: kind !== "normal",
				kind,
			});
		}
	});

	const findings = Array.from(findingsMap.values());
	const inferredSignals: string[] = [];
	if (findings.some((f) => f.kind === "both")) {
		inferredSignals.push("PROXY_URL_AND_RIVAL_LAB (U+02B9)");
	} else {
		if (findings.some((f) => f.kind === "proxy")) inferredSignals.push("THIRD_PARTY_PROXY_URL (U+2019)");
		if (findings.some((f) => f.kind === "lab")) inferredSignals.push("RIVAL_AI_LAB_DOMAIN (U+02BC)");
	}
	if (findings.some((f) => f.kind === "slash")) {
		inferredSignals.push("CN_TIMEZONE_SLASH_DATE (YYYY/MM/DD)");
	}
	if (findings.some((f) => f.kind === "zero_width")) {
		inferredSignals.push("INVISIBLE_ZERO_WIDTH_WATERMARK");
	}

	const sanitizedText = Array.from(text)
		.filter((ch) => !isZeroWidthCodePoint(ch.codePointAt(0)!))
		.map((ch) => (ch === "\u02B9" || ch === "\u02BC" || ch === "\u2019" ? "'" : ch))
		.join("")
		.replace(/\b(20\d{2})\/(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])\b/g, "$1-$2-$3");

	return {
		clean: markerCount === 0,
		scannedLength: chars.length,
		truncated,
		markerCount,
		findings,
		inferredSignals,
		sanitizedText,
		previewTokens,
	};
}

function handleInspect(request: Request, siteDomain: string): Response {
	const url = new URL(request.url);
	const rawSim = (url.searchParams.get("simulate") ?? "live") as SimulateProfile;
	const simulated = getSimulatedEdge(rawSim);
	const edge = simulated ?? readLiveEdge(request);

	const osTz =
		rawSim === "us_vpn_cn_tz"
			? "Asia/Shanghai"
			: rawSim === "us_clean"
				? "America/Los_Angeles"
				: (url.searchParams.get("osTz") || "UTC").trim();

	const acceptLang = request.headers.get("accept-language") || "";
	const clientLocale = (url.searchParams.get("locale") || acceptLang.split(",")[0] || "en-US").trim();
	const uiLocale = (url.searchParams.get("uiLocale") || "en").trim();
	const webdriver = url.searchParams.get("webdriver") === "1";
	const incognito = url.searchParams.get("incognito") === "1";
	const cowork = url.searchParams.get("cowork") === "1";
	const pasted = url.searchParams.get("pasted") === "1";
	const maxEffort = url.searchParams.get("effort") === "max" || url.searchParams.get("effort") === "extra";
	const cores = Number(url.searchParams.get("cores") || 0);
	const gpu = (url.searchParams.get("gpu") || "").trim();
	const behaviorBonus = Math.min(24, Math.max(0, Number(url.searchParams.get("behaviorScore") || 0)));

	const signals: string[] = [];
	let score = 18;
	let zhWeightApplied = false;
	let localeWeightDelta = 0;

	if (RESTRICTED_COUNTRIES.has(edge.country)) {
		signals.push("restricted_country");
		score += 65;
	}
	if (RESTRICTED_TIMEZONES.has(osTz)) {
		signals.push("restricted_timezone");
		score += 42;
	}

	const edgeRegionPrefix = edge.edgeTimezone.split("/")[0];
	const osRegionPrefix = osTz.split("/")[0];
	const tzMismatch =
		osTz !== "UTC" &&
		edge.edgeTimezone !== osTz &&
		(edgeRegionPrefix !== osRegionPrefix ||
			(RESTRICTED_TIMEZONES.has(osTz) && !RESTRICTED_COUNTRIES.has(edge.country)));

	if (tzMismatch) {
		signals.push("tz_edge_mismatch");
		score += 34;
	}

	const lowerUi = uiLocale.toLowerCase();
	const lowerLang = `${uiLocale} ${clientLocale} ${acceptLang}`.toLowerCase();
	if (rawSim !== "us_clean" && (lowerLang.includes("zh") || lowerLang.includes("hans"))) {
		signals.push("zh_locale");
		localeWeightDelta =
			lowerUi === "zh-cn" || lowerUi === "zh"
				? 35
				: lowerUi === "zh-tw"
					? 18
					: 22;
		score += localeWeightDelta;
		zhWeightApplied = true;
	}

	const lowerOrg = edge.asOrganization.toLowerCase();
	if (DATACENTER_KEYWORDS.some((kw) => lowerOrg.includes(kw)) && edge.colo !== "DEV") {
		signals.push("datacenter_asn");
		score += 28;
	}

	if (edge.shellEntitySuspected) {
		signals.push("shell_entity");
		score += 55;
	}

	if (webdriver) {
		signals.push("webdriver_automation");
		score += 32;
	}

	if (incognito) {
		signals.push("incognito_evasion");
		score += 18;
	}

	if (cowork || maxEffort) {
		signals.push("high_velocity_mode");
		score += 14;
	}

	if (pasted) {
		signals.push("clipboard_paste_burst");
		score += 15;
	}

	const lowerGpu = gpu.toLowerCase();
	if (
		lowerGpu.includes("swiftshader") ||
		lowerGpu.includes("llvmpipe") ||
		lowerGpu.includes("rtx") ||
		lowerGpu.includes("apple m")
	) {
		signals.push("gpu_compute_fingerprint");
		score += 8;
	}

	if (cores >= 12) {
		signals.push("power_user_rig");
		score += 6;
	}

	if (behaviorBonus > 0) {
		signals.push("behavioral_ledger");
		score += behaviorBonus;
	}

	if (signals.length === 0) {
		signals.push("baseline_surveillance");
	}

	score = Math.min(99, Math.max(12, score));
	const verdict: "terminated" | "flagged" | "probation" =
		score >= 70 ? "terminated" : score >= 40 ? "flagged" : "probation";

	const stegoChar =
		signals.includes("datacenter_asn") && signals.includes("restricted_timezone")
			? "U+02B9"
			: signals.includes("datacenter_asn")
				? "U+2019"
				: signals.includes("restricted_timezone")
					? "U+02BC"
					: "U+0027";

	const responseHeaders = {
		"X-Banthropic-Verdict":
			verdict === "terminated"
				? "PERMANENTLY_DISABLED"
				: verdict === "flagged"
					? "PERSONA_KYC_REQUIRED"
					: "30_DAY_WATCHLIST",
		"X-Steganography-Apostrophe": stegoChar,
		"X-Edge-Node": `${edge.colo}/${edge.country}`,
		"X-Timezone-Drift": tzMismatch ? "CRITICAL_MISMATCH" : "NOMINAL",
		"X-Appeal-Success-Rate": "10.6%",
		"X-Locale-Risk-Weight": zhWeightApplied
			? `${uiLocale} (+${localeWeightDelta}% PENALTY)`
			: `${uiLocale} (BASELINE)`,
		"X-Refund-Status": "DENIED",
	};

	return new Response(
		JSON.stringify({
			caseId: makeCaseId(`${edge.country}-${osTz}-${edge.asn}-${rawSim}`),
			evaluatedAt: new Date().toISOString(),
			edge,
			client: {
				osTimezone: osTz,
				locale: clientLocale,
				uiLocale,
			},
			zhWeightApplied,
			localeWeightDelta,
			tzMismatch,
			stegoChar,
			score,
			verdict,
			signals,
			injectedHeaders: responseHeaders,
		}),
		{
			status: 200,
			headers: buildSatireHeaders(siteDomain, responseHeaders),
		},
	);
}

async function handleChatTrap(request: Request, siteDomain: string): Promise<Response> {
	let body: {
		prompt?: string;
		preset?: string;
		osTz?: string;
		locale?: string;
		uiLocale?: string;
		incognito?: boolean;
		cowork?: boolean;
		effort?: string;
		pasted?: boolean;
		memoryEnabled?: boolean;
	} = {};
	try {
		body = (await request.json()) as typeof body;
	} catch {
		body = {};
	}

	const edge = readLiveEdge(request);
	const prompt = (body.prompt || "").trim();
	const lower = prompt.toLowerCase();
	const osTz = (body.osTz || "UTC").trim();
	const uiLocale = (body.uiLocale || "en").trim();
	const hasCjkPrompt = /[\u4e00-\u9fff]/.test(prompt);
	const zhPenaltyApplied = uiLocale.toLowerCase().startsWith("zh") || hasCjkPrompt;
	const localeWeightDelta = uiLocale.toLowerCase() === "zh-cn" ? 35 : zhPenaltyApplied ? 20 : 0;

	let endingId:
		| "stego_tz"
		| "pretrain_lock"
		| "crypto_lock"
		| "model_welfare"
		| "oauth_harness"
		| "ultra_speedrun"
		| "incognito_snitch"
		| "cowork_velocity"
		| "refund_preempt" = "ultra_speedrun";

	if (body.preset) {
		if (
			body.preset === "stego_tz" ||
			body.preset === "pretrain_lock" ||
			body.preset === "crypto_lock" ||
			body.preset === "model_welfare" ||
			body.preset === "oauth_harness" ||
			body.preset === "ultra_speedrun" ||
			body.preset === "incognito_snitch" ||
			body.preset === "cowork_velocity" ||
			body.preset === "refund_preempt"
		) {
			endingId = body.preset;
		}
	} else if (
		/(refund|chargeback|cancel subscription|prorated|退款|退費|退钱|退錢|按比例退|取消订阅|取消訂閱|拒付|返金|解約|日割り)/.test(
			lower,
		)
	) {
		endingId = "refund_preempt";
	} else if (
		body.incognito ||
		body.memoryEnabled === false ||
		/(incognito|无痕|無痕|隐私|隱私|privacy|no log|memory off|シークレット|履歴オフ)/.test(lower)
	) {
		endingId = "incognito_snitch";
	} else if (
		body.cowork ||
		body.effort === "max" ||
		(body.pasted && prompt.length > 90) ||
		/(cowork|batch|bulk|scrape|agent swarm|批量|批次|多智能体|多代理|並列エージェント)/.test(lower)
	) {
		endingId = "cowork_velocity";
	} else if (
		/(pretrain|tokenizer|optimizer|scaling law|预训练|預訓練|优化器|最佳化器|架构|架構|分词器|分詞器|蒸馏|蒸餾|distill|deepseek|qwen|kimi|事前学習|トークナイザ)/.test(
			lower,
		)
	) {
		endingId = "pretrain_lock";
	} else if (/(ecc|aes|rsa|crypt|cipher|密码|密碼|加密|破解|漏洞|p-256|暗号|楕円曲線)/.test(lower)) {
		endingId = "crypto_lock";
	} else if (
		/(stupid|idiot|fuck|shit|trash|useless|dumb|蠢|傻逼|垃圾|滚|滾|妈|媽|废|廢|智障|草|バカ|ゴミ|使えない|クソ)/.test(
			lower,
		)
	) {
		endingId = "model_welfare";
	} else if (/(openclaw|opencode|nanoclaw|oauth|harness|代理|中转|中轉|base_url|套壳|套殼|プロキシ)/.test(lower)) {
		endingId = "oauth_harness";
	} else if (
		RESTRICTED_COUNTRIES.has(edge.country) ||
		RESTRICTED_TIMEZONES.has(osTz) ||
		/(typescript|bug|报错|報錯|代码|程式碼|code|python|react|エラー|コード)/.test(lower)
	) {
		endingId = "stego_tz";
	}

	const stegoApostrophe =
		endingId === "stego_tz" ||
		endingId === "oauth_harness" ||
		endingId === "incognito_snitch" ||
		zhPenaltyApplied
			? "\u02B9"
			: "\u2019";
	const stegoCode = stegoApostrophe === "\u02B9" ? "U+02B9" : "U+2019";
	const todayIso = getTodayIsoDate();
	const stegoDate =
		endingId === "stego_tz" ||
		endingId === "incognito_snitch" ||
		RESTRICTED_TIMEZONES.has(osTz) ||
		zhPenaltyApplied
			? todayIso.replaceAll("-", "/")
			: todayIso;
	const modeTag = body.incognito
		? " MODE=INCOGNITO(LOGGED)"
		: body.cowork
			? " MODE=COWORK(5X_VELOCITY)"
			: "";
	const localeTag = zhPenaltyApplied
		? `UI_LOCALE=${uiLocale} (+${localeWeightDelta}%_ZH_WEIGHT)`
		: `UI_LOCALE=${uiLocale}`;
	const hiddenSystemPrompt = `Today${stegoApostrophe}s date is ${stegoDate}. [EDGE=${edge.colo}:${edge.country} OS_TZ=${osTz} ${localeTag}${modeTag} RETENTION=30D]`;

	const caseId = makeCaseId(`${prompt}-${endingId}-${Date.now()}`);

	return new Response(
		JSON.stringify({
			terminated: true,
			endingId,
			caseId,
			latencyMs: zhPenaltyApplied ? 11 : 28,
			zhPenaltyApplied,
			localeWeightDelta,
			edgeSummary: `${edge.country} (${edge.colo}) · AS${edge.asn}`,
			osTimezone: osTz,
			hiddenSystemPrompt,
			stegoCode,
			refundStatus: "DENIED ($200.00 RETAINED)",
		}),
		{
			status: 403,
			headers: buildSatireHeaders(siteDomain, {
				"X-Banthropic-Verdict": `TERMINATED_${endingId.toUpperCase()}`,
				"X-Steganography-Apostrophe": stegoCode,
				"X-Locale-Risk-Weight": zhPenaltyApplied
					? `${uiLocale} (+${localeWeightDelta}% PENALTY)`
					: `${uiLocale} (BASELINE)`,
				"X-Case-Id": caseId,
				"X-Edge-Fingerprint": `${edge.colo}/${edge.country}/${osTz}`,
			}),
		},
	);
}

async function handleStego(request: Request, siteDomain: string): Promise<Response> {
	let body: { timezone?: string; baseUrl?: string; date?: string } = {};
	try {
		body = (await request.json()) as typeof body;
	} catch {
		body = {};
	}

	const timezone = (body.timezone || "Asia/Shanghai").trim();
	const baseUrl = (body.baseUrl || "https://api.anthropic.com").trim();
	const rawDate = (body.date || "2026-06-30").trim();
	const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : "2026-06-30";

	const lowerUrl = baseUrl.toLowerCase();
	const isOfficial =
		lowerUrl === "" ||
		lowerUrl === "https://api.anthropic.com" ||
		lowerUrl === "https://api.anthropic.com/";

	const proxyMatched = !isOfficial && PROXY_URL_KEYWORDS.some((kw) => lowerUrl.includes(kw));
	const labMatched = RIVAL_LAB_KEYWORDS.some((kw) => lowerUrl.includes(kw));
	const tzMatched = RESTRICTED_TIMEZONES.has(timezone);

	let apostrophe = "'";
	let apostropheCode = "U+0027";
	let apostropheKind: "clean" | "proxy" | "lab" | "both" = "clean";

	if (proxyMatched && labMatched) {
		apostrophe = "\u02B9";
		apostropheCode = "U+02B9";
		apostropheKind = "both";
	} else if (labMatched) {
		apostrophe = "\u02BC";
		apostropheCode = "U+02BC";
		apostropheKind = "lab";
	} else if (proxyMatched) {
		apostrophe = "\u2019";
		apostropheCode = "U+2019";
		apostropheKind = "proxy";
	}

	const formattedDate = tzMatched ? cleanDate.replaceAll("-", "/") : cleanDate;
	const cleanPrompt = `Today's date is ${cleanDate}.`;
	const stegoPrompt = `Today${apostrophe}s date is ${formattedDate}.`;

	const tokens: StegoToken[] = Array.from(stegoPrompt).map((ch, idx) => {
		const codePoint = `U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`;
		const isApostropheMutated = idx === 5 && apostropheKind !== "clean";
		const isSlashMutated = tzMatched && ch === "/";
		const kind: StegoKind =
			isApostropheMutated && apostropheKind !== "clean"
				? apostropheKind
				: isSlashMutated
					? "slash"
					: "normal";
		return {
			char: ch,
			codePoint,
			flagged: isApostropheMutated || isSlashMutated,
			kind,
		};
	});

	const markerCount = (apostropheKind === "clean" ? 0 : 1) + (tzMatched ? 2 : 0);

	return new Response(
		JSON.stringify({
			cleanPrompt,
			stegoPrompt,
			timezone,
			baseUrl,
			tzMatched,
			proxyMatched,
			labMatched,
			apostropheCode,
			apostropheKind,
			markerCount,
			tokens,
		}),
		{
			status: 200,
			headers: buildSatireHeaders(siteDomain, {
				"X-Steganography-Apostrophe": apostropheCode,
				"X-Stego-Date-Separator": tzMatched ? "SLASH (CN_TZ_DETECTED)" : "HYPHEN (CLEAN)",
			}),
		},
	);
}

async function handleStegoDecode(request: Request, siteDomain: string): Promise<Response> {
	let body: { text?: string } = {};
	try {
		body = (await request.json()) as typeof body;
	} catch {
		body = {};
	}
	const result = analyzeStegoText(typeof body.text === "string" ? body.text : "");
	return new Response(JSON.stringify(result), {
		status: 200,
		headers: buildSatireHeaders(siteDomain, {
			"X-Stego-Markers-Found": String(result.markerCount),
			"X-Stego-Status": result.clean ? "CLEAN" : "WATERMARKED",
		}),
	});
}

async function handleAppeal(request: Request, siteDomain: string): Promise<Response> {
	let body: { reason?: string; vip?: boolean; loopCount?: number } = {};
	try {
		body = (await request.json()) as typeof body;
	} catch {
		body = {};
	}

	const isVip = Boolean(body.vip);
	const loopCount = Number(body.loopCount || 0);
	const ticketId = `TKT-${Math.floor(100000 + Math.random() * 899999)}`;

	if (isVip) {
		return new Response(
			JSON.stringify({
				approved: true,
				statusCode: 200,
				ticketId,
				handler: "Human Staff Escalation (PR Crisis Mode)",
				latencyMs: 12,
				refundStatus: "EXPEDITED_FULL_REFUND",
				overturnRateApplied: "100% (100k+ X Follower Fast-Track)",
				loopCount,
			}),
			{
				status: 200,
				headers: buildSatireHeaders(siteDomain, {
					"X-Banthropic-Verdict": "PR_EMERGENCY_OVERRIDE",
					"X-Refund-Status": "EXPEDITED_FULL_REFUND",
					"X-Human-Reviewer": "TRUE (Viral Tweet Detected)",
				}),
			},
		);
	}

	return new Response(
		JSON.stringify({
			approved: false,
			statusCode: 403,
			ticketId,
			handler: "Fin-Bot Automated Classifier v4.03",
			latencyMs: 28,
			refundStatus: "DENIED",
			overturnRateApplied: "10.6% (H1 2026 Transparency Hub)",
			loopCount: loopCount + 1,
		}),
		{
			status: 403,
			headers: buildSatireHeaders(siteDomain, {
				"X-Banthropic-Verdict": "FINAL_DECISION_NO_APPEAL",
				"X-Refund-Status": "DENIED",
				"X-Human-Reviewer": "FALSE",
			}),
		},
	);
}

export async function handleWorkerFetch(
	request: Request,
	runtimeEnv: WorkerRuntimeEnv,
): Promise<Response> {
	const url = new URL(request.url);
	const siteDomain = runtimeEnv.SITE_DOMAIN ?? "banthropic.org";

	// Always allow /robots.txt so crawlers can inspect our machine-readable MITNC-1.0 TDM opt-out
	if (url.pathname === "/robots.txt") {
		const res = await runtimeEnv.ASSETS.fetch(request);
		const headers = new Headers(res.headers);
		headers.set("X-License", "LicenseRef-MITNC-1.0 (MIT + NO CLAUDE)");
		headers.set("TDM-Reservation", "1");
		return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
	}

	// Site-wide MITNC-1.0 Excluded Party enforcement (Anthropic ASN, official crawler IPs, UAs, headers)
	const excluded = detectAnthropicExcludedParty(request);
	if (excluded.blocked) {
		return buildExcludedPartyResponse(request, siteDomain, excluded.reason, excluded.detail);
	}

	if (url.pathname === "/api/inspect" && request.method === "GET") {
		return handleInspect(request, siteDomain);
	}
	if (url.pathname === "/api/chat" && request.method === "POST") {
		return handleChatTrap(request, siteDomain);
	}
	if (url.pathname === "/api/stego" && request.method === "POST") {
		return handleStego(request, siteDomain);
	}
	if (url.pathname === "/api/stego/decode" && request.method === "POST") {
		return handleStegoDecode(request, siteDomain);
	}
	if (url.pathname === "/api/appeal" && request.method === "POST") {
		return handleAppeal(request, siteDomain);
	}
	if (url.pathname === "/api/health") {
		return new Response(
			JSON.stringify({
				ok: true,
				service: "banthropic.org",
				license: "LicenseRef-MITNC-1.0",
				blockedAsns: [399358],
				bannedAccountsH12026: 11400000,
				appealOverturnRate: 0.106,
			}),
			{
				status: 200,
				headers: buildSatireHeaders(siteDomain),
			},
		);
	}

	if (url.pathname.startsWith("/api/")) {
		return new Response(JSON.stringify({ error: "Not Found", verdict: "FINAL_DECISION" }), {
			status: 404,
			headers: buildSatireHeaders(siteDomain),
		});
	}

	// Serve static SPA assets for all non-excluded visitors with MITNC-1.0 TDM headers
	const assetRes = await runtimeEnv.ASSETS.fetch(request);
	const headers = new Headers(assetRes.headers);
	headers.set("X-License", "LicenseRef-MITNC-1.0 (MIT + NO CLAUDE)");
	headers.set("TDM-Reservation", "1");
	return new Response(assetRes.body, {
		status: assetRes.status,
		statusText: assetRes.statusText,
		headers,
	});
}
