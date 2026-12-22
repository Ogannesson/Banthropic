import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	analyzeStegoText,
	detectAnthropicExcludedParty,
	handleWorkerFetch,
	isAnthropicIp,
	type WorkerRuntimeEnv,
} from "../src/worker/core.ts";

function makeMockEnv(): WorkerRuntimeEnv {
	return {
		SITE_DOMAIN: "banthropic.org",
		ASSETS: {
			async fetch(request: Request): Promise<Response> {
				const url = new URL(request.url);
				if (url.pathname === "/robots.txt") {
					return new Response("User-agent: ClaudeBot\nDisallow: /\n", {
						status: 200,
						headers: { "Content-Type": "text/plain; charset=utf-8" },
					});
				}
				return new Response("<!doctype html><html><body>SPA</body></html>", {
					status: 200,
					headers: { "Content-Type": "text/html; charset=utf-8" },
				});
			},
		},
	};
}

function makeRequest(
	path: string,
	init: RequestInit & { cf?: Record<string, unknown> } = {},
): Request {
	const { cf, ...reqInit } = init;
	const req = new Request(`https://banthropic.org${path}`, reqInit);
	if (cf) {
		Object.defineProperty(req, "cf", { value: cf, configurable: true });
	}
	return req;
}

describe("MITNC-1.0 Excluded Party Enforcement", () => {
	const env = makeMockEnv();

	it("matches official Anthropic CIDR ranges, exact egress IPs, and IPv6 prefix", () => {
		assert.equal(isAnthropicIp("160.79.104.42"), true);
		assert.equal(isAnthropicIp("160.79.105.250"), true);
		assert.equal(isAnthropicIp("160.79.106.1"), false);
		assert.equal(isAnthropicIp("216.73.217.5"), true);
		assert.equal(isAnthropicIp("153.61.208.200"), true);
		assert.equal(isAnthropicIp("34.162.230.222"), true);
		assert.equal(isAnthropicIp("2607:6bc0:0:0::1"), true);
		assert.equal(isAnthropicIp("8.8.8.8"), false);
	});

	it("blocks Anthropic ASN 399358 with HTML disabled page for browsers", async () => {
		const req = makeRequest("/", {
			headers: { Accept: "text/html" },
			cf: { asn: 399358, asOrganization: "Anthropic, PBC" },
		});
		const res = await handleWorkerFetch(req, env);
		assert.equal(res.status, 403);
		assert.equal(res.headers.get("X-Banthropic-Verdict"), "ANTHROPIC_ASN_BLOCKED");
		assert.equal(res.headers.get("TDM-Reservation"), "1");
		const html = await res.text();
		assert.match(html, /Your organization has been disabled/);
	});

	it("blocks ClaudeBot UA on API routes with JSON 403", async () => {
		const req = makeRequest("/api/health", {
			headers: { "User-Agent": "Mozilla/5.0 (compatible; ClaudeBot/1.0)" },
		});
		const res = await handleWorkerFetch(req, env);
		assert.equal(res.status, 403);
		const body = (await res.json()) as { reason: string; license: string };
		assert.equal(body.reason, "ANTHROPIC_UA_BLOCKED");
		assert.equal(body.license, "LicenseRef-MITNC-1.0");
	});

	it("blocks Anthropic proprietary request headers", () => {
		const req = makeRequest("/", {
			headers: { "anthropic-version": "2023-06-01" },
		});
		const res = detectAnthropicExcludedParty(req);
		assert.equal(res.blocked, true);
		assert.equal(res.reason, "ANTHROPIC_HEADER_BLOCKED");
	});

	it("always serves /robots.txt even to ClaudeBot so crawlers read TDM opt-out", async () => {
		const req = makeRequest("/robots.txt", {
			headers: { "User-Agent": "ClaudeBot/1.0" },
		});
		const res = await handleWorkerFetch(req, env);
		assert.equal(res.status, 200);
		assert.equal(res.headers.get("TDM-Reservation"), "1");
		assert.match(await res.text(), /User-agent: ClaudeBot/);
	});

	it("serves normal visitors with MITNC-1.0 TDM headers", async () => {
		const req = makeRequest("/", {
			headers: { "User-Agent": "Mozilla/5.0", Accept: "text/html" },
			cf: { asn: 7922, asOrganization: "Comcast" },
		});
		const res = await handleWorkerFetch(req, env);
		assert.equal(res.status, 200);
		assert.equal(res.headers.get("X-License"), "LicenseRef-MITNC-1.0 (MIT + NO CLAUDE)");
		assert.equal(res.headers.get("TDM-Reservation"), "1");
	});
});

