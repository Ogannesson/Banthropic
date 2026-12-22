export type LocaleCode = "zh-CN" | "en" | "zh-TW" | "ja";

export type EndingId =
	| "stego_tz"
	| "pretrain_lock"
	| "crypto_lock"
	| "model_welfare"
	| "oauth_harness"
	| "ultra_speedrun"
	| "persona_trap"
	| "sg_shell"
	| "incognito_snitch"
	| "cowork_velocity"
	| "refund_preempt";

export interface PromptChip {
	id: Exclude<EndingId, "persona_trap" | "sg_shell">;
	label: string;
	prompt: string;
	xrayHint: string;
}

export interface EndingCopy {
	id: EndingId;
	code: string;
	shortName: string;
	stamp: string;
	partialReply: string;
	banTitle: string;
	banDetail: string;
	verbatimQuote: string;
	verbatimSource: string;
	xrayTranslation: string;
	factTag: string;
	quote?: {
		text: string;
		author: string;
	};
}

export interface ArchiveItem {
	date: string;
	code: string;
	title: string;
	detail: string;
}

export interface LocaleDictionary {
	meta: {
		langTag: string;
		label: string;
		nativeName: string;
		title: string;
		description: string;
	};
	topbar: {
		brand: string;
		planMask: string;
		planXray: string;
		xrayOff: string;
		xrayOn: string;
		xrayShortcut: string;
		pokedexLabel: string;
		dossierBtn: string;
		resetBtn: string;
		sidebarNewChat: string;
		sidebarTabs: {
			chat: string;
			cowork: string;
			code: string;
		};
		sidebarNav: {
			chats: string;
			search: string;
			customize: string;
			projects: string;
			library: string;
			artifacts: string;
			code: string;
			explore: string;
			betaTag: string;
			plugins: string;
			cowork: string;
		};
		sidebarChatsSection: string;
		sidebarViewAll: string;
		planBannerText: string;
		planBannerAction: string;
		incognitoToast: string;
		sidebarToday: string;
		sidebarPrev7: string;
		sidebarRecents: string;
		sidebarRecentItems: string[];
		sidebarAccountName: string;
		sidebarAccountTier: string;
		appsDownloadToast: string;
		searchToast: string;
		customizeToast: string;
		shareBtn: string;
		shareBlockedToast: string;
		accountMenu: {
			email: string;
			personal: string;
			settings: string;
			language: string;
			help: string;
			upgrade: string;
			getApps: string;
			logout: string;
			logoutToast: string;
			appearance: string;
			light: string;
			dark: string;
			billing: string;
			billingToast: string;
			archive: string;
			resetProgress: string;
			resetDoneToast: string;
			helpMenu: {
				getHelp: string;
				shortcuts: string;
				about: string;
				academy: string;
				academyToast: string;
				privacyChoices: string;
				legal: string;
			};
			legalMenu: {
				usagePolicy: string;
				privacyPolicy: string;
				termsOfService: string;
				fontLicenses: string;
				usageToast: string;
				privacyToast: string;
				termsToast: string;
				fontsToast: string;
			};
		};
		chatContextMenu: {
			pin: string;
			unpin: string;
			rename: string;
			addToProject: string;
			moveToGroup: string;
			shareChat: string;
			deleteChat: string;
			deleteToast: string;
			pinnedToast: string;
			renamedToast: string;
			groupToast: string;
		};
		sidePanelTooltip: string;
		zhPenaltyToast: string;
		zhAutoToast: string;
		mythosLockedToast: string;
		langSelectAria: string;
		mobileMenuAria: string;
	};
	chat: {
		greetingMask: string;
		greetingXray: string;
		subGreetingMask: string;
		subGreetingXray: string;
		modelBadgeMask: string;
		modelBadgeXray: string;
		models: {
			id: string;
			name: string;
			tag?: string;
			desc: string;
			secondary?: boolean;
			locked?: boolean;
		}[];
		moreModelsLabel: string;
		modelFootnote: string;
		adaptiveThinkingTitle: string;
		adaptiveThinkingDesc: string;
		effortLabel: string;
		effortHeaderNote: string;
		effortDefaultTag: string;
		effortMaxWarnPill: string;
		effortMaxInfoTip: string;
		effortLevels: {
			low: string;
			medium: string;
			high: string;
			extra: string;
			max: string;
		};
		composerModes: { chat: string; cowork: string };
		effortHighToast: string;
		effortMaxToast: string;
		toolsMenu: {
			title: string;
			webSearch: string;
			extendedThinking: string;
			codeExec: string;
			pretrainBlocked: string;
			pretrainBlockedSub: string;
		};
		attachMenu: {
			upload: string;
			artifacts: string;
			screenshot: string;
			addToProject: string;
			designSystems: string;
			plugins: string;
			webSearch: string;
			memory: string;
			memoryOffToast: string;
			screenshotToast: string;
			artifactsToast: string;
			projectSearchPlaceholder: string;
			newProject: string;
			noProjects: string;
			projectCreatedToast: string;
			designSystemsUnsupported: string;
			newDesignSystem: string;
			pluginsSearchPlaceholder: string;
			managePlugins: string;
			managePluginsToast: string;
			pluginTriggeredToast: string;
			drive: string;
			github: string;
			style: string;
		};
		incognito: {
			headerLabel: string;
			exitAria: string;
			greeting: string;
			greetingXray: string;
			placeholder: string;
			disclaimerPre: string;
			learnMore: string;
			learnMoreToast: string;
		};
		coworkModal: {
			title: string;
			subtitle: string;
			bullets: string[];
			laterBtn: string;
			activateBtn: string;
			activeBanner: string;
			hoverTooltip: string;
		};
		searchModal: {
			placeholder: string;
			tabs: {
				all: string;
				artifacts: string;
				chats: string;
				projects: string;
				sessions: string;
				tasks: string;
				scheduled: string;
			};
			recentHeading: string;
			actionsHeading: string;
			actionNewChat: string;
			actionXray: string;
			actionDossier: string;
			actionTelemetry: string;
			flaggedHitLabel: string;
			emptyState: string;
			footerClose: string;
			footerSwitch: string;
			footerFilter: string;
			footerActions: string;
			footerCompose: string;
		};
		languageModal: {
			title: string;
			searchPlaceholder: string;
			unsupportedToast: string;
			previewOnlyToast: string;
		};
		settingsModal: {
			title: string;
			tabs: {
				general: string;
				appearance: string;
				privacy: string;
				billing: string;
			};
			generalAccountLabel: string;
			generalPlanValue: string;
			generalLocaleLabel: string;
			generalArchiveBtn: string;
			generalResetBtn: string;
			appearanceDesc: string;
			privacyDesc: string;
			privacyRetentionTitle: string;
			privacyRetentionDesc: string;
			privacyTelemetryBtn: string;
			billingTitle: string;
			billingDesc: string;
			billingDescXray: string;
			billingRefundBtn: string;
			billingCheckingBtn: string;
		};
		shortcutsModal: {
			title: string;
			items: { label: string; keys: string }[];
		};
		telemetryDrawer: {
			title: string;
			badge: string;
			scoreLabel: string;
			profileLabel: string;
			profiles: { id: string; label: string }[];
			checksTitle: string;
			eventsTitle: string;
			noEvents: string;
			verdictTerminated: string;
			verdictFlagged: string;
			verdictProbation: string;
			checkLabels: {
				edgeGeo: string;
				asn: string;
				tzDrift: string;
				localeWeight: string;
				hardware: string;
				gpu: string;
				cadence: string;
				incognito: string;
				stego: string;
				behavior: string;
			};
		};
		voiceToast: string;
		disabledInputPlaceholder: string;
		extendedThinking: string;
		attachToast: string;
		uploadScanCleanToast: string;
		uploadScanFlaggedToast: string;
		projectSelectedToast: string;
		defaultProjectPrefix: string;
		exportDataToast: string;
		contextPill: string;
		inputPlaceholder: string;
		sendBtn: string;
		footnoteMask: string;
		footnoteXray: string;
		thinkingMask: string;
		thinkingXray: string;
		thinkingSummaryMask: string;
		thinkingSummaryXray: string;
		thinkingTraceMask: string[];
		chips: PromptChip[];
		userLabel: string;
		botLabelMask: string;
		botLabelXray: string;
		quickPrompts: {
			codeNav: string;
			slashCode: string;
			slashCowork: string;
			openclawPlugin: string;
			incognitoDex: string;
			coworkDex: string;
			refundDex: string;
			refundSettings: string;
			fallbackHello: string;
		};
	};
	banned: {
		officialHeading: string;
		officialLine1: string;
		officialLine2Pre: string;
		officialTos: string;
		officialLine2Mid: string;
		officialUsage: string;
		officialLine2Post: string;
		officialLine3Pre: string;
		officialTrust: string;
		officialLine3Post: string;
		tosToast: string;
		bannerMask: string;
		bannerXray: string;
		btnOfficialAppeal: string;
		btnExportData: string;
		casePrefix: string;
		refundRetained: string;
		newUnlockBadge: string;
		verbatimLabel: string;
		xrayDecodeLabel: string;
		actionsTitle: string;
		btnTryAnother: string;
		btnAppeal: string;
		btnPersona: string;
		btnSgShell: string;
		btnRefund: string;
		btnRefundTaunt: string[];
		btnViralTweet: string;
		btnExportCard: string;
		btnCopyCard: string;
		btnCopyReceipt: string;
		btnPostX: string;
		btnXrayReveal: string;
		copiedImageToast: string;
		copiedImageFallbackToast: string;
		copiedReceiptToast: string;
		shareTweetTemplate: string;
		receiptTemplate: string;
		edgeTelemetryLabel: string;
		hiddenPromptLabel: string;
		localePenaltyBadgeZh: string;
		localePenaltyBadgeEn: string;
	};
	endings: Record<EndingId, EndingCopy>;
	finBot: {
		title: string;
		subtitle: string;
		placeholder: string;
		sendBtn: string;
		closedBtn: string;
		loopBtn: string;
		interruptNote: string;
		replyHeader: string;
		replyBody: string;
		replyMeta: string;
		loopMsg: string;
	};
	persona: {
		badge: string;
		title: string;
		steps: string[];
		startBtn: string;
		cancelBtn: string;
		verifiedFlash: string;
		bannedTitle: string;
		bannedBody: string;
		closeBtn: string;
	};
	sgShell: {
		badge: string;
		title: string;
		titleDone: string;
		subtitle: string;
		node1: string;
		node2: string;
		node3: string;
		node4: string;
		verdict: string;
		closeBtn: string;
	};
	vipVictory: {
		badge: string;
		title: string;
		tweetAuthor: string;
		tweetHandle: string;
		tweetBody: string;
		viewsLabel: string;
		likesLabel: string;
		staffDmTitle: string;
		staffDmBody: string;
		unlockedSummary: string;
		exportBtn: string;
		btnCopyCard: string;
		btnPostX: string;
		replayBtn: string;
		waitingViralLabel: string;
		shareTweetTemplate: string;
	};
	pokedex: {
		title: string;
		subtitle: string;
		lockedText: string;
		trueEndingLabel: string;
		trueEndingShortName: string;
		trueEndingLocked: string;
		trueEndingUnlocked: string;
	};
	dossier: {
		title: string;
		subtitle: string;
		closeBtn: string;
		stats: { value: string; label: string }[];
		stegoTitle: string;
		stegoTzLabel: string;
		stegoUrlLabel: string;
		stegoVisible: string;
		stegoXray: string;
		stegoTabEncode: string;
		stegoTabDecode: string;
		stegoDecodePlaceholder: string;
		stegoDecodeSampleBtn: string;
		stegoDecodeSanitizeBtn: string;
		stegoDecodeClean: string;
		stegoDecodeFound: string;
		stegoDecodeCopiedToast: string;
		ossRepoLabel: string;
		timelineTitle: string;
		timeline: ArchiveItem[];
		tipsTitle: string;
		tips: { title: string; desc: string }[];
		disclaimer: string;
	};
	card: {
		header: string;
		subHeader: string;
		caseLabel: string;
		unlockedLabel: string;
		refundLabel: string;
		refundDenied: string;
		refundVip: string;
		clausesLabel: string;
		watermark: string;
		footer: string;
	};
}
