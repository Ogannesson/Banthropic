let logoUid = 0;

/**
 * Crisp, solid-ink original parody mark ("The Severed Bloom"):
 * 6 uniform geometric petals cleanly bisected by a sharp 45° negative-space seam
 * with a subtle 1.6px offset on the lower-right pair — solid print-grade fill,
 * zero washed-out opacity. In X-Ray mode, the hidden crimson seam and reticle appear.
 */
export function renderBanthropicLogo(size = 28, className = "ban-logo-svg"): string {
	logoUid += 1;
	const maskId = `sever-mask-${logoUid}`;
	return `
		<svg class="${className}" width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
			<defs>
				<mask id="${maskId}">
					<rect width="64" height="64" fill="white" />
					<line x1="7" y1="57" x2="57" y2="7" stroke="black" stroke-width="5.6" stroke-linecap="square" />
				</mask>
			</defs>
			<g mask="url(#${maskId})">
				<g class="bloom-intact">
					<rect x="28.75" y="8.5" width="6.5" height="18" rx="3.25" />
					<rect x="28.75" y="8.5" width="6.5" height="18" rx="3.25" transform="rotate(60 32 32)" />
					<rect x="28.75" y="8.5" width="6.5" height="18" rx="3.25" transform="rotate(240 32 32)" />
					<rect x="28.75" y="8.5" width="6.5" height="18" rx="3.25" transform="rotate(300 32 32)" />
					<circle cx="32" cy="32" r="4.8" />
				</g>
				<g class="bloom-severed" transform="translate(1.7 1.7)">
					<rect x="28.75" y="37.5" width="6.5" height="18" rx="3.25" />
					<rect x="28.75" y="37.5" width="6.5" height="18" rx="3.25" transform="rotate(-60 32 32)" />
				</g>
			</g>
			<g class="bloom-xray-overlay">
				<line x1="11" y1="53" x2="53" y2="11" stroke="#FF4444" stroke-width="2.4" stroke-linecap="round" />
				<circle cx="32" cy="32" r="26" stroke="#10B981" stroke-width="1.25" stroke-dasharray="4 4" />
			</g>
		</svg>
	`;
}
