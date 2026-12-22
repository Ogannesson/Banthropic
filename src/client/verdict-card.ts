export interface VerdictCardOptions {
	header: string;
	subHeader: string;
	caseId: string;
	caseLabel: string;
	stamp: string;
	tone: "red" | "amber" | "green" | "blue";
	lifespanLabel: string;
	lifespanValue: string;
	refundLabel: string;
	refundValue: string;
	summary: string;
	clausesLabel: string;
	clauses: string[];
	stegoBadge?: string;
	watermark: string;
	footer: string;
}

const DISPLAY_FONT_STACK = '"Newsreader", "Noto Serif SC", "Noto Sans JP", Georgia, serif';
const SANS_FONT_STACK = '"Inter", "Noto Sans SC", "Noto Sans TC", "Noto Sans JP", system-ui, sans-serif';
const MONO_FONT_STACK = '"IBM Plex Mono", "Noto Sans SC", ui-monospace, monospace';

function isCjkChar(ch: string): boolean {
	const cp = ch.codePointAt(0) ?? 0;
	return (
		(cp >= 0x4e00 && cp <= 0x9fff) ||
		(cp >= 0x3040 && cp <= 0x30ff) ||
		(cp >= 0x3400 && cp <= 0x4dbf) ||
		(cp >= 0xff00 && cp <= 0xffef) ||
		(cp >= 0xac00 && cp <= 0xd7af)
	);
}

/**
 * Word-aware wrapping for Latin scripts + character-aware wrapping for CJK/Japanese text,
 * with clean ellipsis truncation when maxLines is exceeded.
 */
function wrapText(
	ctx: CanvasRenderingContext2D,
	text: string,
	maxWidth: number,
	maxLines: number,
): string[] {
	const tokens: string[] = [];
	let buf = "";
	for (const ch of Array.from(text)) {
		if (ch === " ") {
			if (buf) {
				tokens.push(buf);
				buf = "";
			}
			tokens.push(" ");
		} else if (isCjkChar(ch)) {
			if (buf) {
				tokens.push(buf);
				buf = "";
			}
			tokens.push(ch);
		} else {
			buf += ch;
		}
	}
	if (buf) tokens.push(buf);

	const lines: string[] = [];
	let current = "";

	const pushHardBroken = (word: string) => {
		for (const ch of Array.from(word)) {
			const test = current + ch;
			if (ctx.measureText(test).width > maxWidth && current.length > 0) {
				lines.push(current.trimEnd());
				current = ch;
			} else {
				current = test;
			}
		}
	};

	for (const token of tokens) {
		if (token === " " && !current) continue;
		const candidate = current + token;
		if (ctx.measureText(candidate).width <= maxWidth) {
			current = candidate;
		} else if (!current) {
			pushHardBroken(token);
		} else {
			lines.push(current.trimEnd());
			current = token === " " ? "" : token;
			if (ctx.measureText(current).width > maxWidth) {
				const overflow = current;
				current = "";
				pushHardBroken(overflow);
			}
		}
	}
	if (current.trimEnd()) lines.push(current.trimEnd());

	if (lines.length <= maxLines) return lines;
	const clipped = lines.slice(0, maxLines);
	let last = clipped[maxLines - 1];
	while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
		last = Array.from(last).slice(0, -1).join("").trimEnd();
	}
	clipped[maxLines - 1] = `${last}…`;
	return clipped;
}

function truncateLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
	if (ctx.measureText(text).width <= maxWidth) return text;
	let out = text;
	while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
		out = Array.from(out).slice(0, -1).join("").trimEnd();
	}
	return `${out}…`;
}

