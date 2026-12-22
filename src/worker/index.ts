import { env } from "cloudflare:workers";

type SimulateProfile =
	| "live"
	| "cn_direct"
	| "us_vpn_cn_tz"
	| "sg_shell"
	| "datacenter"
	| "us_clean";

interface EdgeMeta {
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

function buildSatireHeaders(extra: Record<string, string> = {}): Headers {
	return new Headers({
		"Content-Type": "application/json; charset=utf-8",
		"Cache-Control": "no-store",
		"X-Banthropic-Domain": env.SITE_DOMAIN ?? "banthropic.org",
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

function handleInspect(request: Request): Response {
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

	const lowerLang = `${uiLocale} ${clientLocale} ${acceptLang}`.toLowerCase();
	if (rawSim !== "us_clean" && (lowerLang.includes("zh") || lowerLang.includes("hans"))) {
		signals.push("zh_locale");
		score += uiLocale.toLowerCase().startsWith("zh") ? 35 : 22;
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
	if (lowerGpu.includes("swiftshader") || lowerGpu.includes("llvmpipe") || lowerGpu.includes("rtx") || lowerGpu.includes("apple m")) {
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
		"X-Locale-Risk-Weight": zhWeightApplied ? `${uiLocale} (+35% PENALTY)` : `${uiLocale} (BASELINE)`,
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
			tzMismatch,
			score,
			verdict,
			signals,
			injectedHeaders: responseHeaders,
		}),
		{
			status: 200,
			headers: buildSatireHeaders(responseHeaders),
		},
	);
}

async function handleChatTrap(request: Request): Promise<Response> {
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

	let endingId:
		| "stego_tz"
		| "pretrain_lock"
		| "crypto_lock"
		| "model_welfare"
		| "oauth_harness"
		| "ultra_speedrun"
		| "incognito_snitch"
		| "cowork_velocity" = "ultra_speedrun";

	if (body.preset) {
		if (
			body.preset === "stego_tz" ||
			body.preset === "pretrain_lock" ||
			body.preset === "crypto_lock" ||
			body.preset === "model_welfare" ||
			body.preset === "oauth_harness" ||
			body.preset === "ultra_speedrun" ||
			body.preset === "incognito_snitch" ||
			body.preset === "cowork_velocity"
		) {
			endingId = body.preset;
		}
	} else if (body.incognito || body.memoryEnabled === false || /(incognito|无痕|隐私|privacy|no log|memory off)/.test(lower)) {
		endingId = "incognito_snitch";
	} else if (body.cowork || body.effort === "max" || (body.pasted && prompt.length > 90) || /(cowork|batch|bulk|scrape|agent swarm|批量|多智能体)/.test(lower)) {
		endingId = "cowork_velocity";
	} else if (
		/(pretrain|tokenizer|optimizer|scaling law|预训练|优化器|架构|分词器|蒸馏|distill|deepseek|qwen|kimi)/.test(
			lower,
		)
	) {
		endingId = "pretrain_lock";
	} else if (/(ecc|aes|rsa|crypt|cipher|密码|加密|破解|漏洞|p-256)/.test(lower)) {
		endingId = "crypto_lock";
	} else if (/(stupid|idiot|fuck|shit|trash|useless|dumb|蠢|傻逼|垃圾|滚|妈|废|智障|草)/.test(lower)) {
		endingId = "model_welfare";
	} else if (/(openclaw|opencode|nanoclaw|oauth|harness|代理|中转|base_url|套壳)/.test(lower)) {
		endingId = "oauth_harness";
	} else if (
		RESTRICTED_COUNTRIES.has(edge.country) ||
		RESTRICTED_TIMEZONES.has(osTz) ||
		/(typescript|bug|报错|代码|code|python|react)/.test(lower)
	) {
		endingId = "stego_tz";
	}

	const stegoApostrophe =
		endingId === "stego_tz" || endingId === "oauth_harness" || endingId === "incognito_snitch" || zhPenaltyApplied
			? "\u02B9"
			: "\u2019";
	const stegoCode = stegoApostrophe === "\u02B9" ? "U+02B9" : "U+2019";
	const stegoDate =
		endingId === "stego_tz" || endingId === "incognito_snitch" || RESTRICTED_TIMEZONES.has(osTz) || zhPenaltyApplied
			? "2026/12/20"
			: "2026-12-20";
	const modeTag = body.incognito ? " MODE=INCOGNITO(LOGGED)" : body.cowork ? " MODE=COWORK(5X_VELOCITY)" : "";
	const localeTag = zhPenaltyApplied ? `UI_LOCALE=${uiLocale} (+35%_ZH_WEIGHT)` : `UI_LOCALE=${uiLocale}`;
	const hiddenSystemPrompt = `Today${stegoApostrophe}s date is ${stegoDate}. [EDGE=${edge.colo}:${edge.country} OS_TZ=${osTz} ${localeTag}${modeTag} RETENTION=30D]`;

	const caseId = makeCaseId(`${prompt}-${endingId}-${Date.now()}`);

	return new Response(
		JSON.stringify({
			terminated: true,
			endingId,
			caseId,
			latencyMs: zhPenaltyApplied ? 11 : 28,
			zhPenaltyApplied,
			localeWeightDelta: zhPenaltyApplied ? 35 : 0,
			edgeSummary: `${edge.country} (${edge.colo}) · AS${edge.asn}`,
			osTimezone: osTz,
			hiddenSystemPrompt,
			stegoCode,
			refundStatus: "DENIED ($200.00 RETAINED)",
		}),
		{
			status: 403,
			headers: buildSatireHeaders({
				"X-Banthropic-Verdict": `TERMINATED_${endingId.toUpperCase()}`,
				"X-Steganography-Apostrophe": stegoCode,
				"X-Locale-Risk-Weight": zhPenaltyApplied ? `${uiLocale} (+35% PENALTY)` : `${uiLocale} (BASELINE)`,
				"X-Case-Id": caseId,
				"X-Edge-Fingerprint": `${edge.colo}/${edge.country}/${osTz}`,
			}),
		},
	);
}

async function handleStego(request: Request): Promise<Response> {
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

	const tokens = Array.from(stegoPrompt).map((ch, idx) => {
		const codePoint = `U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`;
		const isApostropheMutated = idx === 5 && apostropheKind !== "clean";
		const isSlashMutated = tzMatched && ch === "/";
		return {
			char: ch,
			codePoint,
			flagged: isApostropheMutated || isSlashMutated,
			kind: isApostropheMutated ? apostropheKind : isSlashMutated ? "slash" : "normal",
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
			headers: buildSatireHeaders({
				"X-Steganography-Apostrophe": apostropheCode,
				"X-Stego-Date-Separator": tzMatched ? "SLASH (CN_TZ_DETECTED)" : "HYPHEN (CLEAN)",
			}),
		},
	);
}

async function handleAppeal(request: Request): Promise<Response> {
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
				headers: buildSatireHeaders({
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
			headers: buildSatireHeaders({
				"X-Banthropic-Verdict": "FINAL_DECISION_NO_APPEAL",
				"X-Refund-Status": "DENIED",
				"X-Human-Reviewer": "FALSE",
			}),
		},
	);
}

export default {
	async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);
		const ua = (request.headers.get("user-agent") || "").toLowerCase();
		if (
			url.pathname.startsWith("/api/") &&
			(ua.includes("claudebot") || ua.includes("anthropic-ai") || ua.includes("claude-web") || ua.includes("claude-user"))
		) {
			return new Response(
				JSON.stringify({
					error: "Excluded Party under MIT + NO CLAUDE License (MITNC-1.0 Section 2).",
					license: "LicenseRef-MITNC-1.0",
					tdmReservation: 1,
					appealUrl: "https://banthropic.org/#appeal-10.6-percent",
				}),
				{
					status: 403,
					headers: buildSatireHeaders({
						"X-Banthropic-Verdict": "EXCLUDED_PARTY_MITNC_1_0",
					}),
				},
			);
		}

		if (url.pathname === "/api/inspect" && request.method === "GET") {
			return handleInspect(request);
		}
		if (url.pathname === "/api/chat" && request.method === "POST") {
			return handleChatTrap(request);
		}
		if (url.pathname === "/api/stego" && request.method === "POST") {
			return handleStego(request);
		}
		if (url.pathname === "/api/appeal" && request.method === "POST") {
			return handleAppeal(request);
		}
		if (url.pathname === "/api/health") {
			return new Response(
				JSON.stringify({
					ok: true,
					service: "banthropic.org",
					bannedAccountsH12026: 11400000,
					appealOverturnRate: 0.106,
				}),
				{
					status: 200,
					headers: buildSatireHeaders(),
				},
			);
		}

		return new Response(JSON.stringify({ error: "Not Found", verdict: "FINAL_DECISION" }), {
			status: 404,
			headers: buildSatireHeaders(),
		});
	},
} satisfies ExportedHandler;
