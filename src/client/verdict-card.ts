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
	watermark: string;
	footer: string;
}

function wrapText(
	ctx: CanvasRenderingContext2D,
	text: string,
	maxWidth: number,
): string[] {
	const lines: string[] = [];
	let current = "";
	for (const ch of Array.from(text)) {
		const test = current + ch;
		if (ctx.measureText(test).width > maxWidth && current.length > 0) {
			lines.push(current);
			current = ch;
		} else {
			current = test;
		}
	}
	if (current) lines.push(current);
	return lines;
}

export function downloadVerdictCardPng(opts: VerdictCardOptions): void {
	const width = 1200;
	const height = 675;
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext("2d");
	if (!ctx) return;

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
	ctx.font = '700 30px "Oswald", "Noto Sans SC", sans-serif';
	ctx.fillText(opts.header, pad + 32, pad + 48);

	ctx.fillStyle = "#94A3B8";
	ctx.font = '500 15px "IBM Plex Mono", monospace';
	ctx.fillText(opts.subHeader, pad + 32, pad + 74);

	// Case ID on top right
	ctx.textAlign = "right";
	ctx.fillStyle = "#E2E8F0";
	ctx.font = '600 13px "IBM Plex Mono", monospace';
	ctx.fillText(opts.caseLabel.toUpperCase(), width - pad - 32, pad + 38);
	ctx.fillStyle = "#F87171";
	ctx.font = '700 22px "IBM Plex Mono", monospace';
	ctx.fillText(opts.caseId, width - pad - 32, pad + 68);
	ctx.textAlign = "left";

	// Two metric boxes
	const boxY = pad + 120;
	const boxW = (width - pad * 2 - 64 - 24) / 2;
	const boxH = 92;

	ctx.fillStyle = "#F8FAFC";
	ctx.strokeStyle = "#CBD5E1";
	ctx.lineWidth = 1.5;
	ctx.fillRect(pad + 32, boxY, boxW, boxH);
	ctx.strokeRect(pad + 32, boxY, boxW, boxH);

	ctx.fillRect(pad + 32 + boxW + 24, boxY, boxW, boxH);
	ctx.strokeRect(pad + 32 + boxW + 24, boxY, boxW, boxH);

	ctx.fillStyle = "#64748B";
	ctx.font = '600 13px "IBM Plex Mono", "Noto Sans SC", sans-serif';
	ctx.fillText(opts.lifespanLabel.toUpperCase(), pad + 50, boxY + 30);
	ctx.fillText(opts.refundLabel.toUpperCase(), pad + 50 + boxW + 24, boxY + 30);

	ctx.fillStyle = "#111827";
	ctx.font = '700 22px "Inter", "Noto Sans SC", sans-serif';
	ctx.fillText(opts.lifespanValue, pad + 50, boxY + 68);

	ctx.fillStyle = opts.tone === "green" ? "#059669" : "#C81E1E";
	ctx.fillText(opts.refundValue, pad + 50 + boxW + 24, boxY + 68);

	// Summary paragraph
	const summaryY = boxY + boxH + 40;
	ctx.fillStyle = "#1E293B";
	ctx.font = '500 20px "Inter", "Noto Sans SC", sans-serif';
	const summaryLines = wrapText(ctx, opts.summary, width - pad * 2 - 360);
	summaryLines.slice(0, 3).forEach((line, idx) => {
		ctx.fillText(line, pad + 32, summaryY + idx * 30);
	});

	// Triggered clauses list
	const clausesStartY = summaryY + Math.max(2, summaryLines.slice(0, 3).length) * 30 + 26;
	ctx.fillStyle = "#64748B";
	ctx.font = '700 13px "IBM Plex Mono", "Noto Sans SC", sans-serif';
	ctx.fillText(opts.clausesLabel.toUpperCase(), pad + 32, clausesStartY);

	ctx.fillStyle = "#334155";
	ctx.font = '500 15px "IBM Plex Mono", "Noto Sans SC", sans-serif';
	const shownClauses = opts.clauses.slice(0, 4);
	shownClauses.forEach((clause, idx) => {
		const y = clausesStartY + 28 + idx * 26;
		ctx.fillText(`▪ ${clause}`, pad + 32, y);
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
	ctx.translate(width - pad - 195, boxY + 245);
	ctx.rotate((-12 * Math.PI) / 180);

	ctx.strokeStyle = stampColor;
	ctx.lineWidth = 6;
	ctx.strokeRect(-145, -48, 290, 96);
	ctx.lineWidth = 2;
	ctx.strokeRect(-137, -40, 274, 80);

	ctx.fillStyle = stampColor;
	ctx.textAlign = "center";
	ctx.font = '700 32px "Oswald", "Noto Sans SC", sans-serif';
	ctx.fillText(opts.stamp, 0, 8);
	ctx.font = '600 12px "IBM Plex Mono", monospace';
	ctx.fillText(opts.watermark, 0, 30);
	ctx.restore();

	// Bottom footer bar
	ctx.strokeStyle = "#CBD5E1";
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.moveTo(pad + 32, height - pad - 48);
	ctx.lineTo(width - pad - 32, height - pad - 48);
	ctx.stroke();

	ctx.fillStyle = "#64748B";
	ctx.font = '500 14px "IBM Plex Mono", "Noto Sans SC", sans-serif';
	ctx.fillText(opts.footer, pad + 32, height - pad - 20);
	ctx.textAlign = "right";
	ctx.fillStyle = "#111827";
	ctx.font = '700 15px "IBM Plex Mono", monospace';
	ctx.fillText("https://banthropic.org", width - pad - 32, height - pad - 20);

	const link = document.createElement("a");
	link.download = `banthropic-notice-${opts.caseId.toLowerCase()}.png`;
	link.href = canvas.toDataURL("image/png");
	link.click();
}