async function renderVerdictCardCanvas(opts: VerdictCardOptions): Promise<HTMLCanvasElement | null> {
	if (typeof document !== "undefined" && document.fonts?.ready) {
		try {
			await Promise.race([
				document.fonts.ready,
				new Promise((resolve) => window.setTimeout(resolve, 400)),
			]);
		} catch {
			// ignore
		}
	}

	const width = 1200;
	const height = 675;
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext("2d");
	if (!ctx) return null;

	// Cold archival paper background
	ctx.fillStyle = "#EEF1F4";
	ctx.fillRect(0, 0, width, height);

	// Subtle grid lines
	ctx.strokeStyle = "rgba(17, 24, 39, 0.045)";
	ctx.lineWidth = 1;
	for (let x = 0; x < width; x += 30) {
		ctx.beginPath();
		ctx.moveTo(x, 0);
		ctx.lineTo(x, height);
		ctx.stroke();
	}
	for (let y = 0; y < height; y += 30) {
		ctx.beginPath();
		ctx.moveTo(0, y);
		ctx.lineTo(width, y);
		ctx.stroke();
	}

	// Main white bureaucratic card
	const pad = 44;
	ctx.fillStyle = "#FFFFFF";
	ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2);
	ctx.strokeStyle = "#111827";
	ctx.lineWidth = 3;
	ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

	// Top header bar
	ctx.fillStyle = "#111827";
	ctx.fillRect(pad, pad, width - pad * 2, 92);

	ctx.fillStyle = "#FFFFFF";
	ctx.font = `600 28px ${DISPLAY_FONT_STACK}`;
	ctx.fillText(truncateLine(ctx, opts.header, 720), pad + 32, pad + 47);

	ctx.fillStyle = "#94A3B8";
	ctx.font = `500 13.5px ${MONO_FONT_STACK}`;
	ctx.fillText(truncateLine(ctx, opts.subHeader, 720), pad + 32, pad + 73);

	// Case ID on top right
	ctx.textAlign = "right";
	ctx.fillStyle = "#E2E8F0";
	ctx.font = `600 12px ${MONO_FONT_STACK}`;
	ctx.fillText(opts.caseLabel.toUpperCase(), width - pad - 32, pad + 37);
	ctx.fillStyle = opts.tone === "green" ? "#34D399" : "#F87171";
	ctx.font = `700 21px ${MONO_FONT_STACK}`;
	ctx.fillText(opts.caseId, width - pad - 32, pad + 67);
	ctx.textAlign = "left";

	// Two metric boxes
	const boxY = pad + 118;
	const boxW = (width - pad * 2 - 64 - 24) / 2;
	const boxH = 88;

	ctx.fillStyle = "#F8FAFC";
	ctx.strokeStyle = "#CBD5E1";
	ctx.lineWidth = 1.5;
	ctx.fillRect(pad + 32, boxY, boxW, boxH);
	ctx.strokeRect(pad + 32, boxY, boxW, boxH);

	ctx.fillRect(pad + 32 + boxW + 24, boxY, boxW, boxH);
	ctx.strokeRect(pad + 32 + boxW + 24, boxY, boxW, boxH);

	ctx.fillStyle = "#64748B";
	ctx.font = `600 12px ${MONO_FONT_STACK}`;
	ctx.fillText(truncateLine(ctx, opts.lifespanLabel.toUpperCase(), boxW - 36), pad + 50, boxY + 29);
	ctx.fillText(truncateLine(ctx, opts.refundLabel.toUpperCase(), boxW - 36), pad + 50 + boxW + 24, boxY + 29);

	ctx.fillStyle = "#111827";
	ctx.font = `700 21px ${SANS_FONT_STACK}`;
	ctx.fillText(truncateLine(ctx, opts.lifespanValue, boxW - 36), pad + 50, boxY + 64);

	ctx.fillStyle = opts.tone === "green" ? "#059669" : "#C81E1E";
	ctx.fillText(truncateLine(ctx, opts.refundValue, boxW - 36), pad + 50 + boxW + 24, boxY + 64);

	// Left content column width (safely clear of the tilted right-hand stamp)
	const leftColWidth = width - pad * 2 - 395;

	// Summary paragraph
	const summaryY = boxY + boxH + 38;
	ctx.fillStyle = "#1E293B";
	ctx.font = `600 19px ${SANS_FONT_STACK}`;
	const summaryLines = wrapText(ctx, opts.summary, leftColWidth, 3);
	summaryLines.forEach((line, idx) => {
		ctx.fillText(line, pad + 32, summaryY + idx * 29);
	});

	// Triggered clauses list
	const clausesStartY = summaryY + Math.max(2, summaryLines.length) * 29 + 24;
	ctx.fillStyle = "#64748B";
	ctx.font = `700 12px ${MONO_FONT_STACK}`;
	ctx.fillText(truncateLine(ctx, opts.clausesLabel.toUpperCase(), leftColWidth), pad + 32, clausesStartY);

	ctx.fillStyle = "#334155";
	ctx.font = `500 14.5px ${MONO_FONT_STACK}`;
	const shownClauses = opts.clauses.slice(0, 4);
	shownClauses.forEach((clause, idx) => {
		const y = clausesStartY + 26 + idx * 25;
		ctx.fillText(truncateLine(ctx, `▪ ${clause}`, leftColWidth), pad + 32, y);
	});

	// Official tilted rubber stamp on right
	const stampColor =
		opts.tone === "green"
			? "#059669"
			: opts.tone === "amber"
				? "#D97706"
				: opts.tone === "blue"
					? "#1D4ED8"
					: "#C81E1E";

	ctx.save();
	ctx.translate(width - pad - 190, boxY + 215);
	ctx.rotate((-11 * Math.PI) / 180);

	ctx.strokeStyle = stampColor;
	ctx.lineWidth = 5.5;
	ctx.strokeRect(-142, -46, 284, 92);
	ctx.lineWidth = 2;
	ctx.strokeRect(-134, -38, 268, 76);

	ctx.fillStyle = stampColor;
	ctx.textAlign = "center";
	ctx.font = `700 24px ${MONO_FONT_STACK}`;
	ctx.fillText(truncateLine(ctx, opts.stamp, 250), 0, 5);
	ctx.font = `600 11.5px ${MONO_FONT_STACK}`;
	ctx.fillText(opts.watermark, 0, 28);
	ctx.restore();

	// Optional stego/evidence pill tucked neatly beneath the stamp
	if (opts.stegoBadge) {
		const badgeText = truncateLine(ctx, opts.stegoBadge, 276);
		ctx.font = `600 11.5px ${MONO_FONT_STACK}`;
		const bw = Math.min(294, ctx.measureText(badgeText).width + 24);
		const bx = width - pad - 32 - bw;
		const by = height - pad - 92;
		ctx.fillStyle = "#FEF2F2";
		ctx.strokeStyle = "#FECACA";
		ctx.lineWidth = 1.25;
		ctx.fillRect(bx, by, bw, 28);
		ctx.strokeRect(bx, by, bw, 28);
		ctx.fillStyle = "#B91C1C";
		ctx.textAlign = "center";
		ctx.fillText(badgeText, bx + bw / 2, by + 18);
		ctx.textAlign = "left";
	}

	// Bottom footer bar
	ctx.strokeStyle = "#CBD5E1";
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.moveTo(pad + 32, height - pad - 48);
	ctx.lineTo(width - pad - 32, height - pad - 48);
	ctx.stroke();

	ctx.fillStyle = "#64748B";
	ctx.font = `500 13.5px ${MONO_FONT_STACK}`;
	ctx.fillText(truncateLine(ctx, opts.footer, 810), pad + 32, height - pad - 20);
	ctx.textAlign = "right";
	ctx.fillStyle = "#111827";
	ctx.font = `700 14.5px ${MONO_FONT_STACK}`;
	ctx.fillText("https://banthropic.org", width - pad - 32, height - pad - 20);

	return canvas;
}

function triggerCanvasDownload(canvas: HTMLCanvasElement, caseId: string): void {
	const link = document.createElement("a");
	link.download = `banthropic-notice-${caseId.toLowerCase()}.png`;
	link.href = canvas.toDataURL("image/png");
	link.click();
}

export async function downloadVerdictCardPng(opts: VerdictCardOptions): Promise<void> {
	const canvas = await renderVerdictCardCanvas(opts);
	if (!canvas) return;
	triggerCanvasDownload(canvas, opts.caseId);
}

export async function copyVerdictCardPng(opts: VerdictCardOptions): Promise<"copied" | "downloaded"> {
	const canvas = await renderVerdictCardCanvas(opts);
	if (!canvas) return "downloaded";

	const canWriteImage =
		typeof navigator !== "undefined" &&
		typeof navigator.clipboard?.write === "function" &&
		typeof ClipboardItem !== "undefined";

	if (canWriteImage) {
		const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
		if (blob) {
			try {
				await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
				return "copied";
			} catch {
				// Fall back to direct download if clipboard permission denied
			}
		}
	}

	triggerCanvasDownload(canvas, opts.caseId);
	return "downloaded";
}