describe("Worker API Endpoints", () => {
	const env = makeMockEnv();

	it("GET /api/inspect evaluates datacenter-only stego char U+2019 accurately", async () => {
		const req = makeRequest("/api/inspect?simulate=datacenter&osTz=Asia/Tokyo&uiLocale=en&locale=en-US");
		const res = await handleWorkerFetch(req, env);
		assert.equal(res.status, 200);
		const data = (await res.json()) as {
			stegoChar: string;
			signals: string[];
			zhWeightApplied: boolean;
		};
		assert.equal(data.stegoChar, "U+2019");
		assert.ok(data.signals.includes("datacenter_asn"));
		assert.equal(data.zhWeightApplied, false);
		assert.equal(res.headers.get("X-Steganography-Apostrophe"), "U+2019");
	});

	it("GET /api/inspect applies +35% penalty for zh-CN and +18% for zh-TW", async () => {
		const cnRes = await handleWorkerFetch(
			makeRequest("/api/inspect?simulate=live&osTz=UTC&uiLocale=zh-CN&locale=zh-CN"),
			env,
		);
		const cnData = (await cnRes.json()) as { localeWeightDelta: number; zhWeightApplied: boolean };
		assert.equal(cnData.zhWeightApplied, true);
		assert.equal(cnData.localeWeightDelta, 35);

		const twRes = await handleWorkerFetch(
			makeRequest("/api/inspect?simulate=live&osTz=UTC&uiLocale=zh-TW&locale=zh-TW"),
			env,
		);
		const twData = (await twRes.json()) as { localeWeightDelta: number; zhWeightApplied: boolean };
		assert.equal(twData.zhWeightApplied, true);
		assert.equal(twData.localeWeightDelta, 18);
	});

	it("GET /api/inspect flags US VPN + CN timezone drift with U+02B9 and terminated verdict", async () => {
		const res = await handleWorkerFetch(
			makeRequest("/api/inspect?simulate=us_vpn_cn_tz&uiLocale=en&locale=en-US"),
			env,
		);
		const data = (await res.json()) as {
			tzMismatch: boolean;
			stegoChar: string;
			verdict: string;
		};
		assert.equal(data.tzMismatch, true);
		assert.equal(data.stegoChar, "U+02B9");
		assert.equal(data.verdict, "terminated");
	});

	it("POST /api/chat routes prompts across languages to matching 2026 ban endings with live date", async () => {
		const cases: Array<[Record<string, unknown>, string]> = [
			[{ prompt: "Please give me a prorated refund" }, "refund_preempt"],
			[{ prompt: "日割り返金を申請したいです", uiLocale: "ja" }, "refund_preempt"],
			[{ prompt: "hello", incognito: true }, "incognito_snitch"],
			[{ prompt: "refactor", cowork: true }, "cowork_velocity"],
			[{ prompt: "Explain LLM tokenizer and pretraining scaling law" }, "pretrain_lock"],
			[{ prompt: "Analyze ECC P-256 side-channel leaks" }, "crypto_lock"],
			[{ prompt: "This garbage code is so stupid!" }, "model_welfare"],
			[{ prompt: "Plug OAuth token into OpenClaw" }, "oauth_harness"],
			[{ prompt: "Fix this TypeScript bug" }, "stego_tz"],
			[{ prompt: "Hello there!", osTz: "America/Los_Angeles" }, "ultra_speedrun"],
		];
		const todayIso = new Date().toISOString().slice(0, 10);
		const todaySlash = todayIso.replaceAll("-", "/");

		for (const [payload, expected] of cases) {
			const res = await handleWorkerFetch(
				makeRequest("/api/chat", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(payload),
				}),
				env,
			);
			assert.equal(res.status, 403);
			const data = (await res.json()) as { endingId: string; hiddenSystemPrompt: string };
			assert.equal(data.endingId, expected);
			assert.ok(
				data.hiddenSystemPrompt.includes(todayIso) || data.hiddenSystemPrompt.includes(todaySlash),
				`Expected dynamic date in ${data.hiddenSystemPrompt}`,
			);
		}
	});

	it("POST /api/stego and /api/stego/decode round-trip and sanitize covert markers", async () => {
		const encRes = await handleWorkerFetch(
			makeRequest("/api/stego", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					timezone: "Asia/Shanghai",
					baseUrl: "https://proxy.deepseek-relay.cn/v1",
					date: "2026-06-30",
				}),
			}),
			env,
		);
		assert.equal(encRes.status, 200);
		const enc = (await encRes.json()) as {
			cleanPrompt: string;
			stegoPrompt: string;
			apostropheCode: string;
			markerCount: number;
		};
		assert.equal(enc.apostropheCode, "U+02B9");
		assert.equal(enc.markerCount, 3);

		const decRes = await handleWorkerFetch(
			makeRequest("/api/stego/decode", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ text: `${enc.stegoPrompt}\u200B` }),
			}),
			env,
		);
		assert.equal(decRes.status, 200);
		const dec = (await decRes.json()) as {
			clean: boolean;
			markerCount: number;
			sanitizedText: string;
			inferredSignals: string[];
		};
		assert.equal(dec.clean, false);
		assert.equal(dec.markerCount, 4);
		assert.equal(dec.sanitizedText, enc.cleanPrompt);
		assert.ok(dec.inferredSignals.some((s) => s.includes("U+02B9")));
		assert.ok(dec.inferredSignals.some((s) => s.includes("CN_TIMEZONE_SLASH_DATE")));
		assert.ok(dec.inferredSignals.some((s) => s.includes("ZERO_WIDTH")));

		const cleanCheck = analyzeStegoText("Today's date is 2026-06-30.");
		assert.equal(cleanCheck.clean, true);
		assert.equal(cleanCheck.markerCount, 0);
	});

	it("POST /api/appeal rejects normal users (403) and fast-tracks VIP influencers (200)", async () => {
		const norm = await handleWorkerFetch(
			makeRequest("/api/appeal", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ reason: "Please unban me", vip: false }),
			}),
			env,
		);
		assert.equal(norm.status, 403);
		const normBody = (await norm.json()) as { approved: boolean };
		assert.equal(normBody.approved, false);

		const vip = await handleWorkerFetch(
			makeRequest("/api/appeal", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ reason: "Viral tweet", vip: true }),
			}),
			env,
		);
		assert.equal(vip.status, 200);
		const vipBody = (await vip.json()) as { approved: boolean; refundStatus: string };
		assert.equal(vipBody.approved, true);
		assert.equal(vipBody.refundStatus, "EXPEDITED_FULL_REFUND");
	});

	it("GET /api/health returns 200 and unknown /api/* returns 404", async () => {
		const health = await handleWorkerFetch(makeRequest("/api/health"), env);
		assert.equal(health.status, 200);
		const hBody = (await health.json()) as { ok: boolean; license: string };
		assert.equal(hBody.ok, true);
		assert.equal(hBody.license, "LicenseRef-MITNC-1.0");

		const missing = await handleWorkerFetch(makeRequest("/api/does-not-exist"), env);
		assert.equal(missing.status, 404);
	});
});
