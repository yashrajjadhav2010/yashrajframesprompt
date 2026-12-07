/**
 * YASHRAJ FRAMES – AI STUDIO
 * Pinterest-Style Interactive Engine
 * Vanilla JavaScript Architecture
 */

import QRCode from 'qrcode';
import { prompts as importedPrompts, CATEGORIES as importedCategories } from './prompts.js';
import {
  ADMIN_EMAIL,
  PUBLIC_CONTACT_EMAIL,
  APPROVAL_WHATSAPP_NUMBER,
  APPROVAL_WHATSAPP_DISPLAY,
  PLAN_CATALOG,
  PLAN_DURATION_OPTIONS,
  normalizePlanTier,
  normalizeBillingDuration,
  getPlanPriceMeta,
  StudioCloudSync,
  compressImageFileForCloud,
  isClerkAdminUser
} from './src/lib/cloudSync.js';
import {
  initPwaSupport,
  isWebPushSupported,
  needsIosHomeScreenForPush,
  isEmbeddedFrame,
  getWebPushPermission,
  detectPushDeviceLabel,
  getExistingPushSubscription,
  serializePushSubscription,
  subscribeToWebPush,
  unsubscribeFromWebPush,
  showLocalSwNotification
} from './src/lib/pwa.js';

(function () {
  'use strict';

  // ==========================================================================
  // STORAGE & STATE
  // ==========================================================================
  const STORAGE_KEYS = {
    FAVORITES: 'yashraj_favorites',
    RECENT: 'yashraj_recently_used',
    DEFAULT_AI_APP: 'yashraj_default_ai_app',
    CLIENT_MODE: 'yashraj_client_mode',
    CUSTOM_STYLES: 'yashraj_custom_styles',
    PIN_BADGES: 'yashraj_pin_badges',
    SHOP_ORDERS: 'yashraj_shop_orders',
    SHOP_CONTACT: 'yashraj_shop_contact',
    FEED_LAYOUT: 'yashraj_feed_layout',
    FREE_TRIAL_USES: 'yashraj_free_trial_uses_v1',
    AUTO_OPEN_PHONEPE: 'yashraj_auto_open_phonepe'
  };

  const FREE_TRIAL_LIMIT = 5;
  const AD_GATE_DURATION_SEC = 21;
  const FREE_TRIAL_COOKIE_NAME = 'yashraj_ft_u';

  function cleanPromptForAi(text) {
    if (!text) return '';
    return String(text)
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\s*\[cite:\s*[\d,\s]+\]/gi, '')
      .replace(/\[span_\d+\]\((?:start_span|end_span)\)/gi, '')
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function truncateAtWord(text, maxLen) {
    const clean = cleanPromptForAi(text);
    if (clean.length <= maxLen) return clean;
    const sliced = clean.slice(0, maxLen);
    const lastSpace = sliced.lastIndexOf(' ');
    return (lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim();
  }

  function isMobileDevice() {
    if (typeof navigator === 'undefined') return false;
    const uaMatch = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '');
    const touchTablet = (navigator.maxTouchPoints || 0) > 1 && window.innerWidth < 1024;
    return uaMatch || touchTablet;
  }

  const AI_APPS = {
    chatgpt: {
      name: 'ChatGPT Web',
      getUrl: (p) => `https://chatgpt.com/?${new URLSearchParams({ q: cleanPromptForAi(p) }).toString()}`,
      action: 'url'
    },
    claude: {
      name: 'Claude Web',
      getUrl: (p) => `https://claude.ai/new?${new URLSearchParams({ q: cleanPromptForAi(p) }).toString()}`,
      action: 'url'
    },
    bing: {
      name: 'Bing Image Creator',
      getUrl: (p) => `https://www.bing.com/images/create?${new URLSearchParams({ q: truncateAtWord(p, 480) }).toString()}`,
      action: 'url'
    },
    grok: {
      name: 'Grok Web',
      getUrl: (p) => `https://grok.com/?${new URLSearchParams({ q: cleanPromptForAi(p) }).toString()}`,
      action: 'url'
    },
    perplexity: {
      name: 'Perplexity AI',
      getUrl: (p) => `https://www.perplexity.ai/search?${new URLSearchParams({ q: cleanPromptForAi(p) }).toString()}`,
      action: 'url'
    },
    copilot: {
      name: 'Microsoft Copilot',
      getUrl: (p) => `https://copilot.microsoft.com/?${new URLSearchParams({ q: cleanPromptForAi(p) }).toString()}`,
      action: 'url'
    },
    gemini: {
      name: 'Google Gemini Web',
      getUrl: (p) => `https://gemini.google.com/app?${new URLSearchParams({ prompt: cleanPromptForAi(p) }).toString()}`,
      clipboardOnlyNote: true,
      action: 'url'
    },
    midjourney: {
      name: 'Midjourney',
      getUrl: () => `https://www.midjourney.com/imagine`,
      action: 'url'
    },
    native_share: {
      name: 'Device App Share',
      action: 'share'
    }
  };

  const state = {
    currentView: 'home',
    selectedCategory: 'All',
    searchQuery: '',
    sortBy: 'recent',
    feedLayout: 'masonry',
    favorites: new Set(),
    recentIds: [],
    customStyles: [],
    pinBadges: {},
    shopOrders: [],
    ordersFilter: 'all',
    activeModalPin: null,
    activeTargetPin: null,
    defaultAiApp: null,
    isZoomed: false,
    savedSubTab: 'pins', // 'pins' or 'history'
    clientMode: false,
    isBeforeAfterActive: false,
    customizer: {
      subject: 'default',
      ratio: 'default',
      light: 'default',
      engine: 'default'
    },
    promptVars: {},
    promptVarsExpanded: true,
    framing: {
      photoUrl: 'assets/prompts/01.jpeg',
      title: 'Royal Cinematic Heritage Portrait',
      category: 'Cinematic',
      activePinId: 1,
      moulding: 'gold',
      size: '16x24',
      aspect: '2:3',
      price: 1450,
      mount: 'offwhite',
      media: 'canvas',
      wall: 'studio-dark'
    },
    admin: {
      users: [],
      logs: [],
      pushStats: { subscribedUsers: 0, subscribedDevices: 0 },
      selectedUserId: null,
      statusFilter: 'all',
      tierFilter: 'all',
      sortBy: 'copies_desc',
      searchQuery: '',
      needsSqlMigration: false,
      onlySelfVisible: false,
      error: null,
      loading: false,
      realtimeSubscribed: false
    },
    cloudStyles: {
      offset: 0,
      hasMore: true,
      loading: false,
      queryKey: 'All||',
      page0Cache: new Map()
    },
    freeTrialUsed: 0,
    freeTrialCycle: 0,
    trialUnlockedPinIds: new Set(),
    adGate: {
      active: false,
      completed: false,
      timerId: null,
      elapsedMs: 0,
      lastTickAt: 0,
      maxWatchedVideoSec: 0,
      lastVideoTime: 0,
      stallTicks: 0,
      hasStartedVideo: false,
      fallbackMode: false,
      muted: false,
      pendingPayload: null,
      resolvedPrompt: '',
      resolvedUrl: '',
      resolvePromise: null
    },
    selectedBillingDuration: '1m',
    proPopup: {
      pendingAction: null,
      pendingCheckout: null,
      skipOnceForAiLauncher: false
    },
    proProof: {
      tier: 'creator',
      duration: '1m',
      file: null,
      fileName: '',
      dataUrl: '',
      whatsappUrl: '',
      whatsappText: '',
      submitting: false
    },
    selectionPicker: {
      draftIds: [],
      searchQuery: '',
      filterMode: 'all',
      saving: false
    },
    adminReceiptObjectUrl: '',
    adminReceiptLoadedKey: '',
    upiConfig: {
      upiId: '',
      payeeName: 'Yashraj Frames Studio',
      configured: false,
      saving: false
    },
    proUpiUri: '',
    proPhonePeUri: '',
    autoOpenPhonePe: true,
    proAutoOpenDone: false,
    adCampaign: {
      enabled: true,
      sponsorName: 'Yashraj Frames · Sponsored',
      badgeText: 'STUDIO OFFER',
      headline: 'Custom Royal Gold Portraits & Framing',
      subtext: 'Send your photo on WhatsApp for 300 DPI canvas prints & museum framing.',
      videoUrl: '/assets/prompts/yashrajframead.mp4',
      ctaLabel: 'Book on WhatsApp',
      ctaType: 'whatsapp',
      ctaUrl: '',
      whatsappMessage: 'Hi Yashraj Frames! I saw your studio offer during my Free Trial and want to know about custom framing & plans.',
      updatedAt: null
    },
    adCampaignStats: {
      impressions: 0,
      clicks: 0,
      lastEventAt: null
    },
    adCampaignSaving: false,
    announcements: [],
    notifications: {
      items: [],
      unreadCount: 0,
      loading: false,
      open: false,
      lastFetchedAt: 0
    },
    push: {
      supported: false,
      permission: 'default',
      subscribed: false,
      endpoint: '',
      loading: false,
      testing: false,
      optInDismissed: false,
      poppedIds: new Set(),
      syncedUserId: ''
    },
    pinComments: {
      pinId: '',
      items: [],
      sort: 'top',
      loading: false,
      error: '',
      perspective: '',
      composerOpen: false,
      submitting: false,
      replyingToId: '',
      replyRootId: '',
      replyTargetName: '',
      replyDraft: '',
      replySubmitting: false,
      editingId: '',
      editDraft: '',
      editSubmitting: false,
      likingId: '',
      pinningId: '',
      deletingId: '',
      expandedThreads: new Set()
    }
  };

  const promptList = (Array.isArray(importedPrompts) && importedPrompts.length > 0)
    ? importedPrompts
    : ((typeof window !== 'undefined' && Array.isArray(window.prompts) && window.prompts.length > 0)
      ? window.prompts
      : ((typeof prompts !== 'undefined' && Array.isArray(prompts)) ? prompts : []));

  const categoriesList = (Array.isArray(importedCategories) && importedCategories.length > 0)
    ? importedCategories
    : ((typeof window !== 'undefined' && Array.isArray(window.CATEGORIES) && window.CATEGORIES.length > 0)
      ? window.CATEGORIES
      : ['All', 'Wedding', 'Portrait', 'Couple', 'Birthday', 'Baby Photography', 'Traditional', 'Royal', 'Cinematic', 'Restoration', 'Passport', 'Festival', 'Editorial Portrait', 'Other']);

  function getAllPrompts() {
    return [...state.customStyles, ...promptList];
  }

  // ==========================================================================
  // DOM REFERENCES
  // ==========================================================================
  const dom = {
    // Nav elements
    headerNavPills: document.querySelectorAll('.header-pill'),
    mobileNavItems: document.querySelectorAll('.mobile-nav-item'),
    viewSections: document.querySelectorAll('.view-section'),
    categoryChipsBar: document.getElementById('categoryChipsBar'),

    // Client Showroom Mode Elements
    btnToggleClientMode: document.getElementById('btnToggleClientMode'),
    lblClientModeText: document.getElementById('lblClientModeText'),
    clientModeBanner: document.getElementById('clientModeBanner'),
    btnExitClientMode: document.getElementById('btnExitClientMode'),
    modalClientShowroomCard: document.getElementById('modalClientShowroomCard'),
    btnClientTryFrame: document.getElementById('btnClientTryFrame'),

    // Search
    pinterestHeader: document.querySelector('.pinterest-header'),
    headerSearchContainer: document.querySelector('.header-search-container'),
    globalSearchInput: document.getElementById('globalSearchInput'),
    searchClearBtn: document.getElementById('searchClearBtn'),
    btnMobileSearchCancel: document.getElementById('btnMobileSearchCancel'),

    // Header Action Addons
    btnHeaderAddStyle: document.getElementById('btnHeaderAddStyle'),
    btnFeedAddStyle: document.getElementById('btnFeedAddStyle'),
    btnSavedAddStyle: document.getElementById('btnSavedAddStyle'),
    btnHeaderShopOrders: document.getElementById('btnHeaderShopOrders'),
    badgeOrdersCount: document.getElementById('badge-orders-count'),
    btnMobileToolsTrigger: document.getElementById('btnMobileToolsTrigger'),
    badgeMobileTools: document.getElementById('badge-mobile-tools'),
    btnHeaderAccount: document.getElementById('btnHeaderAccount'),
    lblHeaderPlanBadge: document.getElementById('lblHeaderPlanBadge'),
    clerkUserButtonMount: document.getElementById('clerkUserButtonMount'),

    // Profile / Saved Header Account Controls
    profileAvatarInitials: document.getElementById('profileAvatarInitials'),
    profileDisplayName: document.getElementById('profileDisplayName'),
    profileHandleSubtitle: document.getElementById('profileHandleSubtitle'),
    btnProfileAccountAction: document.getElementById('btnProfileAccountAction'),
    lblProfileAccountAction: document.getElementById('lblProfileAccountAction'),

    // Mobile Studio Tools Bottom Sheet
    mobileToolsSheet: document.getElementById('mobileToolsSheet'),
    mobToolsCloseBtn: document.getElementById('mobToolsCloseBtn'),
    mobSheetDragClose: document.getElementById('mobSheetDragClose'),
    mobSheetAccountRow: document.getElementById('mobSheetAccountRow'),
    mobSheetAccountTitle: document.getElementById('mobSheetAccountTitle'),
    mobSheetAccountSub: document.getElementById('mobSheetAccountSub'),
    mobSheetPlanBadge: document.getElementById('mobSheetPlanBadge'),
    mobSheetAiTarget: document.getElementById('mobSheetAiTarget'),
    mobSheetAiLabel: document.getElementById('mobSheetAiLabel'),
    mobSheetShowroomMode: document.getElementById('mobSheetShowroomMode'),
    mobSheetShowroomBadge: document.getElementById('mobSheetShowroomBadge'),
    mobSheetShopOrders: document.getElementById('mobSheetShopOrders'),
    mobSheetOrdersCount: document.getElementById('mobSheetOrdersCount'),
    mobSheetAddStyle: document.getElementById('mobSheetAddStyle'),
    mobSheetHistory: document.getElementById('mobSheetHistory'),
    mobSheetRecentCount: document.getElementById('mobSheetRecentCount'),
    mobSheetNotificationsRow: document.getElementById('mobSheetNotificationsRow'),
    mobSheetNotifCount: document.getElementById('mobSheetNotifCount'),
    mobSheetPushRow: document.getElementById('mobSheetPushRow'),
    mobSheetPushSub: document.getElementById('mobSheetPushSub'),
    mobSheetPushStatus: document.getElementById('mobSheetPushStatus'),

    // Notification Bell & Popover Drawer
    notificationsAnchor: document.getElementById('notificationsAnchor'),
    btnHeaderNotifications: document.getElementById('btnHeaderNotifications'),
    badgeNotificationsCount: document.getElementById('badge-notifications-count'),
    notificationsPopover: document.getElementById('notificationsPopover'),
    lblNotifPopSub: document.getElementById('lblNotifPopSub'),
    notifPushBanner: document.getElementById('notifPushBanner'),
    lblNotifPushTitle: document.getElementById('lblNotifPushTitle'),
    lblNotifPushHint: document.getElementById('lblNotifPushHint'),
    btnNotifTestPush: document.getElementById('btnNotifTestPush'),
    linkNotifOpenFullApp: document.getElementById('linkNotifOpenFullApp'),
    btnNotifEnablePush: document.getElementById('btnNotifEnablePush'),
    btnMarkAllNotificationsRead: document.getElementById('btnMarkAllNotificationsRead'),
    btnCloseNotificationsPopover: document.getElementById('btnCloseNotificationsPopover'),
    notificationsList: document.getElementById('notificationsList'),

    // Account, Cloud Sync & Subscription Modal
    accountPlanModal: document.getElementById('accountPlanModal'),
    accountPlanCloseBtn: document.getElementById('accountPlanCloseBtn'),
    modalPlanBadge: document.getElementById('modalPlanBadge'),
    accountSignedOutBox: document.getElementById('accountSignedOutBox'),
    clerkAuthButtonsRow: document.getElementById('clerkAuthButtonsRow'),
    btnAccountSignIn: document.getElementById('btnAccountSignIn'),
    btnAccountSignUp: document.getElementById('btnAccountSignUp'),
    accountEnvNotice: document.getElementById('accountEnvNotice'),
    accountSignedInBox: document.getElementById('accountSignedInBox'),
    accountUserAvatar: document.getElementById('accountUserAvatar'),
    accountUserInitials: document.getElementById('accountUserInitials'),
    accountUserName: document.getElementById('accountUserName'),
    accountUserEmail: document.getElementById('accountUserEmail'),
    btnManageClerkProfile: document.getElementById('btnManageClerkProfile'),
    btnAccountSignOut: document.getElementById('btnAccountSignOut'),
    lblUsageStyles: document.getElementById('lblUsageStyles'),
    lblUsageOrders: document.getElementById('lblUsageOrders'),
    lblUsageValidity: document.getElementById('lblUsageValidity'),
    lblSyncState: document.getElementById('lblSyncState'),
    accountPushBar: document.getElementById('accountPushBar'),
    lblAccountPushStatus: document.getElementById('lblAccountPushStatus'),
    btnAccountTestPush: document.getElementById('btnAccountTestPush'),
    linkAccountOpenFullApp: document.getElementById('linkAccountOpenFullApp'),
    btnAccountTogglePush: document.getElementById('btnAccountTogglePush'),
    accountSyncActionBar: document.getElementById('accountSyncActionBar'),
    btnSyncLocalToCloud: document.getElementById('btnSyncLocalToCloud'),
    lblActivePlanCaption: document.getElementById('lblActivePlanCaption'),
    planDurationTabs: document.getElementById('planDurationTabs'),
    subscriptionTiersGrid: document.getElementById('subscriptionTiersGrid'),
    selectedPromptsManagerBox: document.getElementById('selectedPromptsManagerBox'),
    lblSelectedManagerTitle: document.getElementById('lblSelectedManagerTitle'),
    lblSelectedManagerSub: document.getElementById('lblSelectedManagerSub'),
    btnOpenSelectedPicker: document.getElementById('btnOpenSelectedPicker'),
    selectedPromptsModal: document.getElementById('selectedPromptsModal'),
    selectionPickerCloseBtn: document.getElementById('selectionPickerCloseBtn'),
    lblSelectionPickerPlan: document.getElementById('lblSelectionPickerPlan'),
    lblSelectionPickerRuleNote: document.getElementById('lblSelectionPickerRuleNote'),
    lblSelectionPickerCounter: document.getElementById('lblSelectionPickerCounter'),
    txtSelectionPickerSearch: document.getElementById('txtSelectionPickerSearch'),
    selectionPickerFilterTabs: document.getElementById('selectionPickerFilterTabs'),
    selectionPickerCooldownBanner: document.getElementById('selectionPickerCooldownBanner'),
    selectionPickerGrid: document.getElementById('selectionPickerGrid'),
    btnCancelSelectionPicker: document.getElementById('btnCancelSelectionPicker'),
    btnSaveSelectionPicker: document.getElementById('btnSaveSelectionPicker'),
    proPlanPopupModal: document.getElementById('proPlanPopupModal'),
    proPlanPopupCloseBtn: document.getElementById('proPlanPopupCloseBtn'),
    proPopupContextRow: document.getElementById('proPopupContextRow'),
    imgProPopupThumb: document.getElementById('imgProPopupThumb'),
    proPopupThumbFallback: document.getElementById('proPopupThumbFallback'),
    lblProPopupKicker: document.getElementById('lblProPopupKicker'),
    lblProPopupTitle: document.getElementById('lblProPopupTitle'),
    lblProPopupDesc: document.getElementById('lblProPopupDesc'),
    proPopupDurationTabs: document.getElementById('proPopupDurationTabs'),
    proPopupTiersGrid: document.getElementById('proPopupTiersGrid'),
    btnProPopupContinueTrial: document.getElementById('btnProPopupContinueTrial'),
    lblProPopupContinueTrial: document.getElementById('lblProPopupContinueTrial'),
    btnProPopupPickSlot: document.getElementById('btnProPopupPickSlot'),
    lblProPopupPickSlot: document.getElementById('lblProPopupPickSlot'),
    btnProPopupSignIn: document.getElementById('btnProPopupSignIn'),
    btnProPopupAccount: document.getElementById('btnProPopupAccount'),
    btnProPopupDismiss: document.getElementById('btnProPopupDismiss'),
    proPaymentProofModal: document.getElementById('proPaymentProofModal'),
    proProofCloseBtn: document.getElementById('proProofCloseBtn'),
    lblProProofPlanBadge: document.getElementById('lblProProofPlanBadge'),
    lblProProofPlanTitle: document.getElementById('lblProProofPlanTitle'),
    lblProProofUserName: document.getElementById('lblProProofUserName'),
    lblProProofUserEmail: document.getElementById('lblProProofUserEmail'),
    proProofFormSection: document.getElementById('proProofFormSection'),
    proUpiQrBox: document.getElementById('proUpiQrBox'),
    proUpiQrReady: document.getElementById('proUpiQrReady'),
    proUpiQrMissing: document.getElementById('proUpiQrMissing'),
    lblProUpiAmount: document.getElementById('lblProUpiAmount'),
    proUpiQrCanvas: document.getElementById('proUpiQrCanvas'),
    btnProUpiQrLaunch: document.getElementById('btnProUpiQrLaunch'),
    lblProUpiPayeeName: document.getElementById('lblProUpiPayeeName'),
    lblProUpiId: document.getElementById('lblProUpiId'),
    lblProUpiPlanNote: document.getElementById('lblProUpiPlanNote'),
    linkProPhonePeApp: document.getElementById('linkProPhonePeApp'),
    btnShareQrToPhonePe: document.getElementById('btnShareQrToPhonePe'),
    btnCopyProUpiId: document.getElementById('btnCopyProUpiId'),
    linkProUpiApp: document.getElementById('linkProUpiApp'),
    btnDownloadProUpiQr: document.getElementById('btnDownloadProUpiQr'),
    chkAutoOpenPhonePe: document.getElementById('chkAutoOpenPhonePe'),
    lblPhonePeAutoStatus: document.getElementById('lblPhonePeAutoStatus'),
    btnAdminConfigureUpiFromModal: document.getElementById('btnAdminConfigureUpiFromModal'),
    proReceiptDropzone: document.getElementById('proReceiptDropzone'),
    inputProReceiptFile: document.getElementById('inputProReceiptFile'),
    proReceiptDropPrompt: document.getElementById('proReceiptDropPrompt'),
    proReceiptPreviewWrap: document.getElementById('proReceiptPreviewWrap'),
    imgProReceiptPreview: document.getElementById('imgProReceiptPreview'),
    lblProReceiptFileMeta: document.getElementById('lblProReceiptFileMeta'),
    btnProReceiptRemove: document.getElementById('btnProReceiptRemove'),
    inputProUtrRef: document.getElementById('inputProUtrRef'),
    inputProPayerNote: document.getElementById('inputProPayerNote'),
    proProofErrorBox: document.getElementById('proProofErrorBox'),
    btnCancelProProof: document.getElementById('btnCancelProProof'),
    btnSubmitProProof: document.getElementById('btnSubmitProProof'),
    proProofSuccessSection: document.getElementById('proProofSuccessSection'),
    imgProSuccessThumb: document.getElementById('imgProSuccessThumb'),
    lblProSuccessReqId: document.getElementById('lblProSuccessReqId'),
    lblProSuccessPlan: document.getElementById('lblProSuccessPlan'),
    linkProReceiptView: document.getElementById('linkProReceiptView'),
    lblProClipboardStatus: document.getElementById('lblProClipboardStatus'),
    linkProSuccessWhatsApp: document.getElementById('linkProSuccessWhatsApp'),
    btnProShareReceiptFile: document.getElementById('btnProShareReceiptFile'),
    btnProCopyReceiptImg: document.getElementById('btnProCopyReceiptImg'),
    btnProCopyWaMsg: document.getElementById('btnProCopyWaMsg'),
    btnProProofDone: document.getElementById('btnProProofDone'),
    clerkAuthHostModal: document.getElementById('clerkAuthHostModal'),
    clerkAuthHostCloseBtn: document.getElementById('clerkAuthHostCloseBtn'),
    clerkAuthMountNode: document.getElementById('clerkAuthMountNode'),

    // PWA Install & Connectivity Elements
    btnHeaderInstallApp: document.getElementById('btnHeaderInstallApp'),
    mobSheetInstallApp: document.getElementById('mobSheetInstallApp'),
    iosInstallGuideModal: document.getElementById('iosInstallGuideModal'),
    iosInstallCloseBtn: document.getElementById('iosInstallCloseBtn'),
    btnIosInstallGotIt: document.getElementById('btnIosInstallGotIt'),
    pwaOfflineIndicator: document.getElementById('pwaOfflineIndicator'),

    // Legal, Policy & Contact Modal Elements
    studioLegalModal: document.getElementById('studioLegalModal'),
    studioLegalCloseBtn: document.getElementById('studioLegalCloseBtn'),
    btnLegalCopyEmail: document.getElementById('btnLegalCopyEmail'),
    mobSheetLegalBtn: document.getElementById('mobSheetLegalBtn'),

    // Badges & Counters
    badgeRecentCount: document.getElementById('badge-recent-count'),
    badgeSavedCount: document.getElementById('badge-saved-count'),
    feedCountNumber: document.getElementById('feedCountNumber'),
    feedTitleHeading: document.getElementById('feedTitleHeading'),
    feedFreeTrialPill: document.getElementById('feedFreeTrialPill'),
    lblFeedFreeTrialText: document.getElementById('lblFeedFreeTrialText'),
    feedSelectedPlanPill: document.getElementById('feedSelectedPlanPill'),
    lblFeedSelectedPlanText: document.getElementById('lblFeedSelectedPlanText'),
    profileSavedCount: document.getElementById('profileSavedCount'),
    profileHistoryCount: document.getElementById('profileHistoryCount'),

    // AI Auto Take Elements
    btnHeaderAiTarget: document.getElementById('btnHeaderAiTarget'),
    lblHeaderAiTarget: document.getElementById('lblHeaderAiTarget'),
    aiAutoTakeModal: document.getElementById('aiAutoTakeModal'),
    aiLauncherCloseBtn: document.getElementById('aiLauncherCloseBtn'),
    aiLauncherPromptPreview: document.getElementById('aiLauncherPromptPreview'),
    chkRememberAiApp: document.getElementById('chkRememberAiApp'),
    aiDefaultStatusRow: document.getElementById('aiDefaultStatusRow'),
    lblCurrentDefaultApp: document.getElementById('lblCurrentDefaultApp'),
    btnResetDefaultAiApp: document.getElementById('btnResetDefaultAiApp'),
    btnTargetNativeShare: document.getElementById('btnTargetNativeShare'),

    // Masonry Grids, View Controls & Scroll Sentinels
    homePinsMasonry: document.getElementById('homePinsMasonry'),
    homeScrollSkeletonGrid: document.getElementById('homeScrollSkeletonGrid'),
    homeFeedSentinel: document.getElementById('homeFeedSentinel'),
    btnHomeLoadMore: document.getElementById('btnHomeLoadMore'),
    lblHomeSentinelStatus: document.getElementById('lblHomeSentinelStatus'),
    feedLayoutToggle: document.getElementById('feedLayoutToggle'),
    btnLayoutMasonry: document.getElementById('btnLayoutMasonry'),
    btnLayoutGrid: document.getElementById('btnLayoutGrid'),
    feedSortSelect: document.getElementById('feedSortSelect'),
    boardsGridContainer: document.getElementById('boardsGridContainer'),
    savedPinsMasonry: document.getElementById('savedPinsMasonry'),
    savedFeedSentinel: document.getElementById('savedFeedSentinel'),
    btnSavedLoadMore: document.getElementById('btnSavedLoadMore'),
    lblSavedSentinelStatus: document.getElementById('lblSavedSentinelStatus'),
    historyPinsMasonry: document.getElementById('historyPinsMasonry'),
    historyFeedSentinel: document.getElementById('historyFeedSentinel'),
    btnHistoryLoadMore: document.getElementById('btnHistoryLoadMore'),
    lblHistorySentinelStatus: document.getElementById('lblHistorySentinelStatus'),

    // Saved Sub-Tabs
    tabSavedPins: document.getElementById('tabSavedPins'),
    tabSavedHistory: document.getElementById('tabSavedHistory'),
    btnClearHistory: document.getElementById('btnClearHistory'),

    // Pin Detail Modal
    pinDetailModal: document.getElementById('pinDetailModal'),
    pinterestModalCard: document.querySelector('#pinDetailModal .pinterest-modal-card'),
    modalBackBtn: document.getElementById('modalBackBtn'),
    modalPinImgWrapper: document.getElementById('modalPinImgWrapper'),
    modalPinImage: document.getElementById('modalPinImage'),
    btnModalZoom: document.getElementById('btnModalZoom'),
    btnModalLightbox: document.getElementById('btnModalLightbox'),
    btnModalFav: document.getElementById('btnModalFav'),
    btnModalShare: document.getElementById('btnModalShare'),
    pinSharePopover: document.getElementById('pinSharePopover'),
    btnCloseSharePopover: document.getElementById('btnCloseSharePopover'),
    inputSharePinUrl: document.getElementById('inputSharePinUrl'),
    btnShareCopyLink: document.getElementById('btnShareCopyLink'),
    linkShareWhatsApp: document.getElementById('linkShareWhatsApp'),
    linkShareTelegram: document.getElementById('linkShareTelegram'),
    linkShareEmail: document.getElementById('linkShareEmail'),
    btnShareNativeTrigger: document.getElementById('btnShareNativeTrigger'),
    btnModalDeleteCustom: document.getElementById('btnModalDeleteCustom'),
    btnModalViewInFrame: document.getElementById('btnModalViewInFrame'),
    btnModalAutoTake: document.getElementById('btnModalAutoTake'),
    btnModalCopyPrompt: document.getElementById('btnModalCopyPrompt'),
    btnModalCopyLabel: document.getElementById('btnModalCopyLabel'),
    btnMobModalFrame: document.getElementById('btnMobModalFrame'),
    btnMobModalAutoTake: document.getElementById('btnMobModalAutoTake'),
    btnMobModalCopyPrompt: document.getElementById('btnMobModalCopyPrompt'),
    lblMobModalCopy: document.getElementById('lblMobModalCopy'),
    modalPinTitle: document.getElementById('modalPinTitle'),
    modalSpotlightBadgeRow: document.getElementById('modalSpotlightBadgeRow'),
    modalSpotlightBadge: document.getElementById('modalSpotlightBadge'),
    modalAdminBadgeBar: document.getElementById('modalAdminBadgeBar'),
    btnModalAdminBadgeClear: document.getElementById('btnModalAdminBadgeClear'),
    modalAdminBadgePresets: document.getElementById('modalAdminBadgePresets'),
    txtModalAdminBadgeLabel: document.getElementById('txtModalAdminBadgeLabel'),
    selModalAdminBadgeTone: document.getElementById('selModalAdminBadgeTone'),
    btnModalAdminBadgeApply: document.getElementById('btnModalAdminBadgeApply'),
    modalCategoryBadge: document.getElementById('modalCategoryBadge'),
    modalPinDesc: document.getElementById('modalPinDesc'),
    modalTagsContainer: document.getElementById('modalTagsContainer'),
    modalPromptCard: document.getElementById('modalPromptCard'),
    modalPromptCounts: document.getElementById('modalPromptCounts'),
    modalPromptText: document.getElementById('modalPromptText'),
    modalFreeTrialBanner: document.getElementById('modalFreeTrialBanner'),
    lblModalFreeTrialCount: document.getElementById('lblModalFreeTrialCount'),
    btnModalTrialUpgrade: document.getElementById('btnModalTrialUpgrade'),
    modalPromptTrialOverlay: document.getElementById('modalPromptTrialOverlay'),
    btnModalTrialWatchAd: document.getElementById('btnModalTrialWatchAd'),
    modalRelatedSection: document.getElementById('modalRelatedSection'),
    lblModalRelatedSub: document.getElementById('lblModalRelatedSub'),
    btnModalExploreCategory: document.getElementById('btnModalExploreCategory'),
    lblModalExploreCatText: document.getElementById('lblModalExploreCatText'),
    modalRelatedGrid: document.getElementById('modalRelatedGrid'),
    btnModalJumpComments: document.getElementById('btnModalJumpComments'),
    lblModalTopCommentCount: document.getElementById('lblModalTopCommentCount'),
    modalCommentsSection: document.getElementById('modalCommentsSection'),
    lblModalCommentsCount: document.getElementById('lblModalCommentsCount'),
    commentSortTabs: document.getElementById('commentSortTabs'),
    modalCommentSignInPrompt: document.getElementById('modalCommentSignInPrompt'),
    btnModalCommentSignIn: document.getElementById('btnModalCommentSignIn'),
    modalCommentForm: document.getElementById('modalCommentForm'),
    lblModalCommentUserAvatar: document.getElementById('lblModalCommentUserAvatar'),
    commentPerspectiveTabs: document.getElementById('commentPerspectiveTabs'),
    txtModalCommentInput: document.getElementById('txtModalCommentInput'),
    lblModalCommentChars: document.getElementById('lblModalCommentChars'),
    btnModalCommentCancel: document.getElementById('btnModalCommentCancel'),
    btnModalCommentSubmit: document.getElementById('btnModalCommentSubmit'),
    modalCommentError: document.getElementById('modalCommentError'),
    modalCommentsList: document.getElementById('modalCommentsList'),

    // 21-Second Unskippable Ad Gate Modal Elements
    studioAdGateModal: document.getElementById('studioAdGateModal'),
    adGateTitle: document.getElementById('adGateTitle'),
    btnAdGateMute: document.getElementById('btnAdGateMute'),
    lblAdGateMuteText: document.getElementById('lblAdGateMuteText'),
    lblAdGateCountdown: document.getElementById('lblAdGateCountdown'),
    adGateVideoStage: document.getElementById('adGateVideoStage'),
    adGateVideo: document.getElementById('adGateVideo'),
    adGateBufferingOverlay: document.getElementById('adGateBufferingOverlay'),
    lblAdGateBufferingText: document.getElementById('lblAdGateBufferingText'),
    btnAdGateResumePlay: document.getElementById('btnAdGateResumePlay'),
    btnAdGateUnmutePrompt: document.getElementById('btnAdGateUnmutePrompt'),
    adGateFallbackStage: document.getElementById('adGateFallbackStage'),
    lblAdGateFallbackNote: document.getElementById('lblAdGateFallbackNote'),
    adGateProgressFill: document.getElementById('adGateProgressFill'),
    adGateRunningBar: document.getElementById('adGateRunningBar'),
    lblAdGatePendingAction: document.getElementById('lblAdGatePendingAction'),
    lblAdGateTrialHint: document.getElementById('lblAdGateTrialHint'),
    adGateCompleteBar: document.getElementById('adGateCompleteBar'),
    lblAdGateCompleteTitle: document.getElementById('lblAdGateCompleteTitle'),
    lblAdGateCompleteSub: document.getElementById('lblAdGateCompleteSub'),
    btnAdGateContinueAction: document.getElementById('btnAdGateContinueAction'),
    linkAdGateOpenAi: document.getElementById('linkAdGateOpenAi'),
    btnAdGateDone: document.getElementById('btnAdGateDone'),
    adGateOfferCard: document.getElementById('adGateOfferCard'),
    lblAdGateOfferBadge: document.getElementById('lblAdGateOfferBadge'),
    lblAdGateOfferHeadline: document.getElementById('lblAdGateOfferHeadline'),
    lblAdGateOfferSubtext: document.getElementById('lblAdGateOfferSubtext'),
    btnAdGateOfferCta: document.getElementById('btnAdGateOfferCta'),

    // Before / After Elements in Modal
    btnModalBeforeAfterToggle: document.getElementById('btnModalBeforeAfterToggle'),
    lblModalBeforeAfter: document.getElementById('lblModalBeforeAfter'),
    modalBeforeAfterOverlay: document.getElementById('modalBeforeAfterOverlay'),
    modalBeforeClipped: document.getElementById('modalBeforeClipped'),
    modalBeforeImg: document.getElementById('modalBeforeImg'),
    modalSplitDivider: document.getElementById('modalSplitDivider'),

    // Customizer, Auto-Fill Variables & Subscription Lock Elements
    pinPromptCustomizer: document.getElementById('pinPromptCustomizer'),
    customizerBody: document.getElementById('customizerBody'),
    btnToggleCustomizer: document.getElementById('btnToggleCustomizer'),
    customizerToggleArrow: document.getElementById('customizerToggleArrow'),
    modalVarsCard: document.getElementById('modalVarsCard'),
    lblModalVarsBadge: document.getElementById('lblModalVarsBadge'),
    btnModalVarsClear: document.getElementById('btnModalVarsClear'),
    btnModalVarsToggle: document.getElementById('btnModalVarsToggle'),
    modalVarsBody: document.getElementById('modalVarsBody'),
    modalVarsGrid: document.getElementById('modalVarsGrid'),
    lblModalLockDesc: document.getElementById('lblModalLockDesc'),
    btnModalSelectPrompt: document.getElementById('btnModalSelectPrompt'),
    lblModalSelectPromptBtn: document.getElementById('lblModalSelectPromptBtn'),
    btnModalLockAccount: document.getElementById('btnModalLockAccount'),
    lblModalLockAccountBtn: document.getElementById('lblModalLockAccountBtn'),
    modalSubscriptionLockedCard: document.getElementById('modalSubscriptionLockedCard'),
    lblModalLockTitle: document.getElementById('lblModalLockTitle'),

    // Admin Trigger & Console Elements (Strictly visible to yashrajart1999@gmail.com)
    btnHeaderAdmin: document.getElementById('btnHeaderAdmin'),
    adminPendingBadge: document.getElementById('adminPendingBadge'),
    mobSheetAdminRow: document.getElementById('mobSheetAdminRow'),
    btnAccountOpenAdmin: document.getElementById('btnAccountOpenAdmin'),
    accountStatusBanner: document.getElementById('accountStatusBanner'),
    lblAccountStatusTitle: document.getElementById('lblAccountStatusTitle'),
    lblAccountStatusMsg: document.getElementById('lblAccountStatusMsg'),
    btnAdminAddStyle: document.getElementById('btnAdminAddStyle'),
    btnAdminRefresh: document.getElementById('btnAdminRefresh'),
    btnAdminExportCsv: document.getElementById('btnAdminExportCsv'),
    btnAdminBackHome: document.getElementById('btnAdminBackHome'),
    adminKpiTotalUsers: document.getElementById('adminKpiTotalUsers'),
    adminKpiUsersSub: document.getElementById('adminKpiUsersSub'),
    adminKpiActiveUsers: document.getElementById('adminKpiActiveUsers'),
    adminKpiPendingSub: document.getElementById('adminKpiPendingSub'),
    adminKpiPausedUsers: document.getElementById('adminKpiPausedUsers'),
    adminKpiTotalCopies: document.getElementById('adminKpiTotalCopies'),
    adminKpiRedirectsSub: document.getElementById('adminKpiRedirectsSub'),
    adminSearchInput: document.getElementById('adminSearchInput'),
    adminStatusTabs: document.getElementById('adminStatusTabs'),
    adminTierFilter: document.getElementById('adminTierFilter'),
    adminSortSelect: document.getElementById('adminSortSelect'),
    adminUsersTableBody: document.getElementById('adminUsersTableBody'),
    adminInspectorSub: document.getElementById('adminInspectorSub'),
    adminInspectorEmpty: document.getElementById('adminInspectorEmpty'),
    adminInspectorBody: document.getElementById('adminInspectorBody'),
    adminInspName: document.getElementById('adminInspName'),
    adminInspEmail: document.getElementById('adminInspEmail'),
    adminInspStatusTag: document.getElementById('adminInspStatusTag'),
    adminInspPushBadge: document.getElementById('adminInspPushBadge'),
    adminInspCopies: document.getElementById('adminInspCopies'),
    adminInspRedirects: document.getElementById('adminInspRedirects'),
    adminInspAssets: document.getElementById('adminInspAssets'),
    adminInspValiditySelect: document.getElementById('adminInspValiditySelect'),
    adminInspCustomDate: document.getElementById('adminInspCustomDate'),
    adminInspExpiryReadout: document.getElementById('adminInspExpiryReadout'),
    btnAdminApplyValidity: document.getElementById('btnAdminApplyValidity'),
    adminInspSelectionBox: document.getElementById('adminInspSelectionBox'),
    adminInspSelectionReadout: document.getElementById('adminInspSelectionReadout'),
    lblAdminInspSelectionCooldown: document.getElementById('lblAdminInspSelectionCooldown'),
    btnAdminResetSelectionLock: document.getElementById('btnAdminResetSelectionLock'),
    adminInspPaymentProofBox: document.getElementById('adminInspPaymentProofBox'),
    lblAdminInspProofReqId: document.getElementById('lblAdminInspProofReqId'),
    lblAdminInspProofMeta: document.getElementById('lblAdminInspProofMeta'),
    lblAdminInspProofUtr: document.getElementById('lblAdminInspProofUtr'),
    imgAdminInspReceipt: document.getElementById('imgAdminInspReceipt'),
    lblAdminInspReceiptStatus: document.getElementById('lblAdminInspReceiptStatus'),
    btnAdminInspViewReceipt: document.getElementById('btnAdminInspViewReceipt'),
    adminInspNoteInput: document.getElementById('adminInspNoteInput'),
    btnAdminSaveNote: document.getElementById('btnAdminSaveNote'),
    btnAdminInspSendNotice: document.getElementById('btnAdminInspSendNotice'),
    btnAdminInspAllotTrial: document.getElementById('btnAdminInspAllotTrial'),
    btnAdminInspApprove: document.getElementById('btnAdminInspApprove'),
    btnAdminInspPause: document.getElementById('btnAdminInspPause'),
    adminUserSpecificLogs: document.getElementById('adminUserSpecificLogs'),
    adminRecentLogsList: document.getElementById('adminRecentLogsList'),
    adminBadgeActiveCount: document.getElementById('adminBadgeActiveCount'),
    adminBadgePinSearch: document.getElementById('adminBadgePinSearch'),
    adminBadgePinSelect: document.getElementById('adminBadgePinSelect'),
    adminBadgePresetRow: document.getElementById('adminBadgePresetRow'),
    txtAdminBadgeLabel: document.getElementById('txtAdminBadgeLabel'),
    selAdminBadgeTone: document.getElementById('selAdminBadgeTone'),
    btnAdminApplyPinBadge: document.getElementById('btnAdminApplyPinBadge'),
    btnAdminClearPinBadge: document.getElementById('btnAdminClearPinBadge'),
    adminBadgedPinsGrid: document.getElementById('adminBadgedPinsGrid'),
    adminUpiSection: document.getElementById('adminUpiSection'),
    lblAdminUpiConfigPill: document.getElementById('lblAdminUpiConfigPill'),
    txtAdminUpiId: document.getElementById('txtAdminUpiId'),
    txtAdminUpiPayeeName: document.getElementById('txtAdminUpiPayeeName'),
    btnAdminSaveUpiConfig: document.getElementById('btnAdminSaveUpiConfig'),
    btnAdminClearUpiConfig: document.getElementById('btnAdminClearUpiConfig'),
    lblAdminUpiStatus: document.getElementById('lblAdminUpiStatus'),
    adminUpiPreviewCard: document.getElementById('adminUpiPreviewCard'),
    adminUpiPreviewCanvas: document.getElementById('adminUpiPreviewCanvas'),
    lblAdminUpiPreviewTitle: document.getElementById('lblAdminUpiPreviewTitle'),
    lblAdminUpiPreviewCaption: document.getElementById('lblAdminUpiPreviewCaption'),
    adminAdCampaignSection: document.getElementById('adminAdCampaignSection'),
    lblAdminAdCampaignStatsPill: document.getElementById('lblAdminAdCampaignStatsPill'),
    chkAdminAdOfferEnabled: document.getElementById('chkAdminAdOfferEnabled'),
    btnAdminResetAdStats: document.getElementById('btnAdminResetAdStats'),
    txtAdminAdSponsor: document.getElementById('txtAdminAdSponsor'),
    txtAdminAdBadge: document.getElementById('txtAdminAdBadge'),
    txtAdminAdHeadline: document.getElementById('txtAdminAdHeadline'),
    txtAdminAdSubtext: document.getElementById('txtAdminAdSubtext'),
    txtAdminAdVideoUrl: document.getElementById('txtAdminAdVideoUrl'),
    btnAdminAdUseDefaultVideo: document.getElementById('btnAdminAdUseDefaultVideo'),
    txtAdminAdCtaLabel: document.getElementById('txtAdminAdCtaLabel'),
    selAdminAdCtaType: document.getElementById('selAdminAdCtaType'),
    adminAdWhatsappMsgGroup: document.getElementById('adminAdWhatsappMsgGroup'),
    txtAdminAdWhatsappMsg: document.getElementById('txtAdminAdWhatsappMsg'),
    adminAdCtaUrlGroup: document.getElementById('adminAdCtaUrlGroup'),
    txtAdminAdCtaUrl: document.getElementById('txtAdminAdCtaUrl'),
    btnAdminSaveAdCampaign: document.getElementById('btnAdminSaveAdCampaign'),
    lblAdminAdCampaignStatus: document.getElementById('lblAdminAdCampaignStatus'),
    lblAdminAdImpressions: document.getElementById('lblAdminAdImpressions'),
    lblAdminAdClicks: document.getElementById('lblAdminAdClicks'),
    lblAdminAdCtr: document.getElementById('lblAdminAdCtr'),
    adminAdPreviewCard: document.getElementById('adminAdPreviewCard'),
    lblAdminAdPreviewBadge: document.getElementById('lblAdminAdPreviewBadge'),
    lblAdminAdPreviewHeadline: document.getElementById('lblAdminAdPreviewHeadline'),
    lblAdminAdPreviewSub: document.getElementById('lblAdminAdPreviewSub'),
    lblAdminAdPreviewCta: document.getElementById('lblAdminAdPreviewCta'),
    adminBroadcastSection: document.getElementById('adminBroadcastSection'),
    lblAdminPushDevicesPill: document.getElementById('lblAdminPushDevicesPill'),
    lblAdminBroadcastCountPill: document.getElementById('lblAdminBroadcastCountPill'),
    selAdminNoticeTargetType: document.getElementById('selAdminNoticeTargetType'),
    adminNoticeTargetUserWrap: document.getElementById('adminNoticeTargetUserWrap'),
    selAdminNoticeTargetUser: document.getElementById('selAdminNoticeTargetUser'),
    adminNoticeTargetTierWrap: document.getElementById('adminNoticeTargetTierWrap'),
    selAdminNoticeTargetTier: document.getElementById('selAdminNoticeTargetTier'),
    txtAdminBroadcastTitle: document.getElementById('txtAdminBroadcastTitle'),
    selAdminBroadcastAction: document.getElementById('selAdminBroadcastAction'),
    txtAdminBroadcastMsg: document.getElementById('txtAdminBroadcastMsg'),
    selAdminBroadcastTone: document.getElementById('selAdminBroadcastTone'),
    chkAdminNoticeSendPush: document.getElementById('chkAdminNoticeSendPush'),
    btnAdminPublishBroadcast: document.getElementById('btnAdminPublishBroadcast'),
    btnAdminTestMyPush: document.getElementById('btnAdminTestMyPush'),
    lblAdminBroadcastStatus: document.getElementById('lblAdminBroadcastStatus'),
    adminBroadcastsList: document.getElementById('adminBroadcastsList'),

    // Framing Studio Elements
    fileCustomerPhotoInput: document.getElementById('fileCustomerPhotoInput'),
    btnUploadCustomerPhoto: document.getElementById('btnUploadCustomerPhoto'),
    btnPickPresetForFraming: document.getElementById('btnPickPresetForFraming'),
    btnChangeFramingPhoto: document.getElementById('btnChangeFramingPhoto'),
    wallPillsGroup: document.getElementById('wallPillsGroup'),
    btnDownloadFrameMockup: document.getElementById('btnDownloadFrameMockup'),
    btnExportFrameImage: document.getElementById('btnExportFrameImage'),
    framingWallSurface: document.getElementById('framingWallSurface'),
    framingArtworkContainer: document.getElementById('framingArtworkContainer'),
    framingMouldingBox: document.getElementById('framingMouldingBox'),
    framingMountBox: document.getElementById('framingMountBox'),
    framingDisplayImage: document.getElementById('framingDisplayImage'),
    lblFrameDimensionsText: document.getElementById('lblFrameDimensionsText'),
    lblFrameMouldingText: document.getElementById('lblFrameMouldingText'),
    framingSidebarThumb: document.getElementById('framingSidebarThumb'),
    framingSidebarTitle: document.getElementById('framingSidebarTitle'),
    framingSidebarCategory: document.getElementById('framingSidebarCategory'),
    lblCurrentMouldingBadge: document.getElementById('lblCurrentMouldingBadge'),
    mouldingSwatchesGrid: document.getElementById('mouldingSwatchesGrid'),
    lblCurrentSizeAspect: document.getElementById('lblCurrentSizeAspect'),
    frameSizesGrid: document.getElementById('frameSizesGrid'),
    mountOptionsRow: document.getElementById('mountOptionsRow'),
    mediaPillsRow: document.getElementById('mediaPillsRow'),
    lblSummaryPrice: document.getElementById('lblSummaryPrice'),
    btnOpenJobSlipModal: document.getElementById('btnOpenJobSlipModal'),
    btnFramingAiTake: document.getElementById('btnFramingAiTake'),
    lblFramingAiTakeText: document.getElementById('lblFramingAiTakeText'),

    // Job Slip Modal Elements
    shopJobSlipModal: document.getElementById('shopJobSlipModal'),
    jobSlipCloseBtn: document.getElementById('jobSlipCloseBtn'),
    lblSlipOrderNum: document.getElementById('lblSlipOrderNum'),
    lblSlipDate: document.getElementById('lblSlipDate'),
    txtCustomerName: document.getElementById('txtCustomerName'),
    txtCustomerPhone: document.getElementById('txtCustomerPhone'),
    txtSlipStyleName: document.getElementById('txtSlipStyleName'),
    txtSlipFrameDetails: document.getElementById('txtSlipFrameDetails'),
    numFramePrice: document.getElementById('numFramePrice'),
    numAdvancePaid: document.getElementById('numAdvancePaid'),
    numBalanceDue: document.getElementById('numBalanceDue'),
    txtDeliveryEstimate: document.getElementById('txtDeliveryEstimate'),
    txtSlipNotes: document.getElementById('txtSlipNotes'),
    txtShopPhone: document.getElementById('txtShopPhone'),
    txtShopEmail: document.getElementById('txtShopEmail'),
    txtShopHours: document.getElementById('txtShopHours'),
    txtShopAddress: document.getElementById('txtShopAddress'),
    jobSlipQrCanvas: document.getElementById('jobSlipQrCanvas'),
    btnPreviewDigitalReceipt: document.getElementById('btnPreviewDigitalReceipt'),
    btnCopySlipLink: document.getElementById('btnCopySlipLink'),
    lblCopySlipLink: document.getElementById('lblCopySlipLink'),
    btnDownloadSlipQr: document.getElementById('btnDownloadSlipQr'),
    slipWhatsAppPreviewText: document.getElementById('slipWhatsAppPreviewText'),
    btnSendWhatsAppSlip: document.getElementById('btnSendWhatsAppSlip'),
    btnCopyJobSlip: document.getElementById('btnCopyJobSlip'),
    lblCopyJobSlip: document.getElementById('lblCopyJobSlip'),
    btnPrintJobSlip: document.getElementById('btnPrintJobSlip'),

    // Client Digital Receipt & Contact Portal
    clientReceiptPortal: document.getElementById('clientReceiptPortal'),
    receiptPortalStatus: document.getElementById('receiptPortalStatus'),
    receiptPortalOrderNum: document.getElementById('receiptPortalOrderNum'),
    receiptPortalDate: document.getElementById('receiptPortalDate'),
    receiptPortalCustomer: document.getElementById('receiptPortalCustomer'),
    receiptPortalStyle: document.getElementById('receiptPortalStyle'),
    receiptPortalFrame: document.getElementById('receiptPortalFrame'),
    receiptPortalMedia: document.getElementById('receiptPortalMedia'),
    receiptPortalDelivery: document.getElementById('receiptPortalDelivery'),
    receiptPortalNotesRow: document.getElementById('receiptPortalNotesRow'),
    receiptPortalNotes: document.getElementById('receiptPortalNotes'),
    receiptPortalTotal: document.getElementById('receiptPortalTotal'),
    receiptPortalAdvance: document.getElementById('receiptPortalAdvance'),
    receiptPortalBalance: document.getElementById('receiptPortalBalance'),
    receiptPortalShopPhone: document.getElementById('receiptPortalShopPhone'),
    receiptPortalShopEmail: document.getElementById('receiptPortalShopEmail'),
    receiptPortalShopHours: document.getElementById('receiptPortalShopHours'),
    receiptPortalShopAddress: document.getElementById('receiptPortalShopAddress'),
    btnReceiptWhatsApp: document.getElementById('btnReceiptWhatsApp'),
    btnReceiptCall: document.getElementById('btnReceiptCall'),
    btnReceiptEmail: document.getElementById('btnReceiptEmail'),
    btnReceiptPrintCopy: document.getElementById('btnReceiptPrintCopy'),
    btnExitReceiptPortal: document.getElementById('btnExitReceiptPortal'),

    // Preset Picker Modal
    presetPickerModal: document.getElementById('presetPickerModal'),
    presetPickerCloseBtn: document.getElementById('presetPickerCloseBtn'),
    presetPickerSearchInput: document.getElementById('presetPickerSearchInput'),
    presetPickerGrid: document.getElementById('presetPickerGrid'),

    // Add Style Modal
    addStyleModal: document.getElementById('addStyleModal'),
    addStyleCloseBtn: document.getElementById('addStyleCloseBtn'),
    addStyleForm: document.getElementById('addStyleForm'),
    txtNewStyleTitle: document.getElementById('txtNewStyleTitle'),
    selNewStyleCategory: document.getElementById('selNewStyleCategory'),
    selNewStyleAspect: document.getElementById('selNewStyleAspect'),
    fileNewStyleImage: document.getElementById('fileNewStyleImage'),
    btnBrowseNewStyleImage: document.getElementById('btnBrowseNewStyleImage'),
    txtNewStyleImageUrl: document.getElementById('txtNewStyleImageUrl'),
    newStyleImagePreviewContainer: document.getElementById('newStyleImagePreviewContainer'),
    newStyleImagePreview: document.getElementById('newStyleImagePreview'),
    lblNewStyleFileName: document.getElementById('lblNewStyleFileName'),
    txtNewStylePrompt: document.getElementById('txtNewStylePrompt'),
    txtNewStyleDescription: document.getElementById('txtNewStyleDescription'),
    txtNewStyleTags: document.getElementById('txtNewStyleTags'),
    selNewStyleBadgePreset: document.getElementById('selNewStyleBadgePreset'),
    newStyleCustomBadgeGroup: document.getElementById('newStyleCustomBadgeGroup'),
    txtNewStyleBadgeCustom: document.getElementById('txtNewStyleBadgeCustom'),
    selNewStyleBadgeTone: document.getElementById('selNewStyleBadgeTone'),
    btnSaveCustomStyle: document.getElementById('btnSaveCustomStyle'),
    btnExportCustomStyles: document.getElementById('btnExportCustomStyles'),
    fileImportStylesJson: document.getElementById('fileImportStylesJson'),
    btnImportCustomStyles: document.getElementById('btnImportCustomStyles'),

    // Shop Orders Modal
    shopOrdersModal: document.getElementById('shopOrdersModal'),
    shopOrdersCloseBtn: document.getElementById('shopOrdersCloseBtn'),
    shopOrdersStatsSummary: document.getElementById('shopOrdersStatsSummary'),
    ordersFilterPills: document.getElementById('ordersFilterPills'),
    cntOrderAll: document.getElementById('cntOrderAll'),
    cntOrderProgress: document.getElementById('cntOrderProgress'),
    cntOrderReady: document.getElementById('cntOrderReady'),
    cntOrderDelivered: document.getElementById('cntOrderDelivered'),
    ordersEmptyState: document.getElementById('ordersEmptyState'),
    ordersListGrid: document.getElementById('ordersListGrid'),

    // Lightbox
    fullscreenLightbox: document.getElementById('fullscreenLightbox'),
    lightboxCloseBtn: document.getElementById('lightboxCloseBtn'),
    lightboxImg: document.getElementById('lightboxImg'),

    // Floating Push Opt-In Banner & Toast
    pushOptInBanner: document.getElementById('pushOptInBanner'),
    lblPushOptInTitle: document.getElementById('lblPushOptInTitle'),
    lblPushOptInSub: document.getElementById('lblPushOptInSub'),
    linkPushOptInOpenTab: document.getElementById('linkPushOptInOpenTab'),
    btnPushOptInEnable: document.getElementById('btnPushOptInEnable'),
    btnPushOptInDismiss: document.getElementById('btnPushOptInDismiss'),
    toastContainer: document.getElementById('toastContainer')
  };

  // ==========================================================================
  // STORAGE MANAGEMENT
  // ==========================================================================
  function loadStorage() {
    try {
      const favs = localStorage.getItem(STORAGE_KEYS.FAVORITES);
      if (favs) state.favorites = new Set(JSON.parse(favs));
      const rec = localStorage.getItem(STORAGE_KEYS.RECENT);
      if (rec) state.recentIds = JSON.parse(rec);
      const defApp = localStorage.getItem(STORAGE_KEYS.DEFAULT_AI_APP);
      if (defApp) state.defaultAiApp = defApp;
      const cm = localStorage.getItem(STORAGE_KEYS.CLIENT_MODE);
      if (cm === 'true') {
        state.clientMode = true;
        document.body.classList.add('client-mode-active');
        if (dom.btnToggleClientMode) dom.btnToggleClientMode.classList.add('is-active');
        if (dom.lblClientModeText) dom.lblClientModeText.textContent = 'Exit Showroom';
        if (dom.clientModeBanner) dom.clientModeBanner.style.display = 'flex';
      }
      const cs = localStorage.getItem(STORAGE_KEYS.CUSTOM_STYLES);
      if (cs) state.customStyles = JSON.parse(cs);
      const pb = localStorage.getItem(STORAGE_KEYS.PIN_BADGES);
      if (pb) state.pinBadges = normalizePinBadgesMap(JSON.parse(pb));
      const so = localStorage.getItem(STORAGE_KEYS.SHOP_ORDERS);
      if (so) state.shopOrders = JSON.parse(so);
      const savedLayout = localStorage.getItem(STORAGE_KEYS.FEED_LAYOUT);
      if (savedLayout === 'grid' || savedLayout === 'masonry') {
        state.feedLayout = savedLayout;
      }
      const autoPhonePe = localStorage.getItem(STORAGE_KEYS.AUTO_OPEN_PHONEPE);
      if (autoPhonePe === 'false') state.autoOpenPhonePe = false;
      state.freeTrialUsed = loadFreeTrialUsed();
      updateOrdersBadge();
    } catch (e) {
      console.warn('LocalStorage error', e);
      state.favorites = new Set();
      state.recentIds = [];
      state.defaultAiApp = null;
      state.customStyles = [];
      state.pinBadges = {};
      state.shopOrders = [];
    }
  }

  const VALID_SPOTLIGHT_TONES = new Set(['amazon', 'flipkart', 'crimson', 'gold', 'emerald', 'violet']);

  function normalizePinBadgeEntry(entry) {
    if (!entry || typeof entry !== 'object') return null;
    const rawLabel = typeof entry.label === 'string'
      ? entry.label
      : (typeof entry.l === 'string' ? entry.l : '');
    const label = rawLabel.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!label) return null;
    const rawTone = String(entry.tone || entry.t || 'crimson').trim().toLowerCase();
    const tone = VALID_SPOTLIGHT_TONES.has(rawTone) ? rawTone : 'crimson';
    return { label, tone };
  }

  function normalizePinBadgesMap(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const next = {};
    Object.keys(raw).forEach((key) => {
      const cleanId = String(key || '').trim();
      if (!cleanId) return;
      const entry = normalizePinBadgeEntry(raw[key]);
      if (entry) next[cleanId] = entry;
    });
    return next;
  }

  function getPinSpotlightBadge(pinId) {
    if (pinId === undefined || pinId === null) return null;
    return state.pinBadges[String(pinId)] || null;
  }

  function savePinBadgesToLocal() {
    try {
      localStorage.setItem(STORAGE_KEYS.PIN_BADGES, JSON.stringify(state.pinBadges));
    } catch (e) {
      console.warn('Unable to save pin badges', e);
    }
  }

  function applyServerPinBadges(badgesMap) {
    if (!badgesMap || typeof badgesMap !== 'object') return;
    state.pinBadges = normalizePinBadgesMap(badgesMap);
    savePinBadgesToLocal();
    if (state.activeModalPin) {
      updateModalSpotlightBadgeUI(state.activeModalPin);
    }
    if (state.currentView === 'admin' && isAdminUser()) {
      renderAdminPinBadgesManager();
    } else if (['home', 'saved', 'history'].includes(state.currentView)) {
      refreshCurrentView();
    }
  }

  async function saveAdminPinSpotlightBadge({ pinId, label = '', tone = 'crimson', remove = false } = {}) {
    if (!isAdminUser()) {
      showToast('Spotlight badges are restricted to Studio Admin');
      return { ok: false };
    }
    const key = String(pinId ?? '').trim();
    if (!key) return { ok: false };

    const normalized = remove ? null : normalizePinBadgeEntry({ label, tone });
    if (!remove && !normalized) {
      showToast('Enter a spotlight tag label (e.g. Best Seller, Trending)');
      return { ok: false };
    }

    const prevMap = { ...state.pinBadges };
    if (remove || !normalized) {
      delete state.pinBadges[key];
    } else {
      state.pinBadges[key] = normalized;
    }
    savePinBadgesToLocal();

    if (state.activeModalPin && String(state.activeModalPin.id) === key) {
      updateModalSpotlightBadgeUI(state.activeModalPin);
    }
    if (state.currentView === 'admin') {
      renderAdminPinBadgesManager();
    } else {
      refreshCurrentView();
    }

    if (typeof cloudSync !== 'undefined' && cloudSync.user) {
      const res = await cloudSync.savePinBadge({
        pinId: key,
        label: normalized ? normalized.label : '',
        tone: normalized ? normalized.tone : 'crimson',
        remove: Boolean(remove || !normalized)
      });
      if (!res.ok) {
        state.pinBadges = prevMap;
        savePinBadgesToLocal();
        if (state.activeModalPin && String(state.activeModalPin.id) === key) {
          updateModalSpotlightBadgeUI(state.activeModalPin);
        }
        if (state.currentView === 'admin') renderAdminPinBadgesManager();
        else refreshCurrentView();
        showToast(res.error || 'Failed to save spotlight tag globally');
        return { ok: false };
      }
      if (res.badges) {
        state.pinBadges = normalizePinBadgesMap(res.badges);
        savePinBadgesToLocal();
      }
      state.cloudStyles.page0Cache.clear();
      showToast(normalized ? `Applied "${normalized.label}" badge across studio!` : 'Removed spotlight badge');
      return { ok: true };
    }

    showToast(normalized ? `Applied "${normalized.label}" badge locally` : 'Removed spotlight badge locally');
    return { ok: true };
  }

  function saveCustomStyles() {
    try {
      localStorage.setItem(STORAGE_KEYS.CUSTOM_STYLES, JSON.stringify(state.customStyles));
    } catch (e) {
      console.warn('Unable to save custom styles', e);
    }
    updateAccountAndSubscriptionUI();
  }

  function saveShopOrders() {
    try {
      localStorage.setItem(STORAGE_KEYS.SHOP_ORDERS, JSON.stringify(state.shopOrders));
    } catch (e) {
      console.warn('Unable to save shop orders', e);
    }
    updateOrdersBadge();
    updateAccountAndSubscriptionUI();
  }

  function updateOrdersBadge() {
    const activeCount = state.shopOrders.filter(o => o.status === 'in-progress' || o.status === 'ready').length;
    const textVal = activeCount > 99 ? '99+' : activeCount;
    if (dom.badgeOrdersCount) {
      if (activeCount > 0) {
        dom.badgeOrdersCount.style.display = 'flex';
        dom.badgeOrdersCount.textContent = textVal;
      } else {
        dom.badgeOrdersCount.style.display = 'none';
      }
    }
    if (dom.badgeMobileTools) {
      if (activeCount > 0) {
        dom.badgeMobileTools.style.display = 'flex';
        dom.badgeMobileTools.textContent = textVal;
      } else {
        dom.badgeMobileTools.style.display = 'none';
      }
    }
    if (dom.mobSheetOrdersCount) {
      dom.mobSheetOrdersCount.textContent = activeCount;
    }
  }

  function syncPreferencesToCloud() {
    if (cloudSync && cloudSync.user && cloudSync.supabase) {
      cloudSync.upsertPreferences({
        favorites: Array.from(state.favorites),
        recentIds: state.recentIds,
        defaultAiApp: state.defaultAiApp,
        shopContact: getShopContactConfig()
      });
    }
  }

  function saveFavorites() {
    try {
      localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(Array.from(state.favorites)));
    } catch (e) {
      console.warn('Unable to save favorites', e);
    }
    updateCounters();
    syncPreferencesToCloud();
  }

  function saveRecent() {
    try {
      localStorage.setItem(STORAGE_KEYS.RECENT, JSON.stringify(state.recentIds));
    } catch (e) {
      console.warn('Unable to save recent list', e);
    }
    updateCounters();
    syncPreferencesToCloud();
  }

  function recordRecent(pinId) {
    const id = Number(pinId);
    state.recentIds = state.recentIds.filter(item => item !== id);
    state.recentIds.unshift(id);
    if (state.recentIds.length > 40) state.recentIds.pop();
    saveRecent();
  }

  function toggleFavorite(pinId) {
    const id = Number(pinId);
    let isFav = false;
    if (state.favorites.has(id)) {
      state.favorites.delete(id);
      showToast('Removed from Saved Pins');
      isFav = false;
    } else {
      state.favorites.add(id);
      showToast('Saved to your Pins collection!');
      isFav = true;
    }
    saveFavorites();
    refreshCurrentView();
    if (dom.modalRelatedGrid) {
      dom.modalRelatedGrid.querySelectorAll(`[data-action="fav-pin"][data-id="${CSS.escape(String(pinId))}"]`).forEach((btn) => {
        btn.classList.toggle('is-fav', isFav);
        btn.setAttribute('aria-label', isFav ? 'Remove from Saved' : 'Save to Favorites');
      });
    }
    return isFav;
  }

  // ==========================================================================
  // TOAST NOTIFICATIONS (Pinterest Pill Style)
  // ==========================================================================
  function showToast(message) {
    if (!dom.toastContainer) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `
      <svg><use href="#icon-pin"></use></svg>
      <span>${escapeHtml(message)}</span>
    `;
    dom.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px) scale(0.95)';
      toast.style.transition = 'all 0.2s ease-out';
      setTimeout(() => toast.remove(), 200);
    }, 2200);
  }

  // ==========================================================================
  // SUBSCRIPTION ACCESS GATE & ADMIN HELPER
  // ==========================================================================
  function isAdminUser() {
    return typeof cloudSync !== 'undefined' && isClerkAdminUser(cloudSync.user);
  }

  function formatValiditySummary({ isAdmin = false, status = 'pending', isExpired = false, expiresAt = null } = {}) {
    if (isAdmin) {
      return { text: 'Lifetime (Admin)', shortText: 'Lifetime', tone: 'lifetime' };
    }
    const expMs = expiresAt ? Date.parse(String(expiresAt)) : NaN;
    const pastExpiry = isExpired || (Boolean(expiresAt) && Number.isFinite(expMs) && expMs <= Date.now());
    if (pastExpiry) {
      const expDate = Number.isFinite(expMs)
        ? new Date(expMs).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
        : '';
      return {
        text: expDate ? `Expired on ${expDate}` : 'Expired — Auto Locked',
        shortText: expDate ? `Expired (${expDate})` : 'Expired',
        tone: 'expired'
      };
    }
    if (status === 'paused') {
      return { text: 'Paused by Admin', shortText: 'Paused', tone: 'paused' };
    }
    if (status !== 'active') {
      return { text: 'Awaiting Approval', shortText: 'Pending Approval', tone: 'pending' };
    }
    if (!expiresAt || !Number.isFinite(expMs)) {
      return { text: 'Lifetime Access', shortText: 'Lifetime', tone: 'lifetime' };
    }
    const msLeft = Math.max(0, expMs - Date.now());
    const daysLeft = Math.max(1, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));
    const dateStr = new Date(expMs).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    return {
      text: `Valid till ${dateStr} (${daysLeft}d left)`,
      shortText: `${daysLeft}d left · ${dateStr}`,
      tone: daysLeft <= 3 ? 'expiring' : 'active'
    };
  }

  function getActiveTrialCycle() {
    if (typeof cloudSync !== 'undefined' && typeof cloudSync.getActivePlanMeta === 'function') {
      return Math.max(0, Math.floor(Number(cloudSync.getActivePlanMeta().freeTrialCycle) || 0));
    }
    return 0;
  }

  function getActiveTrialUserId() {
    if (typeof cloudSync !== 'undefined' && cloudSync.user && cloudSync.user.id) {
      return String(cloudSync.user.id).replace(/[^a-zA-Z0-9_-]/g, '');
    }
    return '';
  }

  function getTrialStorageSuffix(userId = getActiveTrialUserId(), cycle = getActiveTrialCycle()) {
    if (!userId) return '';
    return cycle > 0 ? `${userId}_c${cycle}` : userId;
  }

  function readFreeTrialCookie(userId = getActiveTrialUserId(), cycle = getActiveTrialCycle()) {
    const suffix = getTrialStorageSuffix(userId, cycle);
    if (!suffix) return 0;
    const cookieKey = `${FREE_TRIAL_COOKIE_NAME}_${suffix}`;
    try {
      const cookies = String(document.cookie || '').split(';');
      for (const item of cookies) {
        const [k, v] = item.trim().split('=');
        if (k === cookieKey) {
          const parsed = Number(decodeURIComponent(v || '0'));
          if (Number.isFinite(parsed) && parsed >= 0) return parsed;
        }
      }
    } catch {
      // Ignore cookie errors
    }
    return 0;
  }

  function loadFreeTrialUsed(userId = getActiveTrialUserId(), cycle = getActiveTrialCycle()) {
    const suffix = getTrialStorageSuffix(userId, cycle);
    if (!suffix) return 0;
    let localCount = 0;
    try {
      const raw = localStorage.getItem(`${STORAGE_KEYS.FREE_TRIAL_USES}_${suffix}`);
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0) localCount = parsed;
    } catch {
      // Ignore storage errors
    }
    const cookieCount = readFreeTrialCookie(userId, cycle);
    return Math.max(0, Math.min(FREE_TRIAL_LIMIT, Math.max(localCount, cookieCount)));
  }

  function saveFreeTrialUsed(nextCount, cycle = getActiveTrialCycle()) {
    const userId = getActiveTrialUserId();
    const suffix = getTrialStorageSuffix(userId, cycle);
    const clamped = Math.max(0, Math.min(FREE_TRIAL_LIMIT, Math.floor(Number(nextCount) || 0)));
    if (!suffix) {
      state.freeTrialUsed = 0;
      return 0;
    }
    const prevForUser = loadFreeTrialUsed(userId, cycle);
    const merged = Math.max(prevForUser, clamped);
    state.freeTrialUsed = merged;
    state.freeTrialCycle = cycle;
    try {
      localStorage.setItem(`${STORAGE_KEYS.FREE_TRIAL_USES}_${suffix}`, String(merged));
    } catch {
      // Ignore storage quota errors
    }
    try {
      document.cookie = `${FREE_TRIAL_COOKIE_NAME}_${suffix}=${encodeURIComponent(String(merged))}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {
      // Ignore cookie write errors
    }
    return merged;
  }

  function formatShortCooldownDate(isoStr) {
    if (!isoStr) return 'next month';
    const ms = Date.parse(String(isoStr));
    if (!Number.isFinite(ms)) return 'next month';
    return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function getPromptAccessState() {
    if (typeof cloudSync === 'undefined' || !cloudSync.user) {
      return {
        allowed: false,
        status: 'signed_out',
        isAdmin: false,
        isExpired: false,
        accessExpiresAt: null,
        planId: 'free',
        planName: 'Free Trial',
        isAllAccess: false,
        promptLimit: 0,
        selectedPromptIds: [],
        canModifySelection: true,
        nextSelectionChangeAt: null
      };
    }
    const plan = cloudSync.getActivePlanMeta();
    return {
      allowed: Boolean(plan.isAccessAllowed),
      status: plan.status || 'pending',
      isAdmin: Boolean(plan.isAdmin),
      isExpired: Boolean(plan.isExpired),
      accessExpiresAt: plan.accessExpiresAt || null,
      planId: plan.id || 'free',
      planName: plan.name || 'Free Trial',
      isAllAccess: Boolean(plan.isAllAccess),
      promptLimit: plan.promptLimit ?? null,
      selectedPromptIds: Array.isArray(plan.selectedPromptIds) ? plan.selectedPromptIds : [],
      canModifySelection: Boolean(plan.canModifySelection),
      nextSelectionChangeAt: plan.nextSelectionChangeAt || null
    };
  }

  function isSelectedPromptsPlan(access = getPromptAccessState()) {
    return Boolean(access && access.allowed && !access.isAdmin && !access.isAllAccess && Number(access.promptLimit) > 0);
  }

  function getSelectedPromptIdSet(access = getPromptAccessState()) {
    return new Set((Array.isArray(access?.selectedPromptIds) ? access.selectedPromptIds : []).map(id => String(id)));
  }

  function hasPromptAccessForPin(pin) {
    if (!pin) return false;
    const access = getPromptAccessState();
    if (!access.allowed) return false;
    if (access.isAdmin || access.isAllAccess) return true;
    return getSelectedPromptIdSet(access).has(String(pin.id));
  }

  function syncCardSelectionBadgesInDom() {
    const access = getPromptAccessState();
    const restrictedMode = isSelectedPromptsPlan(access);
    const selectedSet = restrictedMode ? getSelectedPromptIdSet(access) : null;

    document.querySelectorAll('.pin-card[data-pin-id]').forEach(card => {
      const pinId = String(card.getAttribute('data-pin-id') || '');
      const media = card.querySelector('.pin-media-container');
      let chip = card.querySelector('.pin-unselected-chip');

      if (!restrictedMode) {
        card.classList.remove('is-prompt-selected', 'is-prompt-unselected');
        if (chip) chip.remove();
        return;
      }

      const isSel = selectedSet.has(pinId);
      card.classList.toggle('is-prompt-selected', isSel);
      card.classList.toggle('is-prompt-unselected', !isSel);
      if (media) {
        if (!chip) {
          chip = document.createElement('span');
          chip.className = 'pin-unselected-chip';
          media.appendChild(chip);
        }
        chip.textContent = isSel ? 'Selected ✓' : 'Locked · Not Selected';
      }
    });
  }

  function getFreeTrialState() {
    const access = getPromptAccessState();
    const isSignedIn = Boolean(typeof cloudSync !== 'undefined' && cloudSync.user);
    const isPaid = Boolean(access.allowed);

    if (!isSignedIn) {
      state.freeTrialUsed = 0;
      return {
        isSignedIn: false,
        requiresSignIn: true,
        isPaid: false,
        access,
        used: 0,
        limit: FREE_TRIAL_LIMIT,
        remaining: FREE_TRIAL_LIMIT,
        canUseTrial: false,
        exhausted: false,
        blockedByAccountStatus: false
      };
    }

    const userId = getActiveTrialUserId();
    const planMeta = cloudSync.getActivePlanMeta();
    const trialCycle = Math.max(0, Math.floor(Number(planMeta.freeTrialCycle) || 0));
    if (trialCycle !== state.freeTrialCycle) {
      state.freeTrialCycle = trialCycle;
      state.trialUnlockedPinIds.clear();
    }
    const cloudUsed = Number(planMeta.freeTrialUsed) || 0;
    const localUsed = loadFreeTrialUsed(userId, trialCycle);
    const used = Math.max(0, Math.min(FREE_TRIAL_LIMIT, Math.max(localUsed, cloudUsed)));
    if (used !== state.freeTrialUsed || used > localUsed) {
      saveFreeTrialUsed(used, trialCycle);
    }
    const remaining = Math.max(0, FREE_TRIAL_LIMIT - used);
    const blockedByAccountStatus = Boolean(!isPaid && (access.status === 'paused' || access.isExpired));
    const canUseTrial = !isPaid && !blockedByAccountStatus && remaining > 0;
    const exhausted = !isPaid && !blockedByAccountStatus && remaining <= 0;
    return {
      isSignedIn: true,
      requiresSignIn: false,
      isPaid,
      access,
      used,
      limit: FREE_TRIAL_LIMIT,
      remaining,
      canUseTrial,
      exhausted,
      blockedByAccountStatus
    };
  }

  function isPromptAccessAllowed() {
    return getPromptAccessState().allowed;
  }

  function updateFreeTrialIndicators() {
    const trial = getFreeTrialState();
    const access = trial.access;
    if (dom.feedFreeTrialPill) {
      const ctaEl = dom.feedFreeTrialPill.querySelector('.free-trial-cta');
      if (trial.isPaid || trial.blockedByAccountStatus) {
        dom.feedFreeTrialPill.style.display = 'none';
      } else if (trial.requiresSignIn) {
        dom.feedFreeTrialPill.style.display = 'inline-flex';
        dom.feedFreeTrialPill.classList.remove('is-exhausted');
        if (dom.lblFeedFreeTrialText) {
          dom.lblFeedFreeTrialText.textContent = `Sign In for ${trial.limit} Free Trial Prompts (21s ad)`;
        }
        if (ctaEl) ctaEl.textContent = 'Sign In →';
      } else {
        dom.feedFreeTrialPill.style.display = 'inline-flex';
        dom.feedFreeTrialPill.classList.toggle('is-exhausted', trial.exhausted);
        if (dom.lblFeedFreeTrialText) {
          dom.lblFeedFreeTrialText.textContent = trial.exhausted
            ? `Free Trial Used (${trial.limit}/${trial.limit}) · Upgrade for Plan Access`
            : `Free Trial · ${trial.remaining} of ${trial.limit} prompts left (21s ad)`;
        }
        if (ctaEl) ctaEl.textContent = 'View Plans →';
      }
    }
    if (dom.feedSelectedPlanPill) {
      if (trial.isPaid && isSelectedPromptsPlan(access)) {
        const selectedCount = access.selectedPromptIds.length;
        const limit = access.promptLimit || 10;
        const ctaEl = dom.feedSelectedPlanPill.querySelector('.free-trial-cta');
        dom.feedSelectedPlanPill.style.display = 'inline-flex';
        if (dom.lblFeedSelectedPlanText) {
          dom.lblFeedSelectedPlanText.textContent = `${access.planName} · ${selectedCount} / ${limit} Selected`;
        }
        if (ctaEl) {
          ctaEl.textContent = selectedCount < limit
            ? 'Pick Prompts →'
            : (access.canModifySelection ? 'Manage →' : 'Pro Elite →');
        }
      } else {
        dom.feedSelectedPlanPill.style.display = 'none';
      }
    }
    if (dom.modalFreeTrialBanner && dom.lblModalFreeTrialCount) {
      if (trial.canUseTrial && !state.clientMode) {
        dom.modalFreeTrialBanner.style.display = 'flex';
        dom.lblModalFreeTrialCount.textContent = `Free Trial: ${trial.remaining} of ${trial.limit} prompts left`;
      } else {
        dom.modalFreeTrialBanner.style.display = 'none';
      }
    }
  }

  function isTrialPinUnlockedInSession(pin) {
    return Boolean(
      pin &&
      pin.id != null &&
      state.trialUnlockedPinIds.has(Number(pin.id)) &&
      Boolean(pin.prompt) &&
      !pin.promptLocked
    );
  }

  function enforceLockedPromptAction(actionLabel = 'Prompt access', pin = null, actionContext = null) {
    const trial = getFreeTrialState();
    const access = trial.access;
    if (trial.isPaid) {
      if (!pin || hasPromptAccessForPin(pin)) return true;
      openProPlanPopup({
        ...(actionContext || {}),
        actionType: actionContext?.actionType || 'upgrade',
        actionLabel,
        pin
      });
      return false;
    }
    if (trial.canUseTrial) return true;
    if (!trial.requiresSignIn && !trial.blockedByAccountStatus && isTrialPinUnlockedInSession(pin)) {
      return true;
    }
    openProPlanPopup({
      ...(actionContext || {}),
      actionType: actionContext?.actionType || 'upgrade',
      actionLabel,
      pin
    });
    return false;
  }

  // ==========================================================================
  // 21-SECOND UNSKIPPABLE SHOP VIDEO AD GATE (FREE TRIAL USERS ONLY)
  // ==========================================================================
  function updateAdGateMuteUI() {
    const muted = Boolean(state.adGate.muted);
    if (dom.adGateVideo) {
      dom.adGateVideo.muted = muted;
    }
    if (dom.btnAdGateMute) {
      dom.btnAdGateMute.classList.toggle('is-unmuted', !muted);
      const mutedIcon = dom.btnAdGateMute.querySelector('.ad-gate-icon-muted');
      const soundIcon = dom.btnAdGateMute.querySelector('.ad-gate-icon-sound');
      if (mutedIcon) mutedIcon.style.display = muted ? 'block' : 'none';
      if (soundIcon) soundIcon.style.display = muted ? 'none' : 'block';
    }
    if (dom.lblAdGateMuteText) {
      dom.lblAdGateMuteText.textContent = muted ? 'Sound Off' : 'Sound On';
    }
    if (dom.btnAdGateUnmutePrompt) {
      dom.btnAdGateUnmutePrompt.style.display = (muted && !state.adGate.fallbackMode && !state.adGate.completed) ? 'inline-flex' : 'none';
    }
  }

  function setAdGateBufferingUI(visible, message = 'Loading Yashraj Frames ad...', showResumeBtn = false) {
    if (dom.adGateBufferingOverlay) {
      dom.adGateBufferingOverlay.style.display = visible ? 'flex' : 'none';
    }
    if (dom.lblAdGateBufferingText && message) {
      dom.lblAdGateBufferingText.textContent = message;
    }
    if (dom.btnAdGateResumePlay) {
      dom.btnAdGateResumePlay.style.display = (visible && showResumeBtn) ? 'inline-flex' : 'none';
    }
  }

  function showAdGateFallbackStage(reasonText) {
    state.adGate.fallbackMode = true;
    state.adGate.elapsedMs = Math.max(
      state.adGate.elapsedMs || 0,
      Math.floor((state.adGate.maxWatchedVideoSec || 0) * 1000)
    );
    state.adGate.lastTickAt = performance.now();
    setAdGateBufferingUI(false);
    if (dom.adGateVideo) {
      try { dom.adGateVideo.pause(); } catch {}
      dom.adGateVideo.style.display = 'none';
    }
    if (dom.btnAdGateUnmutePrompt) dom.btnAdGateUnmutePrompt.style.display = 'none';
    if (dom.adGateFallbackStage) dom.adGateFallbackStage.style.display = 'flex';
    if (dom.lblAdGateFallbackNote && reasonText) {
      dom.lblAdGateFallbackNote.textContent = reasonText;
    }
  }

  function syncAdGateVideoProgress() {
    if (!state.adGate.active || state.adGate.completed || state.adGate.fallbackMode || !dom.adGateVideo) return;
    const video = dom.adGateVideo;
    const cur = Number(video.currentTime) || 0;
    const durationSec = (Number.isFinite(video.duration) && video.duration > 1)
      ? video.duration
      : AD_GATE_DURATION_SEC;

    // Anti-seek guard: block jumping ahead past actually watched playback
    if (cur > state.adGate.maxWatchedVideoSec + 1.15) {
      try { video.currentTime = state.adGate.maxWatchedVideoSec; } catch {}
      return;
    }

    const isActivelyPlaying = !video.paused && !video.ended && video.readyState >= 2;
    const progressed = cur > state.adGate.lastVideoTime + 0.01;

    if (isActivelyPlaying && cur > state.adGate.maxWatchedVideoSec) {
      state.adGate.maxWatchedVideoSec = cur;
      state.adGate.hasStartedVideo = true;
    } else if (progressed && !video.ended && cur > state.adGate.maxWatchedVideoSec) {
      state.adGate.maxWatchedVideoSec = cur;
      state.adGate.hasStartedVideo = true;
    }

    if (progressed || (isActivelyPlaying && cur > 0.05)) {
      state.adGate.stallTicks = 0;
      state.adGate.hasStartedVideo = true;
    } else if (!video.ended) {
      state.adGate.stallTicks += 1;
    }

    state.adGate.lastVideoTime = cur;

    const watchedSec = Math.min(durationSec, state.adGate.maxWatchedVideoSec);
    if ((watchedSec >= durationSec - 0.25 && state.adGate.hasStartedVideo) ||
        (video.ended && state.adGate.hasStartedVideo && watchedSec >= Math.max(1, durationSec - 2.2))) {
      void finalizeAdGateCompletion();
      return;
    }

    const pct = Math.min(99.5, (watchedSec / durationSec) * 100);
    const secondsLeft = Math.max(1, Math.ceil(durationSec - watchedSec));

    if (dom.adGateProgressFill) {
      dom.adGateProgressFill.style.width = `${pct.toFixed(1)}%`;
    }

    // Recover automatically into branded 21s showcase if video stream stalls or codec fails to start
    if ((!state.adGate.hasStartedVideo && state.adGate.stallTicks >= 22) ||
        (state.adGate.hasStartedVideo && state.adGate.stallTicks >= 34)) {
      showAdGateFallbackStage('Yashraj Frames Studio Preview');
      return;
    }

    const isPausedByDevice = video.paused && !document.hidden && state.adGate.stallTicks >= 5;
    const isBufferingNow = !video.ended && (video.readyState < 2 || video.paused || state.adGate.stallTicks >= 5);

    if (isBufferingNow) {
      if (!state.adGate.hasStartedVideo) {
        setAdGateBufferingUI(
          true,
          isPausedByDevice ? 'Tap below to start the ad video' : 'Loading Yashraj Frames ad...',
          isPausedByDevice
        );
        if (dom.lblAdGateCountdown) {
          dom.lblAdGateCountdown.textContent = isPausedByDevice ? 'Tap Play to start' : 'Loading ad...';
        }
      } else {
        setAdGateBufferingUI(
          true,
          isPausedByDevice ? 'Ad paused — tap to continue' : 'Low network · Buffering video...',
          isPausedByDevice
        );
        if (dom.lblAdGateCountdown) dom.lblAdGateCountdown.textContent = `Buffering · ${secondsLeft}s`;
      }
      return;
    }

    setAdGateBufferingUI(false);
    if (dom.lblAdGateCountdown) {
      dom.lblAdGateCountdown.textContent = `Reward in ${secondsLeft}s`;
    }
  }

  function closeAdGateModal(force = false) {
    if (!force && state.adGate.active && !state.adGate.completed) return;
    if (state.adGate.timerId) {
      clearInterval(state.adGate.timerId);
      state.adGate.timerId = null;
    }
    setAdGateBufferingUI(false);
    if (dom.adGateVideo) {
      try {
        dom.adGateVideo.pause();
        dom.adGateVideo.currentTime = 0;
      } catch {}
    }
    if (dom.studioAdGateModal) {
      dom.studioAdGateModal.classList.remove('active');
    }
    const resolveFn = state.adGate.resolvePromise;
    state.adGate.active = false;
    state.adGate.completed = false;
    state.adGate.maxWatchedVideoSec = 0;
    state.adGate.lastVideoTime = 0;
    state.adGate.stallTicks = 0;
    state.adGate.hasStartedVideo = false;
    state.adGate.pendingPayload = null;
    state.adGate.resolvedPrompt = '';
    state.adGate.resolvedUrl = '';
    state.adGate.resolvePromise = null;

    if (!state.activeModalPin && !(dom.aiAutoTakeModal && dom.aiAutoTakeModal.classList.contains('active'))) {
      document.body.style.overflow = '';
    }
    if (typeof resolveFn === 'function') {
      resolveFn(false);
    }
  }

  async function writeTextToClipboardDirect(text) {
    const val = String(text || '');
    if (!val) return false;
    try {
      if (navigator.clipboard && window.isSecureContext && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(val);
        return true;
      }
    } catch {
      // Fallback to execCommand below
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = val;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '0';
      textarea.style.left = '0';
      textarea.style.width = '1px';
      textarea.style.height = '1px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus({ preventScroll: true });
      textarea.select();
      textarea.setSelectionRange(0, val.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return Boolean(ok);
    } catch {
      return false;
    }
  }

  function buildUnlockedPromptText(pin, rawPrompt, payload) {
    const basePin = pin ? { ...pin, prompt: rawPrompt || pin.prompt || '' } : { prompt: rawPrompt || '' };
    let text = payload?.customizerApplied ? getCustomizedPrompt(basePin) : String(basePin.prompt || '');
    if (payload?.promptSuffix) {
      text = `${text}${payload.promptSuffix}`;
    }
    return cleanPromptForAi(text);
  }

  async function finalizeAdGateCompletion() {
    if (state.adGate.completed) return;
    state.adGate.completed = true;
    if (state.adGate.timerId) {
      clearInterval(state.adGate.timerId);
      state.adGate.timerId = null;
    }
    setAdGateBufferingUI(false);
    if (dom.adGateProgressFill) dom.adGateProgressFill.style.width = '100%';
    if (dom.lblAdGateCountdown) {
      dom.lblAdGateCountdown.textContent = 'Ad Complete ✓';
      dom.lblAdGateCountdown.classList.add('is-done');
    }
    if (dom.btnAdGateUnmutePrompt) dom.btnAdGateUnmutePrompt.style.display = 'none';
    if (dom.adGateVideo) {
      try { dom.adGateVideo.pause(); } catch {}
    }

    const payload = state.adGate.pendingPayload || {};
    const pin = payload.pin || null;
    const actionType = payload.actionType || 'copy';
    const targetKey = payload.targetKey || '';
    const trialBefore = getFreeTrialState();

    let rawPrompt = payload.rawPrompt || (pin ? pin.prompt : '') || '';
    let serverCountApplied = false;

    // Fetch server-locked cloud style prompt only AFTER 21s ad completes
    if (pin && (pin.promptLocked || !rawPrompt) && typeof cloudSync !== 'undefined' && typeof cloudSync.unlockTrialPrompt === 'function') {
      if (dom.lblAdGatePendingAction) dom.lblAdGatePendingAction.textContent = 'Unlocking studio prompt...';
      const unlocked = await cloudSync.unlockTrialPrompt({
        styleId: pin.id,
        actionType,
        aiTarget: targetKey
      });
      if (unlocked?.ok && unlocked.prompt) {
        rawPrompt = unlocked.prompt;
        pin.prompt = unlocked.prompt;
        pin.promptLocked = false;
        const cachedInCustom = state.customStyles.find(p => Number(p.id) === Number(pin.id));
        if (cachedInCustom) {
          cachedInCustom.prompt = unlocked.prompt;
          cachedInCustom.promptLocked = false;
        }
        if (state.activeModalPin && Number(state.activeModalPin.id) === Number(pin.id)) {
          state.activeModalPin.prompt = unlocked.prompt;
          state.activeModalPin.promptLocked = false;
        }
        if (typeof unlocked.freeTrialUsed === 'number' && unlocked.freeTrialUsed > 0) {
          saveFreeTrialUsed(Math.max(trialBefore.used + 1, unlocked.freeTrialUsed));
          serverCountApplied = true;
        }
      } else if (unlocked?.requiresSignIn || unlocked?.status === 401) {
        closeAdGateModal(true);
        enforceLockedPromptAction(actionType === 'ai_redirect' ? 'AI Auto Take' : 'Prompt copy');
        return;
      } else if (unlocked?.trialExhausted || unlocked?.code === 'TRIAL_EXHAUSTED') {
        saveFreeTrialUsed(FREE_TRIAL_LIMIT);
        updateAccountAndSubscriptionUI();
        closeAdGateModal(true);
        enforceLockedPromptAction(actionType === 'ai_redirect' ? 'AI Auto Take' : 'Prompt copy');
        return;
      } else if (!rawPrompt) {
        showToast(unlocked?.error || unlocked?.reason || 'Could not unlock prompt right now. Please try again.');
        closeAdGateModal(true);
        return;
      }
    }

    const finalPrompt = buildUnlockedPromptText(pin, rawPrompt, payload);
    if (!finalPrompt) {
      showToast('Prompt is unavailable for this style.');
      closeAdGateModal(true);
      return;
    }

    // Consume 1 Free Trial prompt credit now that the 21s ad has finished
    if (!serverCountApplied) {
      const nextUsed = saveFreeTrialUsed(trialBefore.used + 1);
      if (pin?.id && typeof cloudSync !== 'undefined' && cloudSync.user) {
        cloudSync.recordPromptUsage({
          pinId: Number(pin.id),
          pinTitle: pin.title || `Style #${pin.id}`,
          category: pin.category || '',
          actionType,
          aiTarget: targetKey,
          isTrial: true
        });
      }
      void nextUsed;
    }

    if (pin?.id) {
      state.trialUnlockedPinIds.add(Number(pin.id));
      recordRecent(pin.id);
    }

    state.adGate.resolvedPrompt = finalPrompt;
    updateAccountAndSubscriptionUI();
    if (state.activeModalPin && pin && Number(state.activeModalPin.id) === Number(pin.id)) {
      applyModalPromptAccessUI(state.activeModalPin);
    }

    const trialAfter = getFreeTrialState();
    const remainMsg = trialAfter.remaining > 0
      ? `${trialAfter.remaining} of ${trialAfter.limit} free prompts left.`
      : `Free trial complete (${trialAfter.limit}/${trialAfter.limit} used). Upgrade to Starter, Creator, Artist, or Pro Elite for ad-free access.`;

    const resolveFn = state.adGate.resolvePromise;

    if (actionType === 'copy') {
      const copied = await writeTextToClipboardDirect(finalPrompt);
      if (copied) {
        state.adGate.resolvePromise = null;
        closeAdGateModal(true);
        if (payload.notify !== false) {
          showToast(`Prompt copied! ${remainMsg}`);
        }
        if (typeof resolveFn === 'function') resolveFn(true);
        return;
      }

      // If browser blocked async clipboard after 21s, give an instant 1-tap copy button
      if (dom.adGateRunningBar) dom.adGateRunningBar.style.display = 'none';
      if (dom.adGateCompleteBar) dom.adGateCompleteBar.style.display = 'flex';
      if (dom.lblAdGateCompleteTitle) dom.lblAdGateCompleteTitle.textContent = 'Ad complete — tap to copy your prompt!';
      if (dom.lblAdGateCompleteSub) dom.lblAdGateCompleteSub.textContent = remainMsg;
      if (dom.btnAdGateContinueAction) {
        dom.btnAdGateContinueAction.textContent = 'Copy Prompt Now';
        dom.btnAdGateContinueAction.style.display = 'inline-flex';
      }
      if (dom.linkAdGateOpenAi) dom.linkAdGateOpenAi.style.display = 'none';
      return;
    }

    // AI Auto Take redirect continuation after 21s ad completes
    const app = AI_APPS[targetKey] || AI_APPS.chatgpt;
    await writeTextToClipboardDirect(finalPrompt);

    if (targetKey === 'native_share' && isMobileDevice() && navigator.share) {
      const fallbackUrl = AI_APPS.chatgpt.getUrl(finalPrompt);
      state.adGate.resolvedUrl = fallbackUrl;
      if (dom.adGateRunningBar) dom.adGateRunningBar.style.display = 'none';
      if (dom.adGateCompleteBar) dom.adGateCompleteBar.style.display = 'flex';
      if (dom.lblAdGateCompleteTitle) dom.lblAdGateCompleteTitle.textContent = 'Ad complete — ready to share!';
      if (dom.lblAdGateCompleteSub) dom.lblAdGateCompleteSub.textContent = `Prompt copied! Tap Share to send to your device AI app. ${remainMsg}`;
      if (dom.btnAdGateContinueAction) {
        dom.btnAdGateContinueAction.textContent = 'Share to AI App';
        dom.btnAdGateContinueAction.style.display = 'inline-flex';
      }
      if (dom.linkAdGateOpenAi) {
        dom.linkAdGateOpenAi.href = fallbackUrl;
        dom.linkAdGateOpenAi.textContent = 'Open ChatGPT Web →';
        dom.linkAdGateOpenAi.style.display = 'inline-flex';
      }
      if (typeof resolveFn === 'function') {
        state.adGate.resolvePromise = null;
        resolveFn(true);
      }
      return;
    }

    const targetUrl = (app && app.action === 'url') ? app.getUrl(finalPrompt) : AI_APPS.chatgpt.getUrl(finalPrompt);
    const appDisplayName = (app && app.action === 'url') ? app.name : AI_APPS.chatgpt.name;
    state.adGate.resolvedUrl = targetUrl;

    // Attempt automatic launch right as the 21s ad finishes
    openExternalUrl(targetUrl);
    showToast(
      app?.clipboardOnlyNote
        ? `Prompt copied! Opening ${appDisplayName} — press Ctrl+V (⌘V) to paste. ${remainMsg}`
        : `Launching ${appDisplayName}! ${remainMsg}`
    );

    // Also show a 1-tap instant launch button in case the browser popup blocker paused async tab opening
    if (dom.adGateRunningBar) dom.adGateRunningBar.style.display = 'none';
    if (dom.adGateCompleteBar) dom.adGateCompleteBar.style.display = 'flex';
    if (dom.lblAdGateCompleteTitle) dom.lblAdGateCompleteTitle.textContent = `Ad complete — ${appDisplayName} ready!`;
    if (dom.lblAdGateCompleteSub) dom.lblAdGateCompleteSub.textContent = `Prompt copied! If ${appDisplayName} didn't open automatically, tap below. ${remainMsg}`;
    if (dom.btnAdGateContinueAction) dom.btnAdGateContinueAction.style.display = 'none';
    if (dom.linkAdGateOpenAi) {
      dom.linkAdGateOpenAi.href = targetUrl;
      dom.linkAdGateOpenAi.textContent = `Open ${appDisplayName} →`;
      dom.linkAdGateOpenAi.style.display = 'inline-flex';
    }
    if (typeof resolveFn === 'function') {
      state.adGate.resolvePromise = null;
      resolveFn(true);
    }
  }

  function runWithFreeTrialAdGate(payload) {
    return new Promise((resolve) => {
      if (!dom.studioAdGateModal) {
        resolve(false);
        return;
      }
      if (state.adGate.active) {
        showToast('Please wait for the 21-second Yashraj Frames ad to finish.');
        resolve(false);
        return;
      }

      const trial = getFreeTrialState();
      if (!trial.canUseTrial) {
        enforceLockedPromptAction(payload?.actionType === 'ai_redirect' ? 'AI Auto Take' : 'Prompt copy');
        resolve(false);
        return;
      }

      state.adGate.active = true;
      state.adGate.completed = false;
      state.adGate.elapsedMs = 0;
      state.adGate.lastTickAt = performance.now();
      state.adGate.maxWatchedVideoSec = 0;
      state.adGate.lastVideoTime = 0;
      state.adGate.stallTicks = 0;
      state.adGate.hasStartedVideo = false;
      state.adGate.fallbackMode = false;
      state.adGate.muted = false;
      state.adGate.pendingPayload = payload;
      state.adGate.resolvedPrompt = '';
      state.adGate.resolvedUrl = '';
      state.adGate.resolvePromise = resolve;

      const camp = state.adCampaign || {};
      const pinTitle = payload?.pin?.title || 'Studio Prompt';
      const targetApp = payload?.targetKey ? (AI_APPS[payload.targetKey] || AI_APPS.chatgpt) : null;
      if (dom.adGateTitle) {
        dom.adGateTitle.textContent = camp.sponsorName || 'Yashraj Frames · Sponsored';
      }
      renderAdGateOfferCard(camp);
      if (dom.lblAdGatePendingAction) {
        dom.lblAdGatePendingAction.textContent = payload?.actionType === 'ai_redirect'
          ? `Next: Launching ${targetApp?.name || 'AI App'} with "${pinTitle}"`
          : `Next: Copying "${pinTitle}" to clipboard`;
      }
      if (dom.lblAdGateTrialHint) {
        const nextUseNumber = Math.min(trial.limit, trial.used + 1);
        dom.lblAdGateTrialHint.textContent = `Free Trial (${nextUseNumber} of ${trial.limit}) · Unlocks automatically after the full video completes`;
      }
      if (dom.lblAdGateCountdown) {
        dom.lblAdGateCountdown.textContent = 'Loading ad...';
        dom.lblAdGateCountdown.classList.remove('is-done');
      }
      if (dom.adGateProgressFill) dom.adGateProgressFill.style.width = '0%';
      if (dom.adGateRunningBar) dom.adGateRunningBar.style.display = 'flex';
      if (dom.adGateCompleteBar) dom.adGateCompleteBar.style.display = 'none';
      if (dom.adGateFallbackStage) dom.adGateFallbackStage.style.display = 'none';

      dom.studioAdGateModal.classList.add('active');
      document.body.style.overflow = 'hidden';

      if (typeof cloudSync !== 'undefined' && typeof cloudSync.trackAdCampaignEvent === 'function') {
        void cloudSync.trackAdCampaignEvent('impression');
      }
      void loadAdCampaign().then((freshCamp) => {
        if (state.adGate.active && !state.adGate.completed && freshCamp) {
          if (dom.adGateTitle) dom.adGateTitle.textContent = freshCamp.sponsorName || 'Yashraj Frames · Sponsored';
          renderAdGateOfferCard(freshCamp);
        }
      });

      if (dom.adGateVideo) {
        applyAdGateVideoCampaignSource(camp.videoUrl);
        dom.adGateVideo.style.display = 'block';
        dom.adGateVideo.muted = false;
        dom.adGateVideo.volume = 1;
        setAdGateBufferingUI(true, 'Loading Yashraj Frames ad...', false);
        try {
          if (dom.adGateVideo.readyState === 0 || dom.adGateVideo.networkState === 3 || dom.adGateVideo.error) {
            dom.adGateVideo.load();
          }
          if (dom.adGateVideo.readyState >= 1) {
            dom.adGateVideo.currentTime = 0;
          }
          const playPromise = dom.adGateVideo.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {
              // If browser autoplay policy blocked unmuted playback, seamlessly retry muted and show Tap for Sound
              if (!state.adGate.active || state.adGate.completed) return;
              state.adGate.muted = true;
              dom.adGateVideo.muted = true;
              updateAdGateMuteUI();
              const mutedRetry = dom.adGateVideo.play();
              if (mutedRetry && typeof mutedRetry.catch === 'function') {
                mutedRetry.catch(() => {
                  // Let user tap Resume rather than skipping the video
                  setAdGateBufferingUI(true, 'Tap below to play the Yashraj Frames ad', true);
                  if (dom.lblAdGateCountdown) dom.lblAdGateCountdown.textContent = 'Tap Play to start';
                });
              }
            });
          }
        } catch {
          setAdGateBufferingUI(true, 'Tap below to play the Yashraj Frames ad', true);
          if (dom.lblAdGateCountdown) dom.lblAdGateCountdown.textContent = 'Tap Play to start';
        }
      } else {
        showAdGateFallbackStage('Yashraj Frames Showcase');
      }

      updateAdGateMuteUI();

      const totalMs = AD_GATE_DURATION_SEC * 1000;

      state.adGate.timerId = setInterval(() => {
        if (!state.adGate.active || state.adGate.completed) return;
        const now = performance.now();
        if (document.hidden) {
          state.adGate.lastTickAt = now;
          return;
        }

        // Video Mode: progress & completion are driven STRICTLY by real video playback (never finishes while loading/buffering)
        if (!state.adGate.fallbackMode && dom.adGateVideo) {
          if (dom.adGateVideo.error || dom.adGateVideo.networkState === 3) {
            showAdGateFallbackStage('Yashraj Frames Studio Preview');
            return;
          }
          syncAdGateVideoProgress();
          return;
        }

        // Branded Fallback Mode (only if video file truly errored out with no valid source)
        const delta = Math.min(500, Math.max(0, now - state.adGate.lastTickAt));
        state.adGate.lastTickAt = now;
        state.adGate.elapsedMs += delta;

        const pct = Math.min(100, (state.adGate.elapsedMs / totalMs) * 100);
        const secondsLeft = Math.max(0, Math.ceil((totalMs - state.adGate.elapsedMs) / 1000));
        if (dom.adGateProgressFill) dom.adGateProgressFill.style.width = `${pct.toFixed(1)}%`;
        if (dom.lblAdGateCountdown) {
          dom.lblAdGateCountdown.textContent = secondsLeft > 0 ? `Reward in ${secondsLeft}s` : 'Unlocking...';
        }

        if (state.adGate.elapsedMs >= totalMs) {
          void finalizeAdGateCompletion();
        }
      }, 180);
    });
  }

  // ==========================================================================
  // CLIPBOARD COPY
  // ==========================================================================
  async function copyPromptToClipboard(promptText, pinId, notify = true, options = {}) {
    // Non-prompt clipboard copies (e.g. Framing Shop Job Slip) bypass ad & trial limits
    if (!pinId) {
      if (!promptText) return false;
      const ok = await writeTextToClipboardDirect(promptText);
      if (notify) showToast(ok ? 'Copied to clipboard!' : 'Unable to copy to clipboard');
      return ok;
    }

    const trial = getFreeTrialState();
    const pin = options.pin || getAllPrompts().find(p => Number(p.id) === Number(pinId)) || null;
    const alreadyUnlockedTrial = !trial.isPaid && isTrialPinUnlockedInSession(pin);
    const pendingPayload = {
      actionType: 'copy',
      pin,
      rawPrompt: promptText || (pin ? pin.prompt : ''),
      customizerApplied: Boolean(options.customizerApplied),
      promptSuffix: options.promptSuffix || '',
      notify
    };

    if (trial.isPaid) {
      if (!enforceLockedPromptAction('Prompt copy', pin, pendingPayload)) return false;
    } else if (!alreadyUnlockedTrial) {
      if (!options.skipProPopup) {
        openProPlanPopup(pendingPayload);
        return false;
      }
      if (!trial.canUseTrial) {
        enforceLockedPromptAction('Prompt copy', pin, pendingPayload);
        return false;
      }
      // Strictly gate behind the 21s unskippable ad — prompt is NOT copied until ad finishes
      return runWithFreeTrialAdGate(pendingPayload);
    }

    const effectivePromptText = promptText || (pin ? pin.prompt : '');
    if (!effectivePromptText) return false;
    try {
      const ok = await writeTextToClipboardDirect(effectivePromptText);
      if (!ok) {
        if (notify) showToast('Unable to copy to clipboard');
        return false;
      }
      recordRecent(pinId);
      if (trial.isPaid && typeof cloudSync !== 'undefined' && cloudSync.user) {
        cloudSync.recordPromptUsage({
          pinId: Number(pinId),
          pinTitle: pin?.title || `Style #${pinId}`,
          category: pin?.category || '',
          actionType: 'copy'
        });
      }
      if (notify) showToast('Prompt copied to clipboard!');
      return true;
    } catch (e) {
      console.error('Failed to copy', e);
      if (notify) showToast('Unable to copy to clipboard');
      return false;
    }
  }

  // ==========================================================================
  // PIN SHARING & DEEP-LINK ROUTING (?pin=<id> / #pin=<id>)
  // ==========================================================================
  async function copyPlainTextToClipboard(text) {
    const val = String(text || '');
    if (!val) return false;
    try {
      if (navigator.clipboard && window.isSecureContext && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(val);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = val;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '0';
      textarea.style.left = '0';
      textarea.style.width = '1px';
      textarea.style.height = '1px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus({ preventScroll: true });
      textarea.select();
      textarea.setSelectionRange(0, val.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return Boolean(ok);
    } catch {
      return false;
    }
  }

  function buildPinShareUrl(pin) {
    if (!pin) return window.location.href;
    const url = new URL(window.location.origin + window.location.pathname);
    url.searchParams.set('pin', String(pin.id));
    return url.toString();
  }

  function getPinIdFromUrl() {
    try {
      const searchParams = new URLSearchParams(window.location.search || '');
      const fromQuery = searchParams.get('pin');
      if (fromQuery && fromQuery.trim()) return fromQuery.trim();
    } catch {
      // ignore invalid search
    }
    const hash = String(window.location.hash || '');
    const m = hash.match(/^#pin(?:\/|=)([^&/?#]+)/i);
    return m && m[1] ? decodeURIComponent(m[1]).trim() : '';
  }

  const DEFAULT_SEO_TITLE = 'YASHRAJ FRAMES – AI STUDIO | Choundeshwari Digital';
  const DEFAULT_SEO_DESC = 'Yashraj Frames & Choundeshwari Digital AI Studio by Yashraj Jadhav & Madhav Jadhav. Explore AI portrait prompts, photo restoration & virtual framing.';

  function updateSeoHeadMetadata({ title = '', description = '', url = '', image = '' } = {}) {
    const resolvedTitle = String(title || DEFAULT_SEO_TITLE).trim();
    const resolvedDesc = String(description || DEFAULT_SEO_DESC).trim();
    const fallbackBase = `${window.location.origin}${window.location.pathname || '/'}`;
    const resolvedUrl = String(url || fallbackBase).trim();
    let resolvedImage = String(image || `${window.location.origin}/pwa-512x512.png`).trim();
    if (resolvedImage && !/^https?:\/\//i.test(resolvedImage)) {
      resolvedImage = `${window.location.origin}${resolvedImage.startsWith('/') ? '' : '/'}${resolvedImage}`;
    }

    document.title = resolvedTitle;
    const canonicalEl = document.getElementById('canonicalLink');
    if (canonicalEl) canonicalEl.setAttribute('href', resolvedUrl);

    const metaUpdates = [
      ['meta[name="description"]', 'content', resolvedDesc],
      ['meta[property="og:title"]', 'content', resolvedTitle],
      ['meta[property="og:description"]', 'content', resolvedDesc],
      ['meta[property="og:url"]', 'content', resolvedUrl],
      ['meta[property="og:image"]', 'content', resolvedImage],
      ['meta[name="twitter:title"]', 'content', resolvedTitle],
      ['meta[name="twitter:description"]', 'content', resolvedDesc],
      ['meta[name="twitter:image"]', 'content', resolvedImage]
    ];
    metaUpdates.forEach(([selector, attr, val]) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute(attr, val);
    });
  }

  function syncPinQueryInUrl(pinId) {
    if (!pinId) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('pin', String(pinId));
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch {
      // ignore
    }
  }

  function clearPinQueryFromUrl() {
    try {
      const url = new URL(window.location.href);
      let changed = false;
      if (url.searchParams.has('pin')) {
        url.searchParams.delete('pin');
        changed = true;
      }
      if (/^#pin(?:\/|=)/i.test(url.hash || '')) {
        url.hash = '#home';
        changed = true;
      }
      if (changed) {
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // ignore
    }
  }

  function closePinSharePopover() {
    if (dom.pinSharePopover) {
      dom.pinSharePopover.style.display = 'none';
    }
    if (dom.btnModalShare) {
      dom.btnModalShare.setAttribute('aria-expanded', 'false');
    }
  }

  function populatePinSharePopover(pin, shareUrl) {
    if (!pin) return;
    const url = shareUrl || buildPinShareUrl(pin);
    const title = String(pin.title || 'Studio Style').trim();
    const category = String(pin.category || 'Portrait').trim();
    const shareMsg = `Check out "${title}" (${category}) on Yashraj Frames AI Studio:\n${url}`;

    if (dom.inputSharePinUrl) {
      dom.inputSharePinUrl.value = url;
    }
    if (dom.btnShareCopyLink) {
      dom.btnShareCopyLink.textContent = 'Copy';
      dom.btnShareCopyLink.classList.remove('copied');
    }
    if (dom.linkShareWhatsApp) {
      dom.linkShareWhatsApp.href = `https://wa.me/?text=${encodeURIComponent(shareMsg)}`;
    }
    if (dom.linkShareTelegram) {
      dom.linkShareTelegram.href = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(`${title} — Yashraj Frames AI Studio`)}`;
    }
    if (dom.linkShareEmail) {
      const subject = `${title} — Yashraj Frames Studio`;
      dom.linkShareEmail.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(shareMsg)}`;
    }
    if (dom.btnShareNativeTrigger) {
      dom.btnShareNativeTrigger.style.display = typeof navigator.share === 'function' ? 'inline-flex' : 'none';
    }
  }

  function openPinSharePopover(pin, shareUrl) {
    if (!dom.pinSharePopover || !pin) return;
    populatePinSharePopover(pin, shareUrl);
    dom.pinSharePopover.style.display = 'flex';
    if (dom.btnModalShare) {
      dom.btnModalShare.setAttribute('aria-expanded', 'true');
    }
  }

  async function handleShareActivePin() {
    const pin = state.activeModalPin;
    if (!pin) return;

    if (dom.pinSharePopover && dom.pinSharePopover.style.display !== 'none') {
      closePinSharePopover();
      return;
    }

    const shareUrl = buildPinShareUrl(pin);
    const copied = await copyPlainTextToClipboard(shareUrl);

    if (isMobileDevice() && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${pin.title || 'Studio Style'} — Yashraj Frames Studio`,
          text: `Check out "${pin.title || 'this portrait style'}" (${pin.category || 'Studio Preset'}) on Yashraj Frames AI Studio`,
          url: shareUrl
        });
        showToast('Style shared!');
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        // Fall through to popover if Web Share failed (e.g. iframe restriction)
      }
    }

    openPinSharePopover(pin, shareUrl);
    if (dom.btnShareCopyLink && copied) {
      dom.btnShareCopyLink.textContent = 'Copied';
      dom.btnShareCopyLink.classList.add('copied');
      setTimeout(() => {
        if (dom.btnShareCopyLink) {
          dom.btnShareCopyLink.textContent = 'Copy';
          dom.btnShareCopyLink.classList.remove('copied');
        }
      }, 1800);
    }
    showToast(copied ? 'Pin link copied to clipboard!' : 'Share menu opened');
  }

  async function openPinByDeepLink(rawPinId) {
    const targetId = String(rawPinId || '').trim();
    if (!targetId) return false;

    let pin = getAllPrompts().find(p => String(p.id) === targetId) || null;
    if (!pin && typeof cloudSync !== 'undefined' && typeof cloudSync.fetchSharedStyleById === 'function') {
      const fetched = await cloudSync.fetchSharedStyleById(targetId);
      if (fetched) {
        state.customStyles = mergeStylesById(state.customStyles, [fetched], { replaceRemote: false });
        pin = fetched;
      }
    }

    if (!pin) {
      showToast('Shared pin not found or no longer available');
      clearPinQueryFromUrl();
      return false;
    }

    openPinModal(pin.id);
    return true;
  }

  // ==========================================================================
  // AI AUTO TAKE ENGINE (Takes prompt directly to external AI App without copy-paste)
  // ==========================================================================
  function copyPromptSync(promptText, pinId, options = {}) {
    const targetPin = options.pin || (pinId ? getAllPrompts().find(p => Number(p.id) === Number(pinId)) : null);
    if (pinId) {
      const trial = getFreeTrialState();
      const alreadyUnlockedTrial = !trial.isPaid && isTrialPinUnlockedInSession(targetPin);
      if (!trial.isPaid && !alreadyUnlockedTrial && !options.skipProPopup) {
        openProPlanPopup({
          actionType: 'copy',
          pin: targetPin,
          rawPrompt: promptText || (targetPin ? targetPin.prompt : ''),
          customizerApplied: Boolean(options.customizerApplied),
          promptSuffix: options.promptSuffix || '',
          notify: true
        });
        return false;
      }
      if (!enforceLockedPromptAction('Prompt copy', targetPin, {
        actionType: 'copy',
        pin: targetPin,
        rawPrompt: promptText || (targetPin ? targetPin.prompt : '')
      })) return false;
    }
    const clean = cleanPromptForAi(promptText);
    let copied = false;
    try {
      const textarea = document.createElement('textarea');
      textarea.value = clean;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '0';
      textarea.style.left = '0';
      textarea.style.width = '1px';
      textarea.style.height = '1px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus({ preventScroll: true });
      textarea.select();
      textarea.setSelectionRange(0, clean.length);
      copied = document.execCommand('copy');
      document.body.removeChild(textarea);
    } catch (e) {
      // Ignore sync fallback error
    }

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(clean).catch(() => {});
    }

    if (pinId) {
      recordRecent(pinId);
      if (!options.skipTelemetry && typeof cloudSync !== 'undefined' && cloudSync.user) {
        const pin = getAllPrompts().find(p => Number(p.id) === Number(pinId));
        cloudSync.recordPromptUsage({
          pinId: Number(pinId),
          pinTitle: pin?.title || `Style #${pinId}`,
          category: pin?.category || '',
          actionType: 'copy'
        });
      }
    }
    return copied;
  }

  function openExternalUrl(url) {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function updateHeaderAiIndicator() {
    const labelText = (state.defaultAiApp && AI_APPS[state.defaultAiApp])
      ? `AI: ${AI_APPS[state.defaultAiApp].name.split(' ')[0]}`
      : 'AI: Auto';
    if (dom.lblHeaderAiTarget) {
      dom.lblHeaderAiTarget.textContent = labelText;
    }
    if (dom.mobSheetAiLabel) {
      dom.mobSheetAiLabel.textContent = (state.defaultAiApp && AI_APPS[state.defaultAiApp])
        ? `Default: ${AI_APPS[state.defaultAiApp].name}`
        : 'AI: Ask each time (Auto)';
    }
    if (state.defaultAiApp && AI_APPS[state.defaultAiApp]) {
      const app = AI_APPS[state.defaultAiApp];
      if (dom.aiDefaultStatusRow) dom.aiDefaultStatusRow.style.display = 'block';
      if (dom.lblCurrentDefaultApp) dom.lblCurrentDefaultApp.textContent = app.name;
      if (dom.chkRememberAiApp) dom.chkRememberAiApp.checked = true;
    } else {
      if (dom.aiDefaultStatusRow) dom.aiDefaultStatusRow.style.display = 'none';
      if (dom.chkRememberAiApp) dom.chkRememberAiApp.checked = false;
    }
  }

  function openAiLauncherModal(pin, options = {}) {
    if (!pin) return;
    const trial = getFreeTrialState();
    const alreadyUnlockedTrial = !trial.isPaid && isTrialPinUnlockedInSession(pin);
    if (!trial.isPaid && !alreadyUnlockedTrial && !options.skipProPopup) {
      openProPlanPopup({
        actionType: 'ai_launcher',
        pin,
        rawPrompt: pin.prompt || '',
        customizerApplied: Boolean(pin._customizerApplied),
        promptSuffix: pin._promptSuffix || ''
      });
      return;
    }
    if (!enforceLockedPromptAction('AI Auto Take', pin, { actionType: 'ai_launcher', pin })) return;
    state.proPopup.skipOnceForAiLauncher = Boolean(options.skipProPopup);
    state.activeTargetPin = pin;
    if (dom.aiLauncherPromptPreview) {
      const isPinUnlocked = (trial.isPaid && hasPromptAccessForPin(pin)) || state.trialUnlockedPinIds.has(Number(pin.id));
      if (!isPinUnlocked) {
        dom.aiLauncherPromptPreview.textContent = `Free Trial (${trial.remaining} of ${trial.limit} left): Pick an AI app below — your prompt unlocks & launches right after the 21s Yashraj Frames preview ad.`;
      } else {
        const cleanPrompt = cleanPromptForAi(pin.prompt).replace(/\s+/g, ' ');
        dom.aiLauncherPromptPreview.textContent = `"${cleanPrompt.slice(0, 160)}${cleanPrompt.length > 160 ? '...' : ''}"`;
      }
    }
    if (dom.btnTargetNativeShare) {
      dom.btnTargetNativeShare.style.display = isMobileDevice() ? 'flex' : 'none';
    }
    updateHeaderAiIndicator();
    dom.aiAutoTakeModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeAiLauncherModal() {
    dom.aiAutoTakeModal.classList.remove('active');
    if (!state.activeModalPin) {
      document.body.style.overflow = '';
    }
  }

  function executeAiAutoTake(pin, targetKey, options = {}) {
    const trial = getFreeTrialState();
    const alreadyUnlockedTrial = !trial.isPaid && isTrialPinUnlockedInSession(pin);
    const pendingPayload = {
      actionType: 'ai_redirect',
      pin,
      rawPrompt: pin?.prompt || '',
      targetKey,
      customizerApplied: Boolean(pin?._customizerApplied),
      promptSuffix: pin?._promptSuffix || ''
    };

    if (trial.isPaid) {
      if (!enforceLockedPromptAction('AI Auto Take redirect', pin, pendingPayload)) return;
    } else if (!alreadyUnlockedTrial) {
      if (!options.skipProPopup) {
        openProPlanPopup(pendingPayload);
        return;
      }
      if (!trial.canUseTrial) {
        enforceLockedPromptAction('AI Auto Take redirect', pin, pendingPayload);
        return;
      }
      if (!pin) return;
      // Strictly gate behind the 21s unskippable ad — NO copy & NO redirect until ad finishes
      void runWithFreeTrialAdGate(pendingPayload);
      return;
    }

    if (!pin || !pin.prompt) return;
    const cleanPrompt = cleanPromptForAi(pin.prompt);

    // Synchronous clipboard copy BEFORE opening tab so browser user activation is preserved
    copyPromptSync(cleanPrompt, pin.id, { skipTelemetry: true, pin });

    if (trial.isPaid && typeof cloudSync !== 'undefined' && cloudSync.user) {
      cloudSync.recordPromptUsage({
        pinId: pin.id,
        pinTitle: pin.title,
        category: pin.category,
        actionType: 'ai_redirect',
        aiTarget: targetKey
      });
    }

    const app = AI_APPS[targetKey] || AI_APPS.chatgpt;

    if (targetKey === 'native_share') {
      if (isMobileDevice() && navigator.share) {
        navigator.share({
          title: `${pin.title} - Yashraj Frames`,
          text: cleanPrompt
        }).then(() => {
          showToast('Sent prompt to your device apps!');
        }).catch(() => {
          openExternalUrl(AI_APPS.chatgpt.getUrl(cleanPrompt));
          showToast('Prompt copied! Opening ChatGPT Web...');
        });
        return;
      }
      openExternalUrl(AI_APPS.chatgpt.getUrl(cleanPrompt));
      showToast('Desktop detected — copied prompt & opening ChatGPT Web!');
      return;
    }

    if (app && app.action === 'url') {
      const url = app.getUrl(cleanPrompt);
      openExternalUrl(url);
      if (app.clipboardOnlyNote) {
        showToast('Prompt copied! Opening Gemini Web — press Ctrl+V (⌘V) to paste');
      } else {
        showToast(`Launching ${app.name} with prompt! (Also copied for Ctrl+V)`);
      }
    }
  }

  function handleAiAutoTake(pin, options = {}) {
    if (!pin) return;
    const trial = getFreeTrialState();
    const alreadyUnlockedTrial = !trial.isPaid && isTrialPinUnlockedInSession(pin);

    // Clear mobile-only default if user switched to desktop
    if (!isMobileDevice() && state.defaultAiApp === 'native_share') {
      state.defaultAiApp = null;
      localStorage.removeItem(STORAGE_KEYS.DEFAULT_AI_APP);
      updateHeaderAiIndicator();
    }

    const hasDefaultTarget = Boolean(state.defaultAiApp && AI_APPS[state.defaultAiApp]);
    const pendingPayload = {
      actionType: hasDefaultTarget ? 'ai_redirect' : 'ai_launcher',
      pin,
      rawPrompt: pin.prompt || '',
      targetKey: hasDefaultTarget ? state.defaultAiApp : '',
      customizerApplied: Boolean(pin._customizerApplied),
      promptSuffix: pin._promptSuffix || ''
    };

    if (!trial.isPaid && !alreadyUnlockedTrial && !options.skipProPopup) {
      openProPlanPopup(pendingPayload);
      return;
    }
    if (!enforceLockedPromptAction('AI Auto Take', pin, pendingPayload)) return;
    state.activeTargetPin = pin;

    // If user has a default AI app saved, launch immediately without extra clicks!
    if (hasDefaultTarget) {
      executeAiAutoTake(pin, state.defaultAiApp, { skipProPopup: Boolean(options.skipProPopup) });
    } else {
      openAiLauncherModal(pin, { skipProPopup: Boolean(options.skipProPopup) });
    }
  }

  // ==========================================================================
  // CLIENT SHOWROOM MODE ENGINE (For Walk-in Customers)
  // ==========================================================================
  function toggleClientMode(forceState) {
    state.clientMode = typeof forceState === 'boolean' ? forceState : !state.clientMode;
    
    if (state.clientMode) {
      document.body.classList.add('client-mode-active');
      if (dom.btnToggleClientMode) dom.btnToggleClientMode.classList.add('is-active');
      if (dom.lblClientModeText) dom.lblClientModeText.textContent = 'Exit Showroom';
      if (dom.clientModeBanner) dom.clientModeBanner.style.display = 'flex';
      localStorage.setItem(STORAGE_KEYS.CLIENT_MODE, 'true');
      showToast('Customer Showroom Mode Active (Prompts hidden for clients)');
    } else {
      document.body.classList.remove('client-mode-active');
      if (dom.btnToggleClientMode) dom.btnToggleClientMode.classList.remove('is-active');
      if (dom.lblClientModeText) dom.lblClientModeText.textContent = 'Showroom Mode';
      if (dom.clientModeBanner) dom.clientModeBanner.style.display = 'none';
      localStorage.setItem(STORAGE_KEYS.CLIENT_MODE, 'false');
      showToast('Studio Editor Mode Restored (Prompts visible)');
    }

    if (dom.mobSheetShowroomBadge) {
      dom.mobSheetShowroomBadge.textContent = state.clientMode ? 'Active' : 'Off';
      dom.mobSheetShowroomBadge.classList.toggle('is-active', state.clientMode);
    }

    // Refresh modal if currently open
    if (state.activeModalPin) {
      applyModalPromptAccessUI(state.activeModalPin);
    }
  }

  // ==========================================================================
  // VIRTUAL FRAMING STUDIO & WALL SIMULATOR ENGINE
  // ==========================================================================
  const MOULDING_NAMES = {
    gold: 'Royal Ornate Gold',
    teak: 'Classic Teak Wood',
    black: 'Gallery Matte Black',
    silver: 'Champagne Silver',
    acrylic: 'Floating Acrylic Glass',
    oak: 'Natural Scandinavian Oak'
  };

  const SIZE_NAMES = {
    '8x12': { label: '8" × 12"', desc: 'Table / Small Wall', aspect: '2:3', price: 450 },
    '12x18': { label: '12" × 18"', desc: 'Studio Standard', aspect: '2:3', price: 850 },
    '16x24': { label: '16" × 24"', desc: 'Living Room Classic', aspect: '2:3', price: 1450 },
    '20x30': { label: '20" × 30"', desc: 'Grand Royal Hall', aspect: '2:3', price: 2250 },
    '24x36': { label: '24" × 36"', desc: 'Wedding Masterpiece', aspect: '2:3', price: 3500 },
    '12x12': { label: '12" × 12"', desc: 'Square Gallery', aspect: '1:1', price: 650 }
  };

  function updateFramingStage() {
    if (!dom.framingWallSurface) return;

    // 1. Update Wall Environment
    dom.framingWallSurface.className = `framing-wall-surface wall-${state.framing.wall}`;
    if (dom.wallPillsGroup) {
      dom.wallPillsGroup.querySelectorAll('.wall-pill').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-wall') === state.framing.wall);
      });
    }

    // 2. Update Image & Media
    if (dom.framingDisplayImage) {
      dom.framingDisplayImage.src = state.framing.photoUrl;
      dom.framingDisplayImage.alt = state.framing.title;
    }
    if (dom.framingSidebarThumb) dom.framingSidebarThumb.src = state.framing.photoUrl;
    if (dom.framingSidebarTitle) dom.framingSidebarTitle.textContent = state.framing.title;
    if (dom.framingSidebarCategory) dom.framingSidebarCategory.textContent = `${state.framing.category} · Preview`;

    // 3. Update Moulding
    if (dom.framingMouldingBox) {
      dom.framingMouldingBox.className = `physical-frame-moulding frame-moulding-${state.framing.moulding}`;
    }
    const mName = MOULDING_NAMES[state.framing.moulding] || 'Royal Ornate Gold';
    if (dom.lblFrameMouldingText) dom.lblFrameMouldingText.textContent = mName;
    if (dom.lblCurrentMouldingBadge) dom.lblCurrentMouldingBadge.textContent = mName;
    if (dom.mouldingSwatchesGrid) {
      dom.mouldingSwatchesGrid.querySelectorAll('.moulding-swatch-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-moulding') === state.framing.moulding);
      });
    }

    // 4. Update Mount / Passe-partout
    if (dom.framingMountBox) {
      dom.framingMountBox.className = `passepartout-mount mount-${state.framing.mount}`;
    }
    if (dom.mountOptionsRow) {
      dom.mountOptionsRow.querySelectorAll('.mount-option-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-mount') === state.framing.mount);
      });
    }

    // 5. Update Frame Size & Aspect
    if (dom.framingArtworkContainer) {
      dom.framingArtworkContainer.setAttribute('data-size', state.framing.size);
    }
    const sizeInfo = SIZE_NAMES[state.framing.size] || SIZE_NAMES['16x24'];
    state.framing.price = sizeInfo.price;
    state.framing.aspect = sizeInfo.aspect;

    if (dom.lblFrameDimensionsText) {
      dom.lblFrameDimensionsText.textContent = `${sizeInfo.label} (Aspect ${sizeInfo.aspect})`;
    }
    if (dom.lblCurrentSizeAspect) {
      dom.lblCurrentSizeAspect.textContent = `${sizeInfo.label} (${sizeInfo.desc})`;
    }
    if (dom.frameSizesGrid) {
      dom.frameSizesGrid.querySelectorAll('.frame-size-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-size') === state.framing.size);
      });
    }

    // 6. Update Media Pills
    if (dom.mediaPillsRow) {
      dom.mediaPillsRow.querySelectorAll('.media-pill-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-media') === state.framing.media);
      });
    }

    // 7. Update Pricing Summary
    if (dom.lblSummaryPrice) {
      dom.lblSummaryPrice.textContent = `₹${state.framing.price.toLocaleString('en-IN')}`;
    }
    if (dom.lblFramingAiTakeText) {
      dom.lblFramingAiTakeText.textContent = `AI Auto Take (Synced to ${sizeInfo.label} / ${sizeInfo.aspect})`;
    }
  }

  function renderFramingStudio() {
    updateFramingStage();
  }

  function openFramingStudioWithPin(pin) {
    if (!pin) return;
    state.framing.photoUrl = pin.referenceImage || pin.thumbnail || 'assets/prompts/01.jpeg';
    state.framing.title = pin.title;
    state.framing.category = pin.category;
    state.framing.activePinId = pin.id;

    if (dom.pinDetailModal && dom.pinDetailModal.classList.contains('active')) {
      closePinModal();
    }

    switchView('framing');
    updateFramingStage();
    showToast(`Mounted "${pin.title}" in Framing Studio`);
  }

  function handleCustomerPhotoUpload(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      state.framing.photoUrl = dataUrl;
      const cleanName = file.name.replace(/\.[^/.]+$/, "");
      state.framing.title = `${cleanName} (Customer Photo)`;
      state.framing.category = 'Customer Upload';
      state.framing.activePinId = null;

      updateFramingStage();
      showToast('Client photo mounted on wall!');
    };
    reader.readAsDataURL(file);
  }

  function handleFramingAiAutoTake() {
    const allPins = getAllPrompts();
    const pin = state.framing.activePinId
      ? allPins.find(p => p.id === state.framing.activePinId)
      : (allPins[0] || null);

    if (!pin) {
      showToast('Please select a studio style first');
      return;
    }
    if (!enforceLockedPromptAction('AI Auto Take', pin)) return;

    const sizeInfo = SIZE_NAMES[state.framing.size] || SIZE_NAMES['16x24'];
    const printSpecAddition = ` --ar ${sizeInfo.aspect.replace(':', ':')} [Suitable for physical framing in ${sizeInfo.label} frame, 300 DPI high resolution fine-art print, leave 5% margin for frame moulding bevel]`;
    
    const tailoredPin = {
      ...pin,
      prompt: pin.prompt ? `${pin.prompt}\n\n${printSpecAddition}` : '',
      _promptSuffix: `\n\n${printSpecAddition}`
    };

    handleAiAutoTake(tailoredPin);
  }

  // ==========================================================================
  // CLERK AUTHENTICATION & SUPABASE REALTIME SYNC
  // ==========================================================================
  const STYLE_PAGE_SIZE = 12;

  function mergeStylesById(existingList, incomingList, { replaceRemote = false } = {}) {
    const byId = new Map();
    const order = [];
    const addOrUpdate = (item) => {
      if (!item || item.id === undefined || item.id === null) return;
      const key = Number(item.id);
      if (!byId.has(key)) {
        order.push(key);
      }
      const prev = byId.get(key) || {};
      const img = item.referenceImage || item.image || item.thumbnail || prev.referenceImage || 'assets/prompts/01.jpeg';
      byId.set(key, {
        ...prev,
        ...item,
        id: key,
        referenceImage: img,
        thumbnail: item.thumbnail || img,
        image: item.image || img
      });
    };

    if (replaceRemote) {
      incomingList.forEach(addOrUpdate);
      if (isAdminUser()) {
        existingList.forEach(item => {
          if (!byId.has(Number(item.id))) addOrUpdate(item);
        });
      }
    } else {
      existingList.forEach(addOrUpdate);
      incomingList.forEach(addOrUpdate);
    }

    return order
      .map(id => byId.get(id))
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }

  function getActiveCloudQueryParams() {
    const cat = state.selectedCategory && state.selectedCategory !== 'All' ? state.selectedCategory : '';
    const q = state.searchQuery ? state.searchQuery.trim() : '';
    return {
      category: cat,
      q,
      queryKey: `${cat || 'All'}||${q.toLowerCase()}`
    };
  }

  async function loadSharedStudioStyles({ reset = true, append = false } = {}) {
    if (state.cloudStyles.loading && append) return { ok: false, added: 0 };

    const { category, q, queryKey } = getActiveCloudQueryParams();
    const offset = append ? state.cloudStyles.offset : 0;
    const accessSnapshot = getPromptAccessState();
    const selectionSig = accessSnapshot.isAllAccess
      ? 'all'
      : (accessSnapshot.selectedPromptIds || []).join(',');
    const cacheKey = `${queryKey}::${accessSnapshot.allowed ? '1' : '0'}::${accessSnapshot.planId}::${selectionSig}`;

    if (reset && !append) {
      const cached = state.cloudStyles.page0Cache.get(cacheKey);
      if (cached && (Date.now() - cached.fetchedAt) < 60000) {
        state.customStyles = mergeStylesById(state.customStyles, cached.styles, { replaceRemote: queryKey === 'All||' });
        state.cloudStyles.offset = cached.nextOffset;
        state.cloudStyles.hasMore = cached.hasMore;
        state.cloudStyles.queryKey = queryKey;
        if (!append) refreshCurrentView();
        return { ok: true, added: cached.styles.length, fromCache: true };
      }
    }

    state.cloudStyles.loading = true;
    updateFeedSentinelUI('home');
    if (reset && !append && state.currentView === 'home' && getFilteredPins().length === 0) {
      refreshCurrentView();
    }

    try {
      const res = await cloudSync.fetchSharedStyles({
        limit: STYLE_PAGE_SIZE,
        offset,
        category,
        q
      });
      if (!res.ok || !Array.isArray(res.styles)) {
        if (append) state.cloudStyles.hasMore = false;
        return { ok: false, added: 0 };
      }

      if (res.pinBadges) {
        applyServerPinBadges(res.pinBadges);
      }

      if (reset && !append && queryKey === 'All||') {
        state.customStyles = mergeStylesById(state.customStyles, res.styles, { replaceRemote: true });
        saveCustomStyles();
      } else {
        state.customStyles = mergeStylesById(state.customStyles, res.styles, { replaceRemote: false });
      }

      state.cloudStyles.queryKey = queryKey;
      state.cloudStyles.offset = res.nextOffset;
      state.cloudStyles.hasMore = Boolean(res.hasMore);

      if (offset === 0) {
        state.cloudStyles.page0Cache.set(cacheKey, {
          fetchedAt: Date.now(),
          styles: res.styles,
          nextOffset: res.nextOffset,
          hasMore: Boolean(res.hasMore)
        });
      }

      if (!append) {
        refreshCurrentView();
      }

      if (state.activeModalPin) {
        const refreshedPin = getAllPrompts().find(p => Number(p.id) === Number(state.activeModalPin.id));
        if (refreshedPin) {
          state.activeModalPin = refreshedPin;
          applyModalPromptAccessUI(refreshedPin);
        }
      }

      return { ok: true, added: res.styles.length, hasMore: Boolean(res.hasMore) };
    } finally {
      state.cloudStyles.loading = false;
      setScrollSkeletonVisible('home', false);
      updateFeedSentinelUI('home');
      if (!append && state.currentView === 'home' && dom.homePinsMasonry?.querySelector('.pin-skeleton-card')) {
        refreshCurrentView();
      }
    }
  }

  const cloudSync = new StudioCloudSync({
    onAuthChange: ({ user }) => {
      updateAccountAndSubscriptionUI();
      if (state.activeModalPin) {
        updateModalSpotlightBadgeUI(state.activeModalPin);
      }
      if (!user) {
        state.cloudStyles.page0Cache.clear();
        state.notifications.items = [];
        state.notifications.unreadCount = 0;
        state.notifications.lastFetchedAt = 0;
        state.push.syncedUserId = '';
        updateNotificationBadges();
        updateWebPushUI();
        if (state.notifications.open) renderNotificationsPopover();
        void loadSharedStudioStyles({ reset: true });
      } else {
        void loadNotifications(true);
        void refreshWebPushStatus({ syncToCloud: true });
        if (state.proPopup.pendingCheckout) {
          const pending = state.proPopup.pendingCheckout;
          state.proPopup.pendingCheckout = null;
          setTimeout(() => {
            const freshPlan = cloudSync.getActivePlanMeta();
            if (cloudSync.user && !cloudSync.isAdmin() && !(freshPlan.status === 'active' && freshPlan.id === pending.tier)) {
              openProPaymentProofModal(pending.tier, pending.duration || state.selectedBillingDuration);
            }
          }, 120);
        }
      }
    },
    onAccessUnlocked: () => {
      state.cloudStyles.page0Cache.clear();
      void loadSharedStudioStyles({ reset: true });
      void loadNotifications(true);
    },
    onAuthSuccess: () => {
      closeClerkAuthModal();
      showToast('Signed in & syncing with studio cloud');
    },
    onCloudBootstrap: async ({ styles, pinBadges, stylesPageMeta, orders, preferences }) => {
      if (pinBadges) {
        applyServerPinBadges(pinBadges);
      }
      // Shared Admin-published studio styles (page 0 fetched on boot; additional pages load on scroll)
      if (Array.isArray(styles)) {
        if (isAdminUser()) {
          const remoteStyleMap = new Map(styles.map(s => [Number(s.id), s]));
          const localOnlyStyles = state.customStyles.filter(s => !remoteStyleMap.has(Number(s.id)));
          state.customStyles = mergeStylesById(state.customStyles, styles, { replaceRemote: true });
          saveCustomStyles();
          if (localOnlyStyles.length > 0 && stylesPageMeta && !stylesPageMeta.hasMore) {
            await cloudSync.upsertStylesBatch(localOnlyStyles);
          }
        } else {
          state.customStyles = mergeStylesById(state.customStyles, styles, { replaceRemote: true });
          saveCustomStyles();
        }
        if (stylesPageMeta) {
          state.cloudStyles.offset = stylesPageMeta.nextOffset;
          state.cloudStyles.hasMore = Boolean(stylesPageMeta.hasMore);
          const bootAccess = getPromptAccessState();
          const bootSelSig = bootAccess.isAllAccess ? 'all' : (bootAccess.selectedPromptIds || []).join(',');
          const bootCacheKey = `All||::${bootAccess.allowed ? '1' : '0'}::${bootAccess.planId}::${bootSelSig}`;
          state.cloudStyles.page0Cache.set(bootCacheKey, {
            fetchedAt: Date.now(),
            styles,
            nextOffset: stylesPageMeta.nextOffset,
            hasMore: Boolean(stylesPageMeta.hasMore)
          });
        }
      }

      // Merge cloud orders + push local-only orders
      const remoteOrderMap = new Map((orders || []).map(o => [String(o.orderNum), o]));
      const localOnlyOrders = state.shopOrders.filter(o => !remoteOrderMap.has(String(o.orderNum)));
      const mergedOrders = [...(orders || []), ...localOnlyOrders].sort(
        (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
      );
      state.shopOrders = mergedOrders;
      saveShopOrders();
      if (localOnlyOrders.length > 0) {
        await cloudSync.upsertOrdersBatch(localOnlyOrders);
      }

      // Apply cloud preferences if available
      if (preferences) {
        if (Array.isArray(preferences.favorites)) {
          preferences.favorites.forEach(id => state.favorites.add(Number(id)));
          try {
            localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(Array.from(state.favorites)));
          } catch {}
        }
        if (Array.isArray(preferences.recent_ids) && state.recentIds.length === 0) {
          state.recentIds = preferences.recent_ids.map(Number);
          try {
            localStorage.setItem(STORAGE_KEYS.RECENT, JSON.stringify(state.recentIds));
          } catch {}
        }
        if (preferences.default_ai_app && !state.defaultAiApp) {
          state.defaultAiApp = preferences.default_ai_app;
          try {
            localStorage.setItem(STORAGE_KEYS.DEFAULT_AI_APP, state.defaultAiApp);
          } catch {}
          updateHeaderAiIndicator();
        }
        if (preferences.shop_contact && Object.keys(preferences.shop_contact).length > 0) {
          try {
            const mergedContact = { ...getShopContactConfig(), ...preferences.shop_contact };
            if (String(mergedContact.email || '').trim().toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
              mergedContact.email = PUBLIC_CONTACT_EMAIL;
            }
            localStorage.setItem(STORAGE_KEYS.SHOP_CONTACT, JSON.stringify(mergedContact));
          } catch {}
        }
      }

      refreshCurrentView();
      updateCounters();
      updateAccountAndSubscriptionUI();
    },
    onStyleRealtime: ({ eventType, style, oldId }) => {
      if (eventType === 'DELETE' && oldId) {
        const before = state.customStyles.length;
        state.customStyles = state.customStyles.filter(s => Number(s.id) !== Number(oldId));
        if (state.customStyles.length !== before) {
          saveCustomStyles();
          refreshCurrentView();
        }
        return;
      }
      if ((eventType === 'INSERT' || eventType === 'UPDATE') && style) {
        const idx = state.customStyles.findIndex(s => Number(s.id) === Number(style.id));
        if (idx >= 0) {
          state.customStyles[idx] = style;
        } else {
          state.customStyles.unshift(style);
          showToast(`Synced "${style.title}" from another device`);
        }
        saveCustomStyles();
        refreshCurrentView();
      }
    },
    onOrderRealtime: ({ eventType, order, oldOrderNum }) => {
      if (eventType === 'DELETE' && oldOrderNum) {
        state.shopOrders = state.shopOrders.filter(o => o.orderNum !== oldOrderNum);
        saveShopOrders();
        if (dom.shopOrdersModal && dom.shopOrdersModal.classList.contains('active')) renderShopOrders();
        return;
      }
      if ((eventType === 'INSERT' || eventType === 'UPDATE') && order) {
        const idx = state.shopOrders.findIndex(o => o.orderNum === order.orderNum);
        if (idx >= 0) {
          state.shopOrders[idx] = order;
        } else {
          state.shopOrders.unshift(order);
        }
        saveShopOrders();
        if (dom.shopOrdersModal && dom.shopOrdersModal.classList.contains('active')) renderShopOrders();
      }
    },
    onPreferencesRealtime: (prefs) => {
      if (!prefs) return;
      if (Array.isArray(prefs.favorites)) {
        state.favorites = new Set(prefs.favorites.map(Number));
        try {
          localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(Array.from(state.favorites)));
        } catch {}
        refreshCurrentView();
      }
      if (Array.isArray(prefs.recent_ids)) {
        state.recentIds = prefs.recent_ids.map(Number);
        try {
          localStorage.setItem(STORAGE_KEYS.RECENT, JSON.stringify(state.recentIds));
        } catch {}
        updateCounters();
      }
    }
  });

  function closeClerkAuthModal() {
    cloudSync.unmountAuthComponent();
    if (dom.clerkAuthHostModal) {
      dom.clerkAuthHostModal.classList.remove('active');
    }
  }

  async function openClerkAuthModal(mode = 'signIn') {
    if (!dom.clerkAuthHostModal || !dom.clerkAuthMountNode) {
      return mode === 'signUp' ? cloudSync.openSignUp() : cloudSync.openSignIn();
    }
    dom.clerkAuthHostModal.classList.add('active');
    const res = mode === 'signUp'
      ? await cloudSync.openSignUp(dom.clerkAuthMountNode)
      : await cloudSync.openSignIn(dom.clerkAuthMountNode);
    if (!res.ok) {
      closeClerkAuthModal();
      showToast(res.reason === 'missing_key'
        ? 'Configure VITE_CLERK_PUBLISHABLE_KEY to launch Clerk Sign In'
        : `Clerk Sign In unavailable: ${res.reason}`);
    }
    return res;
  }

  function updateAccountAndSubscriptionUI() {
    const status = cloudSync.getConfigStatus();
    const user = cloudSync.user;
    const plan = cloudSync.getActivePlanMeta();
    const adminAllowed = isAdminUser();
    const trial = getFreeTrialState();
    const isLocked = !trial.isPaid && !trial.canUseTrial;

    // Toggle document-wide access lock and admin-only styling classes
    document.body.classList.toggle('subscription-locked', isLocked);
    document.body.classList.toggle('is-admin-user', adminAllowed);
    document.body.classList.toggle('free-trial-active', trial.canUseTrial);
    updateFreeTrialIndicators();
    syncCardSelectionBadgesInDom();

    // Admin entrypoints — STRICTLY shown only when logged in as yashrajart1999@gmail.com
    if (dom.btnHeaderAdmin) {
      dom.btnHeaderAdmin.style.display = adminAllowed ? 'inline-flex' : 'none';
      dom.btnHeaderAdmin.classList.toggle('active', state.currentView === 'admin');
    }
    if (dom.mobSheetAdminRow) {
      dom.mobSheetAdminRow.style.display = adminAllowed ? 'flex' : 'none';
    }
    if (dom.btnAccountOpenAdmin) {
      dom.btnAccountOpenAdmin.style.display = adminAllowed ? 'inline-flex' : 'none';
    }

    if (adminAllowed && !state.admin.realtimeSubscribed) {
      loadAdminDashboard(true);
    } else if (!adminAllowed && state.currentView === 'admin') {
      switchView('home');
    }

    // Header pill + Clerk UserButton mount
    const isFreePlan = Boolean(user && plan.id === 'free');
    const isPendingPaidRequest = Boolean(user && !isFreePlan && plan.status === 'pending' && !plan.isExpired);

    if (dom.lblHeaderPlanBadge) {
      if (!user) {
        dom.lblHeaderPlanBadge.textContent = 'Sign In';
      } else if (plan.status === 'paused') {
        dom.lblHeaderPlanBadge.textContent = `${plan.name} · Paused`;
      } else if (plan.isExpired) {
        dom.lblHeaderPlanBadge.textContent = `${plan.name} · Expired`;
      } else if (isFreePlan) {
        dom.lblHeaderPlanBadge.textContent = trial.canUseTrial
          ? `Free Trial · ${trial.remaining}/${trial.limit} Left`
          : 'Free Trial · 0 Left';
      } else if (isPendingPaidRequest) {
        dom.lblHeaderPlanBadge.textContent = `${plan.badge} · Pending`;
      } else if (adminAllowed) {
        dom.lblHeaderPlanBadge.textContent = `${plan.name} · Admin`;
      } else if (isSelectedPromptsPlan({ allowed: trial.isPaid, isAdmin: plan.isAdmin, isAllAccess: plan.isAllAccess, promptLimit: plan.promptLimit })) {
        dom.lblHeaderPlanBadge.textContent = `${plan.name.replace(' PLAN', '')} · ${plan.selectedPromptIds.length}/${plan.promptLimit}`;
      } else {
        dom.lblHeaderPlanBadge.textContent = `${plan.name.replace(' PLAN', '')} · All Access`;
      }
    }
    if (dom.btnHeaderAccount) {
      dom.btnHeaderAccount.classList.toggle('is-signed-in', Boolean(user));
      dom.btnHeaderAccount.classList.toggle('is-paused', Boolean(user && plan.status === 'paused'));
      dom.btnHeaderAccount.classList.toggle('is-pending', isPendingPaidRequest);
    }
    if (dom.clerkUserButtonMount) {
      if (user && status.clerkConfigured) {
        dom.clerkUserButtonMount.style.display = 'flex';
        cloudSync.mountUserButton(dom.clerkUserButtonMount);
      } else {
        cloudSync.unmountUserButton(dom.clerkUserButtonMount);
        dom.clerkUserButtonMount.style.display = 'none';
      }
    }

    // Saved View Profile Lockup
    const displayName = user
      ? (user.fullName || user.firstName || user.username || 'Yashraj Studio Member')
      : 'Yashraj Frames Studio';
    const email = user
      ? (user.primaryEmailAddress?.emailAddress || (user.emailAddresses && user.emailAddresses[0]?.emailAddress) || '')
      : '';
    const initials = displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(w => w[0].toUpperCase())
      .join('') || 'YF';

    if (dom.profileAvatarInitials) dom.profileAvatarInitials.textContent = initials;
    if (dom.profileDisplayName) dom.profileDisplayName.textContent = displayName;
    if (dom.profileHandleSubtitle) {
      const subSuffix = isFreePlan && !trial.blockedByAccountStatus
        ? (trial.canUseTrial ? ` · ${trial.remaining}/${trial.limit} Ad Prompts Left` : ' · Free Trial Complete')
        : (isLocked
          ? ` · ${isPendingPaidRequest ? 'Pending Admin Approval' : 'Subscription Paused'}`
          : ` (${status.realtimeConnected ? 'Live Sync' : 'Cloud'})`);
      dom.profileHandleSubtitle.textContent = user
        ? `${email || 'Clerk Verified'} · ${plan.name}${subSuffix}`
        : '@yashrajframes · Sign in to sync mobile & desktop';
    }
    if (dom.lblProfileAccountAction) {
      dom.lblProfileAccountAction.textContent = user ? `${plan.name} (${plan.badge})` : 'Sign In & Sync';
    }

    // Mobile Bottom Sheet Account Row
    if (dom.mobSheetAccountTitle) {
      dom.mobSheetAccountTitle.textContent = user ? displayName : 'Studio Account & Cloud Sync';
    }
    if (dom.mobSheetAccountSub) {
      dom.mobSheetAccountSub.textContent = user
        ? (isFreePlan && !trial.blockedByAccountStatus
          ? (trial.canUseTrial
            ? `Free Trial · ${trial.remaining} of ${trial.limit} ad prompts left (No approval needed)`
            : 'Free Trial complete · Choose a plan for ad-free access')
          : (isLocked
            ? `${isPendingPaidRequest ? 'Pending Approval' : 'Paused by Admin'} · Prompts Locked`
            : `${plan.name} · ${status.realtimeConnected ? 'Realtime sync active' : 'Cloud connected'}`))
        : 'Sign in to sync styles from mobile & unlock Pro';
    }
    if (dom.mobSheetPlanBadge) {
      dom.mobSheetPlanBadge.textContent = user
        ? (isFreePlan && !trial.blockedByAccountStatus
          ? (trial.canUseTrial ? `${trial.remaining}/${trial.limit} ADS` : 'TRIAL DONE')
          : (isLocked ? plan.status.toUpperCase() : plan.badge))
        : 'Sign In';
    }

    // Account & Subscription Modal
    if (dom.modalPlanBadge) {
      if (user && isFreePlan && !trial.blockedByAccountStatus) {
        dom.modalPlanBadge.textContent = trial.canUseTrial
          ? `${plan.badge} · ${trial.remaining}/${trial.limit} LEFT`
          : `${plan.badge} · COMPLETE`;
      } else {
        dom.modalPlanBadge.textContent = user && isLocked ? `${plan.badge} · ${plan.status.toUpperCase()}` : plan.badge;
      }
    }
    if (dom.lblActivePlanCaption) {
      const statusLabel = plan.status === 'paused'
        ? 'Paused'
        : (isFreePlan
          ? (trial.canUseTrial ? 'Active · With Ads (No approval needed)' : 'Free Trial Complete')
          : (isPendingPaidRequest ? 'Pending Approval' : 'Active'));
      const scopeHint = plan.isAllAccess
        ? 'All Access (Unlimited)'
        : (plan.promptLimit > 0
          ? `${plan.selectedPromptIds.length}/${plan.promptLimit} Selected Prompts`
          : `${trial.remaining}/${trial.limit} Ad Prompts Left`);
      dom.lblActivePlanCaption.textContent = user
        ? `Current plan: ${plan.name} (${scopeHint}) · ${statusLabel}`
        : 'Sign in & choose a plan + billing duration';
    }
    if (dom.accountSignedOutBox && dom.accountSignedInBox) {
      dom.accountSignedOutBox.style.display = user ? 'none' : 'block';
      dom.accountSignedInBox.style.display = user ? 'flex' : 'none';
    }
    if (dom.clerkAuthButtonsRow && dom.accountEnvNotice) {
      dom.clerkAuthButtonsRow.style.display = status.clerkConfigured ? 'flex' : 'none';
      dom.accountEnvNotice.style.display = (!status.clerkConfigured || !status.supabaseConfigured) ? 'block' : 'none';
    }
    if (dom.accountStatusBanner) {
      if (user && isLocked) {
        dom.accountStatusBanner.style.display = 'flex';
        dom.accountStatusBanner.classList.toggle('is-pending', isPendingPaidRequest || (isFreePlan && trial.exhausted));
        if (dom.lblAccountStatusTitle) {
          if (plan.isExpired) {
            dom.lblAccountStatusTitle.textContent = 'Access Validity Expired — Renewal Needed';
          } else if (plan.status === 'paused') {
            dom.lblAccountStatusTitle.textContent = 'Access Paused — Prompts & Redirects Locked';
          } else if (isPendingPaidRequest) {
            dom.lblAccountStatusTitle.textContent = 'Pending Manual Admin Approval';
          } else {
            dom.lblAccountStatusTitle.textContent = `Free Trial Complete (${trial.limit}/${trial.limit} Ad Prompts Used)`;
          }
        }
        if (dom.lblAccountStatusMsg) {
          if (plan.isExpired) {
            const valSummary = formatValiditySummary({
              isAdmin: false,
              status: plan.status,
              isExpired: true,
              expiresAt: plan.accessExpiresAt
            });
            dom.lblAccountStatusMsg.textContent = `${valSummary.text}. Your account has been automatically locked. Contact Studio Admin (${PUBLIC_CONTACT_EMAIL}) to extend your validity.`;
          } else if (plan.status === 'paused') {
            dom.lblAccountStatusMsg.textContent = `Prompt viewing, copying, and AI Auto Take redirects are disabled while paused. Contact Studio Admin (${PUBLIC_CONTACT_EMAIL}) to reactivate.`;
          } else if (isPendingPaidRequest) {
            dom.lblAccountStatusMsg.textContent = `Your ${plan.name} request is queued for manual verification by Studio Admin (${PUBLIC_CONTACT_EMAIL}). Once approved, your paid plan unlocks automatically.`;
          } else {
            dom.lblAccountStatusMsg.textContent = `You have used all ${trial.limit} ad-supported Free Trial prompts. Choose a Subscription Plan below starting at ₹29/month for ad-free access.`;
          }
        }
      } else {
        dom.accountStatusBanner.style.display = 'none';
      }
    }

    if (user) {
      if (dom.accountUserName) dom.accountUserName.textContent = displayName;
      if (dom.accountUserEmail) dom.accountUserEmail.textContent = email || 'Clerk Verified Account';
      if (dom.accountUserInitials && dom.accountUserAvatar) {
        if (user.imageUrl) {
          dom.accountUserAvatar.src = user.imageUrl;
          dom.accountUserAvatar.style.display = 'block';
          dom.accountUserInitials.style.display = 'none';
        } else {
          dom.accountUserAvatar.style.display = 'none';
          dom.accountUserInitials.style.display = 'flex';
          dom.accountUserInitials.textContent = initials;
        }
      }
      if (dom.lblUsageStyles) {
        dom.lblUsageStyles.textContent = `${state.customStyles.length} / ${plan.styleLimit}`;
      }
      if (dom.lblUsageOrders) {
        dom.lblUsageOrders.textContent = `${state.shopOrders.length} / ${plan.orderLimit}`;
      }
      if (dom.lblUsageValidity) {
        if (isFreePlan && !plan.accessExpiresAt && !trial.blockedByAccountStatus) {
          dom.lblUsageValidity.textContent = `${trial.remaining} / ${trial.limit} Ad Prompts`;
        } else {
          const vSummary = formatValiditySummary({
            isAdmin: plan.isAdmin,
            status: plan.status,
            isExpired: plan.isExpired,
            expiresAt: plan.accessExpiresAt
          });
          dom.lblUsageValidity.textContent = vSummary.shortText;
        }
      }
      if (dom.lblSyncState) {
        dom.lblSyncState.textContent = status.supabaseConfigured
          ? (status.realtimeConnected ? 'Live (Realtime)' : 'Connected')
          : 'Supabase Not Set';
      }
    }

    // Selected Prompts Manager Box (Visible to active Starter / Creator / Artist users)
    const showSelManager = Boolean(
      user && isSelectedPromptsPlan({
        allowed: trial.isPaid,
        isAdmin: plan.isAdmin,
        isAllAccess: plan.isAllAccess,
        promptLimit: plan.promptLimit
      })
    );
    if (dom.selectedPromptsManagerBox) {
      dom.selectedPromptsManagerBox.style.display = showSelManager ? 'block' : 'none';
      if (showSelManager) {
        const selCount = plan.selectedPromptIds.length;
        const limit = plan.promptLimit || 10;
        const openSlots = Math.max(0, limit - selCount);
        if (dom.lblSelectedManagerTitle) {
          dom.lblSelectedManagerTitle.textContent = `My Selected Prompts: ${selCount} / ${limit} (${plan.name})`;
        }
        if (dom.lblSelectedManagerSub) {
          if (openSlots > 0) {
            dom.lblSelectedManagerSub.textContent = `${openSlots} open slot${openSlots === 1 ? '' : 's'} remaining. Selection swaps are allowed once per month; newly uploaded prompts are not auto-included.`;
          } else if (plan.canModifySelection) {
            dom.lblSelectedManagerSub.textContent = 'Monthly change available · You can swap prompts once every 30 days. Newly uploaded prompts are not auto-included.';
          } else {
            dom.lblSelectedManagerSub.textContent = `All ${limit} prompts locked until ${formatShortCooldownDate(plan.nextSelectionChangeAt)} · Upgrade to PRO ELITE PLAN for unlimited all-access.`;
          }
        }
      }
    }

    // Multi-duration tabs sync
    const activeDurKey = normalizeBillingDuration(state.selectedBillingDuration);
    state.selectedBillingDuration = activeDurKey;
    if (dom.planDurationTabs) {
      dom.planDurationTabs.querySelectorAll('[data-billing-duration]').forEach(btn => {
        const isMatch = btn.getAttribute('data-billing-duration') === activeDurKey;
        btn.classList.toggle('active', isMatch);
        btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
      });
    }

    if (dom.subscriptionTiersGrid) {
      const currentTier = normalizePlanTier(plan.id);
      const activeDurMeta = PLAN_DURATION_OPTIONS[activeDurKey] || PLAN_DURATION_OPTIONS['1m'];
      dom.subscriptionTiersGrid.querySelectorAll('.plan-tier-card').forEach(card => {
        const tier = normalizePlanTier(card.getAttribute('data-tier'));
        const tierCatalog = PLAN_CATALOG[tier] || PLAN_CATALOG.starter;
        const priceMeta = getPlanPriceMeta(tier, activeDurKey);
        const isCurrent = Boolean(user && tier === currentTier);
        card.classList.toggle('is-current', isCurrent);

        const priceEl = card.querySelector(`[data-tier-price="${tier}"]`) || card.querySelector('.plan-tier-price');
        if (priceEl) {
          priceEl.innerHTML = `₹${priceMeta.amount}<small>/${activeDurMeta.shortLabel}</small>`;
        }

        const stateBadge = card.querySelector('[data-tier-state]');
        if (stateBadge) {
          if (isCurrent) {
            stateBadge.textContent = plan.status === 'paused'
              ? 'Current Plan (Paused)'
              : (plan.status === 'pending'
                ? 'Pending Approval'
                : (tier === 'pro_elite' ? 'Active · All Access' : `Active · ${plan.selectedPromptIds.length}/${plan.promptLimit} Prompts`));
          } else {
            const p = tierCatalog.prices || {};
            stateBadge.textContent = `₹${p['1m']} · ₹${p['3m']} · ₹${p['9m']} · ₹${p['1y']}`;
          }
        }

        const reqBtn = card.querySelector('[data-request-tier]');
        if (reqBtn) {
          const hasReceipt = Boolean(cloudSync.subscription?.payment_proof?.receiptAttached);
          const shortPlanLabel = tierCatalog.name.replace(' PLAN', '');
          if (!user) {
            reqBtn.disabled = false;
            reqBtn.textContent = `Get ${shortPlanLabel} · ₹${priceMeta.amount}`;
          } else if (isCurrent && plan.status === 'active' && normalizeBillingDuration(plan.billingDuration) === activeDurKey) {
            reqBtn.disabled = true;
            reqBtn.textContent = 'Approved & Active';
          } else if (isCurrent && plan.status === 'pending') {
            reqBtn.disabled = false;
            reqBtn.textContent = hasReceipt
              ? 'Resend Receipt on WhatsApp'
              : `Upload Receipt · ₹${priceMeta.amount}`;
          } else {
            reqBtn.disabled = false;
            reqBtn.textContent = `Choose ${shortPlanLabel} · ₹${priceMeta.amount}`;
          }
        }
      });
    }

    if (dom.proPlanPopupModal && dom.proPlanPopupModal.classList.contains('active')) {
      updateProPlanPopupUI();
    }

    if (dom.selectedPromptsModal && dom.selectedPromptsModal.classList.contains('active')) {
      renderSelectedPromptsPicker();
    }

    // Live-lock or unlock open pin modal immediately if Realtime changed subscription status
    if (state.activeModalPin) {
      applyModalPromptAccessUI(state.activeModalPin);
      syncPinCommentComposerAuthUI();
      if (state.pinComments.pinId === String(state.activeModalPin.id)) {
        void loadPinComments(state.activeModalPin.id);
      }
    }

    // If user just signed in as admin while #admin is in URL hash, navigate straight there
    if (adminAllowed && window.location.hash === '#admin' && state.currentView !== 'admin') {
      switchView('admin');
    }
  }

  function getProTierMeta(tier, duration = state.selectedBillingDuration) {
    const meta = getPlanPriceMeta(tier, duration);
    return {
      id: meta.tier,
      name: meta.name,
      badge: meta.badge,
      categoryLabel: meta.categoryLabel,
      promptLimit: meta.promptLimit,
      duration: meta.duration,
      durationLabel: meta.durationLabel,
      amount: meta.amount,
      price: meta.priceLabel
    };
  }

  function setProProofError(message) {
    if (!dom.proProofErrorBox) return;
    if (!message) {
      dom.proProofErrorBox.style.display = 'none';
      dom.proProofErrorBox.textContent = '';
      if (dom.proReceiptDropzone) dom.proReceiptDropzone.classList.remove('has-error');
      return;
    }
    dom.proProofErrorBox.textContent = message;
    dom.proProofErrorBox.style.display = 'block';
  }

  function clearProReceiptSelection() {
    state.proProof.file = null;
    state.proProof.fileName = '';
    state.proProof.dataUrl = '';
    if (dom.inputProReceiptFile) dom.inputProReceiptFile.value = '';
    if (dom.imgProReceiptPreview) dom.imgProReceiptPreview.removeAttribute('src');
    if (dom.proReceiptPreviewWrap) dom.proReceiptPreviewWrap.style.display = 'none';
    if (dom.proReceiptDropPrompt) dom.proReceiptDropPrompt.style.display = 'flex';
    if (dom.lblProReceiptFileMeta) dom.lblProReceiptFileMeta.textContent = '';
  }

  function isValidUpiIdFormat(upiId) {
    return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/.test(String(upiId || '').trim());
  }

  function isAndroidDevice() {
    if (typeof navigator === 'undefined') return false;
    return /Android/i.test(navigator.userAgent || '');
  }

  function buildUpiPaymentQuery({ upiId, payeeName = 'Yashraj Frames Studio', amount = 0, note = 'Yashraj Frames Plan' }) {
    const cleanPa = String(upiId || '').trim();
    const cleanPn = String(payeeName || 'Yashraj Frames Studio').trim() || 'Yashraj Frames Studio';
    const numericAmount = Number(amount);
    const cleanNote = String(note || 'Yashraj Frames Plan')
      .replace(/[^a-zA-Z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40) || 'Yashraj Frames Plan';
    const params = [
      `pa=${encodeURIComponent(cleanPa)}`,
      `pn=${encodeURIComponent(cleanPn)}`,
      ...(Number.isFinite(numericAmount) && numericAmount > 0 ? [`am=${encodeURIComponent(numericAmount.toFixed(2))}`] : []),
      'cu=INR',
      `tn=${encodeURIComponent(cleanNote)}`
    ];
    return params.join('&');
  }

  function buildUpiPaymentUri(params) {
    return `upi://pay?${buildUpiPaymentQuery(params)}`;
  }

  function buildPhonePePaymentUri(params) {
    const query = buildUpiPaymentQuery(params);
    if (isAndroidDevice()) {
      return `intent://pay?${query}#Intent;scheme=upi;package=com.phonepe.app;end`;
    }
    return `phonepe://pay?${query}`;
  }

  function setPhonePeAutoStatus(message) {
    if (!dom.lblPhonePeAutoStatus) return;
    if (!message) {
      dom.lblPhonePeAutoStatus.style.display = 'none';
      dom.lblPhonePeAutoStatus.textContent = '';
      return;
    }
    dom.lblPhonePeAutoStatus.textContent = message;
    dom.lblPhonePeAutoStatus.style.display = 'block';
  }

  function launchCustomAppUri(uri) {
    if (!uri) return;
    try {
      const anchor = document.createElement('a');
      anchor.href = uri;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } catch {
      // ignore deep link errors on desktop
    }
  }

  function launchPhonePePayment({ autoTriggered = false } = {}) {
    if (!state.proPhonePeUri) {
      showToast('Studio UPI ID is not configured yet.');
      return;
    }
    const tierMeta = getProTierMeta(state.proProof.tier, state.proProof.duration || state.selectedBillingDuration);
    const amount = Number(tierMeta?.amount) || 0;
    state.proAutoOpenDone = true;
    launchCustomAppUri(state.proPhonePeUri);
    setPhonePeAutoStatus(
      autoTriggered
        ? `Auto-opening PhonePe with ₹${amount} pre-filled. After paying, upload your screenshot below — or if PhonePe asks for a QR, tap "Send QR to Scanner".`
        : `Opening PhonePe with ₹${amount} pre-filled. If PhonePe blocks link pay on your bank handle, tap "Send QR to Scanner".`
    );
    if (!autoTriggered) {
      showToast(`Opening PhonePe for ₹${amount}...`);
    }
  }

  function renderProUpiQrSection(tierMeta) {
    if (!dom.proUpiQrBox) return;
    const upiId = String(state.upiConfig?.upiId || '').trim();
    const payeeName = String(state.upiConfig?.payeeName || 'Yashraj Frames Studio').trim() || 'Yashraj Frames Studio';
    const numericAmount = Number(tierMeta?.amount) || 0;
    const hasConfiguredUpi = isValidUpiIdFormat(upiId) && numericAmount > 0;

    if (!hasConfiguredUpi) {
      state.proUpiUri = '';
      state.proPhonePeUri = '';
      if (dom.proUpiQrReady) dom.proUpiQrReady.style.display = 'none';
      if (dom.proUpiQrMissing) dom.proUpiQrMissing.style.display = 'flex';
      if (dom.btnAdminConfigureUpiFromModal) {
        dom.btnAdminConfigureUpiFromModal.style.display = isAdminUser() ? 'inline-flex' : 'none';
      }
      return;
    }

    if (dom.proUpiQrMissing) dom.proUpiQrMissing.style.display = 'none';
    if (dom.proUpiQrReady) dom.proUpiQrReady.style.display = 'flex';
    if (dom.lblProUpiAmount) dom.lblProUpiAmount.textContent = `₹${numericAmount}`;
    if (dom.lblProUpiPayeeName) dom.lblProUpiPayeeName.textContent = payeeName;
    if (dom.lblProUpiId) dom.lblProUpiId.textContent = upiId;
    if (dom.lblProUpiPlanNote) {
      dom.lblProUpiPlanNote.textContent = `Pre-filled ₹${numericAmount} for ${tierMeta.name} (${tierMeta.durationLabel}). Tap QR or Open PhonePe, then upload your screenshot below.`;
    }

    const upiParams = {
      upiId,
      payeeName,
      amount: numericAmount,
      note: `Yashraj ${tierMeta.id} ${tierMeta.duration}`
    };
    const upiUri = buildUpiPaymentUri(upiParams);
    const phonePeUri = buildPhonePePaymentUri(upiParams);
    state.proUpiUri = upiUri;
    state.proPhonePeUri = phonePeUri;
    if (dom.linkProPhonePeApp) {
      dom.linkProPhonePeApp.href = phonePeUri;
    }
    if (dom.linkProUpiApp) {
      dom.linkProUpiApp.href = upiUri;
    }
    if (dom.proUpiQrCanvas) {
      QRCode.toCanvas(dom.proUpiQrCanvas, upiUri, {
        width: 176,
        margin: 3,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#0B0C10',
          light: '#FFFFFF'
        }
      }).catch((err) => {
        console.warn('UPI QR canvas generation failed:', err);
      });
    }
  }

  async function loadUpiConfig() {
    if (typeof cloudSync === 'undefined') return null;
    const res = await cloudSync.fetchUpiConfig();
    if (res?.config) {
      state.upiConfig = {
        ...state.upiConfig,
        upiId: res.config.upiId || '',
        payeeName: res.config.payeeName || 'Yashraj Frames Studio',
        configured: Boolean(res.config.configured && res.config.upiId)
      };
      if (dom.proPaymentProofModal?.classList.contains('active')) {
        renderProUpiQrSection(getProTierMeta(state.proProof.tier, state.proProof.duration || state.selectedBillingDuration));
      }
      if (isAdminUser() && state.currentView === 'admin') {
        const editingUpi = document.activeElement === dom.txtAdminUpiId || document.activeElement === dom.txtAdminUpiPayeeName;
        renderAdminUpiSettings(editingUpi);
      }
    }
    return state.upiConfig;
  }

  function sanitizeSafeClientUrl(raw, allowRelativeAssets = false) {
    const clean = String(raw || '').trim().slice(0, 500);
    if (!clean) return '';
    const lower = clean.toLowerCase();
    if (
      lower.startsWith('javascript:') ||
      lower.startsWith('data:') ||
      lower.startsWith('vbscript:') ||
      lower.startsWith('file:') ||
      lower.startsWith('//')
    ) {
      return '';
    }
    if (allowRelativeAssets) {
      if (clean.startsWith('/assets/') || clean.startsWith('assets/')) {
        return clean.startsWith('/') ? clean : `/${clean}`;
      }
      if (clean === 'yashrajframead.mp4' || clean === '/yashrajframead.mp4') {
        return '/assets/prompts/yashrajframead.mp4';
      }
    }
    try {
      const parsed = new URL(clean);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
      return '';
    } catch {
      return '';
    }
  }

  async function loadAdCampaign() {
    if (typeof cloudSync === 'undefined' || typeof cloudSync.fetchAdCampaign !== 'function') return state.adCampaign;
    const res = await cloudSync.fetchAdCampaign();
    if (res?.campaign) {
      state.adCampaign = { ...state.adCampaign, ...res.campaign };
    }
    return state.adCampaign;
  }

  function applyAdGateVideoCampaignSource(videoUrl) {
    if (!dom.adGateVideo) return;
    const targetSrc = sanitizeSafeClientUrl(videoUrl, true) || '/assets/prompts/yashrajframead.mp4';
    if (dom.adGateVideo.dataset.activeCampaignSrc === targetSrc) return;
    dom.adGateVideo.dataset.activeCampaignSrc = targetSrc;
    const sources = dom.adGateVideo.querySelectorAll('source');
    if (sources[0]) {
      sources[0].setAttribute('src', targetSrc);
    } else {
      dom.adGateVideo.setAttribute('src', targetSrc);
    }
    try {
      dom.adGateVideo.load();
    } catch {}
  }

  function renderAdGateOfferCard(camp = state.adCampaign) {
    if (!dom.adGateOfferCard) return;
    const c = camp || {};
    if (c.enabled === false) {
      dom.adGateOfferCard.style.display = 'none';
      return;
    }
    dom.adGateOfferCard.style.display = 'flex';
    if (dom.lblAdGateOfferBadge) dom.lblAdGateOfferBadge.textContent = c.badgeText || 'STUDIO OFFER';
    if (dom.lblAdGateOfferHeadline) dom.lblAdGateOfferHeadline.textContent = c.headline || 'Custom Royal Gold Portraits & Framing';
    if (dom.lblAdGateOfferSubtext) dom.lblAdGateOfferSubtext.textContent = c.subtext || 'Send your photo on WhatsApp for 300 DPI canvas prints & museum framing.';
    if (dom.btnAdGateOfferCta) dom.btnAdGateOfferCta.textContent = `${c.ctaLabel || 'Book on WhatsApp'} →`;
  }

  function handleAdGateOfferClick() {
    const camp = state.adCampaign || {};
    if (typeof cloudSync !== 'undefined' && typeof cloudSync.trackAdCampaignEvent === 'function') {
      void cloudSync.trackAdCampaignEvent('click');
    }
    const ctaType = String(camp.ctaType || 'whatsapp').toLowerCase();
    if (ctaType === 'plans') {
      if (state.adGate.active) {
        closeAdGateModal(true);
      }
      openAccountPlanModal();
      return;
    }
    if (ctaType === 'url') {
      const safeUrl = sanitizeSafeClientUrl(camp.ctaUrl, false);
      if (safeUrl) {
        openExternalUrl(safeUrl);
        return;
      }
    }
    const msg = camp.whatsappMessage || 'Hi Yashraj Frames! I saw your studio offer during my Free Trial and want to know about custom framing & plans.';
    openExternalUrl(`https://wa.me/${APPROVAL_WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`);
  }

  const SEEN_NOTIF_IDS_KEY = 'yashraj_seen_notif_ids_v1';

  function readSeenNotifState() {
    try {
      const raw = localStorage.getItem(SEEN_NOTIF_IDS_KEY);
      if (!raw) return { initialized: false, ids: new Set() };
      const parsed = JSON.parse(raw);
      return {
        initialized: Boolean(parsed?.initialized),
        ids: new Set(Array.isArray(parsed?.ids) ? parsed.ids.map(String) : [])
      };
    } catch {
      return { initialized: false, ids: new Set() };
    }
  }

  function markSeenNotifIds(ids = []) {
    if (!Array.isArray(ids) || ids.length === 0) return;
    try {
      const current = readSeenNotifState();
      const merged = [...current.ids];
      ids.forEach((rawId) => {
        const clean = String(rawId || '').trim();
        if (clean && !current.ids.has(clean)) {
          current.ids.add(clean);
          merged.push(clean);
        }
      });
      const trimmed = merged.slice(-150);
      localStorage.setItem(SEEN_NOTIF_IDS_KEY, JSON.stringify({
        initialized: true,
        ids: trimmed
      }));
    } catch {
      // ignore localStorage failure
    }
  }

  function updateWebPushUI() {
    const isSignedIn = typeof cloudSync !== 'undefined' && Boolean(cloudSync.user);
    const iosNeedsInstall = needsIosHomeScreenForPush() && !isWebPushSupported();
    const embedded = isEmbeddedFrame();
    const supported = isWebPushSupported();
    const perm = state.push.permission || getWebPushPermission();
    const isDenied = perm === 'denied';
    const isSubscribed = Boolean(supported && perm === 'granted' && state.push.subscribed);
    const loading = Boolean(state.push.loading);
    const testing = Boolean(state.push.testing);
    const fullAppUrl = (typeof window !== 'undefined' && window.location) ? window.location.href : '/';

    [dom.linkNotifOpenFullApp, dom.linkAccountOpenFullApp, dom.linkPushOptInOpenTab].forEach((linkEl) => {
      if (linkEl) linkEl.href = fullAppUrl;
    });

    // Bell Popover Banner
    if (dom.notifPushBanner) {
      dom.notifPushBanner.style.display = 'flex';
    }
    if (dom.lblNotifPushTitle) {
      dom.lblNotifPushTitle.textContent = isSubscribed
        ? 'Outside-App Pop-Up Alerts Active'
        : (embedded ? 'Open Full App for Phone Pop-Ups' : 'Phone & Lock Screen Alerts');
    }
    if (dom.lblNotifPushHint) {
      if (loading) {
        dom.lblNotifPushHint.textContent = 'Updating device alert settings...';
      } else if (iosNeedsInstall) {
        dom.lblNotifPushHint.textContent = 'iPhone/iPad: Tap Share -> Add to Home Screen first to enable pop-up alerts';
      } else if (embedded && !isSubscribed) {
        dom.lblNotifPushHint.textContent = 'Preview frames block OS pop-ups. Tap Open Full App, then tap Turn On Alerts.';
      } else if (!supported) {
        dom.lblNotifPushHint.textContent = 'Push alerts require Chrome, Edge, Android, or installed iOS PWA';
      } else if (isDenied) {
        dom.lblNotifPushHint.textContent = 'Blocked in browser site settings — allow Notifications to receive pop-up alerts';
      } else if (isSubscribed) {
        dom.lblNotifPushHint.textContent = 'WhatsApp-style alerts active even when this app is closed';
      } else if (!isSignedIn) {
        dom.lblNotifPushHint.textContent = 'Sign in & enable to receive pop-up notices outside the app';
      } else {
        dom.lblNotifPushHint.textContent = 'Get pop-up notices on your phone panel even when the app is closed';
      }
    }
    if (dom.linkNotifOpenFullApp) {
      dom.linkNotifOpenFullApp.style.display = (embedded && !isSubscribed) ? 'inline-flex' : 'none';
    }
    if (dom.btnNotifTestPush) {
      dom.btnNotifTestPush.style.display = isSubscribed ? 'inline-flex' : 'none';
      dom.btnNotifTestPush.disabled = loading || testing;
      dom.btnNotifTestPush.textContent = testing ? 'Sending 4s...' : 'Test 4s';
    }
    if (dom.btnNotifEnablePush) {
      dom.btnNotifEnablePush.disabled = loading || (!supported && !iosNeedsInstall);
      dom.btnNotifEnablePush.classList.toggle('is-active', isSubscribed);
      dom.btnNotifEnablePush.classList.toggle('is-blocked', isDenied);
      if (loading) {
        dom.btnNotifEnablePush.textContent = 'Working...';
      } else if (iosNeedsInstall) {
        dom.btnNotifEnablePush.textContent = 'How to Enable';
      } else if (!supported) {
        dom.btnNotifEnablePush.textContent = 'Unsupported';
      } else if (isDenied) {
        dom.btnNotifEnablePush.textContent = 'Blocked';
      } else if (isSubscribed) {
        dom.btnNotifEnablePush.textContent = 'Enabled';
      } else {
        dom.btnNotifEnablePush.textContent = 'Enable';
      }
    }

    // Mobile Bottom Sheet Row
    if (dom.mobSheetPushStatus) {
      dom.mobSheetPushStatus.textContent = loading
        ? '...'
        : (isSubscribed ? 'On' : (isDenied ? 'Blocked' : (iosNeedsInstall ? 'Install' : (embedded ? 'Open Tab' : 'Off'))));
    }
    if (dom.mobSheetPushSub) {
      dom.mobSheetPushSub.textContent = isSubscribed
        ? 'Active — pop-up alerts appear outside the app even when closed'
        : (iosNeedsInstall
          ? 'Add to Home Screen on iPhone/iPad to receive background alerts'
          : (embedded
            ? 'Open in full Chrome/Safari tab to allow phone pop-up alerts'
            : 'Pop notices on your phone even when app is closed'));
    }

    // Account Modal Bar
    if (dom.lblAccountPushStatus) {
      if (iosNeedsInstall) {
        dom.lblAccountPushStatus.textContent = 'On iPhone/iPad, tap Share -> Add to Home Screen first, then turn on background alerts.';
      } else if (embedded && !isSubscribed) {
        dom.lblAccountPushStatus.textContent = 'Preview iframe detected: tap Open Full App in Chrome/Safari, then enable pop-up notifications.';
      } else if (!supported) {
        dom.lblAccountPushStatus.textContent = 'Background push notifications are not supported by this browser.';
      } else if (isDenied) {
        dom.lblAccountPushStatus.textContent = 'Notifications are currently blocked in your browser site permissions.';
      } else if (isSubscribed) {
        dom.lblAccountPushStatus.textContent = 'Enabled on this device — WhatsApp-style notices pop in your phone/OS panel even when closed.';
      } else {
        dom.lblAccountPushStatus.textContent = 'Turn on OS notifications to receive studio notices even when this app is closed.';
      }
    }
    if (dom.linkAccountOpenFullApp) {
      dom.linkAccountOpenFullApp.style.display = (embedded && !isSubscribed) ? 'inline-flex' : 'none';
    }
    if (dom.btnAccountTestPush) {
      dom.btnAccountTestPush.style.display = isSubscribed ? 'inline-flex' : 'none';
      dom.btnAccountTestPush.disabled = loading || testing;
      dom.btnAccountTestPush.textContent = testing ? 'Sending in 4s...' : 'Test Pop-Up (4s)';
    }
    if (dom.btnAccountTogglePush) {
      dom.btnAccountTogglePush.disabled = loading || (!supported && !iosNeedsInstall);
      dom.btnAccountTogglePush.classList.toggle('is-active', isSubscribed);
      dom.btnAccountTogglePush.textContent = loading
        ? 'Working...'
        : (isSubscribed ? 'Alerts On (Turn Off)' : (iosNeedsInstall ? 'iOS Setup Guide' : 'Enable Alerts'));
    }

    // Admin Broadcast Test Button
    if (dom.btnAdminTestMyPush) {
      dom.btnAdminTestMyPush.disabled = loading || testing;
      if (testing) {
        dom.btnAdminTestMyPush.textContent = 'Sending in 4s (Minimize Now)...';
      } else if (isSubscribed) {
        dom.btnAdminTestMyPush.textContent = 'Test My Pop-Up (4s)';
      } else {
        dom.btnAdminTestMyPush.textContent = 'Enable & Test Pop-Up (4s)';
      }
    }

    // Floating Opt-In Banner (shown to signed-in users until enabled or dismissed)
    if (dom.pushOptInBanner) {
      const canShowBanner = isSignedIn
        && !isSubscribed
        && !state.push.optInDismissed
        && (supported || iosNeedsInstall || embedded);
      dom.pushOptInBanner.style.display = canShowBanner ? 'flex' : 'none';
      if (canShowBanner) {
        if (dom.lblPushOptInTitle) {
          dom.lblPushOptInTitle.textContent = embedded
            ? 'Open Full App for WhatsApp-Style Pop-Ups'
            : (iosNeedsInstall ? 'Install App for Lock Screen Alerts' : 'Get Pop-Up Phone Alerts (Like WhatsApp)');
        }
        if (dom.lblPushOptInSub) {
          dom.lblPushOptInSub.textContent = embedded
            ? 'Embedded preview blocks OS notification permission. Open the full URL once, then tap Turn On Alerts.'
            : (iosNeedsInstall
              ? 'On iPhone/iPad, tap Share -> Add to Home Screen so custom notices pop on your lock screen.'
              : (isDenied
                ? 'Notifications are blocked in site settings. Allow notifications in Chrome/Safari settings for pop-ups.'
                : 'Receive Admin custom notices outside the app on your phone & lock screen even when closed.'));
        }
        if (dom.linkPushOptInOpenTab) {
          dom.linkPushOptInOpenTab.style.display = embedded ? 'inline-flex' : 'none';
        }
        if (dom.btnPushOptInEnable) {
          dom.btnPushOptInEnable.style.display = embedded ? 'none' : 'inline-flex';
          dom.btnPushOptInEnable.disabled = loading || isDenied;
          dom.btnPushOptInEnable.textContent = loading
            ? 'Working...'
            : (iosNeedsInstall ? 'How to Install' : (isDenied ? 'Blocked in Settings' : 'Turn On Alerts'));
        }
      }
    }
  }

  async function refreshWebPushStatus({ syncToCloud = true } = {}) {
    const supported = isWebPushSupported();
    state.push.supported = supported;
    state.push.permission = getWebPushPermission();
    if (!supported) {
      state.push.subscribed = false;
      state.push.endpoint = '';
      updateWebPushUI();
      return;
    }

    const existingSub = await getExistingPushSubscription();
    state.push.subscribed = Boolean(existingSub && state.push.permission === 'granted');
    state.push.endpoint = existingSub?.endpoint || '';
    updateWebPushUI();

    if (
      syncToCloud &&
      existingSub &&
      state.push.permission === 'granted' &&
      typeof cloudSync !== 'undefined' &&
      cloudSync.user &&
      state.push.syncedUserId !== cloudSync.user.id
    ) {
      const serialized = serializePushSubscription(existingSub);
      if (serialized?.keys?.p256dh && serialized?.keys?.auth) {
        const saveRes = await cloudSync.savePushSubscription(serialized, detectPushDeviceLabel());
        if (saveRes.ok) {
          state.push.syncedUserId = cloudSync.user.id;
        }
      }
    }
  }

  async function handleToggleWebPush() {
    if (state.push.loading) return;

    if (typeof cloudSync === 'undefined' || !cloudSync.user) {
      setNotificationsPopoverOpen(false);
      closeAccountPlanModal();
      openClerkAuthModal('signIn');
      showToast('Sign in first to enable phone & desktop push notifications');
      return;
    }

    if (needsIosHomeScreenForPush() && !isWebPushSupported()) {
      setNotificationsPopoverOpen(false);
      closeAccountPlanModal();
      if (dom.iosInstallGuideModal) dom.iosInstallGuideModal.classList.add('active');
      showToast('Tap Share -> Add to Home Screen on iPhone/iPad first');
      return;
    }

    if (!isWebPushSupported()) {
      showToast('Background push notifications are not supported in this browser.');
      return;
    }

    if (getWebPushPermission() === 'denied') {
      showToast('Notifications are blocked in your browser site settings. Allow them and try again.');
      updateWebPushUI();
      return;
    }

    state.push.loading = true;
    updateWebPushUI();

    try {
      if (state.push.subscribed) {
        const unsubRes = await unsubscribeFromWebPush();
        if (unsubRes.endpoint) {
          await cloudSync.removePushSubscription(unsubRes.endpoint);
        }
        state.push.subscribed = false;
        state.push.endpoint = '';
        state.push.syncedUserId = '';
        showToast('Background push alerts turned off on this device');
        return;
      }

      const keyRes = await cloudSync.fetchVapidPublicKey();
      if (!keyRes.ok || !keyRes.publicKey) {
        showToast(keyRes.error || 'Notification server is not ready right now.');
        return;
      }

      const subRes = await subscribeToWebPush(keyRes.publicKey);
      if (!subRes.ok || !subRes.subscription) {
        if (subRes.reason === 'ios_homescreen_required' && dom.iosInstallGuideModal) {
          dom.iosInstallGuideModal.classList.add('active');
        }
        state.push.permission = getWebPushPermission();
        showToast(subRes.error || 'Could not enable push notifications');
        return;
      }

      const saveRes = await cloudSync.savePushSubscription(subRes.subscription, subRes.deviceLabel);
      if (!saveRes.ok) {
        showToast(saveRes.error || 'Could not save device notification subscription');
        return;
      }

      state.push.permission = getWebPushPermission();
      state.push.subscribed = true;
      state.push.endpoint = subRes.subscription.endpoint || '';
      state.push.syncedUserId = cloudSync.user.id;
      showToast('Phone & desktop notifications enabled — alerts will pop even when app is closed!');
    } finally {
      state.push.loading = false;
      updateWebPushUI();
    }
  }

  async function handleSendTestWebPush() {
    if (state.push.testing || state.push.loading) return;
    if (typeof cloudSync === 'undefined' || !cloudSync.user) {
      openClerkAuthModal('signIn');
      showToast('Sign in first to test phone pop-up notifications.');
      return;
    }
    if (!state.push.subscribed) {
      await handleToggleWebPush();
      if (!state.push.subscribed) return;
    }

    state.push.testing = true;
    updateWebPushUI();
    showToast('Sending WhatsApp-style pop-up in 4 seconds — minimize Chrome/app now to watch your notification panel!');

    try {
      const res = await cloudSync.sendTestWebPush(4);
      if (res.ok && res.delivered > 0) {
        showToast(`Pop-up sent to ${res.delivered} device${res.delivered === 1 ? '' : 's'}! Check your notification shade.`);
        return;
      }
      const localShown = await showLocalSwNotification({
        title: 'Yashraj Frames Live Pop-Up Test',
        body: 'Notifications are active on this device. Real closed-app push will also pop here.',
        tag: `yashraj-test-fallback-${Date.now()}`,
        actionType: 'explore_home',
        actionLabel: 'Open Studio'
      });
      if (res.error && !localShown) {
        showToast(res.error);
      } else if (localShown && !res.delivered) {
        showToast(`Local OS pop-up shown (${res.error || 'Web Push service unreachable from this device'}).`);
      } else {
        showToast(res.error || 'Could not send test pop-up alert.');
      }
    } finally {
      state.push.testing = false;
      updateWebPushUI();
    }
  }

  function updateNotificationBadges() {
    const count = Math.max(0, Number(state.notifications.unreadCount) || 0);
    if (dom.badgeNotificationsCount) {
      if (count > 0) {
        dom.badgeNotificationsCount.textContent = count > 9 ? '9+' : String(count);
        dom.badgeNotificationsCount.style.display = 'flex';
      } else {
        dom.badgeNotificationsCount.style.display = 'none';
      }
    }
    if (dom.mobSheetNotifCount) {
      dom.mobSheetNotifCount.textContent = String(count);
    }
  }

  function setNotificationsPopoverOpen(nextOpen) {
    state.notifications.open = Boolean(nextOpen);
    if (dom.notificationsPopover) {
      dom.notificationsPopover.style.display = state.notifications.open ? 'flex' : 'none';
    }
    if (dom.btnHeaderNotifications) {
      dom.btnHeaderNotifications.setAttribute('aria-expanded', state.notifications.open ? 'true' : 'false');
      dom.btnHeaderNotifications.classList.toggle('active', state.notifications.open);
    }
    if (state.notifications.open) {
      updateWebPushUI();
      renderNotificationsPopover();
      void loadNotifications(true);
    }
  }

  async function loadNotifications(force = false) {
    if (typeof cloudSync === 'undefined' || !cloudSync.user) {
      state.notifications.items = [];
      state.notifications.unreadCount = 0;
      updateNotificationBadges();
      if (state.notifications.open) renderNotificationsPopover();
      return;
    }
    const now = Date.now();
    if (!force && now - (state.notifications.lastFetchedAt || 0) < 10000) {
      return;
    }
    state.notifications.lastFetchedAt = now;
    state.notifications.loading = state.notifications.items.length === 0;
    if (state.notifications.open && state.notifications.loading) renderNotificationsPopover();

    const res = await cloudSync.fetchNotifications();
    state.notifications.loading = false;
    if (res?.ok) {
      const items = Array.isArray(res.notifications) ? res.notifications : [];
      state.notifications.items = items;
      state.notifications.unreadCount = Number(res.unreadCount) || 0;
      updateNotificationBadges();

      const seenState = readSeenNotifState();
      if (seenState.initialized && document.hidden && getWebPushPermission() === 'granted') {
        const recentCutoff = Date.now() - 20 * 60 * 1000;
        items.forEach((item) => {
          const itemId = String(item?.id || '').trim();
          const createdMs = Date.parse(item?.createdAt || '') || 0;
          if (
            itemId &&
            !item.read &&
            !seenState.ids.has(itemId) &&
            !state.push.poppedIds.has(itemId) &&
            createdMs >= recentCutoff
          ) {
            state.push.poppedIds.add(itemId);
            void showLocalSwNotification({
              title: item.title || 'Yashraj Frames Notice',
              body: item.message || '',
              tag: itemId,
              actionType: item.actionType || 'none',
              actionLabel: item.actionLabel || 'Open Studio',
              notifId: itemId
            });
          }
        });
      }
      if (items.length > 0) {
        markSeenNotifIds(items.map((n) => n?.id).filter(Boolean));
      } else if (!seenState.initialized) {
        markSeenNotifIds(['__init__']);
      }
    }
    if (state.notifications.open) {
      renderNotificationsPopover();
    }
  }

  function renderNotificationsPopover() {
    if (!dom.notificationsList) return;
    const isSignedIn = typeof cloudSync !== 'undefined' && Boolean(cloudSync.user);
    const items = Array.isArray(state.notifications.items) ? state.notifications.items : [];
    const unreadCount = items.filter(n => !n.read).length;

    if (dom.lblNotifPopSub) {
      dom.lblNotifPopSub.textContent = isSignedIn
        ? (unreadCount > 0 ? `${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}` : 'All caught up')
        : 'Sign in for renewal & studio alerts';
    }
    if (dom.btnMarkAllNotificationsRead) {
      dom.btnMarkAllNotificationsRead.style.display = (isSignedIn && unreadCount > 0) ? 'inline-flex' : 'none';
    }

    if (!isSignedIn) {
      dom.notificationsList.innerHTML = `
        <div class="notif-empty-state">
          <p style="margin: 0 0 10px;">Sign in to track plan expiry reminders, prompt swap windows &amp; studio announcements.</p>
          <button type="button" class="notif-action-btn" data-notif-signin="1">Sign In Now</button>
        </div>
      `;
      return;
    }

    if (state.notifications.loading && items.length === 0) {
      dom.notificationsList.innerHTML = '<div class="notif-empty-state">Checking your studio alerts...</div>';
      return;
    }

    if (items.length === 0) {
      dom.notificationsList.innerHTML = '<div class="notif-empty-state">You are all caught up! No renewal warnings or alerts right now.</div>';
      return;
    }

    dom.notificationsList.innerHTML = items.map(item => {
      const toneClass = ['danger', 'warning', 'success', 'info', 'gold'].includes(item.tone) ? `tone-${item.tone}` : 'tone-gold';
      const actionBtn = (item.actionType && item.actionType !== 'none' && item.actionLabel)
        ? `<button type="button" class="notif-action-btn" data-notif-action="${escapeHtml(item.actionType)}" data-notif-id="${escapeHtml(item.id)}">${escapeHtml(item.actionLabel)}</button>`
        : '<span></span>';
      const markReadBtn = !item.read
        ? `<button type="button" class="notif-read-btn" data-notif-mark-read="${escapeHtml(item.id)}">Mark read</button>`
        : '<span class="notif-item-time">Read</span>';

      return `
        <div class="notif-item ${toneClass}${item.read ? '' : ' is-unread'}">
          <div class="notif-item-top">
            <div class="notif-item-title-row">
              ${item.read ? '' : '<span class="notif-unread-dot" aria-hidden="true"></span>'}
              <span class="notif-item-title">${escapeHtml(item.title)}</span>
            </div>
            <span class="notif-item-time">${escapeHtml(formatRelativeTime(item.createdAt))}</span>
          </div>
          <p class="notif-item-msg">${escapeHtml(item.message)}</p>
          <div class="notif-item-actions">
            ${actionBtn}
            ${markReadBtn}
          </div>
        </div>
      `;
    }).join('');
  }

  async function markSingleNotificationRead(notifId) {
    if (!notifId || typeof cloudSync === 'undefined' || !cloudSync.user) return;
    let changed = false;
    state.notifications.items = state.notifications.items.map(item => {
      if (item.id === notifId && !item.read) {
        changed = true;
        return { ...item, read: true };
      }
      return item;
    });
    if (changed) {
      state.notifications.unreadCount = state.notifications.items.filter(i => !i.read).length;
      updateNotificationBadges();
      if (state.notifications.open) renderNotificationsPopover();
    }
    await cloudSync.markNotificationsRead(notifId);
  }

  async function handleMarkAllNotificationsRead() {
    if (typeof cloudSync === 'undefined' || !cloudSync.user) return;
    const unreadIds = state.notifications.items.filter(i => !i.read).map(i => i.id);
    if (unreadIds.length === 0) return;
    state.notifications.items = state.notifications.items.map(i => ({ ...i, read: true }));
    state.notifications.unreadCount = 0;
    updateNotificationBadges();
    if (state.notifications.open) renderNotificationsPopover();
    await cloudSync.markNotificationsRead(unreadIds);
  }

  function triggerNotificationAction(notifId, actionType) {
    if (notifId) void markSingleNotificationRead(notifId);
    setNotificationsPopoverOpen(false);
    if (actionType === 'open_plans') {
      openAccountPlanModal();
    } else if (actionType === 'open_selection_picker') {
      openSelectedPromptsPicker();
    } else if (actionType === 'open_framing') {
      switchView('framing');
    } else if (actionType === 'open_orders') {
      openShopOrdersModal();
    } else if (actionType === 'explore_home') {
      switchView('home');
    }
  }

  async function handleCopyProUpiId() {
    const upiId = String(state.upiConfig?.upiId || '').trim();
    if (!upiId) return;
    try {
      await navigator.clipboard.writeText(upiId);
      showToast(`Copied UPI ID: ${upiId}`);
    } catch {
      showToast(`UPI ID: ${upiId}`);
    }
  }

  async function renderProUpiQrDataUrlPng(size = 512) {
    if (!state.proUpiUri) return '';
    try {
      return await QRCode.toDataURL(state.proUpiUri, {
        width: size,
        margin: 4,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#0B0C10',
          light: '#FFFFFF'
        }
      });
    } catch {
      return dom.proUpiQrCanvas ? dom.proUpiQrCanvas.toDataURL('image/png') : '';
    }
  }

  async function handleDownloadProUpiQr() {
    if (!state.proUpiUri) return;
    try {
      const dataUrl = await renderProUpiQrDataUrlPng(512);
      if (!dataUrl) throw new Error('missing_qr');
      const tierMeta = getProTierMeta(state.proProof.tier, state.proProof.duration || state.selectedBillingDuration);
      const anchor = document.createElement('a');
      anchor.href = dataUrl;
      anchor.download = `yashraj-phonepe-qr-${tierMeta.id}-${tierMeta.amount}.png`;
      anchor.click();
      showToast(`Saved ₹${tierMeta.amount} PhonePe QR image — scan from Gallery in PhonePe`);
    } catch {
      showToast('Could not export QR image automatically');
    }
  }

  async function handleShareQrToPhonePeScanner() {
    if (!state.proUpiUri) {
      showToast('Studio UPI ID is not configured yet.');
      return;
    }
    const tierMeta = getProTierMeta(state.proProof.tier, state.proProof.duration || state.selectedBillingDuration);
    const dataUrl = await renderProUpiQrDataUrlPng(512);
    if (!dataUrl) {
      showToast('Could not prepare QR image right now.');
      return;
    }

    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const fileName = `yashraj-phonepe-qr-${tierMeta.amount}.png`;
      const qrFile = new File([blob], fileName, { type: 'image/png' });

      if (typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({ files: [qrFile] }))) {
        await navigator.share({
          title: `Pay ₹${tierMeta.amount} via PhonePe Scanner`,
          text: `Yashraj Frames · ${tierMeta.name} (₹${tierMeta.amount}) — Pick PhonePe to scan this QR directly.`,
          files: [qrFile]
        });
        setPhonePeAutoStatus(`QR shared! After completing ₹${tierMeta.amount} payment in PhonePe, upload your screenshot below.`);
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }

    // Fallback: save crisp 512px QR PNG + guide user to PhonePe Scanner -> Gallery
    const anchor = document.createElement('a');
    anchor.href = dataUrl;
    anchor.download = `yashraj-phonepe-qr-${tierMeta.id}-${tierMeta.amount}.png`;
    anchor.click();
    setPhonePeAutoStatus(`Saved ₹${tierMeta.amount} QR image to device! Open PhonePe Scanner → tap Gallery/Photo icon → select this QR image.`);
    showToast(`Saved ₹${tierMeta.amount} QR — pick it in PhonePe Scanner → Gallery`);
  }

  function openProPaymentProofModal(tier, duration = state.selectedBillingDuration) {
    if (!dom.proPaymentProofModal) return;
    if (!cloudSync.user) {
      closeAccountPlanModal();
      void openClerkAuthModal('signIn');
      return;
    }
    const tierMeta = getProTierMeta(tier, duration);
    state.proProof.tier = tierMeta.id;
    state.proProof.duration = tierMeta.duration;
    state.proProof.submitting = false;
    state.proProof.whatsappUrl = '';
    state.proProof.whatsappText = '';
    state.proAutoOpenDone = false;
    setPhonePeAutoStatus('');
    clearProReceiptSelection();
    setProProofError('');

    if (dom.chkAutoOpenPhonePe) {
      dom.chkAutoOpenPhonePe.checked = Boolean(state.autoOpenPhonePe);
    }
    if (dom.lblProProofPlanBadge) dom.lblProProofPlanBadge.textContent = `${tierMeta.name} · ${tierMeta.price}`;
    if (dom.lblProProofPlanTitle) dom.lblProProofPlanTitle.textContent = `Submit Payment Receipt for ${tierMeta.name}`;
    if (dom.lblProProofUserName) dom.lblProProofUserName.textContent = cloudSync.user.fullName || 'Studio Subscriber';
    if (dom.lblProProofUserEmail) dom.lblProProofUserEmail.textContent = cloudSync.user.email || cloudSync.user.id || '';
    if (dom.inputProUtrRef) dom.inputProUtrRef.value = '';
    if (dom.inputProPayerNote) dom.inputProPayerNote.value = '';
    if (dom.btnSubmitProProof) {
      dom.btnSubmitProProof.disabled = false;
      dom.btnSubmitProProof.textContent = `Submit & Send on WhatsApp (${APPROVAL_WHATSAPP_DISPLAY})`;
    }
    if (dom.proProofFormSection) dom.proProofFormSection.style.display = 'flex';
    if (dom.proProofSuccessSection) dom.proProofSuccessSection.style.display = 'none';

    renderProUpiQrSection(tierMeta);
    void loadUpiConfig();

    dom.proPaymentProofModal.classList.add('active');
    document.body.style.overflow = 'hidden';

    if (isMobileDevice() && state.autoOpenPhonePe && state.proPhonePeUri && !state.proAutoOpenDone) {
      launchPhonePePayment({ autoTriggered: true });
    }
  }

  function closeProPaymentProofModal() {
    if (!dom.proPaymentProofModal) return;
    dom.proPaymentProofModal.classList.remove('active');
    if (!dom.accountPlanModal || !dom.accountPlanModal.classList.contains('active')) {
      document.body.style.overflow = '';
    }
  }

  async function handleProReceiptFileSelected(file) {
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) {
      setProProofError('Please select a valid image file (JPG, PNG, or WebP screenshot of your payment receipt).');
      if (dom.proReceiptDropzone) dom.proReceiptDropzone.classList.add('has-error');
      return;
    }
    setProProofError('');
    try {
      const compressedDataUrl = await compressImageFileForCloud(file, 1280, 0.84);
      state.proProof.file = file;
      state.proProof.fileName = file.name || 'payment-receipt.jpg';
      state.proProof.dataUrl = compressedDataUrl;

      const approxKb = Math.max(1, Math.round((compressedDataUrl.length * 3) / 4 / 1024));
      if (dom.imgProReceiptPreview) dom.imgProReceiptPreview.src = compressedDataUrl;
      if (dom.lblProReceiptFileMeta) dom.lblProReceiptFileMeta.textContent = `${state.proProof.fileName} (${approxKb} KB)`;
      if (dom.proReceiptDropPrompt) dom.proReceiptDropPrompt.style.display = 'none';
      if (dom.proReceiptPreviewWrap) dom.proReceiptPreviewWrap.style.display = 'flex';
      if (dom.proReceiptDropzone) dom.proReceiptDropzone.classList.remove('has-error');
    } catch (err) {
      setProProofError(err?.message || 'Could not read that screenshot. Please try another JPG/PNG image.');
    }
  }

  async function copyReceiptImageToClipboard(dataUrl) {
    if (!dataUrl || typeof navigator === 'undefined' || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
      return false;
    }
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = dataUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width || 800;
      canvas.height = img.naturalHeight || img.height || 800;
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;
      ctx.drawImage(img, 0, 0);
      const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!pngBlob) return false;
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      return true;
    } catch {
      return false;
    }
  }

  function buildProWhatsAppMessage({ userName, userEmail, planName, planPrice, durationLabel, requestId, utrRef, payerNote, receiptUrl }) {
    const lines = [
      '*YASHRAJ FRAMES - AI STUDIO*',
      '*Subscription Plan Approval + Payment Receipt*',
      '',
      `Request ID: ${requestId || 'PENDING'}`,
      `Plan: ${planName}`,
      `Duration & Price: ${durationLabel ? `${durationLabel} · ` : ''}${planPrice}`,
      `Name: ${userName || 'Studio User'}`,
      `Account Email: ${userEmail || 'N/A'}`
    ];
    if (utrRef) lines.push(`UTR / Ref ID: ${utrRef}`);
    if (payerNote) lines.push(`Note: ${payerNote}`);
    if (receiptUrl) {
      lines.push('');
      lines.push('*Payment Receipt Screenshot:*');
      lines.push(receiptUrl);
    }
    lines.push('');
    lines.push('Please verify my payment receipt and approve my plan access.');
    return lines.join('\n');
  }

  async function submitProPaymentProof() {
    if (state.proProof.submitting) return;
    if (!cloudSync.user) {
      closeProPaymentProofModal();
      await openClerkAuthModal('signIn');
      return;
    }
    if (!state.proProof.dataUrl) {
      setProProofError('Payment receipt or screenshot is required before sending your approval request.');
      if (dom.proReceiptDropzone) {
        dom.proReceiptDropzone.classList.add('has-error');
        dom.proReceiptDropzone.focus();
      }
      return;
    }

    const tierMeta = getProTierMeta(state.proProof.tier, state.proProof.duration || state.selectedBillingDuration);
    const utrRef = (dom.inputProUtrRef?.value || '').trim().slice(0, 64);
    const payerNote = (dom.inputProPayerNote?.value || '').trim().slice(0, 160);

    state.proProof.submitting = true;
    setProProofError('');
    if (dom.btnSubmitProProof) {
      dom.btnSubmitProProof.disabled = true;
      dom.btnSubmitProProof.textContent = 'Uploading Receipt & Preparing WhatsApp...';
    }

    const res = await cloudSync.requestSubscriptionUpgrade(tierMeta.id, {
      billingDuration: tierMeta.duration,
      utrRef,
      payerNote,
      receiptFileName: state.proProof.fileName || 'payment-receipt.jpg',
      receiptDataUrl: state.proProof.dataUrl
    });

    state.proProof.submitting = false;
    if (dom.btnSubmitProProof) {
      dom.btnSubmitProProof.disabled = false;
      dom.btnSubmitProProof.textContent = `Submit & Send on WhatsApp (${APPROVAL_WHATSAPP_DISPLAY})`;
    }

    if (!res.ok) {
      setProProofError(res.error || 'Could not submit payment receipt. Please try again.');
      return;
    }

    const requestId = res.paymentProof?.requestId || `YFPRO-${Date.now().toString(36).toUpperCase()}`;
    const targetWaNumber = String(res.whatsappNumber || APPROVAL_WHATSAPP_NUMBER).replace(/\D/g, '') || APPROVAL_WHATSAPP_NUMBER;
    const sharePath = res.paymentProof?.receiptSharePath || '';
    const receiptUrl = sharePath ? new URL(sharePath, window.location.origin).href : '';
    const waText = buildProWhatsAppMessage({
      userName: cloudSync.user.fullName || 'Studio Subscriber',
      userEmail: cloudSync.user.email || cloudSync.user.id || '',
      planName: tierMeta.name,
      planPrice: tierMeta.price,
      durationLabel: tierMeta.durationLabel,
      requestId,
      utrRef,
      payerNote,
      receiptUrl
    });
    const waUrl = `https://wa.me/${targetWaNumber}?text=${encodeURIComponent(waText)}`;
    state.proProof.whatsappText = waText;
    state.proProof.whatsappUrl = waUrl;

    const copiedImage = await copyReceiptImageToClipboard(state.proProof.dataUrl);

    updateAccountAndSubscriptionUI();

    if (dom.imgProSuccessThumb) dom.imgProSuccessThumb.src = state.proProof.dataUrl;
    if (dom.lblProSuccessReqId) dom.lblProSuccessReqId.textContent = requestId;
    if (dom.lblProSuccessPlan) dom.lblProSuccessPlan.textContent = `${tierMeta.name} (${tierMeta.price})`;
    if (dom.linkProReceiptView) {
      dom.linkProReceiptView.href = receiptUrl || '#';
      dom.linkProReceiptView.style.display = receiptUrl ? 'inline-block' : 'none';
    }
    if (dom.linkProSuccessWhatsApp) dom.linkProSuccessWhatsApp.href = waUrl;
    const canNativeShareFile = Boolean(
      state.proProof.file
      && typeof navigator !== 'undefined'
      && typeof navigator.share === 'function'
      && typeof navigator.canShare === 'function'
      && navigator.canShare({ files: [state.proProof.file] })
    );
    if (dom.btnProShareReceiptFile) {
      dom.btnProShareReceiptFile.style.display = canNativeShareFile ? 'inline-flex' : 'none';
    }
    if (dom.lblProClipboardStatus) {
      if (copiedImage) {
        dom.lblProClipboardStatus.textContent = 'Receipt link is included in your WhatsApp message AND the screenshot image is copied to your clipboard — press Ctrl+V (Paste) in WhatsApp chat to send the photo too!';
      } else if (canNativeShareFile) {
        dom.lblProClipboardStatus.textContent = 'Receipt link is included inside your WhatsApp message. You can also tap "Share Actual Receipt Photo to WhatsApp" below to send the photo file directly.';
      } else {
        dom.lblProClipboardStatus.textContent = 'Receipt link is included inside your WhatsApp message to 7588598293. Tap "Copy Receipt Image" below to paste the photo directly in WhatsApp chat.';
      }
    }
    if (dom.proProofFormSection) dom.proProofFormSection.style.display = 'none';
    if (dom.proProofSuccessSection) dom.proProofSuccessSection.style.display = 'flex';

    openExternalUrl(waUrl);
    showToast(copiedImage
      ? `Receipt link ready & image copied! Press Ctrl+V in WhatsApp (${APPROVAL_WHATSAPP_DISPLAY}).`
      : `Receipt uploaded! Opening WhatsApp (${APPROVAL_WHATSAPP_DISPLAY}) with receipt link...`);
  }

  function updateProPlanPopupUI() {
    if (!dom.proPlanPopupModal) return;
    const trial = getFreeTrialState();
    const access = trial.access;
    const plan = cloudSync.getActivePlanMeta();
    const user = cloudSync.user;
    const pending = state.proPopup.pendingAction || {};
    const pin = pending.pin || state.activeModalPin || null;
    const activeDurKey = normalizeBillingDuration(state.selectedBillingDuration);
    const activeDurMeta = PLAN_DURATION_OPTIONS[activeDurKey] || PLAN_DURATION_OPTIONS['1m'];
    const currentTier = normalizePlanTier(plan.id);
    const isRestrictedSelectedPlan = trial.isPaid && isSelectedPromptsPlan(access);

    // Preview thumbnail & title context
    if (dom.imgProPopupThumb && dom.proPopupThumbFallback) {
      const thumbSrc = pin && typeof getPinImageSrc === 'function' ? getPinImageSrc(pin) : '';
      if (thumbSrc) {
        dom.imgProPopupThumb.src = thumbSrc;
        dom.imgProPopupThumb.alt = pin.title || 'Selected studio style';
        dom.imgProPopupThumb.style.display = 'block';
        dom.proPopupThumbFallback.style.display = 'none';
      } else {
        dom.imgProPopupThumb.style.display = 'none';
        dom.proPopupThumbFallback.style.display = 'flex';
      }
    }

    const pinLabel = pin?.title ? `"${pin.title}"` : 'this studio prompt';

    if (isRestrictedSelectedPlan) {
      const selCount = access.selectedPromptIds.length;
      const limit = access.promptLimit || 10;
      if (dom.lblProPopupKicker) {
        dom.lblProPopupKicker.textContent = `${access.planName} · ${selCount}/${limit} SLOTS USED`;
      }
      if (dom.lblProPopupTitle) {
        dom.lblProPopupTitle.textContent = 'Upgrade to Pro Elite for All Prompts';
      }
      if (dom.lblProPopupDesc) {
        dom.lblProPopupDesc.textContent = selCount < limit
          ? `${pinLabel} is not in your ${limit} selected prompts yet (${selCount}/${limit} filled). Add it to a slot below or upgrade to Pro Elite for unlimited access.`
          : (access.canModifySelection
            ? `All ${limit} prompt slots in ${access.planName} are filled. Swap a prompt in your slots (once per month) or upgrade to Pro Elite for unlimited access.`
            : `All ${limit} prompt slots are locked until ${formatShortCooldownDate(access.nextSelectionChangeAt)}. Upgrade to Pro Elite to unlock every prompt immediately.`);
      }
    } else if (!user || trial.requiresSignIn) {
      if (dom.lblProPopupKicker) {
        dom.lblProPopupKicker.textContent = 'PRO PLAN NOT ACTIVATED · SIGN IN OR UPGRADE';
      }
      if (dom.lblProPopupTitle) {
        dom.lblProPopupTitle.textContent = `Activate Pro to Unlock ${pin?.title ? pin.title : 'Studio Prompts'}`;
      }
      if (dom.lblProPopupDesc) {
        dom.lblProPopupDesc.textContent = `Get instant, ad-free access to ${pinLabel} and all studio prompts — or sign in free to try ${trial.limit} ad-supported Free Trial prompts.`;
      }
    } else if (trial.canUseTrial) {
      if (dom.lblProPopupKicker) {
        dom.lblProPopupKicker.textContent = `PRO NOT ACTIVATED · ${trial.remaining} OF ${trial.limit} FREE TRIAL LEFT`;
      }
      if (dom.lblProPopupTitle) {
        dom.lblProPopupTitle.textContent = 'Activate Pro for Instant Ad-Free Prompts';
      }
      if (dom.lblProPopupDesc) {
        dom.lblProPopupDesc.textContent = `You haven't activated a Pro plan yet. Pick a plan below to unlock ${pinLabel} instantly without ads — or watch a 21s preview ad to use 1 Free Trial credit.`;
      }
    } else if (trial.exhausted) {
      if (dom.lblProPopupKicker) {
        dom.lblProPopupKicker.textContent = `FREE TRIAL COMPLETE (${trial.limit}/${trial.limit} USED)`;
      }
      if (dom.lblProPopupTitle) {
        dom.lblProPopupTitle.textContent = 'Upgrade to a Pro Plan to Continue';
      }
      if (dom.lblProPopupDesc) {
        dom.lblProPopupDesc.textContent = `You have used all ${trial.limit} Free Trial prompts. Activate Starter, Creator, Artist, or Pro Elite below to unlock ${pinLabel} ad-free.`;
      }
    } else if (access.isExpired) {
      if (dom.lblProPopupKicker) dom.lblProPopupKicker.textContent = 'PLAN VALIDITY EXPIRED';
      if (dom.lblProPopupTitle) dom.lblProPopupTitle.textContent = 'Renew Your Pro Plan to Unlock Prompts';
      if (dom.lblProPopupDesc) {
        dom.lblProPopupDesc.textContent = `Your studio access validity has expired. Choose a plan and duration below to renew and unlock ${pinLabel}.`;
      }
    } else if (access.status === 'pending') {
      if (dom.lblProPopupKicker) dom.lblProPopupKicker.textContent = `${plan.name} · PENDING APPROVAL`;
      if (dom.lblProPopupTitle) dom.lblProPopupTitle.textContent = 'Your Pro Plan Request Is Pending Verification';
      if (dom.lblProPopupDesc) {
        dom.lblProPopupDesc.textContent = `Prompt access unlocks as soon as Studio Admin verifies your payment receipt. You can resend your receipt or switch plans below.`;
      }
    } else {
      if (dom.lblProPopupKicker) dom.lblProPopupKicker.textContent = 'ACCOUNT ACCESS PAUSED';
      if (dom.lblProPopupTitle) dom.lblProPopupTitle.textContent = 'Activate or Reactivate Your Pro Plan';
      if (dom.lblProPopupDesc) {
        dom.lblProPopupDesc.textContent = `Prompt access is currently paused on this account. Choose a plan below or contact ${PUBLIC_CONTACT_EMAIL} for reactivation.`;
      }
    }

    // Sync duration tabs
    if (dom.proPopupDurationTabs) {
      dom.proPopupDurationTabs.querySelectorAll('[data-billing-duration]').forEach(btn => {
        const isMatch = btn.getAttribute('data-billing-duration') === activeDurKey;
        btn.classList.toggle('active', isMatch);
        btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
      });
    }

    // Sync 4 plan cards & CTA labels
    if (dom.proPopupTiersGrid) {
      const hasReceipt = Boolean(cloudSync.subscription?.payment_proof?.receiptAttached);
      dom.proPopupTiersGrid.querySelectorAll('.plan-tier-card').forEach(card => {
        const tier = normalizePlanTier(card.getAttribute('data-tier'));
        const tierCatalog = PLAN_CATALOG[tier] || PLAN_CATALOG.starter;
        const priceMeta = getPlanPriceMeta(tier, activeDurKey);
        const isCurrent = Boolean(user && tier === currentTier);
        card.classList.toggle('is-current', isCurrent);

        const priceEl = card.querySelector(`[data-tier-price="${tier}"]`) || card.querySelector('.plan-tier-price');
        if (priceEl) {
          priceEl.innerHTML = `₹${priceMeta.amount}<small>/${activeDurMeta.shortLabel}</small>`;
        }

        const reqBtn = card.querySelector('[data-popup-tier]');
        if (reqBtn) {
          const shortLabel = tierCatalog.name.replace(' PLAN', '');
          if (isCurrent && plan.status === 'active' && normalizeBillingDuration(plan.billingDuration) === activeDurKey) {
            reqBtn.disabled = true;
            reqBtn.textContent = 'Current Active Plan';
          } else if (isCurrent && plan.status === 'pending') {
            reqBtn.disabled = false;
            reqBtn.textContent = hasReceipt
              ? 'Resend Receipt · WhatsApp'
              : `Upload Receipt · ₹${priceMeta.amount}`;
          } else {
            reqBtn.disabled = false;
            reqBtn.textContent = `Activate ${shortLabel} · ₹${priceMeta.amount}`;
          }
        }
      });
    }

    // Footer contextual fallback actions
    const canRunTrialFromPopup = Boolean(
      user &&
      trial.canUseTrial &&
      pending.pin &&
      ['copy', 'ai_redirect', 'ai_launcher'].includes(pending.actionType)
    );
    if (dom.btnProPopupContinueTrial && dom.lblProPopupContinueTrial) {
      dom.btnProPopupContinueTrial.style.display = canRunTrialFromPopup ? 'inline-flex' : 'none';
      dom.lblProPopupContinueTrial.textContent = `Watch 21s Ad · Free Trial (${trial.remaining}/${trial.limit} left)`;
    }
    if (dom.btnProPopupPickSlot && dom.lblProPopupPickSlot) {
      dom.btnProPopupPickSlot.style.display = isRestrictedSelectedPlan ? 'inline-flex' : 'none';
      if (isRestrictedSelectedPlan) {
        const selCount = access.selectedPromptIds.length;
        const limit = access.promptLimit || 10;
        dom.lblProPopupPickSlot.textContent = selCount < limit
          ? `Select This Prompt (${selCount}/${limit} Slots)`
          : (access.canModifySelection ? 'Swap in My Slots (1x/Month)' : 'View My Selected Prompts');
      }
    }
    if (dom.btnProPopupSignIn) {
      dom.btnProPopupSignIn.style.display = (!user || trial.requiresSignIn) ? 'inline-flex' : 'none';
    }
  }

  function openProPlanPopup(actionContext = null) {
    if (!dom.proPlanPopupModal) {
      openAccountPlanModal();
      return;
    }
    state.proPopup.pendingAction = actionContext || null;
    updateProPlanPopupUI();
    dom.proPlanPopupModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeProPlanPopup() {
    if (!dom.proPlanPopupModal) return;
    dom.proPlanPopupModal.classList.remove('active');
    if (
      !state.activeModalPin &&
      (!dom.accountPlanModal || !dom.accountPlanModal.classList.contains('active')) &&
      (!dom.proPaymentProofModal || !dom.proPaymentProofModal.classList.contains('active')) &&
      (!dom.selectedPromptsModal || !dom.selectedPromptsModal.classList.contains('active'))
    ) {
      document.body.style.overflow = '';
    }
  }

  function continueProPopupPendingTrial() {
    const pending = state.proPopup.pendingAction;
    closeProPlanPopup();
    if (!pending || !pending.pin) return;
    if (pending.actionType === 'copy') {
      void copyPromptToClipboard(pending.rawPrompt || pending.pin.prompt, pending.pin.id, pending.notify !== false, {
        pin: pending.pin,
        customizerApplied: Boolean(pending.customizerApplied),
        promptSuffix: pending.promptSuffix || '',
        skipProPopup: true
      });
    } else if (pending.actionType === 'ai_redirect' && pending.targetKey) {
      executeAiAutoTake(pending.pin, pending.targetKey, { skipProPopup: true });
    } else if (pending.actionType === 'ai_launcher') {
      openAiLauncherModal(pending.pin, { skipProPopup: true });
    }
  }

  function openAccountPlanModal() {
    if (!dom.accountPlanModal) return;
    updateAccountAndSubscriptionUI();
    dom.accountPlanModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeAccountPlanModal() {
    if (!dom.accountPlanModal) return;
    dom.accountPlanModal.classList.remove('active');
    if (
      !state.activeModalPin &&
      (!dom.proPlanPopupModal || !dom.proPlanPopupModal.classList.contains('active')) &&
      (!dom.selectedPromptsModal || !dom.selectedPromptsModal.classList.contains('active'))
    ) {
      document.body.style.overflow = '';
    }
  }

  function openSelectedPromptsPicker(preselectPinId = null) {
    if (!dom.selectedPromptsModal) return;
    if (!cloudSync.user) {
      openClerkAuthModal('signIn');
      return;
    }
    const access = getPromptAccessState();
    if (!isSelectedPromptsPlan(access)) {
      if (access.isAdmin || access.isAllAccess) {
        showToast(`${access.planName} includes unlimited access to all prompts with no selection limits.`);
      } else {
        openAccountPlanModal();
      }
      return;
    }

    const limit = access.promptLimit || 10;
    const draft = (access.selectedPromptIds || []).map(id => String(id));
    if (preselectPinId !== null && preselectPinId !== undefined) {
      const targetStr = String(preselectPinId);
      if (!draft.includes(targetStr) && draft.length < limit) {
        draft.push(targetStr);
      }
    }
    state.selectionPicker.draftIds = draft;
    state.selectionPicker.searchQuery = '';
    state.selectionPicker.filterMode = 'all';
    state.selectionPicker.saving = false;

    if (dom.txtSelectionPickerSearch) dom.txtSelectionPickerSearch.value = '';
    if (dom.selectionPickerFilterTabs) {
      dom.selectionPickerFilterTabs.querySelectorAll('.sel-filter-tab').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-sel-filter') === 'all');
      });
    }

    renderSelectedPromptsPicker();
    dom.selectedPromptsModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeSelectedPromptsPicker() {
    if (!dom.selectedPromptsModal) return;
    dom.selectedPromptsModal.classList.remove('active');
    if (!state.activeModalPin && (!dom.accountPlanModal || !dom.accountPlanModal.classList.contains('active'))) {
      document.body.style.overflow = '';
    }
  }

  function renderSelectedPromptsPicker() {
    if (!dom.selectionPickerGrid) return;
    const access = getPromptAccessState();
    const limit = access.promptLimit || 10;
    const savedSet = new Set((access.selectedPromptIds || []).map(String));
    const draftIds = state.selectionPicker.draftIds.map(String);
    const draftSet = new Set(draftIds);
    const hasSwapOrRemoval = (access.selectedPromptIds || []).some(id => !draftSet.has(String(id)));

    if (dom.lblSelectionPickerPlan) {
      dom.lblSelectionPickerPlan.textContent = `${access.planName} · ${limit} Prompts`;
    }
    if (dom.lblSelectionPickerCounter) {
      dom.lblSelectionPickerCounter.textContent = `${draftIds.length} / ${limit} Selected`;
    }
    if (dom.lblSelectionPickerRuleNote) {
      dom.lblSelectionPickerRuleNote.textContent = `Pick up to ${limit} favourite prompts. Selection changes are allowed once per month; newly uploaded prompts are not auto-included.`;
    }
    if (dom.selectionPickerCooldownBanner) {
      if (!access.canModifySelection) {
        dom.selectionPickerCooldownBanner.style.display = 'block';
        dom.selectionPickerCooldownBanner.textContent = draftIds.length < limit
          ? `Monthly swap used (next swap on ${formatShortCooldownDate(access.nextSelectionChangeAt)}). You can still fill your ${limit - draftIds.length} empty slot(s), or upgrade to PRO ELITE PLAN.`
          : `All ${limit} slots are locked until ${formatShortCooldownDate(access.nextSelectionChangeAt)} (1 change/month). Upgrade to PRO ELITE PLAN for unlimited all-access.`;
      } else if (hasSwapOrRemoval) {
        dom.selectionPickerCooldownBanner.style.display = 'block';
        dom.selectionPickerCooldownBanner.textContent = 'You are replacing or removing saved prompt(s). Saving this change will lock prompt swaps for 30 days (1 change per month).';
      } else {
        dom.selectionPickerCooldownBanner.style.display = 'none';
      }
    }

    const q = (state.selectionPicker.searchQuery || '').trim().toLowerCase();
    const mode = state.selectionPicker.filterMode || 'all';
    const allPins = getAllPrompts();
    const filtered = allPins.filter(pin => {
      const idStr = String(pin.id);
      if (mode === 'selected' && !draftSet.has(idStr)) return false;
      if (q) {
        const hay = `${pin.title || ''} ${pin.category || ''} ${(pin.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      dom.selectionPickerGrid.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; padding: 32px; color: var(--text-muted);">No prompts match your search.</div>';
    } else {
      dom.selectionPickerGrid.innerHTML = filtered.slice(0, 120).map(pin => {
        const idStr = String(pin.id);
        const isSel = draftSet.has(idStr);
        const isLockedExisting = !access.canModifySelection && savedSet.has(idStr);
        const imgSrc = pin.thumbnail || pin.referenceImage || pin.image || 'assets/prompts/01.jpeg';
        return `
          <button
            type="button"
            class="sel-prompt-item ${isSel ? 'is-selected' : ''} ${isLockedExisting ? 'is-locked-existing' : ''}"
            data-sel-pin-id="${escapeHtml(idStr)}"
          >
            <img class="sel-prompt-thumb" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(pin.title)}" loading="lazy" />
            <span class="sel-prompt-check" aria-hidden="true">${isSel ? '✓' : '+'}</span>
            <span class="sel-prompt-title">${escapeHtml(pin.title)}</span>
            <span class="sel-prompt-cat">${escapeHtml(pin.category || 'Studio')}${isLockedExisting ? ' · Locked' : ''}</span>
          </button>
        `;
      }).join('');
    }

    if (dom.btnSaveSelectionPicker) {
      dom.btnSaveSelectionPicker.disabled = state.selectionPicker.saving;
      dom.btnSaveSelectionPicker.textContent = state.selectionPicker.saving
        ? 'Saving Selection...'
        : `Save Selected (${draftIds.length}/${limit})`;
    }
  }

  async function saveSelectedPromptsPicker() {
    if (state.selectionPicker.saving) return;
    const access = getPromptAccessState();
    const limit = access.promptLimit || 10;
    const draftIds = state.selectionPicker.draftIds.slice(0, limit);

    state.selectionPicker.saving = true;
    renderSelectedPromptsPicker();

    const res = await cloudSync.saveSelectedPrompts({ selectedPromptIds: draftIds });

    state.selectionPicker.saving = false;
    if (!res.ok) {
      renderSelectedPromptsPicker();
      showToast(res.error || 'Could not update selected prompts');
      return;
    }

    state.cloudStyles.page0Cache.clear();
    updateAccountAndSubscriptionUI();
    closeSelectedPromptsPicker();
    await loadSharedStudioStyles({ reset: true });
    if (state.activeModalPin && !state.activeModalPin.prompt && typeof cloudSync.fetchSharedStyleById === 'function') {
      const fetched = await cloudSync.fetchSharedStyleById(state.activeModalPin.id);
      if (fetched) {
        state.customStyles = mergeStylesById(state.customStyles, [fetched], { replaceRemote: false });
        state.activeModalPin = fetched;
        applyModalPromptAccessUI(fetched);
      }
    }
    showToast(res.cooldownTriggered
      ? `Saved ${draftIds.length}/${limit} prompts! Monthly swap lock is now active for 30 days.`
      : `Saved ${draftIds.length}/${limit} selected prompts!`);
  }

  async function quickSelectPinInPlan(pinId) {
    if (pinId === null || pinId === undefined) return;
    const access = getPromptAccessState();
    if (!isSelectedPromptsPlan(access)) return;
    const limit = access.promptLimit || 10;
    if (access.selectedPromptIds.length >= limit) {
      openSelectedPromptsPicker(pinId);
      return;
    }

    if (dom.btnModalSelectPrompt) dom.btnModalSelectPrompt.disabled = true;
    const res = await cloudSync.saveSelectedPrompts({ addPromptId: pinId });
    if (dom.btnModalSelectPrompt) dom.btnModalSelectPrompt.disabled = false;

    if (!res.ok) {
      showToast(res.error || 'Unable to add prompt to your plan');
      return;
    }

    state.cloudStyles.page0Cache.clear();
    updateAccountAndSubscriptionUI();
    await loadSharedStudioStyles({ reset: true });
    if (state.activeModalPin && !state.activeModalPin.prompt && typeof cloudSync.fetchSharedStyleById === 'function') {
      const fetched = await cloudSync.fetchSharedStyleById(state.activeModalPin.id);
      if (fetched) {
        state.customStyles = mergeStylesById(state.customStyles, [fetched], { replaceRemote: false });
        state.activeModalPin = fetched;
        applyModalPromptAccessUI(fetched);
      }
    }
    showToast(`Prompt added to your ${access.planName} (${getPromptAccessState().selectedPromptIds.length}/${limit})`);
  }

  // ==========================================================================
  // SHOP CUSTOMER JOB SLIP, QR CODE & DIGITAL RECEIPT PORTAL
  // ==========================================================================
  const DEFAULT_SHOP_CONTACT = {
    phone: '',
    email: PUBLIC_CONTACT_EMAIL,
    hours: 'Mon–Sat, 10:00 AM – 8:30 PM',
    address: 'Yashraj Frames Custom Framing & AI Photo Studio'
  };

  function sanitizePublicEmail(email) {
    const clean = String(email || '').trim();
    if (!clean || clean.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
      return PUBLIC_CONTACT_EMAIL;
    }
    return clean;
  }

  function getShopContactConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SHOP_CONTACT);
      if (raw) {
        const parsed = { ...DEFAULT_SHOP_CONTACT, ...JSON.parse(raw) };
        parsed.email = sanitizePublicEmail(parsed.email);
        return parsed;
      }
    } catch (e) {
      // ignore storage read error
    }
    return { ...DEFAULT_SHOP_CONTACT };
  }

  function saveShopContactConfigFromInputs() {
    const config = {
      phone: dom.txtShopPhone ? dom.txtShopPhone.value.trim() : '',
      email: (dom.txtShopEmail && dom.txtShopEmail.value.trim()) || DEFAULT_SHOP_CONTACT.email,
      hours: (dom.txtShopHours && dom.txtShopHours.value.trim()) || DEFAULT_SHOP_CONTACT.hours,
      address: (dom.txtShopAddress && dom.txtShopAddress.value.trim()) || DEFAULT_SHOP_CONTACT.address
    };
    try {
      localStorage.setItem(STORAGE_KEYS.SHOP_CONTACT, JSON.stringify(config));
    } catch (e) {
      // ignore storage write error
    }
    syncPreferencesToCloud();
    return config;
  }

  function encodeReceiptPayload(payloadObj) {
    const json = JSON.stringify(payloadObj);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeReceiptPayload(token) {
    if (!token) return null;
    try {
      const base64 = token.replace(/-/g, '+').replace(/_/g, '/');
      const pad = base64.length % 4 ? '='.repeat(4 - (base64.length % 4)) : '';
      const binary = atob(base64 + pad);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const json = new TextDecoder().decode(bytes);
      return JSON.parse(json);
    } catch (e) {
      return null;
    }
  }

  const MEDIA_LABELS = {
    canvas: 'Museum Fine Art Canvas',
    pearl: 'Ultra-HD Pearl Lustre',
    matte: 'Royal Matte Fine Art'
  };

  let activeSlipStatus = 'in-progress';
  let activeSlipDate = '';

  function generateOrderNumber() {
    const random = Math.floor(100 + Math.random() * 900);
    const yr = new Date().getFullYear();
    return `YF-${yr}-${random}`;
  }

  function buildCurrentSlipOrderData() {
    const custName = (dom.txtCustomerName && dom.txtCustomerName.value.trim()) || 'Valued Customer';
    const rawPhone = dom.txtCustomerPhone ? dom.txtCustomerPhone.value.trim() : '';
    const orderNum = (dom.lblSlipOrderNum && dom.lblSlipOrderNum.textContent.replace('Order ', '').replace('#', '').trim()) || generateOrderNumber();
    const styleName = (dom.txtSlipStyleName && dom.txtSlipStyleName.value.trim()) || state.framing.title;
    const frameDetails = (dom.txtSlipFrameDetails && dom.txtSlipFrameDetails.value.trim()) || '16" × 24" — Royal Ornate Gold';
    const mediaLabel = MEDIA_LABELS[state.framing.media] || 'Museum Fine Art Canvas';
    const price = Number(dom.numFramePrice ? dom.numFramePrice.value : state.framing.price) || 0;
    const advance = Number(dom.numAdvancePaid ? dom.numAdvancePaid.value : 0) || 0;
    const balance = Math.max(0, price - advance);
    const delivery = (dom.txtDeliveryEstimate && dom.txtDeliveryEstimate.value.trim()) || 'Tomorrow by 6:00 PM';
    const notes = (dom.txtSlipNotes && dom.txtSlipNotes.value.trim()) || '';
    const dateStr = activeSlipDate || (dom.lblSlipDate ? dom.lblSlipDate.textContent.trim() : '');
    const contact = saveShopContactConfigFromInputs();

    return {
      orderNum,
      date: dateStr,
      customerName: custName,
      customerPhone: rawPhone,
      styleName,
      frameDetails,
      mediaLabel,
      price,
      advance,
      balance,
      delivery,
      notes,
      status: activeSlipStatus || 'in-progress',
      contact
    };
  }

  function buildDigitalReceiptUrl(orderData) {
    const contact = orderData.contact || getShopContactConfig();
    const compact = {
      o: orderData.orderNum,
      d: orderData.date || new Date().toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' }),
      n: orderData.customerName,
      s: orderData.styleName,
      f: orderData.frameDetails,
      m: orderData.mediaLabel || 'Museum Fine Art Canvas',
      t: orderData.price,
      a: orderData.advance,
      b: orderData.balance,
      e: orderData.delivery,
      w: orderData.notes || '',
      st: orderData.status || 'in-progress',
      sp: contact.phone || '',
      se: contact.email || DEFAULT_SHOP_CONTACT.email,
      sh: contact.hours || DEFAULT_SHOP_CONTACT.hours,
      sa: contact.address || DEFAULT_SHOP_CONTACT.address
    };
    const token = encodeReceiptPayload(compact);
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    return `${baseUrl}#receipt?d=${token}`;
  }

  function renderJobSlipQrCode() {
    if (!dom.jobSlipQrCanvas) return;
    const orderData = buildCurrentSlipOrderData();
    const receiptUrl = buildDigitalReceiptUrl(orderData);
    QRCode.toCanvas(dom.jobSlipQrCanvas, receiptUrl, {
      width: 152,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#111215',
        light: '#FFFFFF'
      }
    }).catch((err) => {
      console.error('QR generation failed', err);
    });
  }

  function openJobSlipModal(prefillOrder = null) {
    if (!dom.shopJobSlipModal) return;

    const contact = getShopContactConfig();
    if (dom.txtShopPhone) dom.txtShopPhone.value = contact.phone || '';
    if (dom.txtShopEmail) dom.txtShopEmail.value = contact.email || DEFAULT_SHOP_CONTACT.email;
    if (dom.txtShopHours) dom.txtShopHours.value = contact.hours || DEFAULT_SHOP_CONTACT.hours;
    if (dom.txtShopAddress) dom.txtShopAddress.value = contact.address || DEFAULT_SHOP_CONTACT.address;

    if (prefillOrder) {
      activeSlipStatus = prefillOrder.status || 'in-progress';
      activeSlipDate = prefillOrder.date || new Date(prefillOrder.createdAt || Date.now()).toLocaleDateString('en-IN', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
      if (dom.lblSlipOrderNum) dom.lblSlipOrderNum.textContent = `Order #${prefillOrder.orderNum}`;
      if (dom.lblSlipDate) dom.lblSlipDate.textContent = activeSlipDate;
      if (dom.txtCustomerName) dom.txtCustomerName.value = prefillOrder.customerName || '';
      if (dom.txtCustomerPhone) dom.txtCustomerPhone.value = prefillOrder.customerPhone || '';
      if (dom.txtSlipStyleName) dom.txtSlipStyleName.value = prefillOrder.styleName || '';
      if (dom.txtSlipFrameDetails) dom.txtSlipFrameDetails.value = prefillOrder.frameDetails || '';
      if (dom.numFramePrice) dom.numFramePrice.value = prefillOrder.price ?? 0;
      if (dom.numAdvancePaid) dom.numAdvancePaid.value = prefillOrder.advance ?? 0;
      if (dom.txtDeliveryEstimate) dom.txtDeliveryEstimate.value = prefillOrder.delivery || 'Tomorrow by 6:00 PM';
      if (dom.txtSlipNotes) dom.txtSlipNotes.value = prefillOrder.notes || '';
    } else {
      activeSlipStatus = 'in-progress';
      const orderId = generateOrderNumber();
      activeSlipDate = new Date().toLocaleDateString('en-IN', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });

      if (dom.lblSlipOrderNum) dom.lblSlipOrderNum.textContent = `Order #${orderId}`;
      if (dom.lblSlipDate) dom.lblSlipDate.textContent = activeSlipDate;

      const sizeInfo = SIZE_NAMES[state.framing.size] || SIZE_NAMES['16x24'];
      const mouldingName = MOULDING_NAMES[state.framing.moulding] || 'Royal Ornate Gold';

      if (dom.txtSlipStyleName) dom.txtSlipStyleName.value = state.framing.title;
      if (dom.txtSlipFrameDetails) dom.txtSlipFrameDetails.value = `${sizeInfo.label} — ${mouldingName} (${state.framing.mount} mount)`;
      if (dom.numFramePrice) dom.numFramePrice.value = state.framing.price;
      if (dom.numAdvancePaid) dom.numAdvancePaid.value = Math.round(state.framing.price * 0.5);
    }

    updateJobSlipCalculations();

    dom.shopJobSlipModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeJobSlipModal() {
    if (!dom.shopJobSlipModal) return;
    dom.shopJobSlipModal.classList.remove('active');
    if (!state.activeModalPin) {
      document.body.style.overflow = '';
    }
  }

  function updateJobSlipCalculations() {
    const price = Number(dom.numFramePrice ? dom.numFramePrice.value : 0) || 0;
    const advance = Number(dom.numAdvancePaid ? dom.numAdvancePaid.value : 0) || 0;
    const balance = Math.max(0, price - advance);

    if (dom.numBalanceDue) dom.numBalanceDue.value = balance;

    if (dom.slipWhatsAppPreviewText) {
      dom.slipWhatsAppPreviewText.textContent = generateWhatsAppJobMessage();
    }
    renderJobSlipQrCode();
  }

  function generateWhatsAppJobMessage() {
    const data = buildCurrentSlipOrderData();
    const receiptUrl = buildDigitalReceiptUrl(data);
    const notes = data.notes || 'Standard fine art mounting';

    return `🖼️ *YASHRAJ FRAMES — JOB SLIP & ORDER CONFIRMATION*
----------------------------------------
*Order No:* #${data.orderNum}
*Customer:* ${data.customerName}
*Artwork Style:* ${data.styleName}
*Frame & Size:* ${data.frameDetails}
*Print Media:* ${data.mediaLabel}
----------------------------------------
*Total Frame Amount:* ₹${data.price}
*Advance Received:* ₹${data.advance}
*Balance on Delivery:* ₹${data.balance}
*Estimated Ready Time:* ${data.delivery}
*Workshop Notes:* ${notes}
----------------------------------------
📱 *Digital Receipt & Studio Contact:*
${receiptUrl}

📍 *Yashraj Frames Studio*
Thank you for trusting us with your precious memories!`;
  }

  function sendWhatsAppJobSlip() {
    saveCurrentJobSlipAsOrder();
    const rawPhone = dom.txtCustomerPhone ? dom.txtCustomerPhone.value.replace(/[^0-9]/g, '') : '';
    const phone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
    const message = encodeURIComponent(generateWhatsAppJobMessage());

    let waUrl = `https://wa.me/?text=${message}`;
    if (phone && phone.length >= 10) {
      waUrl = `https://wa.me/${phone}?text=${message}`;
    }

    openExternalUrl(waUrl);
    showToast('Opening WhatsApp with receipt & digital QR link!');
  }

  function copyJobSlipText() {
    saveCurrentJobSlipAsOrder();
    const text = generateWhatsAppJobMessage();
    copyPromptToClipboard(text, null, false);
    if (dom.lblCopyJobSlip) {
      dom.lblCopyJobSlip.textContent = 'Copied!';
      setTimeout(() => { dom.lblCopyJobSlip.textContent = 'Copy Slip'; }, 2000);
    }
    showToast('Job Slip copied to clipboard!');
  }

  function printJobSlip() {
    saveCurrentJobSlipAsOrder();
    window.print();
  }

  function saveCurrentJobSlipAsOrder() {
    const data = buildCurrentSlipOrderData();
    const existingIndex = state.shopOrders.findIndex(o => o.orderNum === data.orderNum);
    const orderData = {
      orderNum: data.orderNum,
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      styleName: data.styleName,
      photoUrl: state.framing.photoUrl,
      frameDetails: data.frameDetails,
      mediaLabel: data.mediaLabel,
      price: data.price,
      advance: data.advance,
      balance: data.balance,
      delivery: data.delivery,
      notes: data.notes,
      status: activeSlipStatus || 'in-progress',
      date: data.date,
      contact: data.contact,
      createdAt: new Date().toISOString()
    };

    if (existingIndex >= 0) {
      state.shopOrders[existingIndex] = { ...state.shopOrders[existingIndex], ...orderData };
    } else {
      state.shopOrders.unshift(orderData);
    }
    saveShopOrders();
    if (cloudSync && cloudSync.user && cloudSync.supabase) {
      cloudSync.upsertOrder(orderData);
    }
    return orderData;
  }

  function downloadSlipQrPassPng() {
    const orderData = saveCurrentJobSlipAsOrder();
    const receiptUrl = buildDigitalReceiptUrl(orderData);
    const offscreenQr = document.createElement('canvas');

    QRCode.toCanvas(offscreenQr, receiptUrl, {
      width: 440,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#111215', light: '#FFFFFF' }
    }).then(() => {
      const card = document.createElement('canvas');
      card.width = 640;
      card.height = 820;
      const ctx = card.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#121318';
      ctx.fillRect(0, 0, card.width, card.height);

      ctx.strokeStyle = '#D6B879';
      ctx.lineWidth = 4;
      ctx.strokeRect(20, 20, card.width - 40, card.height - 40);

      ctx.fillStyle = '#D6B879';
      ctx.font = 'bold 28px Outfit, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('YASHRAJ FRAMES STUDIO', card.width / 2, 78);

      ctx.fillStyle = '#B0B0B0';
      ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Scan for Digital Order Receipt & Studio Contact', card.width / 2, 112);

      // White card behind QR
      const qrBoxSize = 460;
      const qrX = (card.width - qrBoxSize) / 2;
      const qrY = 148;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(qrX, qrY, qrBoxSize, qrBoxSize);
      ctx.drawImage(offscreenQr, qrX + 10, qrY + 10, qrBoxSize - 20, qrBoxSize - 20);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 26px "JetBrains Mono", monospace';
      ctx.fillText(`Order #${orderData.orderNum}`, card.width / 2, 668);

      ctx.fillStyle = '#D6B879';
      ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`${orderData.customerName}  ·  Total ₹${orderData.price}`, card.width / 2, 708);

      ctx.fillStyle = '#9298A3';
      ctx.font = '400 16px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`Ready Estimate: ${orderData.delivery}`, card.width / 2, 744);
      ctx.fillText(orderData.contact?.email || DEFAULT_SHOP_CONTACT.email, card.width / 2, 774);

      const dl = document.createElement('a');
      dl.href = card.toDataURL('image/png');
      dl.download = `YashrajFrames-${orderData.orderNum}-QR.png`;
      dl.click();
      showToast(`Saved QR pass for Order #${orderData.orderNum}`);
    }).catch((err) => {
      console.error('Failed exporting QR PNG', err);
      showToast('Unable to export QR image');
    });
  }

  function openClientReceiptPortal(orderData) {
    if (!dom.clientReceiptPortal || !orderData) return;

    const status = orderData.st || orderData.status || 'in-progress';
    const statusMap = {
      'in-progress': { text: 'In Workshop', cls: 'in-progress' },
      'ready': { text: 'Ready for Pickup', cls: 'ready' },
      'delivered': { text: 'Delivered & Paid', cls: 'delivered' }
    };
    const stInfo = statusMap[status] || statusMap['in-progress'];

    if (dom.receiptPortalStatus) {
      dom.receiptPortalStatus.textContent = stInfo.text;
      dom.receiptPortalStatus.className = `receipt-status-pill ${stInfo.cls}`;
    }

    const orderNum = String(orderData.o || orderData.orderNum || 'YF-2026').replace(/^#/, '');
    const customer = orderData.n || orderData.customerName || 'Valued Customer';
    const styleName = orderData.s || orderData.styleName || 'Custom Portrait Artwork';
    const frameDetails = orderData.f || orderData.frameDetails || 'Handcrafted Studio Frame';
    const media = orderData.m || orderData.mediaLabel || 'Museum Fine Art Canvas';
    const total = Number(orderData.t ?? orderData.price ?? 0);
    const advance = Number(orderData.a ?? orderData.advance ?? 0);
    const balance = Number(orderData.b ?? orderData.balance ?? Math.max(0, total - advance));
    const delivery = orderData.e || orderData.delivery || 'Tomorrow by 6:00 PM';
    const notes = orderData.w ?? orderData.notes ?? '';
    const dateStr = orderData.d || orderData.date || '';

    const contact = {
      phone: orderData.sp || orderData.contact?.phone || getShopContactConfig().phone || '',
      email: sanitizePublicEmail(orderData.se || orderData.contact?.email || getShopContactConfig().email || DEFAULT_SHOP_CONTACT.email),
      hours: orderData.sh || orderData.contact?.hours || getShopContactConfig().hours || DEFAULT_SHOP_CONTACT.hours,
      address: orderData.sa || orderData.contact?.address || getShopContactConfig().address || DEFAULT_SHOP_CONTACT.address
    };

    if (dom.receiptPortalOrderNum) dom.receiptPortalOrderNum.textContent = `#${orderNum}`;
    if (dom.receiptPortalDate) dom.receiptPortalDate.textContent = dateStr || 'Verified Copy';
    if (dom.receiptPortalCustomer) dom.receiptPortalCustomer.textContent = customer;
    if (dom.receiptPortalStyle) dom.receiptPortalStyle.textContent = styleName;
    if (dom.receiptPortalFrame) dom.receiptPortalFrame.textContent = frameDetails;
    if (dom.receiptPortalMedia) dom.receiptPortalMedia.textContent = media;
    if (dom.receiptPortalDelivery) dom.receiptPortalDelivery.textContent = delivery;

    if (dom.receiptPortalNotesRow && dom.receiptPortalNotes) {
      if (notes && notes.trim().length > 0) {
        dom.receiptPortalNotesRow.style.display = 'flex';
        dom.receiptPortalNotes.textContent = notes;
      } else {
        dom.receiptPortalNotesRow.style.display = 'none';
      }
    }

    if (dom.receiptPortalTotal) dom.receiptPortalTotal.textContent = `₹${total.toLocaleString('en-IN')}`;
    if (dom.receiptPortalAdvance) dom.receiptPortalAdvance.textContent = `₹${advance.toLocaleString('en-IN')}`;
    if (dom.receiptPortalBalance) {
      dom.receiptPortalBalance.textContent = balance <= 0 ? '₹0 (Paid)' : `₹${balance.toLocaleString('en-IN')}`;
    }

    if (dom.receiptPortalShopPhone) {
      dom.receiptPortalShopPhone.textContent = contact.phone ? contact.phone : 'Message us via WhatsApp or Email below';
    }
    if (dom.receiptPortalShopEmail) dom.receiptPortalShopEmail.textContent = contact.email;
    if (dom.receiptPortalShopHours) dom.receiptPortalShopHours.textContent = contact.hours;
    if (dom.receiptPortalShopAddress) dom.receiptPortalShopAddress.textContent = contact.address;

    const cleanShopDigits = contact.phone.replace(/[^0-9]/g, '');
    const shopWaNumber = cleanShopDigits.length === 10 ? `91${cleanShopDigits}` : cleanShopDigits;
    const inquiryMsg = encodeURIComponent(`Hi Yashraj Frames Studio! Checking on my Order #${orderNum} (${customer} - ${frameDetails}).`);

    if (dom.btnReceiptWhatsApp) {
      dom.btnReceiptWhatsApp.href = shopWaNumber
        ? `https://wa.me/${shopWaNumber}?text=${inquiryMsg}`
        : `https://wa.me/?text=${inquiryMsg}`;
    }

    if (dom.btnReceiptCall) {
      if (cleanShopDigits.length >= 7) {
        dom.btnReceiptCall.style.display = 'inline-flex';
        dom.btnReceiptCall.href = `tel:${contact.phone.replace(/\s+/g, '')}`;
      } else {
        dom.btnReceiptCall.style.display = 'none';
      }
    }

    if (dom.btnReceiptEmail) {
      dom.btnReceiptEmail.href = `mailto:${encodeURIComponent(contact.email)}?subject=${encodeURIComponent(`Order #${orderNum} — Yashraj Frames Inquiry`)}&body=${inquiryMsg}`;
    }

    closeJobSlipModal();
    document.body.classList.add('receipt-portal-active');
    dom.clientReceiptPortal.style.display = 'block';
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function closeClientReceiptPortal() {
    document.body.classList.remove('receipt-portal-active');
    if (dom.clientReceiptPortal) dom.clientReceiptPortal.style.display = 'none';
    if (window.location.hash.startsWith('#receipt')) {
      window.history.replaceState(null, '', '#home');
      switchView('home');
    }
  }

  function checkAndOpenReceiptFromUrl() {
    const hash = window.location.hash || '';
    let token = null;
    if (hash.startsWith('#receipt')) {
      const qIdx = hash.indexOf('?');
      if (qIdx !== -1) {
        const params = new URLSearchParams(hash.slice(qIdx + 1));
        token = params.get('d') || params.get('slip');
      }
    } else if (window.location.search) {
      const searchParams = new URLSearchParams(window.location.search);
      token = searchParams.get('slip') || searchParams.get('d');
    }

    if (!token) return false;
    const decoded = decodeReceiptPayload(token);
    if (!decoded) return false;

    // Sync local workshop status if scanned on the same device
    const orderKey = String(decoded.o || decoded.orderNum || '').replace(/^#/, '');
    const localMatch = state.shopOrders.find(o => o.orderNum === orderKey);
    if (localMatch) {
      decoded.st = localMatch.status || decoded.st;
      decoded.b = localMatch.balance ?? decoded.b;
    }

    openClientReceiptPortal(decoded);
    return true;
  }

  // ==========================================================================
  // REAL CANVAS PROOF EXPORTER (MOCKUP GENERATOR)
  // ==========================================================================
  function exportCanvasMockup(download = true) {
    showToast('Rendering high-resolution proof...');
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 1. Draw Wall Surface based on state.framing.wall
    const wallType = state.framing.wall || 'studio-dark';
    if (wallType === 'living-room') {
      const grad = ctx.createLinearGradient(0, 0, 0, 1200);
      grad.addColorStop(0, '#2D3748');
      grad.addColorStop(0.7, '#1A202C');
      grad.addColorStop(1, '#171923');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1600, 1200);
    } else if (wallType === 'ivory') {
      const grad = ctx.createLinearGradient(0, 0, 0, 1200);
      grad.addColorStop(0, '#F5EDE0');
      grad.addColorStop(1, '#D8C7B0');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1600, 1200);
    } else if (wallType === 'brick') {
      ctx.fillStyle = '#221C19';
      ctx.fillRect(0, 0, 1600, 1200);
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 2;
      for (let y = 0; y < 1200; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(1600, y);
        ctx.stroke();
      }
    } else {
      const grad = ctx.createRadialGradient(800, 450, 100, 800, 450, 900);
      grad.addColorStop(0, '#1E222A');
      grad.addColorStop(1, '#08090B');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1600, 1200);
    }

    // 2. Spotlight glow
    const spot = ctx.createRadialGradient(800, 480, 50, 800, 480, 600);
    spot.addColorStop(0, 'rgba(255, 235, 190, 0.12)');
    spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, 1600, 1200);

    // 3. Compute Frame Size
    let fw = 520;
    let fh = 740;
    const size = state.framing.size || '16x24';
    if (size === '12x12' || size === '20x20') {
      fw = 620; fh = 620;
    } else if (size === '20x30' || size === '24x36') {
      fw = 540; fh = 780;
    } else if (size === '12x18') {
      fw = 500; fh = 720;
    } else if (size === '8x12') {
      fw = 460; fh = 660;
    }

    const fx = (1600 - fw) / 2;
    const fy = 160;

    // 4. Drop shadow on wall
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
    ctx.shadowBlur = 45;
    ctx.shadowOffsetX = 12;
    ctx.shadowOffsetY = 24;
    ctx.fillStyle = '#000000';
    ctx.fillRect(fx, fy, fw, fh);
    ctx.restore();

    // 5. Physical Frame Moulding
    const moulding = state.framing.moulding || 'gold';
    const borderWidth = 28;

    if (moulding === 'gold') {
      const g = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
      g.addColorStop(0, '#BF953F');
      g.addColorStop(0.25, '#FCF6BA');
      g.addColorStop(0.5, '#B38728');
      g.addColorStop(0.75, '#FBF5B7');
      g.addColorStop(1, '#AA771C');
      ctx.fillStyle = g;
    } else if (moulding === 'teak') {
      const g = ctx.createLinearGradient(fx, fy, fx, fy + fh);
      g.addColorStop(0, '#5C3826');
      g.addColorStop(0.5, '#3B2317');
      g.addColorStop(1, '#2E190E');
      ctx.fillStyle = g;
    } else if (moulding === 'silver') {
      const g = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
      g.addColorStop(0, '#C0C0C0');
      g.addColorStop(0.5, '#FFFFFF');
      g.addColorStop(1, '#8A8A8A');
      ctx.fillStyle = g;
    } else if (moulding === 'oak') {
      const g = ctx.createLinearGradient(fx, fy, fx, fy + fh);
      g.addColorStop(0, '#C19A6B');
      g.addColorStop(1, '#8B5A2B');
      ctx.fillStyle = g;
    } else if (moulding === 'acrylic') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    } else {
      ctx.fillStyle = '#111215';
    }
    ctx.fillRect(fx, fy, fw, fh);

    // Bevel highlights
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(fx + 2, fy + 2, fw - 4, fh - 4);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.strokeRect(fx + borderWidth - 2, fy + borderWidth - 2, fw - (borderWidth * 2) + 4, fh - (borderWidth * 2) + 4);

    // 6. Passe-partout Mount
    const mountType = state.framing.mount || 'offwhite';
    const mountMargin = mountType === 'none' ? 0 : 36;
    const mx = fx + borderWidth;
    const my = fy + borderWidth;
    const mw = fw - (borderWidth * 2);
    const mh = fh - (borderWidth * 2);

    if (mountMargin > 0) {
      if (mountType === 'white') ctx.fillStyle = '#F8FAFC';
      else if (mountType === 'charcoal') ctx.fillStyle = '#22252A';
      else ctx.fillStyle = '#F3EFE6';
      ctx.fillRect(mx, my, mw, mh);

      ctx.strokeStyle = 'rgba(0,0,0,0.2)';
      ctx.lineWidth = 2;
      ctx.strokeRect(mx + mountMargin, my + mountMargin, mw - (mountMargin * 2), mh - (mountMargin * 2));
    }

    // 7. Draw Image
    const imgX = mx + mountMargin;
    const imgY = my + mountMargin;
    const imgW = mw - (mountMargin * 2);
    const imgH = mh - (mountMargin * 2);

    const finishCanvas = () => {
      // Glass reflection shine
      const glass = ctx.createLinearGradient(imgX, imgY, imgX + imgW, imgY + imgH);
      glass.addColorStop(0, 'rgba(255,255,255,0.12)');
      glass.addColorStop(0.35, 'rgba(255,255,255,0.03)');
      glass.addColorStop(1, 'rgba(0,0,0,0.08)');
      ctx.fillStyle = glass;
      ctx.fillRect(imgX, imgY, imgW, imgH);

      // Watermark banner at bottom of stage
      ctx.fillStyle = 'rgba(10, 12, 16, 0.92)';
      ctx.fillRect(0, 1080, 1600, 120);
      ctx.strokeStyle = 'rgba(214, 184, 121, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 1080);
      ctx.lineTo(1600, 1080);
      ctx.stroke();

      ctx.fillStyle = '#D6B879';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('YASHRAJ FRAMES · AI STUDIO', 80, 1135);

      const sizeLabel = SIZE_NAMES[state.framing.size]?.label || '16" × 24"';
      const mLabel = MOULDING_NAMES[state.framing.moulding] || 'Royal Gold';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'normal 18px sans-serif';
      ctx.fillText(`${state.framing.title} | ${sizeLabel} ${mLabel} Frame | Price: ₹${state.framing.price}`, 80, 1165);

      ctx.fillStyle = '#9298A3';
      ctx.font = 'normal 16px sans-serif';
      ctx.fillText(`${PUBLIC_CONTACT_EMAIL} · Client Proof Mockup`, 1120, 1145);

      // Trigger download
      try {
        const dataUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = `Yashraj_Frames_${state.framing.size}_${Date.now()}.png`;
        link.href = dataUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showToast('Frame proof downloaded as PNG!');
      } catch (err) {
        showToast('Frame proof rendered!');
      }
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.drawImage(img, imgX, imgY, imgW, imgH);
      finishCanvas();
    };
    img.onerror = () => {
      ctx.fillStyle = '#23272F';
      ctx.fillRect(imgX, imgY, imgW, imgH);
      ctx.fillStyle = '#D6B879';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.framing.title, imgX + (imgW / 2), imgY + (imgH / 2));
      ctx.textAlign = 'left';
      finishCanvas();
    };
    img.src = state.framing.photoUrl;
  }

  // ==========================================================================
  // PRESET STYLE PICKER (FOR FRAMING STUDIO)
  // ==========================================================================
  function openPresetPicker() {
    if (!dom.presetPickerModal) return;
    renderPresetPicker(getAllPrompts());
    if (dom.presetPickerSearchInput) dom.presetPickerSearchInput.value = '';
    dom.presetPickerModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closePresetPicker() {
    if (!dom.presetPickerModal) return;
    dom.presetPickerModal.classList.remove('active');
    if (!state.activeModalPin && (!dom.shopJobSlipModal || !dom.shopJobSlipModal.classList.contains('active'))) {
      document.body.style.overflow = '';
    }
  }

  function renderPresetPicker(pins) {
    if (!dom.presetPickerGrid) return;
    dom.presetPickerGrid.innerHTML = '';
    pins.forEach(pin => {
      const card = document.createElement('div');
      card.className = `picker-preset-card ${pin.id === state.framing.activePinId ? 'active' : ''}`;
      const imgSrc = pin.referenceImage || pin.image || pin.thumbnail || 'assets/prompts/royal-portrait.jpg';
      card.innerHTML = `
        <img class="picker-preset-img" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(pin.title)}" />
        <div class="picker-preset-info">
          <div class="picker-preset-name">${escapeHtml(pin.title)}</div>
          <div class="picker-preset-cat">${escapeHtml(pin.category)}</div>
        </div>
      `;
      card.addEventListener('click', () => {
        openFramingStudioWithPin(pin);
        closePresetPicker();
      });
      dom.presetPickerGrid.appendChild(card);
    });
  }

  // ==========================================================================
  // ADD CUSTOM STYLE & JSON BACKUP
  // ==========================================================================
  function openAddStyleModal() {
    if (!isAdminUser()) {
      showToast('Add Style is restricted to Studio Admin');
      return;
    }
    if (!dom.addStyleModal) return;
    if (dom.addStyleForm) dom.addStyleForm.reset();
    if (dom.newStyleCustomBadgeGroup) dom.newStyleCustomBadgeGroup.style.display = 'none';
    if (dom.newStyleImagePreviewContainer) dom.newStyleImagePreviewContainer.style.display = 'none';
    if (dom.newStyleImagePreview) dom.newStyleImagePreview.src = '';
    dom.addStyleModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeAddStyleModal() {
    if (!dom.addStyleModal) return;
    dom.addStyleModal.classList.remove('active');
    document.body.style.overflow = '';
  }

  async function handleSaveCustomStyle() {
    if (!isAdminUser()) {
      showToast('Saving custom styles is restricted to Studio Admin');
      closeAddStyleModal();
      return;
    }
    const title = dom.txtNewStyleTitle ? dom.txtNewStyleTitle.value.trim() : '';
    const category = dom.selNewStyleCategory ? dom.selNewStyleCategory.value : 'Other';
    const aspectRatio = dom.selNewStyleAspect ? dom.selNewStyleAspect.value : '2:3';
    const prompt = dom.txtNewStylePrompt ? dom.txtNewStylePrompt.value.trim() : '';
    const desc = dom.txtNewStyleDescription ? dom.txtNewStyleDescription.value.trim() : '';
    const tagsRaw = dom.txtNewStyleTags ? dom.txtNewStyleTags.value.trim() : '';
    const tags = tagsRaw ? tagsRaw.split(',').map(t => t.trim()).filter(Boolean) : [category.toLowerCase()];

    let initialBadge = null;
    const presetBadgeVal = dom.selNewStyleBadgePreset ? dom.selNewStyleBadgePreset.value : '';
    if (presetBadgeVal === '__custom__') {
      initialBadge = normalizePinBadgeEntry({
        label: dom.txtNewStyleBadgeCustom ? dom.txtNewStyleBadgeCustom.value : '',
        tone: dom.selNewStyleBadgeTone ? dom.selNewStyleBadgeTone.value : 'amazon'
      });
    } else if (presetBadgeVal && presetBadgeVal.includes('|')) {
      const [bLabel, bTone] = presetBadgeVal.split('|');
      initialBadge = normalizePinBadgeEntry({ label: bLabel, tone: bTone });
    }

    let image = 'assets/prompts/01.jpeg';
    if (dom.newStyleImagePreview && dom.newStyleImagePreview.src && dom.newStyleImagePreview.src.startsWith('data:')) {
      image = dom.newStyleImagePreview.src;
    } else if (dom.txtNewStyleImageUrl && dom.txtNewStyleImageUrl.value.trim()) {
      image = dom.txtNewStyleImageUrl.value.trim();
    }

    if (!title) {
      showToast('Please enter a Style Name');
      return;
    }
    if (!prompt) {
      showToast('Please enter the AI prompt instructions');
      return;
    }

    const plan = cloudSync.getActivePlanMeta();
    if (cloudSync.user && state.customStyles.length >= plan.styleLimit) {
      showToast(`Reached ${plan.name} limit (${plan.styleLimit} styles). Upgrade in Account & Plan.`);
      closeAddStyleModal();
      openAccountPlanModal();
      return;
    }

    const uniqueNumericId = Date.now() * 100 + Math.floor(Math.random() * 100);
    const newStyle = {
      id: uniqueNumericId,
      title,
      category,
      aspectRatio,
      prompt,
      referenceImage: image,
      thumbnail: image,
      image,
      description: desc || `${category} style photography with studio lighting`,
      tags,
      isCustom: true,
      createdAt: new Date().toISOString()
    };

    state.customStyles.unshift(newStyle);
    saveCustomStyles();
    if (initialBadge) {
      state.pinBadges[String(uniqueNumericId)] = initialBadge;
      savePinBadgesToLocal();
    }
    closeAddStyleModal();
    refreshCurrentView();

    if (cloudSync.user) {
      const res = await cloudSync.upsertStyle(newStyle);
      if (initialBadge) {
        await cloudSync.savePinBadge({
          pinId: uniqueNumericId,
          label: initialBadge.label,
          tone: initialBadge.tone
        });
      }
      showToast(res.synced ? `Published "${title}" to all studio users!` : `Saved "${title}" locally (cloud sync retry queued)`);
    } else {
      showToast(`Saved "${title}" locally! Sign in to publish across all users.`);
    }
  }

  async function deleteCustomStyle(pinId) {
    if (!isAdminUser()) {
      showToast('Deleting custom styles is restricted to Studio Admin');
      return;
    }
    const id = Number(pinId);
    const target = state.customStyles.find(s => Number(s.id) === id);
    if (!target) return;

    state.customStyles = state.customStyles.filter(s => Number(s.id) !== id);
    saveCustomStyles();
    closePinModal();
    refreshCurrentView();

    if (cloudSync.user) {
      await cloudSync.deleteStyle(id);
      showToast(`Deleted "${target.title}" across all studio users`);
    } else {
      showToast(`Deleted "${target.title}"`);
    }
  }

  function exportCustomStylesJson() {
    if (!isAdminUser()) {
      showToast('Exporting custom styles is restricted to Studio Admin');
      return;
    }
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state.customStyles, null, 2));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute("href", dataStr);
    dlAnchorElem.setAttribute("download", `yashraj_frames_custom_styles_${Date.now()}.json`);
    dlAnchorElem.click();
    showToast('Styles exported to JSON!');
  }

  function importCustomStylesJson(file) {
    if (!isAdminUser()) {
      showToast('Importing custom styles is restricted to Studio Admin');
      return;
    }
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const imported = JSON.parse(e.target.result);
        if (Array.isArray(imported)) {
          const existingIds = new Set(state.customStyles.map(s => Number(s.id)));
          const added = [];
          imported.forEach(item => {
            if (!existingIds.has(Number(item.id))) {
              const normalized = { ...item, id: Number(item.id) || (Date.now() * 100 + Math.floor(Math.random() * 100)), isCustom: true };
              state.customStyles.unshift(normalized);
              added.push(normalized);
            }
          });
          saveCustomStyles();
          refreshCurrentView();
          closeAddStyleModal();
          if (added.length > 0 && cloudSync.user) {
            await cloudSync.upsertStylesBatch(added);
          }
          showToast(`Imported ${added.length} styles successfully!`);
        } else {
          showToast('Invalid backup file format');
        }
      } catch (err) {
        showToast('Error reading JSON backup file');
      }
    };
    reader.readAsText(file);
  }

  // ==========================================================================
  // SHOP ORDERS TRACKER & WORKSHOP SLIPS CRM
  // ==========================================================================
  function openShopOrdersModal() {
    if (!dom.shopOrdersModal) return;
    renderShopOrders();
    dom.shopOrdersModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeShopOrdersModal() {
    if (!dom.shopOrdersModal) return;
    dom.shopOrdersModal.classList.remove('active');
    document.body.style.overflow = '';
  }

  function renderShopOrders() {
    if (!dom.ordersListGrid || !dom.ordersEmptyState) return;
    const filter = state.ordersFilter || 'all';

    const allCount = state.shopOrders.length;
    const progCount = state.shopOrders.filter(o => o.status === 'in-progress').length;
    const readyCount = state.shopOrders.filter(o => o.status === 'ready').length;
    const delivCount = state.shopOrders.filter(o => o.status === 'delivered').length;

    if (dom.cntOrderAll) dom.cntOrderAll.textContent = allCount;
    if (dom.cntOrderProgress) dom.cntOrderProgress.textContent = progCount;
    if (dom.cntOrderReady) dom.cntOrderReady.textContent = readyCount;
    if (dom.cntOrderDelivered) dom.cntOrderDelivered.textContent = delivCount;

    const pendingBalance = state.shopOrders.filter(o => o.status !== 'delivered').reduce((sum, o) => sum + (o.balance || 0), 0);
    if (dom.shopOrdersStatsSummary) {
      dom.shopOrdersStatsSummary.innerHTML = `
        <div style="font-size: 0.8rem; color: var(--text-secondary); text-align: right;">
          <span>Active Orders: <strong>${progCount + readyCount}</strong></span> · 
          <span>Pending Balance: <strong style="color: var(--accent-gold);">₹${pendingBalance}</strong></span>
        </div>
      `;
    }

    const filtered = state.shopOrders.filter(o => {
      if (filter === 'all') return true;
      return o.status === filter;
    });

    if (filtered.length === 0) {
      dom.ordersEmptyState.style.display = 'flex';
      dom.ordersListGrid.style.display = 'none';
      return;
    }

    dom.ordersEmptyState.style.display = 'none';
    dom.ordersListGrid.style.display = 'grid';
    dom.ordersListGrid.innerHTML = '';

    filtered.forEach(order => {
      const card = document.createElement('div');
      card.className = 'order-card-item';
      
      const statusLabel = order.status === 'ready' 
        ? 'Ready for Pickup' 
        : (order.status === 'delivered' ? 'Delivered & Paid' : 'In Workshop');

      card.innerHTML = `
        <div class="order-item-left">
          <img class="order-item-thumb" src="${escapeHtml(order.photoUrl || 'assets/prompts/01.jpeg')}" alt="Thumb" />
          <div class="order-info-col">
            <h4>${escapeHtml(order.customerName)} (${escapeHtml(order.orderNum)})</h4>
            <div class="order-sub-meta">
              <span>📞 ${escapeHtml(order.customerPhone || 'Not provided')}</span> · 
              <span>🖼️ ${escapeHtml(order.frameDetails)}</span> · 
              <span>⏰ ${escapeHtml(order.delivery)}</span>
            </div>
            <div class="order-price-pill">
              Total: ₹${order.price} | Advance: ₹${order.advance} | Balance: ₹${order.balance}
            </div>
          </div>
        </div>
        <div class="order-item-right">
          <span class="order-status-badge ${order.status}">${statusLabel}</span>
          <button type="button" class="btn-order-action qr-order-btn" data-order="${order.orderNum}" title="Open QR Pass &amp; Digital Receipt">
            <svg style="width: 13px; height: 13px; display: inline-block; vertical-align: -2px; margin-right: 4px;"><use href="#icon-qr"></use></svg>
            QR Pass
          </button>
          ${order.status === 'in-progress' ? `
            <button type="button" class="btn-order-action mark-ready-btn" data-order="${order.orderNum}">Mark Ready</button>
          ` : ''}
          ${order.status === 'ready' ? `
            <button type="button" class="btn-order-action ready-wa wa-alert-btn" data-order="${order.orderNum}">
              <svg style="width: 14px; height: 14px; display: inline-block; vertical-align: -2px; margin-right: 4px;"><use href="#icon-whatsapp"></use></svg>
              WhatsApp Ready Alert
            </button>
            <button type="button" class="btn-order-action mark-delivered-btn" data-order="${order.orderNum}">Mark Delivered</button>
          ` : ''}
          ${order.status === 'delivered' ? `
            <button type="button" class="btn-order-action reopen-order-btn" data-order="${order.orderNum}">Re-open</button>
          ` : ''}
        </div>
      `;

      dom.ordersListGrid.appendChild(card);
    });

    dom.ordersListGrid.querySelectorAll('.qr-order-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const num = btn.getAttribute('data-order');
        const order = state.shopOrders.find(o => o.orderNum === num);
        if (order) {
          closeShopOrdersModal();
          openJobSlipModal(order);
        }
      });
    });

    dom.ordersListGrid.querySelectorAll('.mark-ready-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const num = btn.getAttribute('data-order');
        updateOrderStatus(num, 'ready');
      });
    });

    dom.ordersListGrid.querySelectorAll('.mark-delivered-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const num = btn.getAttribute('data-order');
        updateOrderStatus(num, 'delivered');
      });
    });

    dom.ordersListGrid.querySelectorAll('.reopen-order-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const num = btn.getAttribute('data-order');
        updateOrderStatus(num, 'in-progress');
      });
    });

    dom.ordersListGrid.querySelectorAll('.wa-alert-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const num = btn.getAttribute('data-order');
        const order = state.shopOrders.find(o => o.orderNum === num);
        if (order) sendWhatsAppPickupAlert(order);
      });
    });
  }

  function updateOrderStatus(orderNum, newStatus) {
    const order = state.shopOrders.find(o => o.orderNum === orderNum);
    if (order) {
      order.status = newStatus;
      if (newStatus === 'delivered') {
        order.balance = 0;
      }
      saveShopOrders();
      if (cloudSync && cloudSync.user && cloudSync.supabase) {
        cloudSync.upsertOrder(order);
      }
      renderShopOrders();
      showToast(`Order #${orderNum} marked as ${newStatus}!`);
    }
  }

  function sendWhatsAppPickupAlert(order) {
    const rawPhone = (order.customerPhone || '').replace(/[^0-9]/g, '');
    const phone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
    const msg = encodeURIComponent(`🎉 *YASHRAJ FRAMES — ORDER READY FOR PICKUP!*
----------------------------------------
Dear *${order.customerName}*,
Your custom handcrafted photo frame is now ready for collection!

*Order No:* ${order.orderNum}
*Artwork:* ${order.styleName}
*Frame Details:* ${order.frameDetails}
*Balance Due on Collection:* ₹${order.balance}
----------------------------------------
📍 *Yashraj Frames Studio*
Looking forward to welcoming you! Thank you.`);

    let waUrl = `https://wa.me/?text=${msg}`;
    if (phone && phone.length >= 10) {
      waUrl = `https://wa.me/${phone}?text=${msg}`;
    }
    openExternalUrl(waUrl);
    showToast('Sending WhatsApp Pickup Alert...');
  }

  // ==========================================================================
  // AUTO-FILL PROMPT PLACEHOLDERS + SMART PROMPT MIXER
  // ==========================================================================
  function detectPromptPlaceholders(rawPrompt) {
    const clean = cleanPromptForAi(rawPrompt || '');
    const fields = [];
    const matchedPatterns = [];

    const hasYourName = /\[YOUR\s+NAME\]|\bYOUR\s+NAME\b|\[NAME\s*1\]|\[NAME\]/i.test(clean);
    const hasName2 = /\[NAME\s*2\]|\[PARTNER\s+NAME\]/i.test(clean);
    const hasLastName = /\[YOUR\s+LAST\s+NAME\]|\[LAST\s+NAME\]|\bYOUR\s+LAST\s+NAME\b/i.test(clean);
    const hasDateBracket = /\[DATE\]|\[BIRTH\s*DATE\]/i.test(clean);
    const hasYearToken = /year\s+indicator\s+"2003"|\[YEAR\]|\[BIRTH\s*YEAR\]/i.test(clean);
    const hasMonthToken = /month\s+number\s+"04"|\[MONTH\]|\[DAY\]/i.test(clean);
    const hasAgeToken = /\[AGE\]|\[MILESTONE\]|"\d+(?:ST|ND|RD|TH)\s+BIRTHDAY"|number\s+"1"\s+shaped/i.test(clean);
    const mentionsNameProse = /\b(?:name\s+and\s+date|custom\s+name)\b/i.test(clean);

    if (hasYourName || mentionsNameProse) {
      fields.push({
        key: 'name1',
        label: hasName2 ? 'First Partner Name' : 'Subject Name',
        tokenHint: hasName2 ? '[NAME 1]' : (clean.includes('[YOUR NAME]') ? '[YOUR NAME]' : (hasYourName ? 'YOUR NAME' : 'Name')),
        placeholder: hasName2 ? 'e.g., Aarav' : 'e.g., Rohan / Divya',
        detected: true
      });
      if (hasYourName) {
        matchedPatterns.push(/\[YOUR\s+NAME\]/gi, /\bYOUR\s+NAME\b/gi, /\[NAME\s*1\]/gi, /\[NAME\]/gi);
      }
    }

    if (hasLastName) {
      fields.push({
        key: 'lastName',
        label: 'Last Name / Signature',
        tokenHint: '[YOUR LAST NAME]',
        placeholder: 'e.g., Sharma',
        detected: true
      });
      matchedPatterns.push(/\[YOUR\s+LAST\s+NAME\]/gi, /\[LAST\s+NAME\]/gi, /\bYOUR\s+LAST\s+NAME\b/gi);
    }

    if (hasName2) {
      fields.push({
        key: 'name2',
        label: 'Second Partner Name',
        tokenHint: '[NAME 2]',
        placeholder: 'e.g., Meera',
        detected: true
      });
      matchedPatterns.push(/\[NAME\s*2\]/gi, /\[PARTNER\s+NAME\]/gi);
    }

    if (hasDateBracket || hasYearToken || mentionsNameProse) {
      fields.push({
        key: 'dateOrYear',
        label: hasYearToken && !hasDateBracket ? 'Birth Year' : 'Date / Birth Year',
        tokenHint: hasDateBracket ? '[DATE]' : (hasYearToken ? '"2003"' : 'Date'),
        placeholder: hasYearToken && !hasDateBracket ? 'e.g., 2001' : 'e.g., 14 Feb 2026',
        detected: true
      });
      if (hasDateBracket) matchedPatterns.push(/\[DATE\]/gi, /\[BIRTH\s*DATE\]/gi);
      if (hasYearToken) matchedPatterns.push(/year\s+indicator\s+"2003"/gi, /\[YEAR\]/gi, /\[BIRTH\s*YEAR\]/gi);
    }

    if (hasMonthToken) {
      fields.push({
        key: 'monthOrDay',
        label: 'Month / Day',
        tokenHint: 'Month "04"',
        placeholder: 'e.g., 08 or 15 Aug',
        detected: true
      });
      matchedPatterns.push(/month\s+number\s+"04"/gi, /\[MONTH\]/gi, /\[DAY\]/gi);
    }

    if (hasAgeToken) {
      fields.push({
        key: 'age',
        label: 'Age / Milestone',
        tokenHint: 'Milestone',
        placeholder: 'e.g., 5th or 25',
        detected: true
      });
      matchedPatterns.push(/\[AGE\]/gi, /\[MILESTONE\]/gi, /"\d+(?:ST|ND|RD|TH)\s+BIRTHDAY"/gi);
    }

    // Discover any extra custom uppercase [TOKEN] placeholders in Admin styles
    const bracketMatches = clean.match(/\[[A-Z0-9 _-]{2,28}\]/g) || [];
    const handledBrackets = new Set([
      '[YOUR NAME]', '[YOUR LAST NAME]', '[LAST NAME]', '[NAME 1]', '[NAME 2]', '[NAME]',
      '[PARTNER NAME]', '[DATE]', '[BIRTH DATE]', '[YEAR]', '[BIRTH YEAR]', '[MONTH]',
      '[DAY]', '[AGE]', '[MILESTONE]', '[CUSTOM TEXT]', '[SUBTITLE]'
    ]);
    const seenExtra = new Set();
    for (const token of bracketMatches) {
      const upper = token.toUpperCase();
      if (handledBrackets.has(upper) || seenExtra.has(upper)) continue;
      seenExtra.add(upper);
      const slug = `extra_${upper.replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').toLowerCase()}`;
      const pretty = upper.slice(1, -1).toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
      fields.push({
        key: slug,
        label: pretty,
        tokenHint: token,
        placeholder: `Enter ${pretty}...`,
        rawToken: token,
        detected: true
      });
    }

    const detectedCount = fields.length;

    // Ensure common fields exist even on general styles when user wants quick personalization
    if (!fields.some(f => f.key === 'name1')) {
      fields.push({
        key: 'name1',
        label: 'Subject Name (Optional)',
        tokenHint: 'Appends',
        placeholder: 'e.g., Aarav',
        detected: false
      });
    }
    if (!fields.some(f => f.key === 'dateOrYear')) {
      fields.push({
        key: 'dateOrYear',
        label: 'Date / Year (Optional)',
        tokenHint: 'Appends',
        placeholder: 'e.g., 14 Feb 2026',
        detected: false
      });
    }
    if (!fields.some(f => f.key === 'age')) {
      fields.push({
        key: 'age',
        label: 'Age (Optional)',
        tokenHint: 'Appends',
        placeholder: 'e.g., 25th',
        detected: false
      });
    }
    fields.push({
      key: 'customText',
      label: 'Custom Text / Subtitle',
      tokenHint: '[CUSTOM TEXT]',
      placeholder: 'Optional poster headline, wish, or tagline...',
      fullWidth: true,
      detected: /\[CUSTOM\s*TEXT\]|\[SUBTITLE\]/i.test(clean)
    });

    return {
      fields,
      detectedCount,
      hasDetectedPlaceholders: detectedCount > 0,
      matchedPatterns
    };
  }

  function formatAgeOrdinal(rawVal) {
    const trimmed = String(rawVal || '').trim();
    if (!/^\d+$/.test(trimmed)) return trimmed.toUpperCase();
    const num = Number(trimmed);
    const mod100 = num % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${num}TH`;
    const mod10 = num % 10;
    if (mod10 === 1) return `${num}ST`;
    if (mod10 === 2) return `${num}ND`;
    if (mod10 === 3) return `${num}RD`;
    return `${num}TH`;
  }

  function applyPromptVariablesToText(rawPrompt, vars = {}, meta = null) {
    let p = cleanPromptForAi(rawPrompt || '');
    const parsedMeta = meta || detectPromptPlaceholders(p);
    const activeReplacements = [];
    const extraLines = [];

    const name1 = String(vars.name1 || '').trim();
    const lastName = String(vars.lastName || '').trim();
    const name2 = String(vars.name2 || '').trim();
    const dateOrYear = String(vars.dateOrYear || '').trim();
    const monthOrDay = String(vars.monthOrDay || '').trim();
    const age = String(vars.age || '').trim();
    const customText = String(vars.customText || '').trim();

    if (name1) {
      let replaced = false;
      const reList = [/\[YOUR\s+NAME\]/gi, /\bYOUR\s+NAME\b/gi, /\[NAME\s*1\]/gi, /\[NAME\]/gi];
      for (const re of reList) {
        if (re.test(p)) {
          p = p.replace(re, name1);
          replaced = true;
        }
      }
      if (replaced) activeReplacements.push(name1);
      else extraLines.push(`Subject Name: "${name1}"`);
    }

    if (lastName) {
      let replaced = false;
      const reList = [/\[YOUR\s+LAST\s+NAME\]/gi, /\[LAST\s+NAME\]/gi, /\bYOUR\s+LAST\s+NAME\b/gi];
      for (const re of reList) {
        if (re.test(p)) {
          p = p.replace(re, lastName);
          replaced = true;
        }
      }
      if (replaced) activeReplacements.push(lastName);
      else extraLines.push(`Last Name: "${lastName}"`);
    }

    if (name2) {
      let replaced = false;
      const reList = [/\[NAME\s*2\]/gi, /\[PARTNER\s+NAME\]/gi];
      for (const re of reList) {
        if (re.test(p)) {
          p = p.replace(re, name2);
          replaced = true;
        }
      }
      if (replaced) activeReplacements.push(name2);
      else extraLines.push(`Partner Name: "${name2}"`);
    }

    if (dateOrYear) {
      let replaced = false;
      if (/\[DATE\]|\[BIRTH\s*DATE\]|\[YEAR\]|\[BIRTH\s*YEAR\]/i.test(p)) {
        p = p.replace(/\[DATE\]|\[BIRTH\s*DATE\]|\[YEAR\]|\[BIRTH\s*YEAR\]/gi, dateOrYear);
        replaced = true;
      }
      if (/year\s+indicator\s+"2003"/i.test(p)) {
        p = p.replace(/(year\s+indicator\s+)"2003"/gi, `$1"${dateOrYear}"`);
        replaced = true;
      }
      if (replaced) activeReplacements.push(dateOrYear);
      else extraLines.push(`Date / Year: "${dateOrYear}"`);
    }

    if (monthOrDay) {
      let replaced = false;
      if (/month\s+number\s+"04"/i.test(p)) {
        p = p.replace(/(month\s+number\s+)"04"/gi, `$1"${monthOrDay}"`);
        replaced = true;
      }
      if (/\[MONTH\]|\[DAY\]/i.test(p)) {
        p = p.replace(/\[MONTH\]|\[DAY\]/gi, monthOrDay);
        replaced = true;
      }
      if (replaced) activeReplacements.push(monthOrDay);
      else extraLines.push(`Month / Day: "${monthOrDay}"`);
    }

    if (age) {
      let replaced = false;
      if (/\[AGE\]|\[MILESTONE\]/i.test(p)) {
        p = p.replace(/\[AGE\]|\[MILESTONE\]/gi, age);
        replaced = true;
      }
      if (/"\d+(?:ST|ND|RD|TH)\s+BIRTHDAY"/i.test(p)) {
        const ord = formatAgeOrdinal(age);
        p = p.replace(/"\d+(?:ST|ND|RD|TH)\s+BIRTHDAY"/gi, `"${ord} BIRTHDAY"`);
        replaced = true;
        activeReplacements.push(`${ord} BIRTHDAY`);
      } else if (/number\s+"1"\s+shaped/i.test(p)) {
        const numOnly = age.replace(/[^\d]/g, '') || age;
        p = p.replace(/(number\s+)"1"(\s+shaped)/gi, `$1"${numOnly}"$2`);
        replaced = true;
        activeReplacements.push(`"${numOnly}"`);
      } else if (replaced) {
        activeReplacements.push(age);
      }
      if (!replaced) extraLines.push(`Age / Milestone: "${age}"`);
    }

    for (const field of parsedMeta.fields) {
      if (!field.rawToken) continue;
      const val = String(vars[field.key] || '').trim();
      if (!val) continue;
      const escaped = field.rawToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(escaped, 'gi');
      if (re.test(p)) {
        p = p.replace(re, val);
        activeReplacements.push(val);
      }
    }

    if (customText) {
      let replaced = false;
      if (/\[CUSTOM\s*TEXT\]|\[SUBTITLE\]/i.test(p)) {
        p = p.replace(/\[CUSTOM\s*TEXT\]|\[SUBTITLE\]/gi, customText);
        replaced = true;
      }
      if (replaced) activeReplacements.push(customText);
      else extraLines.push(`Custom Typography / Text: "${customText}"`);
    }

    if (extraLines.length > 0) {
      const note = `[Client Personalization — ${extraLines.join(' · ')}]`;
      p += `\n${note}`;
      activeReplacements.push(note);
    }

    return { text: p, activeReplacements };
  }

  function renderHighlightedPromptPreview(el, plainPrompt, activeReplacements = []) {
    if (!el) return;
    const text = String(plainPrompt || '');
    const spans = [];

    const uniqueFilled = Array.from(new Set((activeReplacements || []).filter(Boolean)))
      .sort((a, b) => b.length - a.length);

    for (const val of uniqueFilled) {
      const escapedVal = val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!escapedVal) continue;
      const prefix = /^\w/.test(val) ? '(?<![A-Za-z0-9_])' : '';
      const suffix = /\w$/.test(val) ? '(?![A-Za-z0-9_])' : '';
      const re = new RegExp(`${prefix}${escapedVal}${suffix}`, 'g');
      let m;
      while ((m = re.exec(text)) !== null) {
        if (m[0].length === 0) break;
        spans.push({ start: m.index, end: m.index + m[0].length, kind: 'filled', priority: 2 });
      }
    }

    const pendingTokenPatterns = [
      /\[(?:YOUR\s+NAME|YOUR\s+LAST\s+NAME|LAST\s+NAME|NAME\s*1|NAME\s*2|NAME|PARTNER\s+NAME|DATE|BIRTH\s*DATE|YEAR|BIRTH\s*YEAR|MONTH|DAY|AGE|MILESTONE|CUSTOM\s*TEXT|SUBTITLE)\]/gi,
      /\[[A-Z0-9][A-Z0-9 _-]{1,26}[A-Z0-9]\]/g,
      /\bYOUR\s+NAME\b/gi,
      /\bYOUR\s+LAST\s+NAME\b/gi
    ];
    for (const re of pendingTokenPatterns) {
      let m;
      while ((m = re.exec(text)) !== null) {
        if (m[0].length === 0) break;
        spans.push({ start: m.index, end: m.index + m[0].length, kind: 'pending', priority: 1 });
      }
    }

    spans.sort((a, b) => a.start - b.start || b.priority - a.priority || (b.end - b.start) - (a.end - a.start));

    let html = '';
    let cursor = 0;
    for (const seg of spans) {
      if (seg.start < cursor) continue;
      if (seg.start > cursor) {
        html += escapeHtml(text.slice(cursor, seg.start));
      }
      const cls = seg.kind === 'filled' ? 'prompt-token-filled' : 'prompt-token-pending';
      html += `<span class="${cls}">${escapeHtml(text.slice(seg.start, seg.end))}</span>`;
      cursor = seg.end;
    }
    if (cursor < text.length) {
      html += escapeHtml(text.slice(cursor));
    }

    el.innerHTML = html;
  }

  function syncPromptVarsCardUI(meta) {
    if (!dom.modalVarsCard || !dom.modalVarsBody || !dom.btnModalVarsToggle || !dom.lblModalVarsBadge) return;
    const isExpanded = Boolean(state.promptVarsExpanded);
    dom.modalVarsBody.style.display = isExpanded ? 'block' : 'none';
    dom.btnModalVarsToggle.textContent = isExpanded ? 'Hide' : 'Personalize';
    dom.btnModalVarsToggle.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');

    const filledCount = Object.values(state.promptVars || {}).filter(v => String(v || '').trim().length > 0).length;
    if (filledCount > 0) {
      dom.lblModalVarsBadge.textContent = `${filledCount} field${filledCount === 1 ? '' : 's'} applied`;
    } else if (meta && meta.hasDetectedPlaceholders) {
      dom.lblModalVarsBadge.textContent = `${meta.detectedCount} placeholder${meta.detectedCount === 1 ? '' : 's'} detected`;
    } else {
      dom.lblModalVarsBadge.textContent = 'Optional client text';
    }
    if (dom.btnModalVarsClear) {
      dom.btnModalVarsClear.style.display = filledCount > 0 ? 'inline-flex' : 'none';
    }
  }

  function renderPromptVarsPanel(pin) {
    if (!dom.modalVarsCard || !dom.modalVarsGrid || !pin) return;
    const meta = detectPromptPlaceholders(pin.prompt);
    state.promptVarsExpanded = meta.hasDetectedPlaceholders;

    dom.modalVarsGrid.innerHTML = meta.fields.map(field => {
      const val = state.promptVars[field.key] || '';
      return `
        <div class="modal-var-field ${field.fullWidth ? 'is-full' : ''}">
          <div class="modal-var-label-row">
            <label class="modal-var-label" for="modalVar_${escapeHtml(field.key)}">${escapeHtml(field.label)}</label>
            <span class="modal-var-tag">${escapeHtml(field.tokenHint)}</span>
          </div>
          <input
            type="text"
            id="modalVar_${escapeHtml(field.key)}"
            class="modal-var-input ${val.trim() ? 'has-value' : ''}"
            data-var-key="${escapeHtml(field.key)}"
            placeholder="${escapeHtml(field.placeholder)}"
            value="${escapeHtml(val)}"
            autocomplete="off"
          />
        </div>
      `;
    }).join('');

    syncPromptVarsCardUI(meta);
  }

  function getCustomizedPromptResult(pin) {
    if (!pin) return { text: '', activeReplacements: [] };
    const { text: baseWithVars, activeReplacements } = applyPromptVariablesToText(pin.prompt, state.promptVars);
    let p = baseWithVars;
    const { subject, ratio, light, engine } = state.customizer;

    if (subject === 'bride-groom' || subject === 'couple') {
      p = `[Subject Focus: Indian Bride & Groom couple in traditional wedding attire] ` + p;
    } else if (subject === 'bride') {
      p = `[Subject Focus: Indian bridal portrait in traditional embroidered lehenga & heritage jewelry] ` + p;
    } else if (subject === 'groom') {
      p = `[Subject Focus: Royal Indian groom portrait in tailored sherwani styling] ` + p;
    } else if (subject === 'grandparents') {
      p = `[Subject Focus: Dignified elder family portrait with warm respectful lighting] ` + p;
    } else if (subject === 'solo-portrait') {
      p = `[Subject Focus: Close-up solo artistic portrait, intense eye contact] ` + p;
    } else if (subject === 'family') {
      p = `[Subject Focus: Indian royal family group portrait, heritage setting] ` + p;
    } else if (subject === 'baby') {
      p = `[Subject Focus: Adorable Indian baby photo shoot, cute props, soft pastel tones] ` + p;
    }

    if (light === 'sunset') {
      p += `\n[Lighting: Golden hour warm amber sunset backlighting, atmospheric volumetric dust motes]`;
    } else if (light === 'royal-gold') {
      p += `\n[Lighting: Warm studio key light with rich royal champagne-gold highlights]`;
    } else if (light === 'chiaroscuro' || light === 'rembrandt') {
      p += `\n[Lighting: Rembrandt directional studio spotlight, cinematic chiaroscuro shadows]`;
    } else if (light === 'rim') {
      p += `\n[Lighting: High-contrast dramatic rim lighting highlighting silhouettes, dark moody background]`;
    } else if (light === 'candle') {
      p += `\n[Lighting: Warm flickering candlelight illumination, soft royal palace night mood]`;
    }

    if (ratio === '2:3') p += ` --ar 2:3`;
    else if (ratio === '4:5') p += ` --ar 4:5`;
    else if (ratio === '1:1') p += ` --ar 1:1`;
    else if (ratio === '16:9') p += ` --ar 16:9`;
    else if (ratio === '3:4') p += ` --ar 3:4`;

    if (engine === 'midjourney' || engine === 'mj6') p += ` --v 6.1 --style raw`;
    else if (engine === 'flux') p += ` [Optimized for Flux.1 Pro fine-grain photorealism]`;
    else if (engine === 'sdxl') p += ` [Optimized for SDXL, 8k masterpiece, photorealistic]`;

    return { text: p, activeReplacements };
  }

  function getCustomizedPrompt(pin) {
    return getCustomizedPromptResult(pin).text;
  }

  function updateCustomizedPromptDisplay() {
    if (!state.activeModalPin) return;
    const trial = getFreeTrialState();
    const isTrialProtected = !trial.isPaid && !state.trialUnlockedPinIds.has(Number(state.activeModalPin.id));
    if (isTrialProtected) {
      if (dom.modalPromptCounts) {
        dom.modalPromptCounts.textContent = `Free Trial · ${trial.remaining}/${trial.limit} left`;
      }
      syncPromptVarsCardUI(detectPromptPlaceholders(state.activeModalPin.prompt));
      return;
    }
    const { text: customized, activeReplacements } = getCustomizedPromptResult(state.activeModalPin);
    if (dom.modalPromptText) {
      renderHighlightedPromptPreview(dom.modalPromptText, customized, activeReplacements);
    }
    if (dom.modalPromptCounts) {
      const words = customized.trim().split(/\s+/).filter(Boolean).length;
      dom.modalPromptCounts.textContent = `${words} words · ${customized.length} characters`;
    }
    syncPromptVarsCardUI(detectPromptPlaceholders(state.activeModalPin.prompt));
  }

  // ==========================================================================
  // INTERACTIVE BEFORE / AFTER SLIDER
  // ==========================================================================
  function toggleBeforeAfter() {
    state.isBeforeAfterActive = !state.isBeforeAfterActive;
    if (dom.modalBeforeAfterOverlay) {
      dom.modalBeforeAfterOverlay.classList.toggle('active', state.isBeforeAfterActive);
    }
    if (dom.lblModalBeforeAfter) {
      dom.lblModalBeforeAfter.textContent = state.isBeforeAfterActive ? 'Exit Split' : 'Before / After';
    }
    if (state.isBeforeAfterActive && state.activeModalPin && dom.modalBeforeImg) {
      const imgSrc = state.activeModalPin.referenceImage || state.activeModalPin.image || state.activeModalPin.thumbnail;
      dom.modalBeforeImg.src = imgSrc;
      setSplitPosition(50);
    }
  }

  function setSplitPosition(pct) {
    const clamped = Math.max(5, Math.min(95, pct));
    if (dom.modalBeforeClipped) dom.modalBeforeClipped.style.width = `${clamped}%`;
    if (dom.modalSplitDivider) dom.modalSplitDivider.style.left = `${clamped}%`;
  }

  // ==========================================================================
  // NAVIGATION & VIEW SWITCHING
  // ==========================================================================
  function switchView(viewName) {
    // Normalise view names
    let normalized = viewName;
    if (normalized === 'explore') normalized = 'home';

    // Strict email guard for Admin Console (only yashrajart1999@gmail.com)
    if (normalized === 'admin' && !isAdminUser()) {
      normalized = 'home';
    }

    state.currentView = normalized;

    // Header pills
    dom.headerNavPills.forEach(pill => {
      const v = pill.getAttribute('data-view');
      if (v === normalized || (normalized === 'home' && v === 'home')) {
        pill.classList.add('active');
      } else {
        pill.classList.remove('active');
      }
    });

    if (dom.btnHeaderAdmin) {
      dom.btnHeaderAdmin.classList.toggle('active', normalized === 'admin');
    }

    // Mobile nav
    dom.mobileNavItems.forEach(item => {
      const v = item.getAttribute('data-view');
      if (v === normalized) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });

    // Sections
    dom.viewSections.forEach(section => {
      if (section.id === `view-${normalized}`) {
        section.classList.add('active');
      } else {
        section.classList.remove('active');
      }
    });

    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Render targeted view
    renderView(normalized);

    // Update URL hash while keeping any active query params (e.g. ?pin=...)
    if (window.location.hash !== `#${normalized}`) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search || ''}#${normalized}`);
    }
  }

  function updateCounters() {
    const favCount = state.favorites.size;
    const recCount = state.recentIds.length;

    if (dom.badgeSavedCount) {
      dom.badgeSavedCount.textContent = favCount;
      dom.badgeSavedCount.style.display = favCount > 0 ? 'flex' : 'none';
    }
    if (dom.badgeRecentCount) {
      dom.badgeRecentCount.textContent = recCount;
      dom.badgeRecentCount.style.display = recCount > 0 ? 'flex' : 'none';
    }
    if (dom.profileSavedCount) dom.profileSavedCount.textContent = favCount;
    if (dom.profileHistoryCount) dom.profileHistoryCount.textContent = recCount;
    if (dom.mobSheetRecentCount) dom.mobSheetRecentCount.textContent = recCount;
  }

  // ==========================================================================
  // DATA QUERIES
  // ==========================================================================
  function getFilteredPins() {
    let list = getAllPrompts();

    // Filter by Category
    if (state.selectedCategory && state.selectedCategory !== 'All') {
      list = list.filter(p => p.category.toLowerCase() === state.selectedCategory.toLowerCase());
    }

    // Filter by Search
    if (state.searchQuery && state.searchQuery.trim().length > 0) {
      const q = state.searchQuery.trim().toLowerCase();
      const canSearchPrompt = isPromptAccessAllowed();
      list = list.filter(p => {
        const titleMatch = p.title.toLowerCase().includes(q);
        const catMatch = p.category.toLowerCase().includes(q);
        const descMatch = p.description.toLowerCase().includes(q);
        const tagsMatch = p.tags && p.tags.some(t => t.toLowerCase().includes(q));
        const spotlightBadge = getPinSpotlightBadge(p.id);
        const badgeMatch = Boolean(spotlightBadge && spotlightBadge.label.toLowerCase().includes(q));
        const promptMatch = canSearchPrompt && p.prompt && p.prompt.toLowerCase().includes(q);
        return titleMatch || catMatch || descMatch || tagsMatch || badgeMatch || promptMatch;
      });
    }

    // Sort results
    if (state.sortBy === 'featured_badges') {
      list = [...list].sort((a, b) => {
        const aHas = getPinSpotlightBadge(a.id) ? 1 : 0;
        const bHas = getPinSpotlightBadge(b.id) ? 1 : 0;
        return bHas - aHas;
      });
    } else if (state.sortBy === 'title_asc') {
      list = [...list].sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
    } else if (state.sortBy === 'saved_first') {
      list = [...list].sort((a, b) => {
        const aFav = state.favorites.has(a.id) ? 1 : 0;
        const bFav = state.favorites.has(b.id) ? 1 : 0;
        return bFav - aFav;
      });
    }

    return list;
  }

  function getSavedPins() {
    return getAllPrompts().filter(p => state.favorites.has(p.id));
  }

  function getHistoryPins() {
    const all = getAllPrompts();
    const map = new Map(all.map(p => [p.id, p]));
    const list = [];
    state.recentIds.forEach(id => {
      if (map.has(id)) list.push(map.get(id));
    });
    return list;
  }

  // ==========================================================================
  // PINTEREST PIN CARD COMPONENT + PROGRESSIVE SCROLL WATERFALL ENGINE
  // ==========================================================================
  const FEED_BATCH_SIZE = 12;

  const feedControllers = {
    home: {
      allPins: [],
      renderedCount: 0,
      cols: [],
      colCount: 0,
      container: null,
      sentinel: null,
      btnLoadMore: null,
      statusEl: null
    },
    saved: {
      allPins: [],
      renderedCount: 0,
      cols: [],
      colCount: 0,
      container: null,
      sentinel: null,
      btnLoadMore: null,
      statusEl: null
    },
    history: {
      allPins: [],
      renderedCount: 0,
      cols: [],
      colCount: 0,
      container: null,
      sentinel: null,
      btnLoadMore: null,
      statusEl: null
    }
  };

  function getMasonryColumnCount() {
    const w = window.innerWidth || 1280;
    if (w <= 720) return 2;
    if (w <= 1100) return 3;
    if (w <= 1600) return 4;
    return 5;
  }

  const SKELETON_RATIO_CYCLE = ['4 / 5', '3 / 4', '1 / 1', '5 / 6', '4 / 3'];

  function resolvePinRatioNumeric(pin, cardIndex = 0) {
    const raw = String(pin?.aspectRatio || '').trim();
    const colonMatch = raw.match(/^(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)$/i);
    if (colonMatch) {
      const w = parseFloat(colonMatch[1]);
      const h = parseFloat(colonMatch[2]);
      if (w > 0 && h > 0) return w / h;
    }
    const numericFallbacks = [0.8, 0.75, 1, 0.833, 1.333];
    return numericFallbacks[cardIndex % numericFallbacks.length];
  }

  function resolvePinSkeletonRatio(pin, cardIndex = 0) {
    const raw = String(pin?.aspectRatio || '').trim();
    const colonMatch = raw.match(/^(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)$/i);
    if (colonMatch) {
      const w = parseFloat(colonMatch[1]);
      const h = parseFloat(colonMatch[2]);
      if (w > 0 && h > 0) return `${w} / ${h}`;
    }
    return SKELETON_RATIO_CYCLE[cardIndex % SKELETON_RATIO_CYCLE.length];
  }

  function bindMediaRevealState(wrapperEl, imgEl, fallbackSrc = 'assets/prompts/01.jpeg') {
    if (!wrapperEl || !imgEl) return;
    let fallbackApplied = false;
    let settled = false;

    const markLoaded = () => {
      if (settled) return;
      settled = true;
      wrapperEl.classList.remove('is-media-loading');
      wrapperEl.classList.add('is-media-loaded');
    };

    if (imgEl.complete && imgEl.naturalWidth > 0) {
      markLoaded();
      return;
    }

    wrapperEl.classList.remove('is-media-loaded');
    wrapperEl.classList.add('is-media-loading');

    const handleLoad = () => {
      imgEl.removeEventListener('load', handleLoad);
      imgEl.removeEventListener('error', handleError);
      markLoaded();
    };

    const handleError = () => {
      if (!fallbackApplied && fallbackSrc && !String(imgEl.getAttribute('src') || '').includes(fallbackSrc)) {
        fallbackApplied = true;
        imgEl.src = fallbackSrc;
        return;
      }
      imgEl.removeEventListener('load', handleLoad);
      imgEl.removeEventListener('error', handleError);
      markLoaded();
    };

    imgEl.addEventListener('load', handleLoad);
    imgEl.addEventListener('error', handleError);

    // Ensure cached/already-decoded images reveal immediately on next frame
    requestAnimationFrame(() => {
      if (imgEl.complete && imgEl.naturalWidth > 0) {
        handleLoad();
      }
    });
  }

  function createSkeletonPinCard(cardIndex = 0) {
    const ratio = SKELETON_RATIO_CYCLE[cardIndex % SKELETON_RATIO_CYCLE.length];
    const titleWidths = ['76%', '84%', '66%', '72%', '80%'];
    const metaWidths = ['48%', '54%', '42%', '50%', '46%'];
    const card = document.createElement('article');
    card.className = 'pin-card pin-skeleton-card';
    card.setAttribute('aria-hidden', 'true');
    card.innerHTML = `
      <div class="pin-media-container pin-skeleton-media studio-shimmer-surface" style="--pin-skeleton-ratio: ${ratio};">
        <div class="pin-media-skeleton" aria-hidden="true">
          <svg class="pin-skeleton-emblem"><use href="#icon-frame"></use></svg>
        </div>
      </div>
      <div class="pin-skeleton-info">
        <div class="pin-skeleton-line studio-shimmer-surface" style="width: ${titleWidths[cardIndex % titleWidths.length]};"></div>
        <div class="pin-skeleton-meta">
          <span class="pin-skeleton-line sm studio-shimmer-surface" style="width: ${metaWidths[cardIndex % metaWidths.length]};"></span>
        </div>
      </div>
    `;
    return card;
  }

  function renderMasonrySkeletonFeed(ctrl, containerEl, count = 10) {
    initWaterfallColumns(ctrl, containerEl);
    const isGrid = containerEl.classList.contains('is-uniform-grid');
    for (let i = 0; i < count; i++) {
      const skel = createSkeletonPinCard(i);
      if (isGrid) {
        containerEl.appendChild(skel);
      } else {
        const col = ctrl.cols[i % ctrl.cols.length];
        if (col) col.appendChild(skel);
      }
    }
  }

  function setScrollSkeletonVisible(feedKey, visible) {
    if (feedKey !== 'home' || !dom.homeScrollSkeletonGrid) return;
    if (!visible) {
      dom.homeScrollSkeletonGrid.style.display = 'none';
      dom.homeScrollSkeletonGrid.innerHTML = '';
      return;
    }
    const colCount = getMasonryColumnCount();
    dom.homeScrollSkeletonGrid.innerHTML = '';
    for (let i = 0; i < colCount; i++) {
      dom.homeScrollSkeletonGrid.appendChild(createSkeletonPinCard(i));
    }
    dom.homeScrollSkeletonGrid.style.display = 'grid';
  }

  function createPinCard(pin, cardIndex = 0) {
    const isFav = state.favorites.has(pin.id);
    const access = getPromptAccessState();
    const isSelectedMode = isSelectedPromptsPlan(access);
    const isPinSelected = isSelectedMode && hasPromptAccessForPin(pin);
    const card = document.createElement('article');
    card.className = 'pin-card' + (isSelectedMode ? (isPinSelected ? ' is-prompt-selected' : ' is-prompt-unselected') : '');
    card.setAttribute('data-pin-id', pin.id);

    const imgSrc = pin.thumbnail || pin.referenceImage || pin.image || 'assets/prompts/01.jpeg';
    const isPriority = cardIndex < 4;
    const imgPriorityAttr = isPriority ? 'fetchpriority="high"' : 'fetchpriority="auto"';
    const skeletonRatio = resolvePinSkeletonRatio(pin, cardIndex);
    const spotlightBadge = getPinSpotlightBadge(pin.id);
    const spotlightBadgeHtml = spotlightBadge
      ? `<span class="pin-spotlight-badge tone-${escapeHtml(spotlightBadge.tone)}">${escapeHtml(spotlightBadge.label)}</span>`
      : '';
    const selectionChipHtml = isSelectedMode
      ? `<span class="pin-unselected-chip">${isPinSelected ? 'Selected ✓' : 'Locked · Not Selected'}</span>`
      : '';

    card.innerHTML = `
      <div class="pin-media-container is-media-loading" data-action="view-pin" data-id="${pin.id}" style="--pin-skeleton-ratio: ${skeletonRatio};">
        <div class="pin-media-skeleton" aria-hidden="true">
          <svg class="pin-skeleton-emblem"><use href="#icon-frame"></use></svg>
        </div>
        ${spotlightBadgeHtml}
        ${selectionChipHtml}
        <img 
          class="pin-image" 
          src="${escapeHtml(imgSrc)}" 
          alt="${escapeHtml(pin.title)}" 
          decoding="async"
          ${imgPriorityAttr}
          referrerPolicy="no-referrer"
        />
        <!-- Touch-first Mobile Heart Overlay Button -->
        <button 
          type="button" 
          class="pin-mobile-fav-btn ${isFav ? 'is-fav' : ''}" 
          data-action="fav-pin" 
          data-id="${pin.id}" 
          aria-label="${isFav ? 'Remove from Saved' : 'Save to Favorites'}"
        >
          <svg style="width: 17px; height: 17px;"><use href="#icon-heart"></use></svg>
        </button>
        <div class="pin-hover-scrim">
          <!-- Top Right Signature Pinterest Pill Buttons: AI Auto Take & Copy -->
          <div class="pin-top-actions">
            <button type="button" class="btn-ai-autotake" data-action="ai-autotake" data-id="${pin.id}" title="Direct AI Auto Take — Open AI App with prompt ready">
              <svg style="width: 13px; height: 13px;"><use href="#icon-sparkles"></use></svg>
              <span>AI Auto Take</span>
            </button>
            <button type="button" class="btn-pinterest-save" data-action="copy-prompt" data-id="${pin.id}" title="Copy AI Prompt to Clipboard">
              <svg style="width: 13px; height: 13px;"><use href="#icon-copy"></use></svg>
              <span class="save-label">Copy</span>
            </button>
          </div>

          <!-- Bottom Action Buttons on Hover -->
          <div class="pin-bottom-actions">
            <button type="button" class="pin-quick-pill" data-action="view-pin" data-id="${pin.id}">
              <span>View Style</span>
            </button>
            <div class="pin-round-actions-group">
              <button 
                type="button" 
                class="btn-pin-frame" 
                data-action="frame-pin" 
                data-id="${pin.id}" 
                title="Preview this artwork framed on the wall"
              >
                <svg style="width: 15px; height: 15px;"><use href="#icon-frame"></use></svg>
              </button>
              <button 
                type="button" 
                class="pin-circle-btn ${isFav ? 'is-fav' : ''}" 
                data-action="fav-pin" 
                data-id="${pin.id}" 
                title="${isFav ? 'Remove from Saved' : 'Save to Favorites'}"
              >
                <svg style="width: 16px; height: 16px;"><use href="#icon-heart"></use></svg>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Gallery Card Metadata & Quick Inline Actions -->
      <div class="pin-info-row" data-action="view-pin" data-id="${pin.id}">
        <h3 class="pin-title-text">${escapeHtml(pin.title)}</h3>
        <div class="pin-card-footer-meta">
          <span class="pin-author-name">${escapeHtml(pin.category)} · Studio Preset</span>
          <div class="pin-inline-actions">
            <button
              type="button"
              class="pin-inline-btn ${isFav ? 'is-fav' : ''}"
              data-action="fav-pin"
              data-id="${pin.id}"
              title="${isFav ? 'Remove from Saved' : 'Save to Favorites'}"
              aria-label="${isFav ? 'Remove from Saved' : 'Save to Favorites'}"
            >
              <svg style="width: 13px; height: 13px;"><use href="#icon-heart"></use></svg>
            </button>
            <button
              type="button"
              class="pin-inline-btn"
              data-action="copy-prompt"
              data-id="${pin.id}"
              title="Copy AI Prompt"
              aria-label="Copy AI Prompt"
            >
              <svg style="width: 13px; height: 13px;"><use href="#icon-copy"></use></svg>
            </button>
          </div>
        </div>
      </div>

      <!-- Mobile Touch Quick Actions Strip (Hidden on Desktop Hover Devices) -->
      <div class="pin-mobile-actions">
        <button type="button" class="mob-pin-btn mob-pin-ai" data-action="ai-autotake" data-id="${pin.id}">
          <svg style="width: 13px; height: 13px;"><use href="#icon-sparkles"></use></svg>
          <span>AI Take</span>
        </button>
        <button type="button" class="mob-pin-btn mob-pin-copy" data-action="copy-prompt" data-id="${pin.id}">
          <svg style="width: 13px; height: 13px;"><use href="#icon-copy"></use></svg>
          <span class="save-label">Copy</span>
        </button>
        <button type="button" class="mob-pin-btn mob-pin-frame" data-action="frame-pin" data-id="${pin.id}" aria-label="Preview Framed">
          <svg style="width: 14px; height: 14px;"><use href="#icon-frame"></use></svg>
        </button>
      </div>
    `;

    bindMediaRevealState(
      card.querySelector('.pin-media-container'),
      card.querySelector('.pin-image'),
      'assets/prompts/01.jpeg'
    );

    return card;
  }

  function createEmptyPinState(title, message) {
    const div = document.createElement('div');
    div.className = 'pinterest-empty-state';
    div.style.gridColumn = '1 / -1';
    div.style.columnSpan = 'all';
    div.innerHTML = `
      <div class="empty-state-bubble">
        <svg style="width: 32px; height: 32px;"><use href="#icon-pin"></use></svg>
      </div>
      <h2 class="empty-state-title">${escapeHtml(title)}</h2>
      <p class="empty-state-desc">${escapeHtml(message)}</p>
      <button class="header-pill active" id="btnResetFilters" style="padding: 12px 24px;">
        Browse All Prompts
      </button>
    `;
    return div;
  }

  function getTargetWaterfallColumn(ctrl, itemIndex, pin) {
    const cols = ctrl?.cols;
    if (!cols || cols.length === 0) return null;
    if (!Array.isArray(ctrl.colWeights) || ctrl.colWeights.length !== cols.length) {
      ctrl.colWeights = new Array(cols.length).fill(0);
    }
    let targetIdx = 0;
    if (itemIndex < cols.length) {
      targetIdx = itemIndex;
    } else {
      let minWeight = ctrl.colWeights[0];
      for (let i = 1; i < cols.length; i++) {
        if (ctrl.colWeights[i] < minWeight) {
          minWeight = ctrl.colWeights[i];
          targetIdx = i;
        }
      }
    }
    const ratioNum = Math.max(0.55, Math.min(1.6, resolvePinRatioNumeric(pin, itemIndex)));
    ctrl.colWeights[targetIdx] += (1 / ratioNum) + 0.34;
    return cols[targetIdx];
  }

  function updateFeedSentinelUI(feedKey) {
    const ctrl = feedControllers[feedKey];
    if (!ctrl || !ctrl.sentinel) return;
    const totalLoaded = ctrl.allPins.length;
    const rendered = ctrl.renderedCount;
    const hasMoreServer = feedKey === 'home' && state.cloudStyles.hasMore;
    const hasMoreLocal = rendered < totalLoaded;
    const isLoadingServer = feedKey === 'home' && state.cloudStyles.loading;

    if (feedKey === 'home' && dom.feedCountNumber) {
      dom.feedCountNumber.textContent = hasMoreServer ? `${rendered} / ${totalLoaded}+` : (rendered < totalLoaded ? `${rendered} / ${totalLoaded}` : String(totalLoaded));
    }

    if (totalLoaded === 0) {
      ctrl.sentinel.style.display = 'none';
      return;
    }

    ctrl.sentinel.style.display = 'flex';
    if (ctrl.btnLoadMore) {
      if (isLoadingServer) {
        ctrl.btnLoadMore.style.display = 'inline-flex';
        ctrl.btnLoadMore.disabled = true;
        ctrl.btnLoadMore.textContent = 'Loading more styles...';
      } else if (hasMoreLocal || hasMoreServer) {
        ctrl.btnLoadMore.style.display = 'inline-flex';
        ctrl.btnLoadMore.disabled = false;
        ctrl.btnLoadMore.textContent = 'Load More Styles';
      } else {
        ctrl.btnLoadMore.style.display = 'none';
      }
    }
    if (ctrl.statusEl) {
      if (isLoadingServer) {
        ctrl.statusEl.textContent = `Showing ${rendered} styles · Fetching next batch...`;
      } else if (hasMoreLocal || hasMoreServer) {
        ctrl.statusEl.textContent = `Showing ${rendered} styles · Scroll down for more`;
      } else {
        ctrl.statusEl.textContent = `Showing all ${totalLoaded} style${totalLoaded === 1 ? '' : 's'}`;
      }
    }
  }

  function syncFeedControlButtonsUI() {
    if (dom.btnLayoutMasonry) {
      dom.btnLayoutMasonry.classList.toggle('active', state.feedLayout !== 'grid');
    }
    if (dom.btnLayoutGrid) {
      dom.btnLayoutGrid.classList.toggle('active', state.feedLayout === 'grid');
    }
    if (dom.feedSortSelect && dom.feedSortSelect.value !== state.sortBy) {
      dom.feedSortSelect.value = state.sortBy;
    }
  }

  function initWaterfallColumns(ctrl, containerEl) {
    const useUniformGrid = ctrl === feedControllers.home && state.feedLayout === 'grid';
    containerEl.innerHTML = '';
    ctrl.colWeights = [];
    if (useUniformGrid) {
      containerEl.classList.remove('pins-masonry-cols');
      containerEl.classList.add('is-uniform-grid');
      ctrl.cols = [];
      ctrl.colCount = getMasonryColumnCount();
      return;
    }

    const colCount = getMasonryColumnCount();
    containerEl.classList.remove('is-uniform-grid');
    containerEl.classList.add('pins-masonry-cols');
    ctrl.cols = [];
    ctrl.colCount = colCount;
    ctrl.colWeights = new Array(colCount).fill(0);
    for (let i = 0; i < colCount; i++) {
      const col = document.createElement('div');
      col.className = 'pins-masonry-col';
      containerEl.appendChild(col);
      ctrl.cols.push(col);
    }
  }

  function appendPinsToWaterfall(feedKey, count = FEED_BATCH_SIZE) {
    const ctrl = feedControllers[feedKey];
    if (!ctrl || !ctrl.container || ctrl.renderedCount >= ctrl.allPins.length) return 0;

    const end = Math.min(ctrl.renderedCount + count, ctrl.allPins.length);
    const isUniformGrid = ctrl.container.classList.contains('is-uniform-grid');

    for (let i = ctrl.renderedCount; i < end; i++) {
      const pin = ctrl.allPins[i];
      const cardEl = createPinCard(pin, i);
      if (isUniformGrid) {
        ctrl.container.appendChild(cardEl);
      } else {
        const col = getTargetWaterfallColumn(ctrl, i, pin);
        if (col) col.appendChild(cardEl);
      }
    }
    ctrl.renderedCount = end;
    updateFeedSentinelUI(feedKey);
    return end;
  }

  async function loadMoreFeedItems(feedKey) {
    const ctrl = feedControllers[feedKey];
    if (!ctrl || !ctrl.container) return;

    // On Home feed, fetch next server page once approaching the end of cloud styles
    if (feedKey === 'home' && state.cloudStyles.hasMore && !state.cloudStyles.loading) {
      const filteredCustomCount = ctrl.allPins.filter(p => p.isCustom).length;
      if (ctrl.renderedCount + FEED_BATCH_SIZE > filteredCustomCount) {
        setScrollSkeletonVisible('home', true);
        try {
          const res = await loadSharedStudioStyles({ reset: false, append: true });
          if (res.ok && res.added > 0) {
            const updatedFiltered = getFilteredPins();
            const renderedIds = new Set(ctrl.allPins.slice(0, ctrl.renderedCount).map(p => Number(p.id)));
            const newTail = updatedFiltered.filter(p => !renderedIds.has(Number(p.id)));
            ctrl.allPins = [...ctrl.allPins.slice(0, ctrl.renderedCount), ...newTail];
          }
        } finally {
          setScrollSkeletonVisible('home', false);
        }
      }
    }

    appendPinsToWaterfall(feedKey, FEED_BATCH_SIZE);
    updateFeedSentinelUI(feedKey);
  }

  function renderProgressiveMasonry(feedKey, containerEl, sentinelEl, btnLoadMore, statusEl, pins, emptyTitle, emptyMessage) {
    if (!containerEl) return;
    const ctrl = feedControllers[feedKey];
    ctrl.container = containerEl;
    ctrl.sentinel = sentinelEl;
    ctrl.btnLoadMore = btnLoadMore;
    ctrl.statusEl = statusEl;
    ctrl.allPins = pins;
    ctrl.renderedCount = 0;

    if (pins.length === 0) {
      if (feedKey === 'home' && state.cloudStyles.loading) {
        renderMasonrySkeletonFeed(ctrl, containerEl, getMasonryColumnCount() * 2);
        updateFeedSentinelUI(feedKey);
        return;
      }
      containerEl.classList.remove('pins-masonry-cols', 'is-uniform-grid');
      containerEl.innerHTML = '';
      ctrl.cols = [];
      containerEl.appendChild(createEmptyPinState(emptyTitle, emptyMessage));
      updateFeedSentinelUI(feedKey);
      return;
    }

    initWaterfallColumns(ctrl, containerEl);
    appendPinsToWaterfall(feedKey, FEED_BATCH_SIZE);
  }

  function redistributeRenderedWaterfallOnResize() {
    const newColCount = getMasonryColumnCount();
    Object.entries(feedControllers).forEach(([key, ctrl]) => {
      if (!ctrl.container || ctrl.renderedCount === 0 || ctrl.colCount === newColCount) return;
      if (ctrl.container.classList.contains('is-uniform-grid')) {
        ctrl.colCount = newColCount;
        return;
      }
      const renderedSliceCount = ctrl.renderedCount;
      initWaterfallColumns(ctrl, ctrl.container);
      ctrl.renderedCount = 0;
      appendPinsToWaterfall(key, renderedSliceCount);
    });
  }

  // ==========================================================================
  // RENDER VIEWS
  // ==========================================================================
  function renderCategoryChips() {
    if (!dom.categoryChipsBar) return;
    dom.categoryChipsBar.innerHTML = '';

    categoriesList.forEach(cat => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `pinterest-chip ${cat === state.selectedCategory ? 'active' : ''}`;
      chip.setAttribute('data-category', cat);
      chip.textContent = cat;
      dom.categoryChipsBar.appendChild(chip);
    });
  }

  function renderHomeFeed() {
    if (!dom.homePinsMasonry) return;
    const pins = getFilteredPins();

    if (dom.feedTitleHeading) {
      if (state.searchQuery) {
        dom.feedTitleHeading.textContent = `Results for "${state.searchQuery}"`;
      } else if (state.selectedCategory !== 'All') {
        dom.feedTitleHeading.textContent = `${state.selectedCategory} Styles`;
      } else {
        dom.feedTitleHeading.textContent = 'Explore Prompts & Styles';
      }
    }

    renderProgressiveMasonry(
      'home',
      dom.homePinsMasonry,
      dom.homeFeedSentinel,
      dom.btnHomeLoadMore,
      dom.lblHomeSentinelStatus,
      pins,
      'No matching pins found',
      'Try adjusting your search terms or selecting a different category.'
    );
  }

  function renderBoardsView() {
    if (!dom.boardsGridContainer) return;
    dom.boardsGridContainer.innerHTML = '';

    const list = categoriesList.filter(c => c !== 'All');
    const all = getAllPrompts();
    list.forEach(cat => {
      const catPins = all.filter(p => p.category.toLowerCase() === cat.toLowerCase());
      const count = catPins.length;
      
      const mainImg = catPins[0] 
        ? (catPins[0].thumbnail || catPins[0].referenceImage) 
        : 'assets/prompts/royal-portrait.jpg';
      const sub1 = catPins[1] 
        ? (catPins[1].thumbnail || catPins[1].referenceImage) 
        : mainImg;
      const sub2 = catPins[2] 
        ? (catPins[2].thumbnail || catPins[2].referenceImage) 
        : sub1;

      const boardCard = document.createElement('div');
      boardCard.className = 'board-card';
      boardCard.setAttribute('data-board-category', cat);

      boardCard.innerHTML = `
        <div class="board-collage-cover is-media-loading">
          <div class="pin-media-skeleton" aria-hidden="true">
            <svg class="pin-skeleton-emblem"><use href="#icon-frame"></use></svg>
          </div>
          <img class="board-main-thumb" src="${escapeHtml(mainImg)}" alt="${escapeHtml(cat)}" decoding="async" referrerPolicy="no-referrer" />
          <div class="board-sub-thumbs">
            <img class="board-sub-thumb" src="${escapeHtml(sub1)}" alt="" decoding="async" referrerPolicy="no-referrer" />
            <img class="board-sub-thumb" src="${escapeHtml(sub2)}" alt="" decoding="async" referrerPolicy="no-referrer" />
          </div>
        </div>
        <div class="board-meta">
          <h3 class="board-title">${escapeHtml(cat)}</h3>
          <div class="board-stats">${count} Pin${count === 1 ? '' : 's'} · Verified Preset</div>
        </div>
      `;

      bindMediaRevealState(
        boardCard.querySelector('.board-collage-cover'),
        boardCard.querySelector('.board-main-thumb')
      );

      dom.boardsGridContainer.appendChild(boardCard);
    });
  }

  function renderSavedView() {
    if (!dom.savedPinsMasonry) return;
    if (state.savedSubTab === 'history') {
      renderProgressiveMasonry(
        'saved',
        dom.savedPinsMasonry,
        dom.savedFeedSentinel,
        dom.btnSavedLoadMore,
        dom.lblSavedSentinelStatus,
        getHistoryPins(),
        'No history yet',
        'Pins you inspect or copy will automatically appear here.'
      );
    } else {
      renderProgressiveMasonry(
        'saved',
        dom.savedPinsMasonry,
        dom.savedFeedSentinel,
        dom.btnSavedLoadMore,
        dom.lblSavedSentinelStatus,
        getSavedPins(),
        'Nothing saved yet',
        'Click the heart icon on any style pin to save your favorite editing presets.'
      );
    }
  }

  function renderHistoryView() {
    if (!dom.historyPinsMasonry) return;
    const historyPins = getHistoryPins();
    if (dom.btnClearHistory) {
      dom.btnClearHistory.style.display = historyPins.length > 0 ? 'inline-flex' : 'none';
    }
    renderProgressiveMasonry(
      'history',
      dom.historyPinsMasonry,
      dom.historyFeedSentinel,
      dom.btnHistoryLoadMore,
      dom.lblHistorySentinelStatus,
      historyPins,
      'No recent activity',
      'Copied or opened editing styles will appear in this history feed.'
    );
  }

  function formatRelativeTime(isoStr) {
    if (!isoStr) return 'Never';
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return '—';
    const diffMs = Date.now() - dt.getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  }

  function getPlanDisplayName(tier) {
    const norm = normalizePlanTier(tier);
    return PLAN_CATALOG[norm]?.name || 'Free Trial';
  }

  function getFilteredAdminUsers() {
    let list = Array.isArray(state.admin.users) ? [...state.admin.users] : [];

    if (state.admin.statusFilter && state.admin.statusFilter !== 'all') {
      list = list.filter(u => (u.plan_status || 'active') === state.admin.statusFilter);
    }
    if (state.admin.tierFilter && state.admin.tierFilter !== 'all') {
      const targetTier = normalizePlanTier(state.admin.tierFilter);
      list = list.filter(u => normalizePlanTier(u.plan_tier) === targetTier);
    }
    if (state.admin.searchQuery && state.admin.searchQuery.trim()) {
      const q = state.admin.searchQuery.trim().toLowerCase();
      list = list.filter(u =>
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.full_name || '').toLowerCase().includes(q) ||
        String(u.admin_note || '').toLowerCase().includes(q) ||
        String(u.last_prompt_title || '').toLowerCase().includes(q) ||
        String(u.user_id || '').toLowerCase().includes(q)
      );
    }

    const sortBy = state.admin.sortBy || 'copies_desc';
    list.sort((a, b) => {
      if (sortBy === 'copies_desc') {
        const aTotal = (Number(a.prompt_copy_count) || 0) + (Number(a.ai_redirect_count) || 0);
        const bTotal = (Number(b.prompt_copy_count) || 0) + (Number(b.ai_redirect_count) || 0);
        if (bTotal !== aTotal) return bTotal - aTotal;
      }
      if (sortBy === 'email_asc') {
        return String(a.email || '').localeCompare(String(b.email || ''));
      }
      if (sortBy === 'created_desc') {
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      }
      return new Date(b.last_active_at || b.updated_at || 0).getTime() - new Date(a.last_active_at || a.updated_at || 0).getTime();
    });

    return list;
  }

  function renderAdminDashboard() {
    if (!isAdminUser()) return;

    const users = Array.isArray(state.admin.users) ? state.admin.users : [];
    const logs = Array.isArray(state.admin.logs) ? state.admin.logs : [];

    const activeCount = users.filter(u =>
      normalizePlanTier(u.plan_tier) !== 'free' &&
      ((u.plan_status || 'active') === 'active' || u.plan_status === 'trialing') &&
      !u.is_expired
    ).length;
    const trialCount = users.filter(u =>
      normalizePlanTier(u.plan_tier) === 'free' &&
      (u.plan_status || 'active') !== 'paused' &&
      !u.is_expired
    ).length;
    const pendingCount = users.filter(u =>
      normalizePlanTier(u.plan_tier) !== 'free' &&
      u.plan_status === 'pending'
    ).length;
    const pausedCount = users.filter(u => u.plan_status === 'paused').length;
    const totalCopies = users.reduce((acc, u) => acc + (Number(u.prompt_copy_count) || 0), 0);
    const totalRedirects = users.reduce((acc, u) => acc + (Number(u.ai_redirect_count) || 0), 0);

    if (dom.adminPendingBadge) {
      dom.adminPendingBadge.textContent = String(pendingCount);
      dom.adminPendingBadge.style.display = pendingCount > 0 ? 'inline-flex' : 'none';
    }
    if (dom.adminKpiTotalUsers) dom.adminKpiTotalUsers.textContent = String(users.length);
    if (dom.adminKpiActiveUsers) dom.adminKpiActiveUsers.textContent = String(activeCount);
    if (dom.adminKpiPendingSub) dom.adminKpiPendingSub.textContent = `${pendingCount} pending · ${trialCount} free trial`;
    if (dom.adminKpiPausedUsers) dom.adminKpiPausedUsers.textContent = String(pausedCount);
    if (dom.adminKpiTotalCopies) dom.adminKpiTotalCopies.textContent = totalCopies.toLocaleString('en-IN');
    if (dom.adminKpiRedirectsSub) dom.adminKpiRedirectsSub.textContent = `${totalRedirects.toLocaleString('en-IN')} AI Auto Take redirects`;

    const filteredUsers = getFilteredAdminUsers();

    const isAdminSkeleton = state.admin.loading && users.length === 0;
    document.querySelectorAll('#view-admin .admin-kpi-cell').forEach(cell => {
      cell.classList.toggle('is-loading', isAdminSkeleton);
    });

    if (dom.adminUsersTableBody) {
      if (isAdminSkeleton) {
        dom.adminUsersTableBody.innerHTML = Array.from({ length: 5 }, (_, idx) => `
          <tr class="admin-skeleton-row" aria-hidden="true">
            <td>
              <div class="admin-skeleton-user">
                <div class="admin-skeleton-circle studio-shimmer-surface"></div>
                <div class="admin-skeleton-stack">
                  <div class="admin-skeleton-bar studio-shimmer-surface" style="width: ${idx % 2 === 0 ? '68%' : '56%'};"></div>
                  <div class="admin-skeleton-bar sm studio-shimmer-surface" style="width: ${idx % 2 === 0 ? '84%' : '74%'};"></div>
                </div>
              </div>
            </td>
            <td><div class="admin-skeleton-bar studio-shimmer-surface" style="width: 92px; height: 28px; border-radius: 999px;"></div></td>
            <td><div class="admin-skeleton-bar studio-shimmer-surface" style="width: 74px; height: 24px; border-radius: 999px;"></div></td>
            <td class="num-col"><div class="admin-skeleton-bar studio-shimmer-surface" style="width: 32px; margin-left: auto;"></div></td>
            <td class="num-col"><div class="admin-skeleton-bar studio-shimmer-surface" style="width: 28px; margin-left: auto;"></div></td>
            <td><div class="admin-skeleton-bar sm studio-shimmer-surface" style="width: 64px;"></div></td>
            <td class="actions-col"><div class="admin-skeleton-bar studio-shimmer-surface" style="width: 156px; height: 30px; border-radius: 999px; margin-left: auto;"></div></td>
          </tr>
        `).join('');
      } else if (state.admin.error && users.length === 0) {
        dom.adminUsersTableBody.innerHTML = `<tr><td colspan="7" class="admin-table-empty" style="color: #FCA5A5;">Unable to load Admin Console: ${escapeHtml(state.admin.error)}</td></tr>`;
      } else if (filteredUsers.length === 0) {
        dom.adminUsersTableBody.innerHTML = '<tr><td colspan="7" class="admin-table-empty">No subscribers match the current filter.</td></tr>';
      } else {
        dom.adminUsersTableBody.innerHTML = filteredUsers.map(u => {
          const status = u.plan_status || 'active';
          const tier = normalizePlanTier(u.plan_tier);
          const isFreeTier = tier === 'free';
          const isSelfAdmin = String(u.email || '').trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();
          const isSelected = state.admin.selectedUserId === u.user_id;
          const displayName = u.full_name || (u.email ? u.email.split('@')[0] : 'Studio Member');
          const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'U';
          const freeUsed = Math.max(0, Math.min(FREE_TRIAL_LIMIT, Number(u.free_trial_used) || 0));
          const freeLeft = Math.max(0, FREE_TRIAL_LIMIT - freeUsed);
          const statusText = u.is_expired
            ? 'Expired'
            : (status === 'paused'
              ? 'Paused'
              : (isFreeTier ? 'Ad Trial' : (status === 'pending' ? 'Pending' : 'Active')));
          const validityMeta = formatValiditySummary({
            isAdmin: isSelfAdmin,
            status,
            isExpired: Boolean(u.is_expired),
            expiresAt: u.access_expires_at || u.current_period_end || null
          });
          const statusSubText = (isFreeTier && !u.is_expired && status !== 'paused')
            ? `${freeLeft}/${FREE_TRIAL_LIMIT} left · With Ads (No approval)`
            : validityMeta.shortText;
          const statusSubTone = (isFreeTier && !u.is_expired && status !== 'paused')
            ? (freeLeft > 0 ? 'active' : 'warn')
            : validityMeta.tone;
          const proofDurationKey = u.payment_proof?.billingDuration
            ? normalizeBillingDuration(u.payment_proof.billingDuration)
            : '';
          const proofPreset = proofDurationKey ? PLAN_DURATION_OPTIONS[proofDurationKey]?.validityPreset : '';
          const rowPreset = ['7d', '30d', '90d', '270d', '365d', 'lifetime'].includes(u.validity_preset)
            ? u.validity_preset
            : (status === 'pending' && proofPreset
              ? proofPreset
              : (status === 'active' && !u.access_expires_at ? 'lifetime' : '30d'));

          return `
            <tr class="${isSelected ? 'is-selected' : ''}" data-admin-row="${escapeHtml(u.user_id)}">
              <td>
                <div class="admin-user-cell">
                  ${u.avatar_url
                    ? `<img class="admin-user-avatar" src="${escapeHtml(u.avatar_url)}" alt="" referrerPolicy="no-referrer" />`
                    : `<div class="admin-user-initials">${escapeHtml(initials)}</div>`}
                  <div class="admin-user-meta">
                    <strong>${escapeHtml(displayName)}${isSelfAdmin ? ' <span class="admin-owner-tag">Admin</span>' : ''}${u.payment_proof?.receiptAttached ? ' <span class="admin-receipt-badge" title="Payment receipt attached">Receipt</span>' : ''}</strong>
                    <span class="admin-user-email">${escapeHtml(u.email || u.user_id)}</span>
                    ${u.last_prompt_title ? `<span class="admin-last-prompt">Last: ${escapeHtml(u.last_prompt_title)}</span>` : ''}
                  </div>
                </div>
              </td>
              <td>
                <select class="admin-tier-select" data-admin-tier-user="${escapeHtml(u.user_id)}" ${isSelfAdmin ? 'disabled' : ''} aria-label="Change plan tier for ${escapeHtml(u.email || u.user_id)}">
                  <option value="free" ${tier === 'free' ? 'selected' : ''}>Free Trial (5 Ads)</option>
                  <option value="starter" ${tier === 'starter' ? 'selected' : ''}>STARTER PLAN (10)</option>
                  <option value="creator" ${tier === 'creator' ? 'selected' : ''}>CREATOR PLAN (30)</option>
                  <option value="artist" ${tier === 'artist' ? 'selected' : ''}>ARTIST PLAN (50)</option>
                  <option value="pro_elite" ${tier === 'pro_elite' ? 'selected' : ''}>PRO ELITE PLAN (All)</option>
                </select>
              </td>
              <td>
                <div class="admin-status-cell">
                  <span class="admin-status-tag status-${escapeHtml(u.is_expired ? 'paused' : (isFreeTier && status !== 'paused' ? 'active' : status))}">${escapeHtml(statusText)}</span>
                  <span class="admin-validity-sub validity-${escapeHtml(statusSubTone)}">${escapeHtml(statusSubText)}</span>
                </div>
              </td>
              <td class="num-col"><strong>${Number(u.prompt_copy_count) || 0}</strong></td>
              <td class="num-col">${Number(u.ai_redirect_count) || 0}</td>
              <td>${escapeHtml(formatRelativeTime(u.last_active_at || u.updated_at || u.created_at))}</td>
              <td class="actions-col">
                <div class="admin-row-actions">
                  ${isSelfAdmin ? '' : (isFreeTier ? `
                    <button
                      type="button"
                      class="admin-btn-trial"
                      data-admin-allot-trial="${escapeHtml(u.user_id)}"
                      title="Allot / reset 5 fresh ad-supported Free Trial prompts (no approval needed)"
                    >
                      <span>${(freeUsed > 0 || status === 'paused') ? 'Reset 5 Trial' : 'Allot Trial'}</span>
                    </button>
                  ` : `
                    <select class="admin-validity-select" data-admin-validity-user="${escapeHtml(u.user_id)}" aria-label="Select access validity for ${escapeHtml(u.email || u.user_id)}">
                      <option value="7d" ${rowPreset === '7d' ? 'selected' : ''}>7 Days</option>
                      <option value="30d" ${rowPreset === '30d' ? 'selected' : ''}>1 Month</option>
                      <option value="90d" ${rowPreset === '90d' ? 'selected' : ''}>3 Months</option>
                      <option value="270d" ${rowPreset === '270d' ? 'selected' : ''}>9 Months</option>
                      <option value="365d" ${rowPreset === '365d' ? 'selected' : ''}>1 Year</option>
                      <option value="lifetime" ${rowPreset === 'lifetime' ? 'selected' : ''}>Lifetime</option>
                    </select>
                    <button
                      type="button"
                      class="admin-btn-approve"
                      data-admin-approve="${escapeHtml(u.user_id)}"
                      title="${status === 'active' ? 'Apply updated validity / renew access' : 'Approve with selected validity & unlock prompts'}"
                    >
                      <svg style="width: 13px; height: 13px;"><use href="#icon-check"></use></svg>
                      <span>${status === 'active' ? 'Renew' : 'Approve'}</span>
                    </button>
                  `)}
                  <button
                    type="button"
                    class="admin-btn-pause"
                    data-admin-pause="${escapeHtml(u.user_id)}"
                    ${(status === 'paused' || isSelfAdmin) ? 'disabled' : ''}
                    title="${isSelfAdmin ? 'Admin account cannot be paused' : 'Pause subscription and block prompts, copy & AI redirect'}"
                  >
                    <svg style="width: 13px; height: 13px;"><use href="#icon-pause"></use></svg>
                    <span>Pause</span>
                  </button>
                </div>
              </td>
            </tr>
          `;
        }).join('');
      }
    }

    // Inspector panel
    const selectedUser = users.find(u => u.user_id === state.admin.selectedUserId) || null;
    if (dom.adminInspectorEmpty && dom.adminInspectorBody) {
      if (!selectedUser) {
        dom.adminInspectorEmpty.style.display = 'block';
        dom.adminInspectorBody.style.display = 'none';
        if (dom.adminInspectorSub) dom.adminInspectorSub.textContent = 'Select any row to inspect';
      } else {
        dom.adminInspectorEmpty.style.display = 'none';
        dom.adminInspectorBody.style.display = 'flex';
        const st = selectedUser.plan_status || 'active';
        const isSelf = String(selectedUser.email || '').trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();
        const inspTier = normalizePlanTier(selectedUser.plan_tier);
        const inspFreeLeft = Math.max(0, FREE_TRIAL_LIMIT - (Number(selectedUser.free_trial_used) || 0));
        if (dom.adminInspectorSub) dom.adminInspectorSub.textContent = getPlanDisplayName(inspTier);
        if (dom.adminInspName) dom.adminInspName.textContent = selectedUser.full_name || 'Studio Subscriber';
        if (dom.adminInspEmail) dom.adminInspEmail.textContent = selectedUser.email || selectedUser.user_id;
        if (dom.adminInspStatusTag) {
          dom.adminInspStatusTag.className = `admin-status-tag status-${selectedUser.is_expired ? 'paused' : (inspTier === 'free' && st !== 'paused' ? 'active' : st)}`;
          dom.adminInspStatusTag.textContent = selectedUser.is_expired
            ? 'Expired'
            : (st === 'paused' ? 'Paused' : (inspTier === 'free' ? 'Ad Trial' : (st === 'pending' ? 'Pending' : 'Active')));
        }
        if (dom.adminInspPushBadge) {
          const pushDevices = Number(selectedUser.push_devices_count) || 0;
          dom.adminInspPushBadge.textContent = `${pushDevices} push ${pushDevices === 1 ? 'device' : 'devices'}`;
          dom.adminInspPushBadge.classList.toggle('is-ready', pushDevices > 0);
        }
        if (dom.adminInspCopies) dom.adminInspCopies.textContent = String(Number(selectedUser.prompt_copy_count) || 0);
        if (dom.adminInspRedirects) dom.adminInspRedirects.textContent = String(Number(selectedUser.ai_redirect_count) || 0);
        if (dom.adminInspAssets) dom.adminInspAssets.textContent = `${selectedUser.customStyleCount || 0} / ${selectedUser.shopOrderCount || 0}`;

        const inspValidity = formatValiditySummary({
          isAdmin: isSelf,
          status: st,
          isExpired: Boolean(selectedUser.is_expired),
          expiresAt: selectedUser.access_expires_at || selectedUser.current_period_end || null
        });
        if (dom.adminInspExpiryReadout) {
          if (inspTier === 'free' && !selectedUser.is_expired && st !== 'paused') {
            dom.adminInspExpiryReadout.textContent = `${inspFreeLeft}/${FREE_TRIAL_LIMIT} Free Trial prompts left (With Ads · No approval)`;
            dom.adminInspExpiryReadout.className = `admin-validity-readout validity-${inspFreeLeft > 0 ? 'active' : 'warn'}`;
          } else {
            dom.adminInspExpiryReadout.textContent = inspValidity.text;
            dom.adminInspExpiryReadout.className = `admin-validity-readout validity-${inspValidity.tone}`;
          }
        }
        if (dom.adminInspValiditySelect) {
          const proofDur = selectedUser.payment_proof?.billingDuration
            ? PLAN_DURATION_OPTIONS[normalizeBillingDuration(selectedUser.payment_proof.billingDuration)]?.validityPreset
            : '';
          const inspPreset = isSelf
            ? 'lifetime'
            : (['7d', '30d', '90d', '270d', '365d', 'lifetime', 'custom'].includes(selectedUser.validity_preset)
              ? selectedUser.validity_preset
              : (st === 'pending' && proofDur
                ? proofDur
                : (selectedUser.access_expires_at ? 'custom' : (st === 'active' ? 'lifetime' : '30d'))));
          dom.adminInspValiditySelect.value = inspPreset;
          dom.adminInspValiditySelect.disabled = isSelf;
          if (dom.adminInspCustomDate) {
            const showCustom = !isSelf && inspPreset === 'custom';
            dom.adminInspCustomDate.style.display = showCustom ? 'block' : 'none';
            if (showCustom && selectedUser.access_expires_at) {
              dom.adminInspCustomDate.value = String(selectedUser.access_expires_at).slice(0, 10);
            }
          }
        }
        if (dom.btnAdminApplyValidity) dom.btnAdminApplyValidity.disabled = isSelf;
        if (dom.adminInspSelectionBox) {
          const isAllAccessUser = Boolean(selectedUser.is_all_access || isSelf || inspTier === 'pro_elite');
          const showSelectionBox = !isSelf && inspTier !== 'free' && !isAllAccessUser;
          dom.adminInspSelectionBox.style.display = showSelectionBox ? 'flex' : 'none';
          if (showSelectionBox) {
            const selIds = Array.isArray(selectedUser.selected_prompt_ids) ? selectedUser.selected_prompt_ids : [];
            const selLimit = Number(selectedUser.prompt_limit) || (PLAN_CATALOG[inspTier]?.promptLimit || 10);
            if (dom.adminInspSelectionReadout) {
              dom.adminInspSelectionReadout.textContent = `${selIds.length} / ${selLimit} Selected`;
            }
            if (dom.lblAdminInspSelectionCooldown) {
              dom.lblAdminInspSelectionCooldown.textContent = selectedUser.can_modify_selection !== false
                ? 'Monthly change available now'
                : `Locked until ${formatShortCooldownDate(selectedUser.next_selection_change_at)}`;
            }
            if (dom.btnAdminResetSelectionLock) {
              dom.btnAdminResetSelectionLock.disabled = selectedUser.can_modify_selection !== false;
            }
          }
        }
        if (dom.adminInspPaymentProofBox) {
          const proof = selectedUser.payment_proof && typeof selectedUser.payment_proof === 'object'
            ? selectedUser.payment_proof
            : null;
          if (!proof || !proof.receiptAttached) {
            dom.adminInspPaymentProofBox.style.display = 'none';
            state.adminReceiptLoadedKey = '';
          } else {
            dom.adminInspPaymentProofBox.style.display = 'flex';
            if (dom.lblAdminInspProofReqId) dom.lblAdminInspProofReqId.textContent = proof.requestId || 'RECEIPT';
            const proofPlan = getPlanDisplayName(proof.planTier || selectedUser.plan_tier);
            const submittedAgo = proof.submittedAt ? formatRelativeTime(proof.submittedAt) : 'recently';
            if (dom.lblAdminInspProofMeta) {
              dom.lblAdminInspProofMeta.textContent = `${proofPlan} · Sent ${submittedAgo} · WhatsApp ${APPROVAL_WHATSAPP_DISPLAY}`;
            }
            if (dom.lblAdminInspProofUtr) {
              const parts = [];
              if (proof.utrRef) parts.push(`UTR: ${proof.utrRef}`);
              if (proof.payerNote) parts.push(`Note: ${proof.payerNote}`);
              if (parts.length > 0) {
                dom.lblAdminInspProofUtr.textContent = parts.join(' · ');
                dom.lblAdminInspProofUtr.style.display = 'block';
              } else {
                dom.lblAdminInspProofUtr.style.display = 'none';
              }
            }
            const receiptKey = `${selectedUser.user_id}:${proof.requestId || proof.receiptApiPath || ''}`;
            if (state.adminReceiptLoadedKey !== receiptKey) {
              state.adminReceiptLoadedKey = receiptKey;
              if (state.adminReceiptObjectUrl) {
                try { URL.revokeObjectURL(state.adminReceiptObjectUrl); } catch (_) { /* ignore */ }
                state.adminReceiptObjectUrl = '';
              }
              if (dom.imgAdminInspReceipt) {
                dom.imgAdminInspReceipt.style.display = 'none';
                dom.imgAdminInspReceipt.removeAttribute('src');
              }
              if (dom.btnAdminInspViewReceipt) dom.btnAdminInspViewReceipt.disabled = true;
              if (dom.lblAdminInspReceiptStatus) {
                dom.lblAdminInspReceiptStatus.style.display = 'block';
                dom.lblAdminInspReceiptStatus.textContent = 'Loading payment receipt...';
              }
              const targetUserId = selectedUser.user_id;
              const apiPath = proof.receiptApiPath || '';
              if (apiPath) {
                cloudSync.fetchPaymentReceiptObjectUrl(apiPath).then((objUrl) => {
                  if (state.admin.selectedUserId !== targetUserId || state.adminReceiptLoadedKey !== receiptKey) {
                    if (objUrl) {
                      try { URL.revokeObjectURL(objUrl); } catch (_) { /* ignore */ }
                    }
                    return;
                  }
                  if (objUrl) {
                    state.adminReceiptObjectUrl = objUrl;
                    if (dom.imgAdminInspReceipt) {
                      dom.imgAdminInspReceipt.src = objUrl;
                      dom.imgAdminInspReceipt.style.display = 'block';
                    }
                    if (dom.lblAdminInspReceiptStatus) dom.lblAdminInspReceiptStatus.style.display = 'none';
                    if (dom.btnAdminInspViewReceipt) dom.btnAdminInspViewReceipt.disabled = false;
                  } else if (dom.lblAdminInspReceiptStatus) {
                    dom.lblAdminInspReceiptStatus.textContent = 'Receipt preview unavailable on server (check WhatsApp 7588598293).';
                  }
                });
              } else if (dom.lblAdminInspReceiptStatus) {
                dom.lblAdminInspReceiptStatus.textContent = 'Receipt sent via WhatsApp (7588598293).';
              }
            }
          }
        }
        if (dom.adminInspNoteInput) dom.adminInspNoteInput.value = selectedUser.admin_note || '';
        if (dom.btnAdminInspAllotTrial) {
          dom.btnAdminInspAllotTrial.disabled = isSelf;
          const inspUsed = Number(selectedUser.free_trial_used) || 0;
          dom.btnAdminInspAllotTrial.textContent = inspTier === 'free'
            ? (inspUsed > 0 || st === 'paused' ? 'Reset 5 Trial' : 'Allot Trial')
            : 'Allot Free Trial';
        }
        if (dom.btnAdminInspApprove) {
          dom.btnAdminInspApprove.disabled = isSelf || inspTier === 'free';
          dom.btnAdminInspApprove.textContent = inspTier === 'free'
            ? 'Paid Plan Only'
            : (st === 'active' ? 'Renew' : 'Approve');
        }
        if (dom.btnAdminInspPause) dom.btnAdminInspPause.disabled = st === 'paused' || isSelf;

        if (dom.adminUserSpecificLogs) {
          const userLogs = logs.filter(l => l.user_id === selectedUser.user_id).slice(0, 12);
          dom.adminUserSpecificLogs.innerHTML = userLogs.length === 0
            ? '<div class="admin-log-empty">No prompt copy events for this user yet.</div>'
            : userLogs.map(l => `
              <div class="admin-log-item">
                <div class="admin-log-main">
                  <strong>${escapeHtml(l.pin_title || 'Prompt Action')}</strong>
                  <span>${escapeHtml(l.action_type === 'ai_redirect' ? `AI Redirect${l.ai_target ? ` (${l.ai_target})` : ''}` : 'Copied Prompt')} · ${escapeHtml(l.category || 'Studio')}</span>
                </div>
                <span class="admin-log-time">${escapeHtml(formatRelativeTime(l.created_at))}</span>
              </div>
            `).join('');
        }
      }
    }

    // Recent studio-wide copy & redirect feed
    if (dom.adminRecentLogsList) {
      const topLogs = logs.slice(0, 15);
      dom.adminRecentLogsList.innerHTML = topLogs.length === 0
        ? '<div class="admin-log-empty">No prompt copy or AI redirect activity recorded yet.</div>'
        : topLogs.map(l => `
          <div class="admin-log-item">
            <div class="admin-log-main">
              <strong>${escapeHtml(l.email || l.user_id || 'Member')}</strong>
              <span>${escapeHtml(l.action_type === 'ai_redirect' ? 'AI Redirect:' : 'Copied:')} ${escapeHtml(l.pin_title || 'Studio Prompt')}</span>
            </div>
            <span class="admin-log-time">${escapeHtml(formatRelativeTime(l.created_at))}</span>
          </div>
        `).join('');
    }

    renderAdminPinBadgesManager();
    const editingUpi = document.activeElement === dom.txtAdminUpiId || document.activeElement === dom.txtAdminUpiPayeeName;
    renderAdminUpiSettings(editingUpi);
    const editingAdCampaign = Boolean(
      dom.adminAdCampaignSection &&
      document.activeElement &&
      dom.adminAdCampaignSection.contains(document.activeElement)
    );
    renderAdminAdCampaignSection(editingAdCampaign);
    renderAdminBroadcastsSection();
  }

  function renderAdminUpiSettings(preserveInputs = false) {
    if (!isAdminUser() || !dom.adminUpiSection) return;
    if (!preserveInputs) {
      if (dom.txtAdminUpiId) dom.txtAdminUpiId.value = state.upiConfig.upiId || '';
      if (dom.txtAdminUpiPayeeName) dom.txtAdminUpiPayeeName.value = state.upiConfig.payeeName || 'Yashraj Frames Studio';
    }

    const draftUpi = (dom.txtAdminUpiId?.value ?? state.upiConfig.upiId ?? '').trim();
    const draftPayee = (dom.txtAdminUpiPayeeName?.value ?? state.upiConfig.payeeName ?? 'Yashraj Frames Studio').trim() || 'Yashraj Frames Studio';
    const isSaved = Boolean(state.upiConfig.configured && state.upiConfig.upiId);

    if (dom.lblAdminUpiConfigPill) {
      dom.lblAdminUpiConfigPill.textContent = isSaved ? `Active · ${state.upiConfig.upiId}` : 'Not Configured';
    }
    if (dom.btnAdminSaveUpiConfig) {
      dom.btnAdminSaveUpiConfig.disabled = Boolean(state.upiConfig.saving);
      dom.btnAdminSaveUpiConfig.textContent = state.upiConfig.saving ? 'Saving...' : 'Save Studio UPI QR';
    }
    if (dom.btnAdminClearUpiConfig) {
      dom.btnAdminClearUpiConfig.disabled = Boolean(state.upiConfig.saving) || !isSaved;
    }

    if (dom.adminUpiPreviewCanvas && dom.adminUpiPreviewCard) {
      if (isValidUpiIdFormat(draftUpi)) {
        dom.adminUpiPreviewCard.classList.remove('is-empty');
        if (dom.lblAdminUpiPreviewTitle) dom.lblAdminUpiPreviewTitle.textContent = 'Sample QR · ₹49 Creator';
        if (dom.lblAdminUpiPreviewCaption) dom.lblAdminUpiPreviewCaption.textContent = `${draftPayee} (${draftUpi})`;
        const sampleUri = buildUpiPaymentUri({
          upiId: draftUpi,
          payeeName: draftPayee,
          amount: 49,
          note: 'Yashraj creator 1m'
        });
        QRCode.toCanvas(dom.adminUpiPreviewCanvas, sampleUri, {
          width: 132,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: { dark: '#0B0C10', light: '#FFFFFF' }
        }).catch(() => {});
      } else {
        dom.adminUpiPreviewCard.classList.add('is-empty');
        const ctx = dom.adminUpiPreviewCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, dom.adminUpiPreviewCanvas.width, dom.adminUpiPreviewCanvas.height);
        }
        if (dom.lblAdminUpiPreviewTitle) dom.lblAdminUpiPreviewTitle.textContent = 'Live Sample QR · ₹49';
        if (dom.lblAdminUpiPreviewCaption) {
          dom.lblAdminUpiPreviewCaption.textContent = draftUpi
            ? 'Invalid UPI ID format (needs @bank handle)'
            : 'Enter a UPI ID to preview payment QR';
        }
      }
    }
  }

  async function handleSaveAdminUpiConfig({ clear = false } = {}) {
    if (!isAdminUser() || state.upiConfig.saving) return;
    const upiId = clear ? '' : (dom.txtAdminUpiId?.value || '').trim();
    const payeeName = (dom.txtAdminUpiPayeeName?.value || '').trim() || 'Yashraj Frames Studio';

    if (!clear && !isValidUpiIdFormat(upiId)) {
      if (dom.lblAdminUpiStatus) {
        dom.lblAdminUpiStatus.className = 'admin-upi-status-text is-error';
        dom.lblAdminUpiStatus.textContent = 'Enter a valid UPI ID (e.g. yourname@okaxis or 7588598293@ybl).';
      }
      showToast('Please enter a valid UPI ID with @bank handle.');
      return;
    }

    state.upiConfig.saving = true;
    renderAdminUpiSettings(true);
    const res = await cloudSync.saveUpiConfig({ upiId, payeeName, clear });
    state.upiConfig.saving = false;

    if (!res.ok) {
      if (dom.lblAdminUpiStatus) {
        dom.lblAdminUpiStatus.className = 'admin-upi-status-text is-error';
        dom.lblAdminUpiStatus.textContent = res.error || 'Could not save Studio UPI ID.';
      }
      renderAdminUpiSettings(true);
      showToast(res.error || 'Could not save Studio UPI ID.');
      return;
    }

    state.upiConfig = {
      ...state.upiConfig,
      upiId: res.config.upiId || '',
      payeeName: res.config.payeeName || 'Yashraj Frames Studio',
      configured: Boolean(res.config.configured && res.config.upiId),
      saving: false
    };
    if (dom.lblAdminUpiStatus) {
      dom.lblAdminUpiStatus.className = state.upiConfig.configured
        ? 'admin-upi-status-text is-ready'
        : 'admin-upi-status-text';
      dom.lblAdminUpiStatus.textContent = state.upiConfig.configured
        ? `Saved globally! All users now see dynamic UPI QR for ${state.upiConfig.upiId}.`
        : 'UPI ID cleared. Users will see WhatsApp payment instructions.';
    }
    renderAdminUpiSettings(false);
    showToast(state.upiConfig.configured ? `Studio UPI QR active (${state.upiConfig.upiId})` : 'Studio UPI QR cleared');
  }

  function syncAdminAdCampaignDraftPreview() {
    if (!dom.adminAdCampaignSection) return;
    const enabled = dom.chkAdminAdOfferEnabled ? dom.chkAdminAdOfferEnabled.checked : true;
    const badge = (dom.txtAdminAdBadge?.value ?? state.adCampaign.badgeText ?? 'STUDIO OFFER').trim() || 'STUDIO OFFER';
    const headline = (dom.txtAdminAdHeadline?.value ?? state.adCampaign.headline ?? 'Custom Royal Gold Portraits & Framing').trim() || 'Custom Royal Gold Portraits & Framing';
    const subtext = (dom.txtAdminAdSubtext?.value ?? state.adCampaign.subtext ?? '').trim();
    const ctaLabel = (dom.txtAdminAdCtaLabel?.value ?? state.adCampaign.ctaLabel ?? 'Book on WhatsApp').trim() || 'Book on WhatsApp';
    const ctaType = (dom.selAdminAdCtaType?.value || state.adCampaign.ctaType || 'whatsapp').toLowerCase();

    if (dom.adminAdWhatsappMsgGroup) {
      dom.adminAdWhatsappMsgGroup.style.display = ctaType === 'whatsapp' ? 'flex' : 'none';
    }
    if (dom.adminAdCtaUrlGroup) {
      dom.adminAdCtaUrlGroup.style.display = ctaType === 'url' ? 'flex' : 'none';
    }
    if (dom.adminAdPreviewCard) {
      dom.adminAdPreviewCard.classList.toggle('is-disabled', !enabled);
    }
    if (dom.lblAdminAdPreviewBadge) dom.lblAdminAdPreviewBadge.textContent = badge;
    if (dom.lblAdminAdPreviewHeadline) dom.lblAdminAdPreviewHeadline.textContent = headline;
    if (dom.lblAdminAdPreviewSub) dom.lblAdminAdPreviewSub.textContent = subtext || 'Offer subtext preview';
    if (dom.lblAdminAdPreviewCta) dom.lblAdminAdPreviewCta.textContent = `${ctaLabel} →`;
  }

  function renderAdminAdCampaignSection(preserveInputs = false) {
    if (!isAdminUser() || !dom.adminAdCampaignSection) return;
    const camp = state.adCampaign || {};
    const stats = state.adCampaignStats || { impressions: 0, clicks: 0 };
    const views = Number(stats.impressions) || 0;
    const clicks = Number(stats.clicks) || 0;
    const ctr = views > 0 ? ((clicks / views) * 100).toFixed(1) : '0';

    if (dom.lblAdminAdImpressions) dom.lblAdminAdImpressions.textContent = String(views);
    if (dom.lblAdminAdClicks) dom.lblAdminAdClicks.textContent = String(clicks);
    if (dom.lblAdminAdCtr) dom.lblAdminAdCtr.textContent = `${ctr}%`;
    if (dom.lblAdminAdCampaignStatsPill) {
      dom.lblAdminAdCampaignStatsPill.textContent = `${views} Views · ${clicks} Clicks · ${ctr}% CTR`;
    }

    if (!preserveInputs) {
      if (dom.chkAdminAdOfferEnabled) dom.chkAdminAdOfferEnabled.checked = camp.enabled !== false;
      if (dom.txtAdminAdSponsor) dom.txtAdminAdSponsor.value = camp.sponsorName || 'Yashraj Frames · Sponsored';
      if (dom.txtAdminAdBadge) dom.txtAdminAdBadge.value = camp.badgeText || 'STUDIO OFFER';
      if (dom.txtAdminAdHeadline) dom.txtAdminAdHeadline.value = camp.headline || 'Custom Royal Gold Portraits & Framing';
      if (dom.txtAdminAdSubtext) dom.txtAdminAdSubtext.value = camp.subtext || '';
      if (dom.txtAdminAdVideoUrl) dom.txtAdminAdVideoUrl.value = camp.videoUrl || '/assets/prompts/yashrajframead.mp4';
      if (dom.txtAdminAdCtaLabel) dom.txtAdminAdCtaLabel.value = camp.ctaLabel || 'Book on WhatsApp';
      if (dom.selAdminAdCtaType) dom.selAdminAdCtaType.value = camp.ctaType || 'whatsapp';
      if (dom.txtAdminAdWhatsappMsg) dom.txtAdminAdWhatsappMsg.value = camp.whatsappMessage || '';
      if (dom.txtAdminAdCtaUrl) dom.txtAdminAdCtaUrl.value = camp.ctaUrl || '';
    }

    if (dom.btnAdminSaveAdCampaign) {
      dom.btnAdminSaveAdCampaign.disabled = Boolean(state.adCampaignSaving);
      dom.btnAdminSaveAdCampaign.textContent = state.adCampaignSaving ? 'Saving...' : 'Save Ad Campaign';
    }
    syncAdminAdCampaignDraftPreview();
  }

  async function loadAdminAdCampaign() {
    if (!isAdminUser() || typeof cloudSync === 'undefined') return;
    const res = await cloudSync.fetchAdminAdCampaign();
    if (!res.ok) return;
    if (res.campaign) state.adCampaign = { ...state.adCampaign, ...res.campaign };
    if (res.stats) state.adCampaignStats = { ...res.stats };
    if (Array.isArray(res.announcements)) state.announcements = res.announcements;
    if (state.currentView === 'admin') {
      const editingAd = Boolean(
        dom.adminAdCampaignSection &&
        document.activeElement &&
        dom.adminAdCampaignSection.contains(document.activeElement)
      );
      renderAdminAdCampaignSection(editingAd);
      renderAdminBroadcastsSection();
    }
  }

  async function handleSaveAdminAdCampaign({ resetStatsOnly = false } = {}) {
    if (!isAdminUser() || state.adCampaignSaving) return;
    const ctaType = (dom.selAdminAdCtaType?.value || 'whatsapp').toLowerCase();
    const rawVideo = (dom.txtAdminAdVideoUrl?.value || '').trim();
    const rawCtaUrl = (dom.txtAdminAdCtaUrl?.value || '').trim();

    if (!resetStatsOnly) {
      if (rawVideo && !sanitizeSafeClientUrl(rawVideo, true)) {
        if (dom.lblAdminAdCampaignStatus) {
          dom.lblAdminAdCampaignStatus.className = 'admin-upi-status-text is-error';
          dom.lblAdminAdCampaignStatus.textContent = 'Video URL must be a valid https:// link or /assets/... file path.';
        }
        showToast('Enter a valid video URL or click Shop Video.');
        return;
      }
      if (ctaType === 'url' && !sanitizeSafeClientUrl(rawCtaUrl, false)) {
        if (dom.lblAdminAdCampaignStatus) {
          dom.lblAdminAdCampaignStatus.className = 'admin-upi-status-text is-error';
          dom.lblAdminAdCampaignStatus.textContent = 'Please enter a valid https:// destination URL.';
        }
        showToast('Please enter a valid https:// destination URL.');
        return;
      }
    }

    state.adCampaignSaving = true;
    renderAdminAdCampaignSection(true);

    const payload = resetStatsOnly
      ? { resetStats: true, resetStatsOnly: true }
      : {
          enabled: dom.chkAdminAdOfferEnabled ? dom.chkAdminAdOfferEnabled.checked : true,
          sponsorName: dom.txtAdminAdSponsor?.value || '',
          badgeText: dom.txtAdminAdBadge?.value || '',
          headline: dom.txtAdminAdHeadline?.value || '',
          subtext: dom.txtAdminAdSubtext?.value || '',
          videoUrl: rawVideo || '/assets/prompts/yashrajframead.mp4',
          ctaLabel: dom.txtAdminAdCtaLabel?.value || '',
          ctaType,
          ctaUrl: ctaType === 'url' ? rawCtaUrl : '',
          whatsappMessage: dom.txtAdminAdWhatsappMsg?.value || ''
        };

    const res = await cloudSync.saveAdminAdCampaign(payload);
    state.adCampaignSaving = false;

    if (!res.ok) {
      if (dom.lblAdminAdCampaignStatus) {
        dom.lblAdminAdCampaignStatus.className = 'admin-upi-status-text is-error';
        dom.lblAdminAdCampaignStatus.textContent = res.error || 'Could not save ad campaign.';
      }
      renderAdminAdCampaignSection(true);
      showToast(res.error || 'Could not save ad campaign.');
      return;
    }

    if (res.campaign) state.adCampaign = { ...state.adCampaign, ...res.campaign };
    if (res.stats) state.adCampaignStats = { ...res.stats };
    if (dom.lblAdminAdCampaignStatus) {
      dom.lblAdminAdCampaignStatus.className = 'admin-upi-status-text is-ready';
      dom.lblAdminAdCampaignStatus.textContent = resetStatsOnly
        ? 'Ad view & click counters reset to zero.'
        : 'Campaign saved globally! All Free Trial viewers see this offer inside the 21s ad.';
    }
    renderAdminAdCampaignSection(false);
    showToast(resetStatsOnly ? 'Ad metrics reset' : 'Free Trial Ad Campaign saved!');
  }

  function renderAdminBroadcastsSection() {
    if (!isAdminUser() || !dom.adminBroadcastSection) return;
    const list = Array.isArray(state.announcements) ? state.announcements : [];
    const pushStats = state.admin.pushStats || { subscribedUsers: 0, subscribedDevices: 0 };
    if (dom.lblAdminPushDevicesPill) {
      const devCount = Number(pushStats.subscribedDevices) || 0;
      const usrCount = Number(pushStats.subscribedUsers) || 0;
      dom.lblAdminPushDevicesPill.textContent = devCount > 0
        ? `${devCount} push ${devCount === 1 ? 'device' : 'devices'} (${usrCount} ${usrCount === 1 ? 'user' : 'users'})`
        : '0 push devices yet';
    }
    if (dom.lblAdminBroadcastCountPill) {
      dom.lblAdminBroadcastCountPill.textContent = `${list.length} active`;
    }

    const targetType = dom.selAdminNoticeTargetType ? (dom.selAdminNoticeTargetType.value || 'all') : 'all';
    if (dom.adminNoticeTargetUserWrap) {
      dom.adminNoticeTargetUserWrap.style.display = targetType === 'user' ? 'flex' : 'none';
    }
    if (dom.adminNoticeTargetTierWrap) {
      dom.adminNoticeTargetTierWrap.style.display = targetType === 'tier' ? 'flex' : 'none';
    }
    if (dom.selAdminNoticeTargetUser) {
      const prevSelected = dom.selAdminNoticeTargetUser.value;
      const users = Array.isArray(state.admin.users) ? state.admin.users : [];
      const userOptions = users.map(u => {
        const name = u.full_name || 'Studio Member';
        const email = u.email || u.user_id;
        const devCount = Number(u.push_devices_count) || 0;
        const pushTag = devCount > 0 ? ` [${devCount} push]` : '';
        return `<option value="${escapeHtml(u.user_id)}">${escapeHtml(`${name} (${email})${pushTag}`)}</option>`;
      });
      dom.selAdminNoticeTargetUser.innerHTML = '<option value="">Choose a subscriber...</option>' + userOptions.join('');
      if (prevSelected && users.some(u => u.user_id === prevSelected)) {
        dom.selAdminNoticeTargetUser.value = prevSelected;
      } else if (state.admin.selectedUserId && users.some(u => u.user_id === state.admin.selectedUserId)) {
        dom.selAdminNoticeTargetUser.value = state.admin.selectedUserId;
      }
    }

    if (!dom.adminBroadcastsList) return;
    if (list.length === 0) {
      dom.adminBroadcastsList.innerHTML = '<div class="admin-log-empty">No active broadcasts.</div>';
      return;
    }
    dom.adminBroadcastsList.innerHTML = list.map(ann => `
      <div class="admin-broadcast-item">
        <div class="admin-broadcast-item-copy">
          <strong>${escapeHtml(ann.title)}</strong>
          <span>${escapeHtml(ann.message)}</span>
          <small>${escapeHtml(formatRelativeTime(ann.createdAt))} · ${escapeHtml(ann.actionType || 'none')}</small>
        </div>
        <button type="button" class="admin-btn-secondary admin-btn-xs" data-admin-del-broadcast="${escapeHtml(ann.id)}">Remove</button>
      </div>
    `).join('');
  }

  async function handlePublishAdminBroadcast() {
    if (!isAdminUser()) return;
    const targetType = dom.selAdminNoticeTargetType?.value || 'all';
    const targetUserId = dom.selAdminNoticeTargetUser?.value || '';
    const targetTier = dom.selAdminNoticeTargetTier?.value || 'free';
    const title = (dom.txtAdminBroadcastTitle?.value || '').trim();
    const message = (dom.txtAdminBroadcastMsg?.value || '').trim();
    const tone = dom.selAdminBroadcastTone?.value || 'gold';
    const actionType = dom.selAdminBroadcastAction?.value || 'explore_home';
    const sendPush = dom.chkAdminNoticeSendPush ? dom.chkAdminNoticeSendPush.checked : true;

    if (targetType === 'user' && !targetUserId) {
      if (dom.lblAdminBroadcastStatus) {
        dom.lblAdminBroadcastStatus.className = 'admin-upi-status-text is-error';
        dom.lblAdminBroadcastStatus.textContent = 'Select a subscriber before sending a personal custom notice.';
      }
      showToast('Select a subscriber first.');
      return;
    }

    if (!title || !message) {
      if (dom.lblAdminBroadcastStatus) {
        dom.lblAdminBroadcastStatus.className = 'admin-upi-status-text is-error';
        dom.lblAdminBroadcastStatus.textContent = 'Enter both a notice title and custom message before sending.';
      }
      showToast('Enter notice title and message.');
      return;
    }

    if (dom.btnAdminPublishBroadcast) {
      dom.btnAdminPublishBroadcast.disabled = true;
      dom.btnAdminPublishBroadcast.textContent = 'Sending...';
    }
    const res = await cloudSync.sendAdminNotification({
      targetType,
      targetUserId,
      targetTier,
      title,
      message,
      tone,
      actionType,
      sendPush
    });
    if (dom.btnAdminPublishBroadcast) {
      dom.btnAdminPublishBroadcast.disabled = false;
      dom.btnAdminPublishBroadcast.textContent = 'Send Notice';
    }
    if (!res.ok) {
      if (dom.lblAdminBroadcastStatus) {
        dom.lblAdminBroadcastStatus.className = 'admin-upi-status-text is-error';
        dom.lblAdminBroadcastStatus.textContent = res.error || 'Could not send custom notice.';
      }
      showToast(res.error || 'Could not send custom notice.');
      return;
    }

    if (Array.isArray(res.announcements)) {
      state.announcements = res.announcements;
    }
    if (dom.txtAdminBroadcastTitle) dom.txtAdminBroadcastTitle.value = '';
    if (dom.txtAdminBroadcastMsg) dom.txtAdminBroadcastMsg.value = '';

    const pushSummary = sendPush
      ? (res.pushDelivered > 0
        ? ` · ${res.pushDelivered} phone/desktop OS pop-up${res.pushDelivered === 1 ? '' : 's'} delivered`
        : (res.deviceCount > 0 && res.pushError
          ? ` · Saved to Bell (push delivery note: ${res.pushError})`
          : ' · Saved to Bell only (0 enabled push devices yet — user must open full app & tap Turn On Alerts)'))
      : ' · Saved to Notification Bell only';

    const audienceLabel = targetType === 'user'
      ? (res.recipientName || 'selected subscriber')
      : (targetType === 'tier'
        ? `${getPlanDisplayName(res.targetTier)} (${res.recipientCount} ${res.recipientCount === 1 ? 'member' : 'members'})`
        : `all ${res.recipientCount} studio members`);

    if (dom.lblAdminBroadcastStatus) {
      dom.lblAdminBroadcastStatus.className = 'admin-upi-status-text is-ready';
      dom.lblAdminBroadcastStatus.textContent = `Sent to ${audienceLabel}${pushSummary}.`;
    }
    renderAdminBroadcastsSection();
    void loadNotifications(true);
    showToast(
      sendPush && res.pushDelivered > 0
        ? `Sent & popped on ${res.pushDelivered} device${res.pushDelivered === 1 ? '' : 's'}!`
        : `Notice sent to ${audienceLabel} (recipient must enable Alerts in full tab/PWA for OS pop-ups)`
    );
  }

  async function handleDeleteAdminBroadcast(annId) {
    if (!isAdminUser() || !annId) return;
    const res = await cloudSync.deleteAdminBroadcast(annId);
    if (!res.ok) {
      showToast(res.error || 'Failed to remove announcement');
      return;
    }
    state.announcements = Array.isArray(res.announcements) ? res.announcements : [];
    renderAdminBroadcastsSection();
    void loadNotifications(true);
    showToast('Announcement removed');
  }

  function renderAdminPinBadgesManager() {
    if (!isAdminUser()) return;
    const allPins = getAllPrompts();
    const filterQ = dom.adminBadgePinSearch ? dom.adminBadgePinSearch.value.trim().toLowerCase() : '';
    const badgedEntries = Object.entries(state.pinBadges || {});

    if (dom.adminBadgeActiveCount) {
      dom.adminBadgeActiveCount.textContent = `${badgedEntries.length} tagged ${badgedEntries.length === 1 ? 'pin' : 'pins'}`;
    }

    if (dom.adminBadgePinSelect) {
      const prevVal = dom.adminBadgePinSelect.value;
      const filteredPins = filterQ
        ? allPins.filter(p =>
            String(p.title || '').toLowerCase().includes(filterQ) ||
            String(p.category || '').toLowerCase().includes(filterQ) ||
            String(p.id).includes(filterQ)
          )
        : allPins;
      dom.adminBadgePinSelect.innerHTML = filteredPins.length === 0
        ? '<option value="">No matching pins</option>'
        : filteredPins.map(p => {
            const b = getPinSpotlightBadge(p.id);
            const tagSuffix = b ? ` [${b.label}]` : '';
            return `<option value="${escapeHtml(String(p.id))}">${escapeHtml(p.title)} (${escapeHtml(p.category)})${escapeHtml(tagSuffix)}</option>`;
          }).join('');
      if (prevVal && filteredPins.some(p => String(p.id) === prevVal)) {
        dom.adminBadgePinSelect.value = prevVal;
      }
      syncAdminBadgeComposerInputsFromSelection();
    }

    if (dom.adminBadgedPinsGrid) {
      if (badgedEntries.length === 0) {
        dom.adminBadgedPinsGrid.innerHTML = '<div class="admin-log-empty">No pins tagged yet. Pick any style above or open any pin card to attach a Best Seller / Trending tag.</div>';
      } else {
        const pinMap = new Map(allPins.map(p => [String(p.id), p]));
        dom.adminBadgedPinsGrid.innerHTML = badgedEntries.map(([pinId, badge]) => {
          const pin = pinMap.get(String(pinId));
          const title = pin ? pin.title : `Style #${pinId}`;
          const img = pin ? (pin.thumbnail || pin.referenceImage || pin.image || 'assets/prompts/01.jpeg') : 'assets/prompts/01.jpeg';
          return `
            <div class="admin-badged-pin-card">
              <img class="admin-badged-pin-thumb" src="${escapeHtml(img)}" alt="${escapeHtml(title)}" />
              <div class="admin-badged-pin-meta">
                <div class="admin-badged-pin-title">${escapeHtml(title)}</div>
                <div>
                  <span class="pin-spotlight-badge tone-${escapeHtml(badge.tone)}">${escapeHtml(badge.label)}</span>
                </div>
                <div class="admin-badged-pin-actions">
                  <button type="button" class="admin-badged-mini-btn" data-admin-edit-badge="${escapeHtml(String(pinId))}">Edit</button>
                  <button type="button" class="admin-badged-mini-btn danger" data-admin-remove-badge="${escapeHtml(String(pinId))}">Remove</button>
                </div>
              </div>
            </div>
          `;
        }).join('');
      }
    }
  }

  function syncAdminBadgeComposerInputsFromSelection() {
    if (!dom.adminBadgePinSelect) return;
    const pinId = dom.adminBadgePinSelect.value;
    const badge = getPinSpotlightBadge(pinId);
    if (dom.txtAdminBadgeLabel) {
      dom.txtAdminBadgeLabel.value = badge ? badge.label : '';
    }
    if (dom.selAdminBadgeTone && badge) {
      dom.selAdminBadgeTone.value = badge.tone;
    }
    if (dom.adminBadgePresetRow) {
      dom.adminBadgePresetRow.querySelectorAll('.admin-badge-preset-btn').forEach(btn => {
        const isMatch = Boolean(badge && btn.getAttribute('data-badge-label') === badge.label);
        btn.classList.toggle('active', isMatch);
      });
    }
  }

  async function loadAdminDashboard(silent = false) {
    if (!isAdminUser()) return;
    if (!silent) {
      state.admin.loading = true;
      renderAdminDashboard();
    }

    if (!state.admin.realtimeSubscribed) {
      state.admin.realtimeSubscribed = true;
      cloudSync.subscribeAdminRealtime(() => {
        if (isAdminUser()) loadAdminDashboard(true);
      });
    }

    void cloudSync.fetchPinBadges().then(bRes => {
      if (bRes?.ok && bRes.badges) {
        applyServerPinBadges(bRes.badges);
      }
    });
    void loadUpiConfig();
    void loadAdminAdCampaign();

    let res;
    try {
      res = await cloudSync.fetchAdminDashboardData();
    } catch (err) {
      res = { ok: false, error: err?.message || 'Unexpected error loading Admin Console' };
    } finally {
      state.admin.loading = false;
    }

    if (!res.ok) {
      state.admin.error = res.error || 'Could not load admin dashboard';
      state.admin.needsSqlMigration = Boolean(res.needsSqlMigration);
      if (!silent || state.currentView === 'admin') {
        showToast(state.admin.error);
      }
      renderAdminDashboard();
      return;
    }

    state.admin.error = null;
    state.admin.users = res.users || [];
    state.admin.logs = res.logs || [];
    state.admin.pushStats = res.pushStats || { subscribedUsers: 0, subscribedDevices: 0 };
    state.admin.needsSqlMigration = Boolean(res.needsSqlMigration);
    state.admin.onlySelfVisible = Boolean(res.onlySelfVisible);

    if (!state.admin.selectedUserId || !state.admin.users.some(u => u.user_id === state.admin.selectedUserId)) {
      state.admin.selectedUserId = state.admin.users[0]?.user_id || null;
    }

    renderAdminDashboard();
  }

  function buildAdminValidityPayload(userId, source = 'row') {
    if (source === 'inspector' && dom.adminInspValiditySelect) {
      const preset = dom.adminInspValiditySelect.value || '30d';
      if (preset === 'custom') {
        const customDate = dom.adminInspCustomDate ? dom.adminInspCustomDate.value.trim() : '';
        if (!customDate) {
          return { error: 'Please select a custom expiry date' };
        }
        return { access_expires_at: customDate };
      }
      return { validity_preset: preset };
    }
    const rowSelect = dom.adminUsersTableBody?.querySelector(`[data-admin-validity-user="${CSS.escape(String(userId))}"]`);
    if (rowSelect && rowSelect.value) {
      return { validity_preset: rowSelect.value };
    }
    return { validity_preset: '30d' };
  }

  async function handleAdminStatusAction(userId, nextStatus, source = 'row') {
    if (!isAdminUser() || !userId) return;
    const payload = { plan_status: nextStatus };
    if (nextStatus === 'active') {
      const validityPayload = buildAdminValidityPayload(userId, source);
      if (validityPayload.error) {
        showToast(validityPayload.error);
        return;
      }
      Object.assign(payload, validityPayload);
    }
    const res = await cloudSync.adminUpdateSubscription(userId, payload);
    if (!res.ok) {
      showToast(`Admin update failed: ${res.error || 'Check Supabase RLS policies'}`);
      return;
    }
    const idx = state.admin.users.findIndex(u => u.user_id === userId);
    if (idx >= 0 && res.row) {
      state.admin.users[idx] = { ...state.admin.users[idx], ...res.row };
    }
    renderAdminDashboard();
    if (nextStatus === 'active') {
      const vBadge = formatValiditySummary({
        isAdmin: false,
        status: 'active',
        isExpired: Boolean(res.row?.is_expired),
        expiresAt: res.row?.access_expires_at || null
      });
      showToast(`Approved (${vBadge.shortText}) — prompts & AI redirect unlocked!`);
    } else {
      showToast('Subscription Paused — prompts, copy & AI redirect locked!');
    }
  }

  async function handleAdminApplyValidity() {
    if (!isAdminUser() || !state.admin.selectedUserId) return;
    const userId = state.admin.selectedUserId;
    const validityPayload = buildAdminValidityPayload(userId, 'inspector');
    if (validityPayload.error) {
      showToast(validityPayload.error);
      return;
    }
    const selectedUser = state.admin.users.find(u => u.user_id === userId);
    const shouldActivate = !selectedUser || selectedUser.plan_status !== 'paused';
    const res = await cloudSync.adminUpdateSubscription(userId, {
      ...validityPayload,
      ...(shouldActivate ? { plan_status: 'active' } : {})
    });
    if (!res.ok) {
      showToast(`Validity update failed: ${res.error || 'Error'}`);
      return;
    }
    const idx = state.admin.users.findIndex(u => u.user_id === userId);
    if (idx >= 0 && res.row) {
      state.admin.users[idx] = { ...state.admin.users[idx], ...res.row };
    }
    renderAdminDashboard();
    const vBadge = formatValiditySummary({
      isAdmin: false,
      status: res.row?.plan_status || 'active',
      isExpired: Boolean(res.row?.is_expired),
      expiresAt: res.row?.access_expires_at || null
    });
    showToast(`Access validity updated: ${vBadge.text}`);
  }

  async function handleAdminAllotTrial(userId) {
    if (!isAdminUser() || !userId) return;
    const res = await cloudSync.adminUpdateSubscription(userId, {
      plan_tier: 'free',
      plan_status: 'active',
      allot_free_trial: true
    });
    if (!res.ok) {
      showToast(`Free Trial allotment failed: ${res.error || 'Error'}`);
      renderAdminDashboard();
      return;
    }
    const idx = state.admin.users.findIndex(u => u.user_id === userId);
    if (idx >= 0 && res.row) {
      state.admin.users[idx] = { ...state.admin.users[idx], ...res.row };
    }
    renderAdminDashboard();
    showToast('Allotted Free Trial (5 ad-supported prompts · No admin approval needed)');
  }

  async function handleAdminTierChange(userId, nextTier) {
    if (!isAdminUser() || !userId || !nextTier) return;
    if (nextTier === 'free') {
      await handleAdminAllotTrial(userId);
      return;
    }
    const res = await cloudSync.adminUpdateSubscription(userId, { plan_tier: nextTier });
    if (!res.ok) {
      showToast(`Tier update failed: ${res.error || 'Error'}`);
      renderAdminDashboard();
      return;
    }
    const idx = state.admin.users.findIndex(u => u.user_id === userId);
    if (idx >= 0 && res.row) {
      state.admin.users[idx] = { ...state.admin.users[idx], ...res.row };
    }
    renderAdminDashboard();
    showToast(`Plan updated to ${getPlanDisplayName(nextTier)} (${res.row?.plan_status === 'pending' ? 'Click Approve to activate' : 'Updated'})`);
  }

  async function handleAdminSaveNote() {
    if (!isAdminUser() || !state.admin.selectedUserId || !dom.adminInspNoteInput) return;
    const userId = state.admin.selectedUserId;
    const note = dom.adminInspNoteInput.value || '';
    const res = await cloudSync.adminUpdateSubscription(userId, { admin_note: note });
    if (!res.ok) {
      showToast(`Failed to save note: ${res.error || 'Error'}`);
      return;
    }
    const idx = state.admin.users.findIndex(u => u.user_id === userId);
    if (idx >= 0 && res.row) {
      state.admin.users[idx] = { ...state.admin.users[idx], ...res.row };
    }
    renderAdminDashboard();
    showToast('Admin payment/approval note saved');
  }

  function exportAdminUsersCsv() {
    const rows = getFilteredAdminUsers();
    if (rows.length === 0) {
      showToast('No subscriber rows to export');
      return;
    }
    const header = ['Email', 'Full Name', 'Plan Tier', 'Status', 'Validity', 'Access Expires At', 'Prompts Copied', 'AI Redirects', 'Custom Styles', 'Shop Orders', 'Last Prompt', 'Last Active', 'Admin Note'];
    const csvCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [
      header.map(csvCell).join(','),
      ...rows.map(u => [
        u.email || u.user_id,
        u.full_name || '',
        getPlanDisplayName(u.plan_tier || 'free'),
        u.is_expired ? 'expired' : (u.plan_status || 'active'),
        u.validity_label || 'Lifetime',
        u.access_expires_at || 'Lifetime',
        Number(u.prompt_copy_count) || 0,
        Number(u.ai_redirect_count) || 0,
        Number(u.customStyleCount) || 0,
        Number(u.shopOrderCount) || 0,
        u.last_prompt_title || '',
        u.last_active_at || u.updated_at || '',
        u.admin_note || ''
      ].map(csvCell).join(','))
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yashraj-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Subscriber stats exported to CSV');
  }

  function renderView(viewName) {
    if (viewName === 'home') renderHomeFeed();
    else if (viewName === 'boards') renderBoardsView();
    else if (viewName === 'framing') renderFramingStudio();
    else if (viewName === 'saved') renderSavedView();
    else if (viewName === 'history') renderHistoryView();
    else if (viewName === 'admin') loadAdminDashboard();
    updateCounters();
  }

  function refreshCurrentView() {
    renderView(state.currentView);
  }

  // ==========================================================================
  // PINTEREST 2-COLUMN PIN DETAIL MODAL
  // ==========================================================================
  function openPinModal(pinId) {
    const pin = getAllPrompts().find(p => String(p.id) === String(pinId));
    if (!pin) return;

    state.activeModalPin = pin;
    state.isZoomed = false;

    // Track in history
    recordRecent(pin.id);

    // Reset Smart Prompt Customizer & Auto-Fill Client Variables
    state.customizer = { subject: 'default', ratio: 'default', light: 'default', engine: 'default' };
    state.promptVars = {};
    if (dom.pinPromptCustomizer) {
      dom.pinPromptCustomizer.querySelectorAll('.cust-chip').forEach(c => {
        const isFirstDefault = c.getAttribute('data-subject') === 'original'
          || c.getAttribute('data-ratio') === '2:3'
          || c.getAttribute('data-light') === 'studio'
          || c.getAttribute('data-engine') === 'natural'
          || c.getAttribute('data-val') === 'default';
        c.classList.toggle('active', isFirstDefault);
      });
    }

    // Reset Before / After state
    state.isBeforeAfterActive = false;
    if (dom.modalBeforeAfterOverlay) dom.modalBeforeAfterOverlay.classList.remove('active');
    if (dom.lblModalBeforeAfter) dom.lblModalBeforeAfter.textContent = 'Before / After';

    // Media
    const imgSrc = pin.referenceImage || pin.image || pin.thumbnail || 'assets/prompts/royal-portrait.jpg';
    if (dom.modalPinImgWrapper) {
      let modalSkel = dom.modalPinImgWrapper.querySelector('.pin-media-skeleton');
      if (!modalSkel) {
        modalSkel = document.createElement('div');
        modalSkel.className = 'pin-media-skeleton';
        modalSkel.setAttribute('aria-hidden', 'true');
        modalSkel.innerHTML = '<svg class="pin-skeleton-emblem"><use href="#icon-frame"></use></svg>';
        dom.modalPinImgWrapper.prepend(modalSkel);
      }
      dom.modalPinImage.src = imgSrc;
      dom.modalPinImage.alt = pin.title;
      dom.modalPinImage.classList.remove('zoomed');
      bindMediaRevealState(dom.modalPinImgWrapper, dom.modalPinImage);
    } else {
      dom.modalPinImage.src = imgSrc;
      dom.modalPinImage.alt = pin.title;
      dom.modalPinImage.classList.remove('zoomed');
    }
    if (dom.modalBeforeImg) dom.modalBeforeImg.src = imgSrc;

    // Details & Spotlight Badge
    dom.modalPinTitle.textContent = pin.title;
    dom.modalCategoryBadge.textContent = `${pin.category} · Studio Preset`;
    dom.modalPinDesc.textContent = pin.description;
    updateModalSpotlightBadgeUI(pin);

    // Tags
    dom.modalTagsContainer.innerHTML = '';
    if (pin.tags && Array.isArray(pin.tags)) {
      pin.tags.forEach(tag => {
        const span = document.createElement('span');
        span.className = 'modal-tag-pill';
        span.textContent = `#${tag}`;
        span.addEventListener('click', () => {
          closePinModal();
          state.searchQuery = tag;
          if (dom.globalSearchInput) dom.globalSearchInput.value = tag;
          if (dom.searchClearBtn) dom.searchClearBtn.style.display = 'flex';
          syncSearchExpandState();
          switchView('home');
        });
        dom.modalTagsContainer.appendChild(span);
      });
    }

    // Apply subscription lock & showroom visibility (clears prompt from DOM when locked)
    applyModalPromptAccessUI(pin);

    // Favorite state & custom delete action
    updateModalFavState();
    if (dom.btnModalDeleteCustom) {
      dom.btnModalDeleteCustom.style.display = (pin.isCustom && isAdminUser()) ? 'inline-flex' : 'none';
    }

    // Reset Copy Label
    dom.btnModalCopyLabel.textContent = 'Copy Prompt';
    dom.btnModalCopyPrompt.classList.remove('copied');

    // Reset details scroll & share popover, sync ?pin=<id>, load comments, render More Like This suggestions, and show modal
    closePinSharePopover();
    resetPinCommentComposer();
    void loadPinComments(pin.id);
    renderModalRelatedPins(pin);
    const detailsScroll = document.getElementById('modalDetailsScroll');
    if (detailsScroll) detailsScroll.scrollTop = 0;
    if (dom.pinterestModalCard) dom.pinterestModalCard.scrollTop = 0;
    syncPinQueryInUrl(pin.id);
    updateSeoHeadMetadata({
      title: `${pin.title} | Yashraj Frames & Choundeshwari Digital`,
      description: pin.description ? `${pin.description} — Yashraj Frames & Choundeshwari Digital.` : DEFAULT_SEO_DESC,
      url: `${window.location.origin}${window.location.pathname}?pin=${encodeURIComponent(pin.id)}`,
      image: imgSrc
    });
    dom.pinDetailModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function formatCommentTimestamp(isoString) {
    const ms = Date.parse(String(isoString || ''));
    if (Number.isNaN(ms)) return 'Just now';
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 45) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 7 * 86400) return `${Math.floor(diffSec / 86400)}d ago`;
    return new Date(ms).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
  }

  function getSignedInCommentInitials() {
    if (typeof cloudSync === 'undefined' || !cloudSync.user) return 'SM';
    const u = cloudSync.user;
    const rawName = String(
      u.fullName ||
      [u.firstName, u.lastName].filter(Boolean).join(' ') ||
      u.username ||
      u.primaryEmailAddress?.emailAddress ||
      'SM'
    ).trim();
    const parts = rawName.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'SM';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function createCommentSvgIcon(symbolId, width = 14, height = 14) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('aria-hidden', 'true');
    const useEl = document.createElementNS(svgNS, 'use');
    useEl.setAttribute('href', `#${symbolId}`);
    svg.appendChild(useEl);
    return svg;
  }

  function syncPinCommentComposerAuthUI() {
    const signedIn = typeof cloudSync !== 'undefined' && Boolean(cloudSync.user);
    if (dom.modalCommentSignInPrompt) {
      dom.modalCommentSignInPrompt.style.display = signedIn ? 'none' : 'flex';
    }
    if (dom.modalCommentForm) {
      dom.modalCommentForm.style.display = signedIn ? 'flex' : 'none';
      const hasDraft = Boolean(dom.txtModalCommentInput && dom.txtModalCommentInput.value.trim().length > 0);
      dom.modalCommentForm.classList.toggle('is-expanded', Boolean(state.pinComments.composerOpen || hasDraft));
    }
    if (dom.lblModalCommentUserAvatar) {
      dom.lblModalCommentUserAvatar.textContent = getSignedInCommentInitials();
      dom.lblModalCommentUserAvatar.classList.toggle('is-admin', isAdminUser());
    }
    if (dom.commentSortTabs) {
      dom.commentSortTabs.querySelectorAll('.comment-sort-btn').forEach(btn => {
        btn.classList.toggle('active', (btn.getAttribute('data-comment-sort') || 'top') === state.pinComments.sort);
      });
    }
    const textVal = dom.txtModalCommentInput ? dom.txtModalCommentInput.value : '';
    const trimmedLen = textVal.trim().length;
    const rawLen = textVal.length;
    if (dom.lblModalCommentChars) {
      dom.lblModalCommentChars.textContent = `${rawLen} / 500`;
      dom.lblModalCommentChars.classList.toggle('is-near-limit', rawLen >= 420);
    }
    if (dom.btnModalCommentSubmit) {
      dom.btnModalCommentSubmit.disabled = !signedIn || trimmedLen === 0 || Boolean(state.pinComments.submitting);
      dom.btnModalCommentSubmit.textContent = state.pinComments.submitting ? 'Posting...' : 'Comment';
    }
  }

  function resetPinCommentComposer() {
    state.pinComments.perspective = '';
    state.pinComments.error = '';
    state.pinComments.composerOpen = false;
    state.pinComments.submitting = false;
    state.pinComments.replyingToId = '';
    state.pinComments.replyRootId = '';
    state.pinComments.replyTargetName = '';
    state.pinComments.replyDraft = '';
    state.pinComments.replySubmitting = false;
    state.pinComments.editingId = '';
    state.pinComments.editDraft = '';
    state.pinComments.editSubmitting = false;
    state.pinComments.likingId = '';
    state.pinComments.pinningId = '';
    state.pinComments.deletingId = '';
    state.pinComments.expandedThreads = new Set();
    if (dom.txtModalCommentInput) {
      dom.txtModalCommentInput.value = '';
      dom.txtModalCommentInput.rows = 1;
    }
    if (dom.commentPerspectiveTabs) {
      dom.commentPerspectiveTabs.querySelectorAll('.comment-perspective-btn').forEach(btn => {
        btn.classList.toggle('active', (btn.getAttribute('data-comment-perspective') || '') === '');
      });
    }
    syncPinCommentComposerAuthUI();
  }

  function buildCommentItemElement(item, { isReply = false } = {}) {
    const row = document.createElement('article');
    row.className = `pin-comment-item${isReply ? ' is-reply' : ''}`;
    row.setAttribute('data-comment-id', String(item.id));

    const avatar = document.createElement('div');
    avatar.className = `pin-comment-avatar${item.isAdminAuthor ? ' is-admin' : ''}`;
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = String(item.authorInitials || 'SM').slice(0, 2);

    const content = document.createElement('div');
    content.className = 'pin-comment-content';

    if (!isReply && item.isPinned) {
      const pinLabel = document.createElement('div');
      pinLabel.className = 'comment-pinned-label';
      pinLabel.appendChild(createCommentSvgIcon('icon-pin-tack', 12, 12));
      const pinTxt = document.createElement('span');
      pinTxt.textContent = 'Pinned by Yashraj Frames';
      pinLabel.appendChild(pinTxt);
      content.appendChild(pinLabel);
    }

    const metaLine = document.createElement('div');
    metaLine.className = 'pin-comment-meta-line';

    const authorEl = document.createElement('span');
    authorEl.className = 'pin-comment-author';
    authorEl.textContent = item.authorName || 'Studio Member';
    metaLine.appendChild(authorEl);

    const appendSep = () => {
      const sep = document.createElement('span');
      sep.className = 'pin-comment-sep';
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = '·';
      metaLine.appendChild(sep);
    };

    if (item.isAdminAuthor) {
      appendSep();
      const roleEl = document.createElement('span');
      roleEl.className = 'pin-comment-role';
      roleEl.textContent = 'Studio Admin';
      metaLine.appendChild(roleEl);
    }

    if (!isReply && item.perspective) {
      appendSep();
      const perspEl = document.createElement('span');
      perspEl.className = 'pin-comment-perspective';
      perspEl.textContent = item.perspective;
      metaLine.appendChild(perspEl);
    }

    appendSep();
    const timeEl = document.createElement('span');
    timeEl.textContent = formatCommentTimestamp(item.createdAt);
    metaLine.appendChild(timeEl);

    if (item.editedAt) {
      appendSep();
      const editedEl = document.createElement('span');
      editedEl.className = 'pin-comment-edited';
      editedEl.textContent = '(edited)';
      metaLine.appendChild(editedEl);
    }

    content.appendChild(metaLine);

    if (state.pinComments.editingId === item.id) {
      const editForm = document.createElement('div');
      editForm.className = 'inline-edit-form';

      const editInput = document.createElement('textarea');
      editInput.className = 'inline-edit-textarea';
      editInput.maxLength = 500;
      editInput.rows = 2;
      editInput.value = state.pinComments.editDraft;
      editInput.setAttribute('data-edit-input', String(item.id));
      editInput.setAttribute('aria-label', 'Edit comment');

      const footer = document.createElement('div');
      footer.className = 'inline-reply-footer';

      const cancelEditBtn = document.createElement('button');
      cancelEditBtn.type = 'button';
      cancelEditBtn.className = 'btn-comment-cancel';
      cancelEditBtn.setAttribute('data-cancel-edit', String(item.id));
      cancelEditBtn.textContent = 'Cancel';

      const saveEditBtn = document.createElement('button');
      saveEditBtn.type = 'button';
      saveEditBtn.className = 'btn-comment-submit';
      saveEditBtn.setAttribute('data-save-edit', String(item.id));
      saveEditBtn.disabled = state.pinComments.editSubmitting || !state.pinComments.editDraft.trim();
      saveEditBtn.textContent = state.pinComments.editSubmitting ? 'Saving...' : 'Save';

      footer.appendChild(cancelEditBtn);
      footer.appendChild(saveEditBtn);
      editForm.appendChild(editInput);
      editForm.appendChild(footer);
      content.appendChild(editForm);
    } else {
      const bodyEl = document.createElement('p');
      bodyEl.className = 'pin-comment-body';
      bodyEl.textContent = item.body || '';
      content.appendChild(bodyEl);
    }

    // YouTube + Pinterest action row (Like, Creator Heart, Reply, Pin, Edit, Delete)
    const actionsBar = document.createElement('div');
    actionsBar.className = 'comment-actions-bar';

    const likeBtn = document.createElement('button');
    likeBtn.type = 'button';
    likeBtn.className = `comment-action-icon-btn${item.isLiked ? ' is-liked' : ''}`;
    likeBtn.setAttribute('data-like-comment', String(item.id));
    likeBtn.disabled = state.pinComments.likingId === item.id;
    likeBtn.setAttribute('aria-pressed', item.isLiked ? 'true' : 'false');
    likeBtn.appendChild(createCommentSvgIcon('icon-heart', 14, 14));
    const likeCountSpan = document.createElement('span');
    likeCountSpan.textContent = item.likeCount > 0 ? String(item.likeCount) : 'Like';
    likeBtn.appendChild(likeCountSpan);
    actionsBar.appendChild(likeBtn);

    if (item.isAdminHearted) {
      const creatorHeart = document.createElement('span');
      creatorHeart.className = 'comment-creator-heart';
      creatorHeart.title = 'Hearted by Yashraj Frames';
      const dot = document.createElement('span');
      dot.className = 'comment-creator-heart-dot';
      dot.textContent = '♥';
      const label = document.createElement('span');
      label.textContent = 'Yashraj Frames';
      creatorHeart.appendChild(dot);
      creatorHeart.appendChild(label);
      actionsBar.appendChild(creatorHeart);
    }

    const replyBtn = document.createElement('button');
    replyBtn.type = 'button';
    replyBtn.className = 'comment-action-text-btn';
    replyBtn.setAttribute('data-reply-comment', String(item.id));
    replyBtn.setAttribute('data-reply-author', String(item.authorName || 'Member'));
    replyBtn.setAttribute('data-reply-root', String(item.parentId || item.id));
    replyBtn.textContent = 'Reply';
    actionsBar.appendChild(replyBtn);

    if (item.canPin) {
      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.className = `comment-action-text-btn${item.isPinned ? ' is-active' : ''}`;
      pinBtn.setAttribute('data-pin-comment', String(item.id));
      pinBtn.disabled = state.pinComments.pinningId === item.id;
      pinBtn.textContent = state.pinComments.pinningId === item.id
        ? 'Updating...'
        : (item.isPinned ? 'Unpin' : 'Pin');
      actionsBar.appendChild(pinBtn);
    }

    if (item.canEdit && state.pinComments.editingId !== item.id) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'comment-action-text-btn';
      editBtn.setAttribute('data-edit-comment', String(item.id));
      editBtn.textContent = 'Edit';
      actionsBar.appendChild(editBtn);
    }

    if (item.canDelete) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'comment-action-text-btn is-danger';
      delBtn.setAttribute('data-delete-comment', String(item.id));
      delBtn.disabled = state.pinComments.deletingId === item.id;
      delBtn.textContent = state.pinComments.deletingId === item.id ? 'Removing...' : 'Delete';
      actionsBar.appendChild(delBtn);
    }

    content.appendChild(actionsBar);

    if (state.pinComments.replyingToId === item.id) {
      const replyBox = document.createElement('div');
      replyBox.className = 'inline-reply-composer';

      const replyInput = document.createElement('textarea');
      replyInput.className = 'inline-reply-textarea';
      replyInput.maxLength = 500;
      replyInput.rows = 2;
      replyInput.placeholder = `Reply to ${item.authorName || 'member'}...`;
      replyInput.value = state.pinComments.replyDraft;
      replyInput.setAttribute('data-reply-input', String(item.id));
      replyInput.setAttribute('aria-label', `Reply to ${item.authorName || 'member'}`);

      const replyFooter = document.createElement('div');
      replyFooter.className = 'inline-reply-footer';

      const cancelReplyBtn = document.createElement('button');
      cancelReplyBtn.type = 'button';
      cancelReplyBtn.className = 'btn-comment-cancel';
      cancelReplyBtn.setAttribute('data-cancel-reply', String(item.id));
      cancelReplyBtn.textContent = 'Cancel';

      const submitReplyBtn = document.createElement('button');
      submitReplyBtn.type = 'button';
      submitReplyBtn.className = 'btn-comment-submit';
      submitReplyBtn.setAttribute('data-submit-reply', String(item.id));
      submitReplyBtn.disabled = state.pinComments.replySubmitting || !state.pinComments.replyDraft.trim();
      submitReplyBtn.textContent = state.pinComments.replySubmitting ? 'Replying...' : 'Reply';

      replyFooter.appendChild(cancelReplyBtn);
      replyFooter.appendChild(submitReplyBtn);
      replyBox.appendChild(replyInput);
      replyBox.appendChild(replyFooter);
      content.appendChild(replyBox);
    }

    row.appendChild(avatar);
    row.appendChild(content);
    return row;
  }

  function renderPinComments() {
    if (!dom.modalCommentsList) return;
    const items = Array.isArray(state.pinComments.items) ? state.pinComments.items : [];
    const totalCount = items.length;

    if (dom.lblModalCommentsCount) {
      dom.lblModalCommentsCount.textContent = String(totalCount);
    }
    if (dom.lblModalTopCommentCount) {
      dom.lblModalTopCommentCount.textContent = String(totalCount);
    }
    if (dom.commentSortTabs) {
      dom.commentSortTabs.querySelectorAll('.comment-sort-btn').forEach(btn => {
        btn.classList.toggle('active', (btn.getAttribute('data-comment-sort') || 'top') === state.pinComments.sort);
      });
    }

    if (dom.modalCommentError) {
      if (state.pinComments.error) {
        dom.modalCommentError.textContent = state.pinComments.error;
        dom.modalCommentError.style.display = 'block';
      } else {
        dom.modalCommentError.textContent = '';
        dom.modalCommentError.style.display = 'none';
      }
    }

    dom.modalCommentsList.innerHTML = '';

    if (state.pinComments.loading && items.length === 0) {
      const loadingEl = document.createElement('div');
      loadingEl.className = 'modal-comments-loading';
      loadingEl.textContent = 'Loading comments...';
      dom.modalCommentsList.appendChild(loadingEl);
      return;
    }

    if (items.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.className = 'modal-comments-empty';
      emptyEl.textContent = 'No comments yet. Be the first to share what you think!';
      dom.modalCommentsList.appendChild(emptyEl);
      return;
    }

    const topLevel = [];
    const repliesByParent = new Map();
    items.forEach((item) => {
      if (item.parentId) {
        if (!repliesByParent.has(item.parentId)) repliesByParent.set(item.parentId, []);
        repliesByParent.get(item.parentId).push(item);
      } else {
        topLevel.push(item);
      }
    });

    topLevel.forEach((parentItem) => {
      const thread = document.createElement('div');
      thread.className = 'pin-comment-thread';

      thread.appendChild(buildCommentItemElement(parentItem, { isReply: false }));

      const childReplies = repliesByParent.get(parentItem.id) || [];
      if (childReplies.length > 0) {
        const repliesBlock = document.createElement('div');
        repliesBlock.className = 'comment-replies-block';

        const isExpanded = state.pinComments.expandedThreads.has(parentItem.id);
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'comment-replies-toggle';
        toggleBtn.setAttribute('data-toggle-replies', String(parentItem.id));
        toggleBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
        const replyWord = childReplies.length === 1 ? 'reply' : 'replies';
        toggleBtn.textContent = isExpanded
          ? `▴ Hide ${childReplies.length} ${replyWord}`
          : `▾ ${childReplies.length} ${replyWord}`;
        repliesBlock.appendChild(toggleBtn);

        if (isExpanded) {
          const repliesThread = document.createElement('div');
          repliesThread.className = 'comment-replies-thread';
          childReplies.forEach((replyItem) => {
            repliesThread.appendChild(buildCommentItemElement(replyItem, { isReply: true }));
          });
          repliesBlock.appendChild(repliesThread);
        }

        thread.appendChild(repliesBlock);
      }

      dom.modalCommentsList.appendChild(thread);
    });
  }

  async function loadPinComments(pinId) {
    const cleanId = String(pinId ?? '').trim();
    if (!cleanId || typeof cloudSync === 'undefined') return;
    state.pinComments.pinId = cleanId;
    state.pinComments.loading = true;
    state.pinComments.error = '';
    if (state.pinComments.items.length === 0 || state.pinComments.items[0]?.pinId !== cleanId) {
      state.pinComments.items = [];
    }
    renderPinComments();

    const res = await cloudSync.fetchPinComments(cleanId, { sort: state.pinComments.sort });
    if (!state.activeModalPin || String(state.activeModalPin.id) !== cleanId) return;

    state.pinComments.loading = false;
    if (!res.ok) {
      state.pinComments.error = res.error || 'Could not load comments right now.';
      renderPinComments();
      return;
    }
    state.pinComments.items = res.comments || [];
    renderPinComments();
  }

  async function submitPinComment() {
    if (!state.activeModalPin || state.pinComments.submitting) return;
    if (typeof cloudSync === 'undefined' || !cloudSync.user) {
      closePinModal();
      void openClerkAuthModal('signIn');
      return;
    }
    const cleanPinId = String(state.activeModalPin.id);
    const bodyText = (dom.txtModalCommentInput?.value || '').trim();
    if (!bodyText) return;

    state.pinComments.submitting = true;
    state.pinComments.error = '';
    syncPinCommentComposerAuthUI();

    const res = await cloudSync.postPinComment({
      pinId: cleanPinId,
      body: bodyText,
      perspective: state.pinComments.perspective || '',
      sort: state.pinComments.sort
    });

    state.pinComments.submitting = false;
    if (!res.ok) {
      state.pinComments.error = res.error || 'Could not post comment.';
      syncPinCommentComposerAuthUI();
      renderPinComments();
      return;
    }

    if (dom.txtModalCommentInput) {
      dom.txtModalCommentInput.value = '';
      dom.txtModalCommentInput.rows = 1;
    }
    state.pinComments.composerOpen = false;
    state.pinComments.perspective = '';
    if (dom.commentPerspectiveTabs) {
      dom.commentPerspectiveTabs.querySelectorAll('.comment-perspective-btn').forEach(btn => {
        btn.classList.toggle('active', (btn.getAttribute('data-comment-perspective') || '') === '');
      });
    }
    if (state.activeModalPin && String(state.activeModalPin.id) === cleanPinId) {
      state.pinComments.items = Array.isArray(res.comments) ? res.comments : state.pinComments.items;
    }
    syncPinCommentComposerAuthUI();
    renderPinComments();
    showToast('Comment posted');
  }

  async function submitPinCommentReply() {
    if (!state.activeModalPin || !state.pinComments.replyingToId || state.pinComments.replySubmitting) return;
    if (typeof cloudSync === 'undefined' || !cloudSync.user) {
      closePinModal();
      void openClerkAuthModal('signIn');
      return;
    }
    const cleanPinId = String(state.activeModalPin.id);
    const parentId = state.pinComments.replyingToId;
    const rootId = state.pinComments.replyRootId || parentId;
    const bodyText = String(state.pinComments.replyDraft || '').trim();
    if (!bodyText) return;

    state.pinComments.replySubmitting = true;
    state.pinComments.error = '';
    renderPinComments();

    const res = await cloudSync.postPinComment({
      pinId: cleanPinId,
      body: bodyText,
      parentId,
      sort: state.pinComments.sort
    });

    state.pinComments.replySubmitting = false;
    if (!res.ok) {
      state.pinComments.error = res.error || 'Could not post reply.';
      renderPinComments();
      return;
    }

    state.pinComments.replyingToId = '';
    state.pinComments.replyRootId = '';
    state.pinComments.replyTargetName = '';
    state.pinComments.replyDraft = '';
    state.pinComments.expandedThreads.add(rootId);
    if (state.activeModalPin && String(state.activeModalPin.id) === cleanPinId && Array.isArray(res.comments)) {
      state.pinComments.items = res.comments;
    }
    renderPinComments();
    showToast('Reply added');
  }

  async function handleSaveEditComment(commentId) {
    if (!state.activeModalPin || !commentId || state.pinComments.editSubmitting) return;
    const cleanPinId = String(state.activeModalPin.id);
    const nextBody = String(state.pinComments.editDraft || '').trim();
    if (!nextBody) return;

    state.pinComments.editSubmitting = true;
    state.pinComments.error = '';
    renderPinComments();

    const res = await cloudSync.editPinComment({
      pinId: cleanPinId,
      commentId: String(commentId),
      body: nextBody,
      sort: state.pinComments.sort
    });

    state.pinComments.editSubmitting = false;
    if (!res.ok) {
      state.pinComments.error = res.error || 'Could not update comment.';
      renderPinComments();
      return;
    }

    state.pinComments.editingId = '';
    state.pinComments.editDraft = '';
    if (state.activeModalPin && String(state.activeModalPin.id) === cleanPinId && Array.isArray(res.comments)) {
      state.pinComments.items = res.comments;
    }
    renderPinComments();
    showToast('Comment updated');
  }

  async function handleToggleLikeComment(commentId) {
    if (!state.activeModalPin || !commentId || state.pinComments.likingId) return;
    if (typeof cloudSync === 'undefined' || !cloudSync.user) {
      closePinModal();
      void openClerkAuthModal('signIn');
      return;
    }
    const cleanPinId = String(state.activeModalPin.id);
    state.pinComments.likingId = String(commentId);
    state.pinComments.error = '';

    const res = await cloudSync.toggleLikePinComment({
      pinId: cleanPinId,
      commentId: String(commentId),
      sort: state.pinComments.sort
    });

    state.pinComments.likingId = '';
    if (!res.ok) {
      state.pinComments.error = res.error || 'Could not update like.';
      renderPinComments();
      return;
    }

    if (state.activeModalPin && String(state.activeModalPin.id) === cleanPinId && Array.isArray(res.comments)) {
      state.pinComments.items = res.comments;
    }
    renderPinComments();
  }

  async function handleTogglePinComment(commentId) {
    if (!state.activeModalPin || !commentId || state.pinComments.pinningId || !isAdminUser()) return;
    const cleanPinId = String(state.activeModalPin.id);
    state.pinComments.pinningId = String(commentId);
    state.pinComments.error = '';
    renderPinComments();

    const res = await cloudSync.togglePinComment({
      pinId: cleanPinId,
      commentId: String(commentId),
      sort: state.pinComments.sort
    });

    state.pinComments.pinningId = '';
    if (!res.ok) {
      state.pinComments.error = res.error || 'Could not pin comment.';
      renderPinComments();
      return;
    }

    if (state.activeModalPin && String(state.activeModalPin.id) === cleanPinId && Array.isArray(res.comments)) {
      state.pinComments.items = res.comments;
    }
    renderPinComments();
    showToast('Pinned comment updated');
  }

  async function handleDeletePinComment(commentId) {
    if (!state.activeModalPin || !commentId || state.pinComments.deletingId) return;
    const cleanPinId = String(state.activeModalPin.id);
    state.pinComments.deletingId = String(commentId);
    state.pinComments.error = '';
    renderPinComments();

    const res = await cloudSync.deletePinComment({
      pinId: cleanPinId,
      commentId: String(commentId),
      sort: state.pinComments.sort
    });

    state.pinComments.deletingId = '';
    if (!res.ok) {
      state.pinComments.error = res.error || 'Could not delete comment.';
      renderPinComments();
      return;
    }

    if (state.activeModalPin && String(state.activeModalPin.id) === cleanPinId) {
      state.pinComments.items = Array.isArray(res.comments)
        ? res.comments
        : state.pinComments.items.filter(c => c.id !== commentId && c.parentId !== commentId);
    }
    renderPinComments();
    showToast('Comment removed');
  }

  const RELATED_CATEGORY_CLUSTERS = {
    wedding: ['royal', 'traditional', 'couple', 'portrait'],
    royal: ['wedding', 'traditional', 'cinematic', 'portrait'],
    traditional: ['wedding', 'royal', 'festival', 'portrait'],
    couple: ['wedding', 'cinematic', 'portrait'],
    portrait: ['editorial portrait', 'cinematic', 'royal', 'traditional'],
    'editorial portrait': ['portrait', 'cinematic', 'birthday'],
    cinematic: ['portrait', 'editorial portrait', 'royal', 'couple'],
    birthday: ['baby photography', 'festival', 'portrait', 'cinematic'],
    'baby photography': ['birthday', 'family', 'traditional', 'portrait'],
    festival: ['traditional', 'wedding', 'birthday'],
    restoration: ['portrait', 'traditional', 'royal'],
    passport: ['portrait', 'restoration']
  };

  function getRelatedPins(sourcePin, maxCount = 8) {
    if (!sourcePin) return [];
    const allPins = getAllPrompts();
    const sourceId = String(sourcePin.id);
    const sourceCat = String(sourcePin.category || '').trim().toLowerCase();
    const adjacentCats = new Set(RELATED_CATEGORY_CLUSTERS[sourceCat] || []);
    const sourceTags = new Set(
      (Array.isArray(sourcePin.tags) ? sourcePin.tags : [])
        .map(t => String(t || '').trim().toLowerCase())
        .filter(Boolean)
    );
    const stopWords = new Set(['portrait', 'style', 'photo', 'studio', 'image', 'with', 'from', 'the', 'and', 'for', 'preset']);
    const sourceTokens = new Set(
      `${sourcePin.title || ''} ${sourcePin.description || ''}`
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(w => w.length >= 4 && !stopWords.has(w))
    );

    const scored = [];
    for (let i = 0; i < allPins.length; i += 1) {
      const candidate = allPins[i];
      if (!candidate || String(candidate.id) === sourceId) continue;

      let score = 0;
      const candCat = String(candidate.category || '').trim().toLowerCase();
      if (sourceCat && candCat === sourceCat) {
        score += 70;
      } else if (adjacentCats.has(candCat)) {
        score += 26;
      }

      const candTags = Array.isArray(candidate.tags) ? candidate.tags : [];
      for (let t = 0; t < candTags.length; t += 1) {
        const tag = String(candTags[t] || '').trim().toLowerCase();
        if (tag && sourceTags.has(tag)) score += 24;
      }

      if (sourceTokens.size > 0) {
        const candWords = `${candidate.title || ''} ${candidate.description || ''}`
          .toLowerCase()
          .split(/[^a-z0-9]+/);
        const seenCand = new Set();
        for (let w = 0; w < candWords.length; w += 1) {
          const word = candWords[w];
          if (word.length >= 4 && sourceTokens.has(word) && !seenCand.has(word)) {
            seenCand.add(word);
            score += 9;
          }
        }
      }

      if (candidate.featured) score += 4;
      const badgeBonus = getPinSpotlightBadge(candidate.id) ? 3 : 0;
      score += badgeBonus;

      scored.push({
        pin: candidate,
        score,
        tie: ((Number(candidate.id) || i) * 2654435761) % 100
      });
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.tie - b.tie;
    });

    return scored.slice(0, maxCount).map(item => item.pin);
  }

  function renderModalRelatedPins(pin) {
    if (!dom.modalRelatedSection || !dom.modalRelatedGrid) return;
    const related = getRelatedPins(pin, 8);
    if (related.length === 0) {
      dom.modalRelatedSection.style.display = 'none';
      dom.modalRelatedGrid.innerHTML = '';
      return;
    }

    dom.modalRelatedSection.style.display = 'flex';
    const catLabel = pin.category || 'Studio';
    if (dom.lblModalRelatedSub) {
      dom.lblModalRelatedSub.textContent = `${catLabel} · ${related.length} matching presets`;
    }
    if (dom.lblModalExploreCatText) {
      dom.lblModalExploreCatText.textContent = `More ${catLabel}`;
    }

    dom.modalRelatedGrid.innerHTML = '';
    const ratios = ['3 / 4', '4 / 5', '3 / 4', '2 / 3'];

    related.forEach((relPin, idx) => {
      const isFav = state.favorites.has(relPin.id);
      const imgSrc = relPin.thumbnail || relPin.referenceImage || relPin.image || 'assets/prompts/01.jpeg';
      const spotlightBadge = getPinSpotlightBadge(relPin.id);
      const badgeHtml = spotlightBadge
        ? `<span class="pin-spotlight-badge tone-${escapeHtml(spotlightBadge.tone)}">${escapeHtml(spotlightBadge.label)}</span>`
        : '';

      const card = document.createElement('article');
      card.className = 'related-pin-card';
      card.setAttribute('data-action', 'view-pin');
      card.setAttribute('data-id', String(relPin.id));
      card.innerHTML = `
        <div class="related-pin-media is-media-loading" style="--related-ratio: ${ratios[idx % ratios.length]};">
          <div class="pin-media-skeleton" aria-hidden="true">
            <svg class="pin-skeleton-emblem"><use href="#icon-frame"></use></svg>
          </div>
          ${badgeHtml}
          <img
            class="related-pin-img"
            src="${escapeHtml(imgSrc)}"
            alt="${escapeHtml(relPin.title)}"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
          />
          <button
            type="button"
            class="related-pin-fav-btn ${isFav ? 'is-fav' : ''}"
            data-action="fav-pin"
            data-id="${escapeHtml(String(relPin.id))}"
            aria-label="${isFav ? 'Remove from Saved' : 'Save to Favorites'}"
          >
            <svg style="width: 15px; height: 15px;"><use href="#icon-heart"></use></svg>
          </button>
          <div class="related-pin-scrim">
            <span class="related-pin-view-label">Open style</span>
          </div>
        </div>
        <div class="related-pin-meta">
          <div class="related-pin-title">${escapeHtml(relPin.title)}</div>
          <div class="related-pin-category">${escapeHtml(relPin.category || 'Studio')} · Studio Preset</div>
        </div>
      `;

      bindMediaRevealState(
        card.querySelector('.related-pin-media'),
        card.querySelector('.related-pin-img'),
        'assets/prompts/01.jpeg'
      );

      dom.modalRelatedGrid.appendChild(card);
    });
  }

  function updateModalSpotlightBadgeUI(pin) {
    if (!pin) return;
    const badge = getPinSpotlightBadge(pin.id);
    if (dom.modalSpotlightBadgeRow && dom.modalSpotlightBadge) {
      if (badge) {
        dom.modalSpotlightBadge.className = `pin-spotlight-badge tone-${badge.tone}`;
        dom.modalSpotlightBadge.textContent = badge.label;
        dom.modalSpotlightBadgeRow.style.display = 'flex';
      } else {
        dom.modalSpotlightBadgeRow.style.display = 'none';
        dom.modalSpotlightBadge.textContent = '';
      }
    }

    const canManageBadges = isAdminUser();
    if (dom.modalAdminBadgeBar) {
      dom.modalAdminBadgeBar.style.display = canManageBadges ? 'flex' : 'none';
    }
    if (!canManageBadges) return;

    if (dom.btnModalAdminBadgeClear) {
      dom.btnModalAdminBadgeClear.style.display = badge ? 'inline-flex' : 'none';
    }
    if (dom.txtModalAdminBadgeLabel) {
      dom.txtModalAdminBadgeLabel.value = badge ? badge.label : '';
    }
    if (dom.selModalAdminBadgeTone) {
      dom.selModalAdminBadgeTone.value = badge ? badge.tone : 'amazon';
    }
    if (dom.modalAdminBadgePresets) {
      dom.modalAdminBadgePresets.querySelectorAll('.modal-badge-chip').forEach(btn => {
        const isMatch = Boolean(badge && btn.getAttribute('data-badge-label') === badge.label);
        btn.classList.toggle('active', isMatch);
      });
    }
  }

  function applyModalPromptAccessUI(pin) {
    if (!pin) return;
    const trial = getFreeTrialState();
    const access = trial.access;
    const isRestrictedSelectedPlan = trial.isPaid && isSelectedPromptsPlan(access);
    const isPinSelectedInPlan = !isRestrictedSelectedPlan || hasPromptAccessForPin(pin);
    const isTrialUnlockedPin = !trial.isPaid && isTrialPinUnlockedInSession(pin);
    const canInteract = (trial.isPaid && isPinSelectedInPlan) || (!trial.isPaid && (trial.canUseTrial || isTrialUnlockedPin));

    if (!canInteract) {
      if (dom.modalPromptText) dom.modalPromptText.textContent = '';
      if (dom.modalPromptCounts) dom.modalPromptCounts.textContent = 'Locked';
      if (dom.modalPromptCard) {
        dom.modalPromptCard.style.display = 'none';
        dom.modalPromptCard.classList.remove('is-trial-protected');
      }
      if (dom.modalPromptTrialOverlay) dom.modalPromptTrialOverlay.style.display = 'none';
      if (dom.modalFreeTrialBanner) dom.modalFreeTrialBanner.style.display = 'none';
      if (dom.modalVarsCard) dom.modalVarsCard.style.display = 'none';
      if (dom.pinPromptCustomizer) dom.pinPromptCustomizer.style.display = 'none';
      if (dom.modalClientShowroomCard) dom.modalClientShowroomCard.style.display = 'none';
      if (dom.btnModalAutoTake) dom.btnModalAutoTake.style.display = 'none';
      if (dom.btnModalCopyPrompt) dom.btnModalCopyPrompt.style.display = 'none';
      if (dom.btnMobModalAutoTake) dom.btnMobModalAutoTake.style.display = 'none';
      if (dom.btnMobModalCopyPrompt) dom.btnMobModalCopyPrompt.style.display = 'none';
      if (dom.modalSubscriptionLockedCard) {
        dom.modalSubscriptionLockedCard.style.display = 'flex';
        if (isRestrictedSelectedPlan && !isPinSelectedInPlan) {
          const selCount = access.selectedPromptIds.length;
          const limit = access.promptLimit || 10;
          if (dom.lblModalLockTitle) {
            dom.lblModalLockTitle.textContent = `Not in Your ${limit} Selected Prompts`;
          }
          if (dom.lblModalLockDesc) {
            if (selCount < limit) {
              dom.lblModalLockDesc.textContent = `You have selected ${selCount} of ${limit} favourite prompts in ${access.planName}. Add this prompt to an open slot to view, copy, and launch AI Auto Take.`;
            } else if (access.canModifySelection) {
              dom.lblModalLockDesc.textContent = `All ${limit} prompt slots in ${access.planName} are used (${selCount}/${limit}). Swap one saved prompt (allowed once per month) or upgrade to PRO ELITE PLAN for unlimited all-access.`;
            } else {
              dom.lblModalLockDesc.textContent = `All ${limit} prompt slots are locked until ${formatShortCooldownDate(access.nextSelectionChangeAt)} (1 change/month rule). Upgrade to PRO ELITE PLAN for unlimited all-access.`;
            }
          }
          if (dom.btnModalSelectPrompt && dom.lblModalSelectPromptBtn) {
            dom.btnModalSelectPrompt.style.display = 'inline-flex';
            dom.btnModalSelectPrompt.disabled = false;
            if (selCount < limit) {
              dom.btnModalSelectPrompt.setAttribute('data-picker-mode', 'add');
              dom.lblModalSelectPromptBtn.textContent = `Select This Prompt (${selCount}/${limit})`;
            } else if (access.canModifySelection) {
              dom.btnModalSelectPrompt.setAttribute('data-picker-mode', 'manage');
              dom.lblModalSelectPromptBtn.textContent = 'Swap Prompt (1x / Month)';
            } else {
              dom.btnModalSelectPrompt.setAttribute('data-picker-mode', 'manage');
              dom.lblModalSelectPromptBtn.textContent = 'View My Selected Prompts';
            }
          }
          if (dom.lblModalLockAccountBtn) {
            dom.lblModalLockAccountBtn.textContent = 'Upgrade to PRO ELITE (All Access)';
          }
        } else {
          if (dom.btnModalSelectPrompt) dom.btnModalSelectPrompt.style.display = 'none';
          if (dom.lblModalLockTitle) {
            if (trial.requiresSignIn || access.status === 'signed_out') {
              dom.lblModalLockTitle.textContent = `Sign In for ${trial.limit} Free Trial Prompts`;
            } else if (trial.exhausted) {
              dom.lblModalLockTitle.textContent = `Free Trial Complete (${trial.limit}/${trial.limit} Prompts Used)`;
            } else if (access.isExpired) {
              dom.lblModalLockTitle.textContent = 'Access Validity Expired';
            } else if (access.status === 'pending') {
              dom.lblModalLockTitle.textContent = 'Awaiting Manual Admin Approval';
            } else {
              dom.lblModalLockTitle.textContent = 'Subscription Paused — Prompt Access Locked';
            }
          }
          if (dom.lblModalLockDesc) {
            if (trial.requiresSignIn || access.status === 'signed_out') {
              dom.lblModalLockDesc.textContent = `Sign in to unlock ${trial.limit} free trial prompts (with a short 21s Yashraj Frames preview ad), or choose Starter / Creator / Artist / Pro Elite plans for ad-free access.`;
            } else if (trial.exhausted) {
              dom.lblModalLockDesc.textContent = `You have used all ${trial.limit} free trial prompts. Choose a plan starting at ₹29/month (or PRO ELITE for Unlimited All Access).`;
            } else if (access.isExpired) {
              const valSummary = formatValiditySummary({
                isAdmin: false,
                status: access.status,
                isExpired: true,
                expiresAt: access.accessExpiresAt
              });
              dom.lblModalLockDesc.textContent = `${valSummary.text}. Please contact Studio Admin (${PUBLIC_CONTACT_EMAIL}) or renew your plan.`;
            } else if (access.status === 'pending') {
              dom.lblModalLockDesc.textContent = `You are signed in and queued for manual verification by Studio Admin (${PUBLIC_CONTACT_EMAIL}). Your selected plan unlocks immediately once approved.`;
            } else {
              dom.lblModalLockDesc.textContent = `Viewing, copying AI prompts, and AI Auto Take redirects are disabled while your access is paused. Please contact Studio Admin (${PUBLIC_CONTACT_EMAIL}) to reactivate.`;
            }
          }
          if (dom.lblModalLockAccountBtn) {
            if (trial.requiresSignIn || access.status === 'signed_out') {
              dom.lblModalLockAccountBtn.textContent = 'Sign In to Start Free Trial';
            } else if (trial.exhausted) {
              dom.lblModalLockAccountBtn.textContent = 'Choose a Subscription Plan';
            } else if (access.isExpired) {
              dom.lblModalLockAccountBtn.textContent = 'View Renewal Details';
            } else if (access.status === 'pending') {
              dom.lblModalLockAccountBtn.textContent = 'View Approval Status';
            } else {
              dom.lblModalLockAccountBtn.textContent = 'Open Account & Status';
            }
          }
        }
      }
      return;
    }

    if (dom.btnModalSelectPrompt) dom.btnModalSelectPrompt.style.display = 'none';
    if (dom.modalSubscriptionLockedCard) dom.modalSubscriptionLockedCard.style.display = 'none';
    if (dom.btnModalAutoTake) dom.btnModalAutoTake.style.display = '';
    if (dom.btnModalCopyPrompt) dom.btnModalCopyPrompt.style.display = '';
    if (dom.btnMobModalAutoTake) dom.btnMobModalAutoTake.style.display = '';
    if (dom.btnMobModalCopyPrompt) dom.btnMobModalCopyPrompt.style.display = '';
    if (dom.pinPromptCustomizer) dom.pinPromptCustomizer.style.display = state.clientMode ? 'none' : '';
    if (dom.modalVarsCard) dom.modalVarsCard.style.display = state.clientMode ? 'none' : 'block';
    if (dom.modalPromptCard) dom.modalPromptCard.style.display = state.clientMode ? 'none' : 'block';
    if (dom.modalClientShowroomCard) dom.modalClientShowroomCard.style.display = state.clientMode ? 'block' : 'none';

    updateFreeTrialIndicators();

    const isTrialProtected = !trial.isPaid && !state.trialUnlockedPinIds.has(Number(pin.id));
    if (dom.modalPromptCard) {
      dom.modalPromptCard.classList.toggle('is-trial-protected', isTrialProtected);
    }
    if (dom.modalPromptTrialOverlay) {
      dom.modalPromptTrialOverlay.style.display = (isTrialProtected && !state.clientMode) ? 'flex' : 'none';
    }

    if (!state.clientMode) {
      renderPromptVarsPanel(pin);
    }

    if (isTrialProtected) {
      if (dom.modalPromptText) {
        dom.modalPromptText.textContent = 'Ultra-detailed royal studio portrait prompt protected during Free Trial. Press Copy Prompt or AI Auto Take to watch the 21s Yashraj Frames showcase and unlock.';
      }
      if (dom.modalPromptCounts) {
        dom.modalPromptCounts.textContent = `Free Trial · ${trial.remaining}/${trial.limit} left`;
      }
      return;
    }

    const { text: displayPrompt, activeReplacements } = getCustomizedPromptResult(pin);
    if (dom.modalPromptText) {
      renderHighlightedPromptPreview(dom.modalPromptText, displayPrompt, activeReplacements);
    }
    if (dom.modalPromptCounts) {
      const words = displayPrompt ? displayPrompt.trim().split(/\s+/).filter(Boolean).length : 0;
      const chars = displayPrompt ? displayPrompt.length : 0;
      dom.modalPromptCounts.textContent = `${words} words · ${chars} characters`;
    }
  }

  function closePinModal() {
    closePinSharePopover();
    clearPinQueryFromUrl();
    updateSeoHeadMetadata();
    dom.pinDetailModal.classList.remove('active');
    document.body.style.overflow = '';
    state.activeModalPin = null;
    state.isZoomed = false;
    dom.modalPinImage.classList.remove('zoomed');
  }

  function toggleModalZoom() {
    state.isZoomed = !state.isZoomed;
    if (state.isZoomed) {
      dom.modalPinImage.classList.add('zoomed');
      dom.btnModalZoom.innerHTML = '<svg style="width: 13px; height: 13px; display: inline-block; vertical-align: -2px; margin-right: 4px;"><use href="#icon-zoom-in"></use></svg>Reset';
    } else {
      dom.modalPinImage.classList.remove('zoomed');
      dom.btnModalZoom.innerHTML = '<svg style="width: 13px; height: 13px; display: inline-block; vertical-align: -2px; margin-right: 4px;"><use href="#icon-zoom-in"></use></svg>Zoom';
    }
  }

  function updateModalFavState() {
    if (!state.activeModalPin) return;
    const isFav = state.favorites.has(state.activeModalPin.id);
    if (isFav) {
      dom.btnModalFav.classList.add('is-fav');
    } else {
      dom.btnModalFav.classList.remove('is-fav');
    }
  }

  // ==========================================================================
  // FULLSCREEN LIGHTBOX
  // ==========================================================================
  function openLightbox(imgSrc) {
    dom.lightboxImg.src = imgSrc;
    dom.fullscreenLightbox.classList.add('active');
  }

  function closeLightbox() {
    dom.fullscreenLightbox.classList.remove('active');
  }

  let searchTypingAuraTimer = null;

  function pulseSearchTypingAura(active = true) {
    if (!dom.headerSearchContainer) return;
    if (searchTypingAuraTimer) {
      clearTimeout(searchTypingAuraTimer);
      searchTypingAuraTimer = null;
    }
    if (!active) {
      dom.headerSearchContainer.classList.remove('is-search-typing');
      return;
    }
    dom.headerSearchContainer.classList.add('is-search-typing');
    searchTypingAuraTimer = setTimeout(() => {
      if (dom.headerSearchContainer) {
        dom.headerSearchContainer.classList.remove('is-search-typing');
      }
      searchTypingAuraTimer = null;
    }, 850);
  }

  function syncSearchExpandState(forceFocused = null) {
    if (!dom.pinterestHeader || !dom.globalSearchInput) return;
    const isFocused = forceFocused !== null
      ? Boolean(forceFocused)
      : (document.activeElement === dom.globalSearchInput);
    const hasQuery = dom.globalSearchInput.value.trim().length > 0;
    dom.pinterestHeader.classList.toggle('is-search-expanded', isFocused || hasQuery);
  }

  // ==========================================================================
  // EVENT LISTENERS & DELEGATION
  // ==========================================================================
  function setupEventListeners() {
    // 1. Navigation Pill Clicks
    dom.headerNavPills.forEach(pill => {
      pill.addEventListener('click', (e) => {
        e.preventDefault();
        const v = pill.getAttribute('data-view');
        if (v) switchView(v);
      });
    });

    dom.mobileNavItems.forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        const v = item.getAttribute('data-view');
        if (v) switchView(v);
      });
    });

    // Brand Monogram Click
    const brandBtn = document.querySelector('.brand-monogram-btn');
    if (brandBtn) {
      brandBtn.addEventListener('click', (e) => {
        e.preventDefault();
        state.selectedCategory = 'All';
        state.searchQuery = '';
        if (dom.globalSearchInput) dom.globalSearchInput.value = '';
        if (dom.searchClearBtn) dom.searchClearBtn.style.display = 'none';
        syncSearchExpandState(false);
        renderCategoryChips();
        switchView('home');
        scheduleCloudFilterSync(0);
      });
    }

    // Top Right Icon Buttons
    const btnHeaderSaved = document.getElementById('btnHeaderSaved');
    if (btnHeaderSaved) {
      btnHeaderSaved.addEventListener('click', () => switchView('saved'));
    }
    const btnHeaderHistory = document.getElementById('btnHeaderHistory');
    if (btnHeaderHistory) {
      btnHeaderHistory.addEventListener('click', () => switchView('history'));
    }

    // Profile Avatar
    const profileAvatar = document.querySelector('.user-profile-avatar');
    if (profileAvatar) {
      profileAvatar.addEventListener('click', () => switchView('saved'));
    }

    let cloudFilterTimer = null;
    function scheduleCloudFilterSync(delayMs = 0) {
      if (cloudFilterTimer) clearTimeout(cloudFilterTimer);
      cloudFilterTimer = setTimeout(() => {
        const { queryKey } = getActiveCloudQueryParams();
        if (state.cloudStyles.queryKey !== queryKey) {
          void loadSharedStudioStyles({ reset: true });
        }
      }, delayMs);
    }

    // 2. Pinterest Category Chips Bar
    if (dom.categoryChipsBar) {
      dom.categoryChipsBar.addEventListener('click', (e) => {
        const chip = e.target.closest('.pinterest-chip');
        if (!chip) return;
        const cat = chip.getAttribute('data-category');
        state.selectedCategory = cat;

        // Update active chip UI
        dom.categoryChipsBar.querySelectorAll('.pinterest-chip').forEach(c => {
          c.classList.toggle('active', c.getAttribute('data-category') === cat);
        });

        if (state.currentView !== 'home') switchView('home');
        else renderHomeFeed();
        scheduleCloudFilterSync(50);
      });
    }

    // 3. Global Search Input (auto-expands over nav links while typing/focused)
    if (dom.globalSearchInput) {
      dom.globalSearchInput.addEventListener('focus', () => {
        syncSearchExpandState(true);
      });

      dom.globalSearchInput.addEventListener('blur', () => {
        pulseSearchTypingAura(false);
        setTimeout(() => {
          if (document.activeElement !== dom.globalSearchInput) {
            syncSearchExpandState(false);
          }
        }, 120);
      });

      dom.globalSearchInput.addEventListener('input', (e) => {
        const val = e.target.value;
        state.searchQuery = val;
        dom.searchClearBtn.style.display = val.trim().length > 0 ? 'flex' : 'none';
        syncSearchExpandState(true);
        pulseSearchTypingAura(val.length > 0);

        if (state.currentView !== 'home') switchView('home');
        else renderHomeFeed();
        scheduleCloudFilterSync(320);
      });

      dom.globalSearchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (dom.globalSearchInput.value.trim().length > 0) {
            state.searchQuery = '';
            dom.globalSearchInput.value = '';
            if (dom.searchClearBtn) dom.searchClearBtn.style.display = 'none';
            renderHomeFeed();
            scheduleCloudFilterSync(0);
          }
          pulseSearchTypingAura(false);
          dom.globalSearchInput.blur();
          syncSearchExpandState(false);
        } else if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete') {
          pulseSearchTypingAura(true);
        }
      });
    }

    if (dom.searchClearBtn) {
      dom.searchClearBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
      });
      dom.searchClearBtn.addEventListener('click', () => {
        state.searchQuery = '';
        dom.globalSearchInput.value = '';
        dom.searchClearBtn.style.display = 'none';
        dom.globalSearchInput.focus();
        syncSearchExpandState(true);
        renderHomeFeed();
        scheduleCloudFilterSync(0);
      });
    }

    if (dom.btnMobileSearchCancel) {
      dom.btnMobileSearchCancel.addEventListener('mousedown', (e) => {
        e.preventDefault();
      });
      dom.btnMobileSearchCancel.addEventListener('click', () => {
        const hadQuery = Boolean(dom.globalSearchInput && dom.globalSearchInput.value.trim().length > 0);
        state.searchQuery = '';
        if (dom.globalSearchInput) {
          dom.globalSearchInput.value = '';
          dom.globalSearchInput.blur();
        }
        if (dom.searchClearBtn) dom.searchClearBtn.style.display = 'none';
        pulseSearchTypingAura(false);
        syncSearchExpandState(false);
        if (hadQuery) {
          renderHomeFeed();
          scheduleCloudFilterSync(0);
        }
      });
    }

    // Feed Layout Mode Toggle (Waterfall vs Studio Grid) & Sort Selector
    if (dom.feedLayoutToggle) {
      dom.feedLayoutToggle.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-layout]');
        if (!btn) return;
        const nextLayout = btn.getAttribute('data-layout') === 'grid' ? 'grid' : 'masonry';
        if (state.feedLayout === nextLayout) return;
        state.feedLayout = nextLayout;
        try {
          localStorage.setItem(STORAGE_KEYS.FEED_LAYOUT, nextLayout);
        } catch {}
        syncFeedControlButtonsUI();
        renderHomeFeed();
      });
    }

    if (dom.feedSortSelect) {
      dom.feedSortSelect.addEventListener('change', (e) => {
        state.sortBy = e.target.value || 'recent';
        renderHomeFeed();
      });
    }

    syncFeedControlButtonsUI();

    // Progressive Scroll-to-Load Sentinels & Load-More Fallback Buttons
    [
      ['home', dom.homeFeedSentinel, dom.btnHomeLoadMore],
      ['saved', dom.savedFeedSentinel, dom.btnSavedLoadMore],
      ['history', dom.historyFeedSentinel, dom.btnHistoryLoadMore]
    ].forEach(([feedKey, sentinelEl, btnEl]) => {
      if (btnEl) {
        btnEl.addEventListener('click', () => {
          void loadMoreFeedItems(feedKey);
        });
      }
      if (sentinelEl && typeof IntersectionObserver !== 'undefined') {
        const observer = new IntersectionObserver((entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              void loadMoreFeedItems(feedKey);
            }
          }
        }, { rootMargin: '320px 0px', threshold: 0.01 });
        observer.observe(sentinelEl);
      }
    });

    let resizeMasonryTimer = null;
    window.addEventListener('resize', () => {
      if (resizeMasonryTimer) clearTimeout(resizeMasonryTimer);
      resizeMasonryTimer = setTimeout(redistributeRenderedWaterfallOnResize, 160);
    });

    // 4. Saved View Sub-tabs (Saved Pins vs History)
    if (dom.tabSavedPins && dom.tabSavedHistory) {
      dom.tabSavedPins.addEventListener('click', () => {
        state.savedSubTab = 'pins';
        dom.tabSavedPins.classList.add('active');
        dom.tabSavedHistory.classList.remove('active');
        renderSavedView();
      });

      dom.tabSavedHistory.addEventListener('click', () => {
        state.savedSubTab = 'history';
        dom.tabSavedHistory.classList.add('active');
        dom.tabSavedPins.classList.remove('active');
        renderSavedView();
      });
    }

    // 5. Clear History Button
    if (dom.btnClearHistory) {
      dom.btnClearHistory.addEventListener('click', () => {
        if (confirm('Clear your prompt activity history?')) {
          state.recentIds = [];
          saveRecent();
          renderHistoryView();
          showToast('History cleared');
        }
      });
    }

    // 6. Global Delegated Click Handler for Pins & Boards
    document.addEventListener('click', async (e) => {
      // AI Auto Take button on hover
      const autoTakeBtn = e.target.closest('[data-action="ai-autotake"]');
      if (autoTakeBtn) {
        e.stopPropagation();
        const id = Number(autoTakeBtn.getAttribute('data-id'));
        const pin = getAllPrompts().find(p => p.id === id);
        if (pin) handleAiAutoTake(pin);
        return;
      }

      // Frame Preview button on hover
      const frameBtn = e.target.closest('[data-action="frame-pin"]');
      if (frameBtn) {
        e.stopPropagation();
        const id = Number(frameBtn.getAttribute('data-id'));
        const pin = getAllPrompts().find(p => p.id === id);
        if (pin) openFramingStudioWithPin(pin);
        return;
      }

      // AI Target choice click in launcher modal
      const targetBtn = e.target.closest('.ai-target-btn');
      if (targetBtn) {
        e.stopPropagation();
        const targetKey = targetBtn.getAttribute('data-target');
        if (dom.chkRememberAiApp && dom.chkRememberAiApp.checked) {
          state.defaultAiApp = targetKey;
          localStorage.setItem(STORAGE_KEYS.DEFAULT_AI_APP, targetKey);
          updateHeaderAiIndicator();
        }
        const skipPopupFromLauncher = Boolean(state.proPopup.skipOnceForAiLauncher);
        state.proPopup.skipOnceForAiLauncher = false;
        closeAiLauncherModal();
        if (state.activeTargetPin) {
          executeAiAutoTake(state.activeTargetPin, targetKey, { skipProPopup: skipPopupFromLauncher });
        }
        return;
      }

      // Copy Prompt button on hover
      const copyBtn = e.target.closest('[data-action="copy-prompt"]');
      if (copyBtn) {
        e.stopPropagation();
        const id = Number(copyBtn.getAttribute('data-id'));
        const pin = getAllPrompts().find(p => p.id === id);
        if (pin) {
          const ok = await copyPromptToClipboard(pin.prompt, pin.id, true, { pin });
          if (ok) {
            const lbl = copyBtn.querySelector('.save-label');
            const useEl = copyBtn.querySelector('svg use');
            if (lbl) lbl.textContent = 'Copied!';
            else if (useEl) useEl.setAttribute('href', '#icon-check');
            copyBtn.classList.add('copied');
            setTimeout(() => {
              if (lbl) lbl.textContent = 'Copy';
              else if (useEl) useEl.setAttribute('href', '#icon-copy');
              copyBtn.classList.remove('copied');
            }, 2000);
          }
        }
        return;
      }

      // Favorite button on pin
      const favBtn = e.target.closest('[data-action="fav-pin"]');
      if (favBtn) {
        e.stopPropagation();
        const id = favBtn.getAttribute('data-id');
        toggleFavorite(id);
        return;
      }

      // View Pin Modal click
      const viewTrigger = e.target.closest('[data-action="view-pin"]');
      if (viewTrigger) {
        e.stopPropagation();
        const id = viewTrigger.getAttribute('data-id');
        openPinModal(id);
        return;
      }

      // Board card click
      const boardCard = e.target.closest('[data-board-category]');
      if (boardCard) {
        const cat = boardCard.getAttribute('data-board-category');
        state.selectedCategory = cat;
        renderCategoryChips();
        switchView('home');
        scheduleCloudFilterSync(0);
        return;
      }

      // Reset filters button in empty state
      if (e.target.id === 'btnResetFilters' || e.target.closest('#btnResetFilters')) {
        state.selectedCategory = 'All';
        state.searchQuery = '';
        if (dom.globalSearchInput) dom.globalSearchInput.value = '';
        if (dom.searchClearBtn) dom.searchClearBtn.style.display = 'none';
        syncSearchExpandState(false);
        renderCategoryChips();
        renderHomeFeed();
        scheduleCloudFilterSync(0);
        return;
      }
    });

    // 7. Modal Handlers
    dom.modalBackBtn.addEventListener('click', closePinModal);
    if (dom.btnModalExploreCategory) {
      dom.btnModalExploreCategory.addEventListener('click', () => {
        const targetCategory = state.activeModalPin?.category || 'All';
        closePinModal();
        state.selectedCategory = targetCategory;
        state.searchQuery = '';
        if (dom.globalSearchInput) dom.globalSearchInput.value = '';
        if (dom.searchClearBtn) dom.searchClearBtn.style.display = 'none';
        syncSearchExpandState(false);
        renderCategoryChips();
        switchView('home');
        scheduleCloudFilterSync(0);
      });
    }
    dom.pinDetailModal.addEventListener('click', (e) => {
      if (e.target === dom.pinDetailModal) closePinModal();
    });

    if (dom.btnModalJumpComments) {
      dom.btnModalJumpComments.addEventListener('click', () => {
        if (dom.modalCommentsSection) {
          dom.modalCommentsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        if (typeof cloudSync !== 'undefined' && cloudSync.user && dom.txtModalCommentInput) {
          state.pinComments.composerOpen = true;
          syncPinCommentComposerAuthUI();
          setTimeout(() => dom.txtModalCommentInput?.focus(), 220);
        }
      });
    }
    if (dom.commentSortTabs) {
      dom.commentSortTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-comment-sort]');
        if (!btn) return;
        const nextSort = (btn.getAttribute('data-comment-sort') || 'top') === 'newest' ? 'newest' : 'top';
        if (nextSort === state.pinComments.sort) return;
        state.pinComments.sort = nextSort;
        if (state.activeModalPin) {
          void loadPinComments(state.activeModalPin.id);
        }
      });
    }
    if (dom.btnModalCommentSignIn) {
      dom.btnModalCommentSignIn.addEventListener('click', () => {
        closePinModal();
        void openClerkAuthModal('signIn');
      });
    }
    if (dom.commentPerspectiveTabs) {
      dom.commentPerspectiveTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-comment-perspective]');
        if (!btn) return;
        const nextVal = btn.getAttribute('data-comment-perspective') || '';
        state.pinComments.perspective = nextVal;
        dom.commentPerspectiveTabs.querySelectorAll('.comment-perspective-btn').forEach(b => {
          b.classList.toggle('active', b === btn);
        });
      });
    }
    if (dom.txtModalCommentInput) {
      dom.txtModalCommentInput.addEventListener('focus', () => {
        if (!state.pinComments.composerOpen) {
          state.pinComments.composerOpen = true;
          if (dom.txtModalCommentInput.rows < 2) dom.txtModalCommentInput.rows = 2;
          syncPinCommentComposerAuthUI();
        }
      });
      dom.txtModalCommentInput.addEventListener('input', () => {
        syncPinCommentComposerAuthUI();
      });
      dom.txtModalCommentInput.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          void submitPinComment();
        }
      });
    }
    if (dom.btnModalCommentCancel) {
      dom.btnModalCommentCancel.addEventListener('click', () => {
        state.pinComments.composerOpen = false;
        state.pinComments.perspective = '';
        if (dom.txtModalCommentInput) {
          dom.txtModalCommentInput.value = '';
          dom.txtModalCommentInput.rows = 1;
        }
        if (dom.commentPerspectiveTabs) {
          dom.commentPerspectiveTabs.querySelectorAll('.comment-perspective-btn').forEach(btn => {
            btn.classList.toggle('active', (btn.getAttribute('data-comment-perspective') || '') === '');
          });
        }
        syncPinCommentComposerAuthUI();
      });
    }
    if (dom.modalCommentForm) {
      dom.modalCommentForm.addEventListener('submit', (e) => {
        e.preventDefault();
        void submitPinComment();
      });
    }
    if (dom.modalCommentsList) {
      dom.modalCommentsList.addEventListener('input', (e) => {
        const replyInput = e.target.closest('[data-reply-input]');
        if (replyInput) {
          state.pinComments.replyDraft = replyInput.value;
          const itemContainer = replyInput.closest('.inline-reply-composer');
          const submitBtn = itemContainer?.querySelector('[data-submit-reply]');
          if (submitBtn) {
            submitBtn.disabled = state.pinComments.replySubmitting || !replyInput.value.trim();
          }
          return;
        }
        const editInput = e.target.closest('[data-edit-input]');
        if (editInput) {
          state.pinComments.editDraft = editInput.value;
          const itemContainer = editInput.closest('.inline-edit-form');
          const saveBtn = itemContainer?.querySelector('[data-save-edit]');
          if (saveBtn) {
            saveBtn.disabled = state.pinComments.editSubmitting || !editInput.value.trim();
          }
        }
      });

      dom.modalCommentsList.addEventListener('keydown', (e) => {
        if (!(e.ctrlKey || e.metaKey) || e.key !== 'Enter') return;
        const replyInput = e.target.closest('[data-reply-input]');
        if (replyInput) {
          e.preventDefault();
          void submitPinCommentReply();
          return;
        }
        const editInput = e.target.closest('[data-edit-input]');
        if (editInput) {
          e.preventDefault();
          const cid = editInput.getAttribute('data-edit-input');
          if (cid) void handleSaveEditComment(cid);
        }
      });

      dom.modalCommentsList.addEventListener('click', (e) => {
        const likeBtn = e.target.closest('[data-like-comment]');
        if (likeBtn) {
          const cid = likeBtn.getAttribute('data-like-comment');
          if (cid) void handleToggleLikeComment(cid);
          return;
        }
        const replyBtn = e.target.closest('[data-reply-comment]');
        if (replyBtn) {
          if (typeof cloudSync === 'undefined' || !cloudSync.user) {
            closePinModal();
            void openClerkAuthModal('signIn');
            return;
          }
          const cid = replyBtn.getAttribute('data-reply-comment') || '';
          const author = replyBtn.getAttribute('data-reply-author') || '';
          const rootId = replyBtn.getAttribute('data-reply-root') || cid;
          const isChildReply = rootId && rootId !== cid;
          state.pinComments.editingId = '';
          state.pinComments.editDraft = '';
          state.pinComments.replyingToId = cid;
          state.pinComments.replyRootId = rootId;
          state.pinComments.replyTargetName = author;
          state.pinComments.replyDraft = (isChildReply && author) ? `@${author} ` : '';
          renderPinComments();
          const replyEl = dom.modalCommentsList.querySelector(`[data-reply-input="${CSS.escape(cid)}"]`);
          if (replyEl) {
            replyEl.focus();
            replyEl.setSelectionRange(replyEl.value.length, replyEl.value.length);
          }
          return;
        }
        const cancelReplyBtn = e.target.closest('[data-cancel-reply]');
        if (cancelReplyBtn) {
          state.pinComments.replyingToId = '';
          state.pinComments.replyRootId = '';
          state.pinComments.replyTargetName = '';
          state.pinComments.replyDraft = '';
          renderPinComments();
          return;
        }
        const submitReplyBtn = e.target.closest('[data-submit-reply]');
        if (submitReplyBtn) {
          void submitPinCommentReply();
          return;
        }
        const toggleRepliesBtn = e.target.closest('[data-toggle-replies]');
        if (toggleRepliesBtn) {
          const rootId = toggleRepliesBtn.getAttribute('data-toggle-replies');
          if (rootId) {
            if (state.pinComments.expandedThreads.has(rootId)) {
              state.pinComments.expandedThreads.delete(rootId);
            } else {
              state.pinComments.expandedThreads.add(rootId);
            }
            renderPinComments();
          }
          return;
        }
        const pinBtn = e.target.closest('[data-pin-comment]');
        if (pinBtn) {
          const cid = pinBtn.getAttribute('data-pin-comment');
          if (cid) void handleTogglePinComment(cid);
          return;
        }
        const editBtn = e.target.closest('[data-edit-comment]');
        if (editBtn) {
          const cid = editBtn.getAttribute('data-edit-comment');
          const found = state.pinComments.items.find(c => c.id === cid);
          if (found) {
            state.pinComments.replyingToId = '';
            state.pinComments.replyDraft = '';
            state.pinComments.editingId = cid;
            state.pinComments.editDraft = found.body || '';
            renderPinComments();
            const editEl = dom.modalCommentsList.querySelector(`[data-edit-input="${CSS.escape(cid)}"]`);
            if (editEl) {
              editEl.focus();
              editEl.setSelectionRange(editEl.value.length, editEl.value.length);
            }
          }
          return;
        }
        const cancelEditBtn = e.target.closest('[data-cancel-edit]');
        if (cancelEditBtn) {
          state.pinComments.editingId = '';
          state.pinComments.editDraft = '';
          renderPinComments();
          return;
        }
        const saveEditBtn = e.target.closest('[data-save-edit]');
        if (saveEditBtn) {
          const cid = saveEditBtn.getAttribute('data-save-edit');
          if (cid) void handleSaveEditComment(cid);
          return;
        }
        const delBtn = e.target.closest('[data-delete-comment]');
        if (delBtn) {
          const cid = delBtn.getAttribute('data-delete-comment');
          if (cid) void handleDeletePinComment(cid);
        }
      });
    }

    dom.modalPinImgWrapper.addEventListener('click', toggleModalZoom);
    dom.btnModalZoom.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleModalZoom();
    });

    dom.btnModalLightbox.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.activeModalPin) {
        const src = state.activeModalPin.referenceImage || state.activeModalPin.thumbnail;
        openLightbox(src);
      }
    });

    dom.btnModalFav.addEventListener('click', () => {
      if (!state.activeModalPin) return;
      toggleFavorite(state.activeModalPin.id);
      updateModalFavState();
    });

    dom.btnModalShare.addEventListener('click', async (e) => {
      e.stopPropagation();
      await handleShareActivePin();
    });

    if (dom.btnCloseSharePopover) {
      dom.btnCloseSharePopover.addEventListener('click', (e) => {
        e.stopPropagation();
        closePinSharePopover();
      });
    }

    if (dom.inputSharePinUrl) {
      dom.inputSharePinUrl.addEventListener('click', () => {
        dom.inputSharePinUrl.select();
      });
    }

    if (dom.btnShareCopyLink) {
      dom.btnShareCopyLink.addEventListener('click', async (e) => {
        e.stopPropagation();
        const url = dom.inputSharePinUrl?.value || (state.activeModalPin ? buildPinShareUrl(state.activeModalPin) : window.location.href);
        const ok = await copyPlainTextToClipboard(url);
        if (ok) {
          dom.btnShareCopyLink.textContent = 'Copied';
          dom.btnShareCopyLink.classList.add('copied');
          showToast('Pin link copied to clipboard!');
          setTimeout(() => {
            if (dom.btnShareCopyLink) {
              dom.btnShareCopyLink.textContent = 'Copy';
              dom.btnShareCopyLink.classList.remove('copied');
            }
          }, 1800);
        } else {
          showToast('Select the link box above to copy');
        }
      });
    }

    if (dom.btnShareNativeTrigger) {
      dom.btnShareNativeTrigger.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!state.activeModalPin || typeof navigator.share !== 'function') return;
        const shareUrl = buildPinShareUrl(state.activeModalPin);
        try {
          await navigator.share({
            title: `${state.activeModalPin.title || 'Studio Style'} — Yashraj Frames Studio`,
            text: `Check out "${state.activeModalPin.title || 'this portrait style'}" on Yashraj Frames AI Studio`,
            url: shareUrl
          });
          closePinSharePopover();
          showToast('Style shared!');
        } catch (err) {
          if (err && err.name !== 'AbortError') {
            showToast('Link already copied to clipboard!');
          }
        }
      });
    }

    document.addEventListener('click', (e) => {
      if (!dom.pinSharePopover || dom.pinSharePopover.style.display === 'none') return;
      if (dom.pinSharePopover.contains(e.target) || dom.btnModalShare?.contains(e.target)) return;
      closePinSharePopover();
    });

    if (dom.btnModalViewInFrame) {
      dom.btnModalViewInFrame.addEventListener('click', () => {
        if (state.activeModalPin) openFramingStudioWithPin(state.activeModalPin);
      });
    }

    if (dom.btnClientTryFrame) {
      dom.btnClientTryFrame.addEventListener('click', () => {
        if (state.activeModalPin) openFramingStudioWithPin(state.activeModalPin);
      });
    }

    // Client Showroom Mode Toggle
    if (dom.btnToggleClientMode) {
      dom.btnToggleClientMode.addEventListener('click', () => toggleClientMode());
    }
    if (dom.btnExitClientMode) {
      dom.btnExitClientMode.addEventListener('click', () => toggleClientMode(false));
    }

    // Framing Studio Interactive Controls
    if (dom.btnUploadCustomerPhoto && dom.fileCustomerPhotoInput) {
      dom.btnUploadCustomerPhoto.addEventListener('click', () => dom.fileCustomerPhotoInput.click());
    }
    if (dom.btnChangeFramingPhoto && dom.fileCustomerPhotoInput) {
      dom.btnChangeFramingPhoto.addEventListener('click', () => dom.fileCustomerPhotoInput.click());
    }
    if (dom.fileCustomerPhotoInput) {
      dom.fileCustomerPhotoInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          handleCustomerPhotoUpload(e.target.files[0]);
        }
      });
    }
    if (dom.btnPickPresetForFraming) {
      dom.btnPickPresetForFraming.addEventListener('click', () => switchView('home'));
    }
    if (dom.wallPillsGroup) {
      dom.wallPillsGroup.addEventListener('click', (e) => {
        const pill = e.target.closest('.wall-pill');
        if (!pill) return;
        state.framing.wall = pill.getAttribute('data-wall');
        updateFramingStage();
      });
    }
    if (dom.mouldingSwatchesGrid) {
      dom.mouldingSwatchesGrid.addEventListener('click', (e) => {
        const btn = e.target.closest('.moulding-swatch-btn');
        if (!btn) return;
        state.framing.moulding = btn.getAttribute('data-moulding');
        updateFramingStage();
      });
    }
    if (dom.frameSizesGrid) {
      dom.frameSizesGrid.addEventListener('click', (e) => {
        const btn = e.target.closest('.frame-size-btn');
        if (!btn) return;
        state.framing.size = btn.getAttribute('data-size');
        updateFramingStage();
      });
    }
    if (dom.mountOptionsRow) {
      dom.mountOptionsRow.addEventListener('click', (e) => {
        const btn = e.target.closest('.mount-option-btn');
        if (!btn) return;
        state.framing.mount = btn.getAttribute('data-mount');
        updateFramingStage();
      });
    }
    if (dom.mediaPillsRow) {
      dom.mediaPillsRow.addEventListener('click', (e) => {
        const btn = e.target.closest('.media-pill-btn');
        if (!btn) return;
        state.framing.media = btn.getAttribute('data-media');
        updateFramingStage();
      });
    }
    // Framing Studio Export & Mockup
    if (dom.btnDownloadFrameMockup) {
      dom.btnDownloadFrameMockup.addEventListener('click', () => exportCanvasMockup(true));
    }
    if (dom.btnExportFrameImage) {
      dom.btnExportFrameImage.addEventListener('click', () => exportCanvasMockup(false));
    }
    if (dom.btnPickPresetForFraming) {
      dom.btnPickPresetForFraming.addEventListener('click', openPresetPicker);
    }
    if (dom.btnFramingAiTake) {
      dom.btnFramingAiTake.addEventListener('click', handleFramingAiAutoTake);
    }
    if (dom.btnOpenJobSlipModal) {
      dom.btnOpenJobSlipModal.addEventListener('click', () => openJobSlipModal());
    }

    // Header Shop Actions & Quick Mobile Add Style Triggers
    if (dom.btnHeaderAddStyle) {
      dom.btnHeaderAddStyle.addEventListener('click', openAddStyleModal);
    }
    if (dom.btnFeedAddStyle) {
      dom.btnFeedAddStyle.addEventListener('click', openAddStyleModal);
    }
    if (dom.btnSavedAddStyle) {
      dom.btnSavedAddStyle.addEventListener('click', openAddStyleModal);
    }
    if (dom.btnHeaderShopOrders) {
      dom.btnHeaderShopOrders.addEventListener('click', openShopOrdersModal);
    }

    // Clerk Auth, Account & Subscription Modal Handlers
    if (dom.btnHeaderAccount) {
      dom.btnHeaderAccount.addEventListener('click', openAccountPlanModal);
    }
    if (dom.btnProfileAccountAction) {
      dom.btnProfileAccountAction.addEventListener('click', openAccountPlanModal);
    }
    if (dom.accountPlanCloseBtn) {
      dom.accountPlanCloseBtn.addEventListener('click', closeAccountPlanModal);
    }
    if (dom.accountPlanModal) {
      dom.accountPlanModal.addEventListener('click', (e) => {
        if (e.target === dom.accountPlanModal) closeAccountPlanModal();
      });
    }
    if (dom.btnAccountSignIn) {
      dom.btnAccountSignIn.addEventListener('click', async () => {
        closeAccountPlanModal();
        await openClerkAuthModal('signIn');
      });
    }
    if (dom.btnAccountSignUp) {
      dom.btnAccountSignUp.addEventListener('click', async () => {
        closeAccountPlanModal();
        await openClerkAuthModal('signUp');
      });
    }
    if (dom.clerkAuthHostCloseBtn) {
      dom.clerkAuthHostCloseBtn.addEventListener('click', closeClerkAuthModal);
    }
    if (dom.clerkAuthHostModal) {
      dom.clerkAuthHostModal.addEventListener('click', (e) => {
        if (e.target === dom.clerkAuthHostModal) closeClerkAuthModal();
      });
    }
    if (dom.btnManageClerkProfile) {
      dom.btnManageClerkProfile.addEventListener('click', () => {
        cloudSync.openUserProfile();
      });
    }
    if (dom.btnAccountSignOut) {
      dom.btnAccountSignOut.addEventListener('click', async () => {
        await cloudSync.signOut();
        closeAccountPlanModal();
        showToast('Signed out from studio cloud');
      });
    }
    if (dom.btnAccountTogglePush) {
      dom.btnAccountTogglePush.addEventListener('click', () => {
        void handleToggleWebPush();
      });
    }
    if (dom.btnAccountTestPush) {
      dom.btnAccountTestPush.addEventListener('click', () => {
        void handleSendTestWebPush();
      });
    }
    if (dom.btnSyncLocalToCloud) {
      dom.btnSyncLocalToCloud.addEventListener('click', async () => {
        if (!cloudSync.user || !cloudSync.supabase) {
          showToast('Sign in with Clerk and configure Supabase first');
          return;
        }
        await cloudSync.upsertStylesBatch(state.customStyles);
        await cloudSync.upsertOrdersBatch(state.shopOrders);
        syncPreferencesToCloud();
        showToast('All local styles & orders pushed to Supabase!');
      });
    }

    // Billing Duration Tabs (1m / 3m / 9m / 1y)
    if (dom.planDurationTabs) {
      dom.planDurationTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-billing-duration]');
        if (!btn) return;
        state.selectedBillingDuration = normalizeBillingDuration(btn.getAttribute('data-billing-duration'));
        updateAccountAndSubscriptionUI();
      });
    }

    // Selected Prompts Manager & Picker Listeners
    if (dom.btnOpenSelectedPicker) {
      dom.btnOpenSelectedPicker.addEventListener('click', () => {
        openSelectedPromptsPicker();
      });
    }
    if (dom.btnModalSelectPrompt) {
      dom.btnModalSelectPrompt.addEventListener('click', () => {
        if (!state.activeModalPin) return;
        const mode = dom.btnModalSelectPrompt.getAttribute('data-picker-mode') || 'add';
        if (mode === 'add') {
          void quickSelectPinInPlan(state.activeModalPin.id);
        } else {
          openSelectedPromptsPicker(state.activeModalPin.id);
        }
      });
    }
    if (dom.selectionPickerCloseBtn) {
      dom.selectionPickerCloseBtn.addEventListener('click', closeSelectedPromptsPicker);
    }
    if (dom.btnCancelSelectionPicker) {
      dom.btnCancelSelectionPicker.addEventListener('click', closeSelectedPromptsPicker);
    }
    if (dom.selectedPromptsModal) {
      dom.selectedPromptsModal.addEventListener('click', (e) => {
        if (e.target === dom.selectedPromptsModal) closeSelectedPromptsPicker();
      });
    }
    if (dom.txtSelectionPickerSearch) {
      dom.txtSelectionPickerSearch.addEventListener('input', (e) => {
        state.selectionPicker.searchQuery = e.target.value || '';
        renderSelectedPromptsPicker();
      });
    }
    if (dom.selectionPickerFilterTabs) {
      dom.selectionPickerFilterTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-sel-filter]');
        if (!btn) return;
        state.selectionPicker.filterMode = btn.getAttribute('data-sel-filter') || 'all';
        dom.selectionPickerFilterTabs.querySelectorAll('.sel-filter-tab').forEach(tab => {
          tab.classList.toggle('active', tab === btn);
        });
        renderSelectedPromptsPicker();
      });
    }
    if (dom.selectionPickerGrid) {
      dom.selectionPickerGrid.addEventListener('click', (e) => {
        const item = e.target.closest('[data-sel-pin-id]');
        if (!item) return;
        const pinIdStr = String(item.getAttribute('data-sel-pin-id') || '');
        if (!pinIdStr) return;
        const access = getPromptAccessState();
        const limit = access.promptLimit || 10;
        const savedSet = new Set((access.selectedPromptIds || []).map(String));
        const idx = state.selectionPicker.draftIds.findIndex(id => String(id) === pinIdStr);

        if (idx >= 0) {
          if (savedSet.has(pinIdStr) && !access.canModifySelection) {
            showToast(`Monthly swap locked until ${formatShortCooldownDate(access.nextSelectionChangeAt)} (1 change/month rule).`);
            return;
          }
          state.selectionPicker.draftIds.splice(idx, 1);
        } else {
          if (state.selectionPicker.draftIds.length >= limit) {
            showToast(`Max ${limit} prompts allowed in ${access.planName}. Deselect a prompt first or upgrade to PRO ELITE.`);
            return;
          }
          state.selectionPicker.draftIds.push(pinIdStr);
        }
        renderSelectedPromptsPicker();
      });
    }
    if (dom.btnSaveSelectionPicker) {
      dom.btnSaveSelectionPicker.addEventListener('click', () => {
        void saveSelectedPromptsPicker();
      });
    }

    // Account Subscription Tier Request Buttons -> Open Mandatory Payment Receipt & WhatsApp Modal
    if (dom.subscriptionTiersGrid) {
      dom.subscriptionTiersGrid.addEventListener('click', async (e) => {
        const reqBtn = e.target.closest('[data-request-tier]');
        if (!reqBtn || reqBtn.disabled) return;
        const tier = normalizePlanTier(reqBtn.getAttribute('data-request-tier'));
        if (!cloudSync.user) {
          state.proPopup.pendingCheckout = { tier, duration: state.selectedBillingDuration };
          closeAccountPlanModal();
          await openClerkAuthModal('signIn');
          return;
        }
        openProPaymentProofModal(tier, state.selectedBillingDuration);
      });
    }

    // Pro Plan Pop-up Listeners (Triggered when trying to get a prompt without Pro activated)
    if (dom.proPlanPopupCloseBtn) dom.proPlanPopupCloseBtn.addEventListener('click', closeProPlanPopup);
    if (dom.btnProPopupDismiss) dom.btnProPopupDismiss.addEventListener('click', closeProPlanPopup);
    if (dom.proPlanPopupModal) {
      dom.proPlanPopupModal.addEventListener('click', (e) => {
        if (e.target === dom.proPlanPopupModal) closeProPlanPopup();
      });
    }
    if (dom.proPopupDurationTabs) {
      dom.proPopupDurationTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-billing-duration]');
        if (!btn) return;
        state.selectedBillingDuration = normalizeBillingDuration(btn.getAttribute('data-billing-duration'));
        updateAccountAndSubscriptionUI();
        updateProPlanPopupUI();
      });
    }
    if (dom.proPopupTiersGrid) {
      dom.proPopupTiersGrid.addEventListener('click', async (e) => {
        const reqBtn = e.target.closest('[data-popup-tier]');
        if (!reqBtn || reqBtn.disabled) return;
        const tier = normalizePlanTier(reqBtn.getAttribute('data-popup-tier'));
        if (!cloudSync.user) {
          state.proPopup.pendingCheckout = { tier, duration: state.selectedBillingDuration };
          closeProPlanPopup();
          await openClerkAuthModal('signIn');
          return;
        }
        closeProPlanPopup();
        openProPaymentProofModal(tier, state.selectedBillingDuration);
      });
    }
    if (dom.btnProPopupContinueTrial) {
      dom.btnProPopupContinueTrial.addEventListener('click', continueProPopupPendingTrial);
    }
    if (dom.btnProPopupPickSlot) {
      dom.btnProPopupPickSlot.addEventListener('click', () => {
        const pendingPin = state.proPopup.pendingAction?.pin || state.activeModalPin || null;
        closeProPlanPopup();
        openSelectedPromptsPicker(pendingPin ? pendingPin.id : null);
      });
    }
    if (dom.btnProPopupSignIn) {
      dom.btnProPopupSignIn.addEventListener('click', async () => {
        state.proPopup.pendingCheckout = null;
        closeProPlanPopup();
        await openClerkAuthModal('signIn');
      });
    }
    if (dom.btnProPopupAccount) {
      dom.btnProPopupAccount.addEventListener('click', () => {
        closeProPlanPopup();
        openAccountPlanModal();
      });
    }

    // Pro Payment Receipt & WhatsApp Approval Modal Listeners
    if (dom.proProofCloseBtn) dom.proProofCloseBtn.addEventListener('click', closeProPaymentProofModal);
    if (dom.btnCancelProProof) dom.btnCancelProProof.addEventListener('click', closeProPaymentProofModal);
    if (dom.btnProProofDone) dom.btnProProofDone.addEventListener('click', closeProPaymentProofModal);
    if (dom.proPaymentProofModal) {
      dom.proPaymentProofModal.addEventListener('click', (e) => {
        if (e.target === dom.proPaymentProofModal) closeProPaymentProofModal();
      });
    }
    if (dom.proReceiptDropzone && dom.inputProReceiptFile) {
      dom.proReceiptDropzone.addEventListener('click', (e) => {
        if (e.target.closest('#btnProReceiptRemove')) return;
        dom.inputProReceiptFile.click();
      });
      dom.proReceiptDropzone.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          dom.inputProReceiptFile.click();
        }
      });
      dom.proReceiptDropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dom.proReceiptDropzone.classList.add('is-dragover');
      });
      dom.proReceiptDropzone.addEventListener('dragleave', () => {
        dom.proReceiptDropzone.classList.remove('is-dragover');
      });
      dom.proReceiptDropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dom.proReceiptDropzone.classList.remove('is-dragover');
        const droppedFile = e.dataTransfer?.files?.[0];
        if (droppedFile) void handleProReceiptFileSelected(droppedFile);
      });
      dom.inputProReceiptFile.addEventListener('change', (e) => {
        const pickedFile = e.target.files?.[0];
        if (pickedFile) void handleProReceiptFileSelected(pickedFile);
      });
    }
    if (dom.btnProReceiptRemove && dom.inputProReceiptFile) {
      dom.btnProReceiptRemove.addEventListener('click', (e) => {
        e.stopPropagation();
        clearProReceiptSelection();
        dom.inputProReceiptFile.click();
      });
    }
    if (dom.btnSubmitProProof) {
      dom.btnSubmitProProof.addEventListener('click', () => {
        void submitProPaymentProof();
      });
    }
    if (dom.linkProSuccessWhatsApp) {
      dom.linkProSuccessWhatsApp.addEventListener('click', () => {
        if (state.proProof.dataUrl) {
          void copyReceiptImageToClipboard(state.proProof.dataUrl);
        }
      });
    }
    if (dom.btnProCopyReceiptImg) {
      dom.btnProCopyReceiptImg.addEventListener('click', async () => {
        if (!state.proProof.dataUrl) return;
        const ok = await copyReceiptImageToClipboard(state.proProof.dataUrl);
        showToast(ok
          ? 'Receipt screenshot copied! Press Ctrl+V inside WhatsApp chat to paste it.'
          : 'Your browser blocked image copy — the receipt link is already in the WhatsApp message!');
      });
    }
    if (dom.btnProCopyWaMsg) {
      dom.btnProCopyWaMsg.addEventListener('click', async () => {
        if (!state.proProof.whatsappText) return;
        try {
          await navigator.clipboard.writeText(state.proProof.whatsappText);
          showToast('WhatsApp message with receipt link copied!');
        } catch (_) {
          showToast('Could not copy message automatically');
        }
      });
    }
    if (dom.btnProShareReceiptFile) {
      dom.btnProShareReceiptFile.addEventListener('click', async () => {
        if (!state.proProof.file || typeof navigator.share !== 'function') return;
        try {
          await navigator.share({
            title: 'Yashraj Pro Payment Receipt',
            text: state.proProof.whatsappText,
            files: [state.proProof.file]
          });
        } catch (_) {
          // User cancelled native share sheet
        }
      });
    }
    if (dom.btnProUpiQrLaunch) {
      dom.btnProUpiQrLaunch.addEventListener('click', () => {
        launchPhonePePayment({ autoTriggered: false });
      });
    }
    if (dom.linkProPhonePeApp) {
      dom.linkProPhonePeApp.addEventListener('click', () => {
        const tierMeta = getProTierMeta(state.proProof.tier, state.proProof.duration || state.selectedBillingDuration);
        setPhonePeAutoStatus(`Opening PhonePe for ₹${tierMeta.amount}... Upload your screenshot below once payment succeeds.`);
      });
    }
    if (dom.btnShareQrToPhonePe) {
      dom.btnShareQrToPhonePe.addEventListener('click', () => {
        void handleShareQrToPhonePeScanner();
      });
    }
    if (dom.chkAutoOpenPhonePe) {
      dom.chkAutoOpenPhonePe.addEventListener('change', (e) => {
        state.autoOpenPhonePe = Boolean(e.target.checked);
        try {
          localStorage.setItem(STORAGE_KEYS.AUTO_OPEN_PHONEPE, state.autoOpenPhonePe ? 'true' : 'false');
        } catch {
          // ignore storage write error
        }
      });
    }
    if (dom.btnCopyProUpiId) {
      dom.btnCopyProUpiId.addEventListener('click', () => {
        void handleCopyProUpiId();
      });
    }
    if (dom.btnDownloadProUpiQr) {
      dom.btnDownloadProUpiQr.addEventListener('click', () => {
        void handleDownloadProUpiQr();
      });
    }
    if (dom.btnAdminConfigureUpiFromModal) {
      dom.btnAdminConfigureUpiFromModal.addEventListener('click', () => {
        closeProPaymentProofModal();
        closeAccountPlanModal();
        if (isAdminUser()) {
          switchView('admin');
          setTimeout(() => {
            dom.adminUpiSection?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            dom.txtAdminUpiId?.focus();
          }, 120);
        }
      });
    }
    if (dom.txtAdminUpiId) {
      dom.txtAdminUpiId.addEventListener('input', () => renderAdminUpiSettings(true));
    }
    if (dom.txtAdminUpiPayeeName) {
      dom.txtAdminUpiPayeeName.addEventListener('input', () => renderAdminUpiSettings(true));
    }
    if (dom.btnAdminSaveUpiConfig) {
      dom.btnAdminSaveUpiConfig.addEventListener('click', () => {
        void handleSaveAdminUpiConfig({ clear: false });
      });
    }
    if (dom.btnAdminClearUpiConfig) {
      dom.btnAdminClearUpiConfig.addEventListener('click', () => {
        void handleSaveAdminUpiConfig({ clear: true });
      });
    }
    [
      dom.chkAdminAdOfferEnabled,
      dom.txtAdminAdSponsor,
      dom.txtAdminAdBadge,
      dom.txtAdminAdHeadline,
      dom.txtAdminAdSubtext,
      dom.txtAdminAdCtaLabel,
      dom.selAdminAdCtaType
    ].forEach((el) => {
      if (el) {
        el.addEventListener('input', syncAdminAdCampaignDraftPreview);
        el.addEventListener('change', syncAdminAdCampaignDraftPreview);
      }
    });
    if (dom.btnAdminAdUseDefaultVideo) {
      dom.btnAdminAdUseDefaultVideo.addEventListener('click', () => {
        if (dom.txtAdminAdVideoUrl) {
          dom.txtAdminAdVideoUrl.value = '/assets/prompts/yashrajframead.mp4';
          showToast('Reset to shop showcase video');
        }
      });
    }
    if (dom.btnAdminSaveAdCampaign) {
      dom.btnAdminSaveAdCampaign.addEventListener('click', () => {
        void handleSaveAdminAdCampaign({ resetStatsOnly: false });
      });
    }
    if (dom.btnAdminResetAdStats) {
      dom.btnAdminResetAdStats.addEventListener('click', () => {
        void handleSaveAdminAdCampaign({ resetStatsOnly: true });
      });
    }
    if (dom.selAdminNoticeTargetType) {
      dom.selAdminNoticeTargetType.addEventListener('change', () => {
        renderAdminBroadcastsSection();
      });
    }
    if (dom.btnAdminPublishBroadcast) {
      dom.btnAdminPublishBroadcast.addEventListener('click', () => {
        void handlePublishAdminBroadcast();
      });
    }
    if (dom.btnAdminTestMyPush) {
      dom.btnAdminTestMyPush.addEventListener('click', () => {
        void handleSendTestWebPush();
      });
    }
    if (dom.adminBroadcastsList) {
      dom.adminBroadcastsList.addEventListener('click', (e) => {
        const delBtn = e.target.closest('[data-admin-del-broadcast]');
        if (delBtn) {
          void handleDeleteAdminBroadcast(delBtn.getAttribute('data-admin-del-broadcast'));
        }
      });
    }

    // Header Notification Bell, Push Opt-In & Mobile Sheet Drawer Listeners
    if (dom.btnHeaderNotifications) {
      dom.btnHeaderNotifications.addEventListener('click', (e) => {
        e.stopPropagation();
        setNotificationsPopoverOpen(!state.notifications.open);
      });
    }
    if (dom.btnNotifEnablePush) {
      dom.btnNotifEnablePush.addEventListener('click', () => {
        void handleToggleWebPush();
      });
    }
    if (dom.btnNotifTestPush) {
      dom.btnNotifTestPush.addEventListener('click', () => {
        void handleSendTestWebPush();
      });
    }
    if (dom.btnPushOptInEnable) {
      dom.btnPushOptInEnable.addEventListener('click', () => {
        void handleToggleWebPush();
      });
    }
    if (dom.btnPushOptInDismiss) {
      dom.btnPushOptInDismiss.addEventListener('click', () => {
        state.push.optInDismissed = true;
        try {
          sessionStorage.setItem('yashraj_push_optin_dismissed', '1');
        } catch {
          // ignore sessionStorage error
        }
        updateWebPushUI();
      });
    }
    if (dom.btnCloseNotificationsPopover) {
      dom.btnCloseNotificationsPopover.addEventListener('click', () => setNotificationsPopoverOpen(false));
    }
    if (dom.btnMarkAllNotificationsRead) {
      dom.btnMarkAllNotificationsRead.addEventListener('click', () => {
        void handleMarkAllNotificationsRead();
      });
    }
    if (dom.mobSheetNotificationsRow) {
      dom.mobSheetNotificationsRow.addEventListener('click', () => {
        closeMobileToolsSheet();
        setNotificationsPopoverOpen(true);
      });
    }
    if (dom.mobSheetPushRow) {
      dom.mobSheetPushRow.addEventListener('click', () => {
        closeMobileToolsSheet();
        void handleToggleWebPush();
      });
    }
    if (dom.notificationsList) {
      dom.notificationsList.addEventListener('click', (e) => {
        const signInBtn = e.target.closest('[data-notif-signin]');
        if (signInBtn) {
          setNotificationsPopoverOpen(false);
          openClerkAuthModal('signIn');
          return;
        }
        const actionBtn = e.target.closest('[data-notif-action]');
        if (actionBtn) {
          triggerNotificationAction(
            actionBtn.getAttribute('data-notif-id') || '',
            actionBtn.getAttribute('data-notif-action') || ''
          );
          return;
        }
        const readBtn = e.target.closest('[data-notif-mark-read]');
        if (readBtn) {
          void markSingleNotificationRead(readBtn.getAttribute('data-notif-mark-read') || '');
        }
      });
    }
    document.addEventListener('click', (e) => {
      if (!state.notifications.open) return;
      if (dom.notificationsAnchor && dom.notificationsAnchor.contains(e.target)) return;
      if (dom.mobSheetNotificationsRow && dom.mobSheetNotificationsRow.contains(e.target)) return;
      setNotificationsPopoverOpen(false);
    });
    if (dom.btnAdminInspViewReceipt) {
      dom.btnAdminInspViewReceipt.addEventListener('click', () => {
        if (state.adminReceiptObjectUrl) openLightbox(state.adminReceiptObjectUrl);
      });
    }
    if (dom.imgAdminInspReceipt) {
      dom.imgAdminInspReceipt.addEventListener('click', () => {
        if (state.adminReceiptObjectUrl) openLightbox(state.adminReceiptObjectUrl);
      });
    }

    // Locked Pin Modal -> Open Pro Plan Pop-up (preserves pin context & offers instant Pro activation or Free Trial sign-in)
    if (dom.btnModalLockAccount) {
      dom.btnModalLockAccount.addEventListener('click', () => {
        openProPlanPopup({ actionType: 'upgrade', pin: state.activeModalPin });
      });
    }

    // Admin Console Entrypoints & Workspace Event Listeners (yashrajart1999@gmail.com only)
    if (dom.btnHeaderAdmin) {
      dom.btnHeaderAdmin.addEventListener('click', () => {
        if (isAdminUser()) switchView('admin');
      });
    }
    if (dom.mobSheetAdminRow) {
      dom.mobSheetAdminRow.addEventListener('click', () => {
        closeMobileToolsSheet();
        if (isAdminUser()) switchView('admin');
      });
    }
    if (dom.btnAccountOpenAdmin) {
      dom.btnAccountOpenAdmin.addEventListener('click', () => {
        closeAccountPlanModal();
        if (isAdminUser()) switchView('admin');
      });
    }
    if (dom.btnAdminAddStyle) {
      dom.btnAdminAddStyle.addEventListener('click', () => {
        if (isAdminUser()) openAddStyleModal();
      });
    }
    if (dom.btnAdminRefresh) {
      dom.btnAdminRefresh.addEventListener('click', () => loadAdminDashboard(false));
    }
    if (dom.btnAdminExportCsv) {
      dom.btnAdminExportCsv.addEventListener('click', exportAdminUsersCsv);
    }
    if (dom.btnAdminBackHome) {
      dom.btnAdminBackHome.addEventListener('click', () => switchView('home'));
    }
    window.addEventListener('focus', () => {
      if (typeof cloudSync !== 'undefined' && cloudSync.user) {
        cloudSync.refreshSubscriptionFromServer();
        void loadNotifications(false);
      }
      void loadAdCampaign();
    });
    if (dom.adminSearchInput) {
      dom.adminSearchInput.addEventListener('input', (e) => {
        state.admin.searchQuery = e.target.value || '';
        renderAdminDashboard();
      });
    }
    if (dom.adminStatusTabs) {
      dom.adminStatusTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-admin-status]');
        if (!btn) return;
        state.admin.statusFilter = btn.getAttribute('data-admin-status') || 'all';
        dom.adminStatusTabs.querySelectorAll('.admin-seg-btn').forEach(b => {
          b.classList.toggle('active', b === btn);
        });
        renderAdminDashboard();
      });
    }
    if (dom.adminTierFilter) {
      dom.adminTierFilter.addEventListener('change', (e) => {
        state.admin.tierFilter = e.target.value || 'all';
        renderAdminDashboard();
      });
    }
    if (dom.adminSortSelect) {
      dom.adminSortSelect.addEventListener('change', (e) => {
        state.admin.sortBy = e.target.value || 'copies_desc';
        renderAdminDashboard();
      });
    }
    if (dom.adminUsersTableBody) {
      dom.adminUsersTableBody.addEventListener('click', (e) => {
        const allotBtn = e.target.closest('[data-admin-allot-trial]');
        if (allotBtn) {
          e.stopPropagation();
          void handleAdminAllotTrial(allotBtn.getAttribute('data-admin-allot-trial'));
          return;
        }
        const approveBtn = e.target.closest('[data-admin-approve]');
        if (approveBtn) {
          e.stopPropagation();
          handleAdminStatusAction(approveBtn.getAttribute('data-admin-approve'), 'active', 'row');
          return;
        }
        const pauseBtn = e.target.closest('[data-admin-pause]');
        if (pauseBtn) {
          e.stopPropagation();
          handleAdminStatusAction(pauseBtn.getAttribute('data-admin-pause'), 'paused', 'row');
          return;
        }
        if (e.target.closest('.admin-tier-select') || e.target.closest('.admin-validity-select')) return;
        const row = e.target.closest('[data-admin-row]');
        if (row) {
          state.admin.selectedUserId = row.getAttribute('data-admin-row');
          renderAdminDashboard();
        }
      });
      dom.adminUsersTableBody.addEventListener('change', (e) => {
        const tierSelect = e.target.closest('[data-admin-tier-user]');
        if (tierSelect) {
          handleAdminTierChange(tierSelect.getAttribute('data-admin-tier-user'), tierSelect.value);
        }
      });
    }
    if (dom.adminInspValiditySelect) {
      dom.adminInspValiditySelect.addEventListener('change', () => {
        if (dom.adminInspCustomDate) {
          const isCustom = dom.adminInspValiditySelect.value === 'custom';
          dom.adminInspCustomDate.style.display = isCustom ? 'block' : 'none';
          if (isCustom && !dom.adminInspCustomDate.value) {
            const d = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
            dom.adminInspCustomDate.value = d.toISOString().slice(0, 10);
          }
        }
      });
    }
    if (dom.btnAdminApplyValidity) {
      dom.btnAdminApplyValidity.addEventListener('click', handleAdminApplyValidity);
    }
    if (dom.btnAdminSaveNote) {
      dom.btnAdminSaveNote.addEventListener('click', handleAdminSaveNote);
    }
    if (dom.btnAdminResetSelectionLock) {
      dom.btnAdminResetSelectionLock.addEventListener('click', async () => {
        if (!isAdminUser() || !state.admin.selectedUserId) return;
        const res = await cloudSync.adminUpdateSubscription(state.admin.selectedUserId, { reset_selection_lock: true });
        if (!res.ok) {
          showToast(res.error || 'Unable to reset monthly selection lock');
          return;
        }
        const idx = state.admin.users.findIndex(u => u.user_id === state.admin.selectedUserId);
        if (idx >= 0 && res.row) {
          state.admin.users[idx] = { ...state.admin.users[idx], ...res.row };
        }
        renderAdminDashboard();
        showToast('Monthly prompt selection lock reset for subscriber');
      });
    }
    if (dom.btnAdminInspSendNotice) {
      dom.btnAdminInspSendNotice.addEventListener('click', () => {
        if (!state.admin.selectedUserId || !dom.adminBroadcastSection) return;
        if (dom.selAdminNoticeTargetType) dom.selAdminNoticeTargetType.value = 'user';
        renderAdminBroadcastsSection();
        if (dom.selAdminNoticeTargetUser) dom.selAdminNoticeTargetUser.value = state.admin.selectedUserId;
        dom.adminBroadcastSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (dom.txtAdminBroadcastTitle) {
          setTimeout(() => dom.txtAdminBroadcastTitle?.focus(), 220);
        }
        const selectedMember = state.admin.users.find(u => u.user_id === state.admin.selectedUserId);
        showToast(`Compose custom notice for ${selectedMember?.full_name || 'subscriber'}`);
      });
    }
    if (dom.btnAdminInspAllotTrial) {
      dom.btnAdminInspAllotTrial.addEventListener('click', () => {
        if (state.admin.selectedUserId) void handleAdminAllotTrial(state.admin.selectedUserId);
      });
    }
    if (dom.btnAdminInspApprove) {
      dom.btnAdminInspApprove.addEventListener('click', () => {
        if (state.admin.selectedUserId) handleAdminStatusAction(state.admin.selectedUserId, 'active', 'inspector');
      });
    }
    if (dom.btnAdminInspPause) {
      dom.btnAdminInspPause.addEventListener('click', () => {
        if (state.admin.selectedUserId) handleAdminStatusAction(state.admin.selectedUserId, 'paused', 'inspector');
      });
    }
    if (dom.btnModalDeleteCustom) {
      dom.btnModalDeleteCustom.addEventListener('click', () => {
        if (state.activeModalPin && state.activeModalPin.isCustom) {
          deleteCustomStyle(state.activeModalPin.id);
        }
      });
    }

    // Preset Picker Modal Handlers
    if (dom.presetPickerCloseBtn) {
      dom.presetPickerCloseBtn.addEventListener('click', closePresetPicker);
    }
    if (dom.presetPickerModal) {
      dom.presetPickerModal.addEventListener('click', (e) => {
        if (e.target === dom.presetPickerModal) closePresetPicker();
      });
    }
    if (dom.presetPickerSearchInput) {
      dom.presetPickerSearchInput.addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase().trim();
        const filtered = getAllPrompts().filter(p => 
          p.title.toLowerCase().includes(q) || 
          p.category.toLowerCase().includes(q) ||
          (p.tags && p.tags.some(t => t.toLowerCase().includes(q)))
        );
        renderPresetPicker(filtered);
      });
    }

    // Add Custom Style Modal Handlers
    if (dom.addStyleCloseBtn) {
      dom.addStyleCloseBtn.addEventListener('click', closeAddStyleModal);
    }
    if (dom.addStyleModal) {
      dom.addStyleModal.addEventListener('click', (e) => {
        if (e.target === dom.addStyleModal) closeAddStyleModal();
      });
    }
    if (dom.btnBrowseNewStyleImage && dom.fileNewStyleImage) {
      dom.btnBrowseNewStyleImage.addEventListener('click', () => dom.fileNewStyleImage.click());
    }
    if (dom.fileNewStyleImage) {
      dom.fileNewStyleImage.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          if (dom.lblNewStyleFileName) dom.lblNewStyleFileName.textContent = 'Optimizing photo for cloud sync...';
          const optimizedDataUrl = await compressImageFileForCloud(file);
          if (dom.newStyleImagePreview) dom.newStyleImagePreview.src = optimizedDataUrl;
          if (dom.newStyleImagePreviewContainer) dom.newStyleImagePreviewContainer.style.display = 'flex';
          if (dom.lblNewStyleFileName) dom.lblNewStyleFileName.textContent = `${file.name} (Cloud Ready)`;
        } catch (err) {
          showToast('Unable to process selected image');
        }
      });
    }
    if (dom.txtNewStyleImageUrl) {
      dom.txtNewStyleImageUrl.addEventListener('input', (e) => {
        const url = e.target.value.trim();
        if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
          if (dom.newStyleImagePreview) dom.newStyleImagePreview.src = url;
          if (dom.newStyleImagePreviewContainer) dom.newStyleImagePreviewContainer.style.display = 'flex';
          if (dom.lblNewStyleFileName) dom.lblNewStyleFileName.textContent = 'Image URL linked';
        }
      });
    }
    if (dom.btnSaveCustomStyle) {
      dom.btnSaveCustomStyle.addEventListener('click', handleSaveCustomStyle);
    }
    if (dom.selNewStyleBadgePreset && dom.newStyleCustomBadgeGroup) {
      dom.selNewStyleBadgePreset.addEventListener('change', (e) => {
        dom.newStyleCustomBadgeGroup.style.display = e.target.value === '__custom__' ? 'flex' : 'none';
      });
    }
    if (dom.modalAdminBadgePresets) {
      dom.modalAdminBadgePresets.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-badge-label]');
        if (!chip || !state.activeModalPin) return;
        const label = chip.getAttribute('data-badge-label') || '';
        const tone = chip.getAttribute('data-badge-tone') || 'amazon';
        void saveAdminPinSpotlightBadge({ pinId: state.activeModalPin.id, label, tone });
      });
    }
    if (dom.btnModalAdminBadgeApply) {
      dom.btnModalAdminBadgeApply.addEventListener('click', () => {
        if (!state.activeModalPin) return;
        const label = dom.txtModalAdminBadgeLabel ? dom.txtModalAdminBadgeLabel.value : '';
        const tone = dom.selModalAdminBadgeTone ? dom.selModalAdminBadgeTone.value : 'amazon';
        void saveAdminPinSpotlightBadge({ pinId: state.activeModalPin.id, label, tone });
      });
    }
    if (dom.txtModalAdminBadgeLabel) {
      dom.txtModalAdminBadgeLabel.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && state.activeModalPin) {
          e.preventDefault();
          const tone = dom.selModalAdminBadgeTone ? dom.selModalAdminBadgeTone.value : 'amazon';
          void saveAdminPinSpotlightBadge({ pinId: state.activeModalPin.id, label: dom.txtModalAdminBadgeLabel.value, tone });
        }
      });
    }
    if (dom.btnModalAdminBadgeClear) {
      dom.btnModalAdminBadgeClear.addEventListener('click', () => {
        if (!state.activeModalPin) return;
        void saveAdminPinSpotlightBadge({ pinId: state.activeModalPin.id, remove: true });
      });
    }
    if (dom.adminBadgePinSearch) {
      dom.adminBadgePinSearch.addEventListener('input', () => renderAdminPinBadgesManager());
    }
    if (dom.adminBadgePinSelect) {
      dom.adminBadgePinSelect.addEventListener('change', syncAdminBadgeComposerInputsFromSelection);
    }
    if (dom.adminBadgePresetRow) {
      dom.adminBadgePresetRow.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-badge-label]');
        if (!btn) return;
        const label = btn.getAttribute('data-badge-label') || '';
        const tone = btn.getAttribute('data-badge-tone') || 'amazon';
        if (dom.txtAdminBadgeLabel) dom.txtAdminBadgeLabel.value = label;
        if (dom.selAdminBadgeTone) dom.selAdminBadgeTone.value = tone;
        if (dom.adminBadgePinSelect && dom.adminBadgePinSelect.value) {
          void saveAdminPinSpotlightBadge({ pinId: dom.adminBadgePinSelect.value, label, tone });
        }
      });
    }
    if (dom.btnAdminApplyPinBadge) {
      dom.btnAdminApplyPinBadge.addEventListener('click', () => {
        const pinId = dom.adminBadgePinSelect ? dom.adminBadgePinSelect.value : '';
        const label = dom.txtAdminBadgeLabel ? dom.txtAdminBadgeLabel.value : '';
        const tone = dom.selAdminBadgeTone ? dom.selAdminBadgeTone.value : 'amazon';
        void saveAdminPinSpotlightBadge({ pinId, label, tone });
      });
    }
    if (dom.btnAdminClearPinBadge) {
      dom.btnAdminClearPinBadge.addEventListener('click', () => {
        const pinId = dom.adminBadgePinSelect ? dom.adminBadgePinSelect.value : '';
        void saveAdminPinSpotlightBadge({ pinId, remove: true });
      });
    }
    if (dom.adminBadgedPinsGrid) {
      dom.adminBadgedPinsGrid.addEventListener('click', (e) => {
        const editBtn = e.target.closest('[data-admin-edit-badge]');
        if (editBtn) {
          const pinId = editBtn.getAttribute('data-admin-edit-badge');
          if (dom.adminBadgePinSearch) dom.adminBadgePinSearch.value = '';
          renderAdminPinBadgesManager();
          if (dom.adminBadgePinSelect) {
            dom.adminBadgePinSelect.value = pinId;
            syncAdminBadgeComposerInputsFromSelection();
            dom.txtAdminBadgeLabel?.focus();
          }
          return;
        }
        const remBtn = e.target.closest('[data-admin-remove-badge]');
        if (remBtn) {
          const pinId = remBtn.getAttribute('data-admin-remove-badge');
          void saveAdminPinSpotlightBadge({ pinId, remove: true });
        }
      });
    }
    if (dom.btnExportCustomStyles) {
      dom.btnExportCustomStyles.addEventListener('click', exportCustomStylesJson);
    }
    if (dom.btnImportCustomStyles && dom.fileImportStylesJson) {
      dom.btnImportCustomStyles.addEventListener('click', () => dom.fileImportStylesJson.click());
    }
    if (dom.fileImportStylesJson) {
      dom.fileImportStylesJson.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          importCustomStylesJson(e.target.files[0]);
        }
      });
    }

    // Shop Orders Modal Handlers
    if (dom.shopOrdersCloseBtn) {
      dom.shopOrdersCloseBtn.addEventListener('click', closeShopOrdersModal);
    }
    if (dom.shopOrdersModal) {
      dom.shopOrdersModal.addEventListener('click', (e) => {
        if (e.target === dom.shopOrdersModal) closeShopOrdersModal();
      });
    }
    if (dom.ordersFilterPills) {
      dom.ordersFilterPills.addEventListener('click', (e) => {
        const btn = e.target.closest('.orders-filter-btn');
        if (!btn) return;
        state.ordersFilter = btn.getAttribute('data-status');
        dom.ordersFilterPills.querySelectorAll('.orders-filter-btn').forEach(b => {
          b.classList.toggle('active', b === btn);
        });
        renderShopOrders();
      });
    }

    // Before / After Split Slider Handlers
    if (dom.btnModalBeforeAfterToggle) {
      dom.btnModalBeforeAfterToggle.addEventListener('click', toggleBeforeAfter);
    }
    let isDraggingSplit = false;
    function handleSplitMove(clientX) {
      if (!dom.modalPinImgWrapper) return;
      const rect = dom.modalPinImgWrapper.getBoundingClientRect();
      const pct = ((clientX - rect.left) / rect.width) * 100;
      setSplitPosition(pct);
    }
    if (dom.modalSplitDivider) {
      dom.modalSplitDivider.addEventListener('mousedown', (e) => {
        e.preventDefault();
        isDraggingSplit = true;
      });
      dom.modalSplitDivider.addEventListener('touchstart', () => {
        isDraggingSplit = true;
      }, { passive: true });
    }
    window.addEventListener('mousemove', (e) => {
      if (isDraggingSplit) handleSplitMove(e.clientX);
    });
    window.addEventListener('touchmove', (e) => {
      if (isDraggingSplit && e.touches[0]) handleSplitMove(e.touches[0].clientX);
    }, { passive: true });
    window.addEventListener('mouseup', () => {
      isDraggingSplit = false;
    });
    window.addEventListener('touchend', () => {
      isDraggingSplit = false;
    });

    // Auto-Fill Client Variables Live Input Handlers
    if (dom.modalVarsGrid) {
      dom.modalVarsGrid.addEventListener('input', (e) => {
        const input = e.target.closest('[data-var-key]');
        if (!input) return;
        const key = input.getAttribute('data-var-key');
        if (!key) return;
        state.promptVars[key] = input.value;
        input.classList.toggle('has-value', input.value.trim().length > 0);
        updateCustomizedPromptDisplay();
      });
    }

    if (dom.btnModalVarsClear) {
      dom.btnModalVarsClear.addEventListener('click', () => {
        state.promptVars = {};
        if (dom.modalVarsGrid) {
          dom.modalVarsGrid.querySelectorAll('[data-var-key]').forEach(el => {
            el.value = '';
            el.classList.remove('has-value');
          });
        }
        updateCustomizedPromptDisplay();
        showToast('Placeholder fields cleared');
      });
    }

    if (dom.btnModalVarsToggle) {
      dom.btnModalVarsToggle.addEventListener('click', () => {
        state.promptVarsExpanded = !state.promptVarsExpanded;
        if (state.activeModalPin) {
          syncPromptVarsCardUI(detectPromptPlaceholders(state.activeModalPin.prompt));
        }
      });
    }

    if (dom.btnToggleCustomizer && dom.customizerBody) {
      dom.btnToggleCustomizer.addEventListener('click', () => {
        const isOpen = dom.customizerBody.style.display !== 'none';
        dom.customizerBody.style.display = isOpen ? 'none' : 'block';
        if (dom.customizerToggleArrow) {
          dom.customizerToggleArrow.textContent = isOpen ? '▾' : '▴';
        }
      });
    }

    // Smart Prompt Customizer Chips Handlers
    if (dom.pinPromptCustomizer) {
      dom.pinPromptCustomizer.addEventListener('click', (e) => {
        const chip = e.target.closest('.cust-chip');
        if (!chip) return;
        if (!enforceLockedPromptAction('Prompt customizer', state.activeModalPin)) return;
        const row = chip.closest('.customizer-row');
        if (!row) return;
        row.querySelectorAll('.cust-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');

        const attrMap = [
          ['subject', chip.getAttribute('data-subject')],
          ['ratio', chip.getAttribute('data-ratio')],
          ['light', chip.getAttribute('data-light')],
          ['engine', chip.getAttribute('data-engine')],
          [chip.getAttribute('data-type'), chip.getAttribute('data-val')]
        ];
        for (const [k, v] of attrMap) {
          if (k && v) {
            state.customizer[k] = v;
            break;
          }
        }
        updateCustomizedPromptDisplay();
      });
    }

    // Job Slip Modal Handlers
    if (dom.jobSlipCloseBtn) {
      dom.jobSlipCloseBtn.addEventListener('click', closeJobSlipModal);
    }
    if (dom.shopJobSlipModal) {
      dom.shopJobSlipModal.addEventListener('click', (e) => {
        if (e.target === dom.shopJobSlipModal) closeJobSlipModal();
      });
      dom.shopJobSlipModal.addEventListener('input', (e) => {
        if (e.target && e.target.matches('input, textarea, select')) {
          updateJobSlipCalculations();
        }
      });
    }
    if (dom.btnPreviewDigitalReceipt) {
      dom.btnPreviewDigitalReceipt.addEventListener('click', () => {
        const savedOrder = saveCurrentJobSlipAsOrder();
        const url = buildDigitalReceiptUrl(savedOrder);
        window.history.replaceState(null, '', url);
        openClientReceiptPortal(savedOrder);
      });
    }
    if (dom.btnCopySlipLink) {
      dom.btnCopySlipLink.addEventListener('click', () => {
        const savedOrder = saveCurrentJobSlipAsOrder();
        const url = buildDigitalReceiptUrl(savedOrder);
        copyPromptSync(url, null);
        if (dom.lblCopySlipLink) {
          dom.lblCopySlipLink.textContent = 'Copied!';
          setTimeout(() => { dom.lblCopySlipLink.textContent = 'Copy Link'; }, 2000);
        }
        showToast('Digital receipt & contact link copied!');
      });
    }
    if (dom.btnDownloadSlipQr) {
      dom.btnDownloadSlipQr.addEventListener('click', downloadSlipQrPassPng);
    }
    if (dom.btnExitReceiptPortal) {
      dom.btnExitReceiptPortal.addEventListener('click', closeClientReceiptPortal);
    }
    if (dom.btnReceiptPrintCopy) {
      dom.btnReceiptPrintCopy.addEventListener('click', () => window.print());
    }
    if (dom.btnSendWhatsAppSlip) {
      dom.btnSendWhatsAppSlip.addEventListener('click', sendWhatsAppJobSlip);
    }
    if (dom.btnCopyJobSlip) {
      dom.btnCopyJobSlip.addEventListener('click', copyJobSlipText);
    }
    if (dom.btnPrintJobSlip) {
      dom.btnPrintJobSlip.addEventListener('click', printJobSlip);
    }

    if (dom.btnModalAutoTake) {
      dom.btnModalAutoTake.addEventListener('click', () => {
        if (state.activeModalPin) {
          const tailored = {
            ...state.activeModalPin,
            prompt: getCustomizedPrompt(state.activeModalPin),
            _customizerApplied: true
          };
          handleAiAutoTake(tailored);
        }
      });
    }

    if (dom.btnHeaderAiTarget) {
      dom.btnHeaderAiTarget.addEventListener('click', () => {
        const fallbackPin = getAllPrompts().find(p => hasPromptAccessForPin(p)) || getAllPrompts()[0];
        openAiLauncherModal(state.activeModalPin || fallbackPin);
      });
    }

    if (dom.aiLauncherCloseBtn) {
      dom.aiLauncherCloseBtn.addEventListener('click', closeAiLauncherModal);
    }

    if (dom.aiAutoTakeModal) {
      dom.aiAutoTakeModal.addEventListener('click', (e) => {
        if (e.target === dom.aiAutoTakeModal) closeAiLauncherModal();
      });
    }

    if (dom.btnResetDefaultAiApp) {
      dom.btnResetDefaultAiApp.addEventListener('click', () => {
        state.defaultAiApp = null;
        localStorage.removeItem(STORAGE_KEYS.DEFAULT_AI_APP);
        updateHeaderAiIndicator();
        showToast('Default AI app preference cleared');
      });
    }

    dom.btnModalCopyPrompt.addEventListener('click', async () => {
      if (!state.activeModalPin) return;
      const promptToCopy = getCustomizedPrompt(state.activeModalPin);
      const ok = await copyPromptToClipboard(promptToCopy, state.activeModalPin.id, true, {
        pin: state.activeModalPin,
        customizerApplied: true
      });
      if (ok) {
        dom.btnModalCopyLabel.textContent = 'Copied!';
        dom.btnModalCopyPrompt.classList.add('copied');
        if (dom.lblMobModalCopy) dom.lblMobModalCopy.textContent = 'Copied!';
        if (dom.btnMobModalCopyPrompt) dom.btnMobModalCopyPrompt.classList.add('copied');
        setTimeout(() => {
          dom.btnModalCopyLabel.textContent = 'Copy Prompt';
          dom.btnModalCopyPrompt.classList.remove('copied');
          if (dom.lblMobModalCopy) dom.lblMobModalCopy.textContent = 'Copy';
          if (dom.btnMobModalCopyPrompt) dom.btnMobModalCopyPrompt.classList.remove('copied');
        }, 2000);
      }
    });

    // Free Trial Pill, Selected Prompts Pill & Upgrade CTA Handlers
    if (dom.feedFreeTrialPill) {
      dom.feedFreeTrialPill.addEventListener('click', () => {
        openProPlanPopup({ actionType: 'upgrade' });
      });
    }
    if (dom.feedSelectedPlanPill) {
      dom.feedSelectedPlanPill.addEventListener('click', () => {
        const access = getPromptAccessState();
        if (!isSelectedPromptsPlan(access)) {
          openProPlanPopup({ actionType: 'upgrade' });
          return;
        }
        const limit = access.promptLimit || 10;
        if (access.selectedPromptIds.length < limit || access.canModifySelection) {
          openSelectedPromptsPicker();
        } else {
          openProPlanPopup({ actionType: 'upgrade' });
        }
      });
    }
    if (dom.btnModalTrialUpgrade) {
      dom.btnModalTrialUpgrade.addEventListener('click', () => {
        openProPlanPopup({ actionType: 'upgrade', pin: state.activeModalPin });
      });
    }
    if (dom.btnModalTrialWatchAd) {
      dom.btnModalTrialWatchAd.addEventListener('click', () => {
        if (!state.activeModalPin) return;
        void copyPromptToClipboard(
          getCustomizedPrompt(state.activeModalPin),
          state.activeModalPin.id,
          true,
          { pin: state.activeModalPin, customizerApplied: true, skipProPopup: true }
        );
      });
    }

    // 21-Second Unskippable Ad Gate Handlers & Anti-Bypass Guards
    if (dom.btnAdGateMute) {
      dom.btnAdGateMute.addEventListener('click', () => {
        state.adGate.muted = !state.adGate.muted;
        updateAdGateMuteUI();
        if (dom.adGateVideo && !state.adGate.fallbackMode && dom.adGateVideo.paused && !state.adGate.completed) {
          dom.adGateVideo.play().catch(() => {});
        }
      });
    }
    if (dom.btnAdGateUnmutePrompt) {
      dom.btnAdGateUnmutePrompt.addEventListener('click', () => {
        state.adGate.muted = false;
        updateAdGateMuteUI();
        if (dom.adGateVideo && !state.adGate.fallbackMode && dom.adGateVideo.paused && !state.adGate.completed) {
          dom.adGateVideo.play().catch(() => {});
        }
      });
    }
    if (dom.btnAdGateResumePlay) {
      dom.btnAdGateResumePlay.addEventListener('click', () => {
        if (!state.adGate.active || state.adGate.completed || !dom.adGateVideo) return;
        setAdGateBufferingUI(true, 'Resuming ad...', false);
        const p = dom.adGateVideo.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            state.adGate.muted = true;
            dom.adGateVideo.muted = true;
            updateAdGateMuteUI();
            dom.adGateVideo.play().catch(() => {});
          });
        }
      });
    }
    if (dom.adGateVideo) {
      dom.adGateVideo.addEventListener('contextmenu', (e) => e.preventDefault());
      const videoSources = dom.adGateVideo.querySelectorAll('source');
      const lastSource = videoSources[videoSources.length - 1];
      if (lastSource) {
        lastSource.addEventListener('error', () => {
          if (state.adGate.active && !state.adGate.completed && dom.adGateVideo.networkState === 3) {
            showAdGateFallbackStage('Yashraj Frames Studio Preview');
          }
        });
      }
      dom.adGateVideo.addEventListener('error', () => {
        if (state.adGate.active && !state.adGate.completed) {
          showAdGateFallbackStage('Yashraj Frames Studio Preview');
        }
      });
      dom.adGateVideo.addEventListener('waiting', () => {
        if (state.adGate.active && !state.adGate.completed && !state.adGate.fallbackMode) {
          syncAdGateVideoProgress();
        }
      });
      dom.adGateVideo.addEventListener('stalled', () => {
        if (state.adGate.active && !state.adGate.completed && !state.adGate.fallbackMode) {
          syncAdGateVideoProgress();
        }
      });
      dom.adGateVideo.addEventListener('playing', () => {
        if (state.adGate.active && !state.adGate.completed && !state.adGate.fallbackMode) {
          state.adGate.stallTicks = 0;
          state.adGate.hasStartedVideo = true;
          setAdGateBufferingUI(false);
          syncAdGateVideoProgress();
        }
      });
      dom.adGateVideo.addEventListener('seeking', () => {
        if (!state.adGate.active || state.adGate.completed || state.adGate.fallbackMode) return;
        if (dom.adGateVideo.currentTime > state.adGate.maxWatchedVideoSec + 1.15) {
          dom.adGateVideo.currentTime = state.adGate.maxWatchedVideoSec;
        }
      });
      dom.adGateVideo.addEventListener('timeupdate', () => {
        if (state.adGate.active && !state.adGate.completed && !state.adGate.fallbackMode) {
          syncAdGateVideoProgress();
        }
      });
      // Complete ONLY when the full video actually finishes playing from start to finish
      dom.adGateVideo.addEventListener('ended', () => {
        if (!state.adGate.active || state.adGate.completed || state.adGate.fallbackMode) return;
        const durationSec = (Number.isFinite(dom.adGateVideo.duration) && dom.adGateVideo.duration > 1)
          ? dom.adGateVideo.duration
          : AD_GATE_DURATION_SEC;
        const watchedEnough =
          state.adGate.maxWatchedVideoSec >= Math.max(0.5, durationSec - 2.2) ||
          (durationSec <= 25 && state.adGate.hasStartedVideo && state.adGate.maxWatchedVideoSec >= 1);
        if (watchedEnough) {
          void finalizeAdGateCompletion();
        } else {
          // Guard against forced skip to end: resume from last watched position
          try { dom.adGateVideo.currentTime = state.adGate.maxWatchedVideoSec; } catch {}
          dom.adGateVideo.play().catch(() => {
            setAdGateBufferingUI(true, 'Tap below to resume the ad', true);
          });
        }
      });
    }
    if (dom.adGateVideoStage) {
      dom.adGateVideoStage.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    document.addEventListener('visibilitychange', () => {
      if (!state.adGate.active || state.adGate.completed) return;
      if (document.hidden) {
        if (dom.adGateVideo && !state.adGate.fallbackMode) {
          try { dom.adGateVideo.pause(); } catch {}
        }
      } else {
        state.adGate.lastTickAt = performance.now();
        if (dom.adGateVideo && !state.adGate.fallbackMode) {
          dom.adGateVideo.play().catch(() => {});
        }
      }
    });
    if (dom.btnAdGateContinueAction) {
      dom.btnAdGateContinueAction.addEventListener('click', async () => {
        if (!state.adGate.completed) return;
        const payload = state.adGate.pendingPayload || {};
        const promptText = state.adGate.resolvedPrompt || '';
        const resolveFn = state.adGate.resolvePromise;
        if (payload.actionType === 'ai_redirect' && payload.targetKey === 'native_share' && navigator.share) {
          try {
            await navigator.share({
              title: `${payload.pin?.title || 'Studio Prompt'} - Yashraj Frames`,
              text: promptText
            });
            showToast('Sent prompt to your device apps!');
          } catch {
            if (state.adGate.resolvedUrl) openExternalUrl(state.adGate.resolvedUrl);
          }
          state.adGate.resolvePromise = null;
          closeAdGateModal(true);
          if (typeof resolveFn === 'function') resolveFn(true);
          return;
        }
        const ok = await writeTextToClipboardDirect(promptText);
        showToast(ok ? 'Prompt copied to clipboard!' : 'Could not copy prompt.');
        state.adGate.resolvePromise = null;
        closeAdGateModal(true);
        if (typeof resolveFn === 'function') resolveFn(Boolean(ok));
      });
    }
    if (dom.linkAdGateOpenAi) {
      dom.linkAdGateOpenAi.addEventListener('click', () => {
        if (!state.adGate.completed) return;
        if (state.adGate.resolvedPrompt) {
          void writeTextToClipboardDirect(state.adGate.resolvedPrompt);
        }
        setTimeout(() => closeAdGateModal(true), 250);
      });
    }
    if (dom.btnAdGateDone) {
      dom.btnAdGateDone.addEventListener('click', () => {
        if (state.adGate.completed) closeAdGateModal(true);
      });
    }
    if (dom.btnAdGateOfferCta) {
      dom.btnAdGateOfferCta.addEventListener('click', handleAdGateOfferClick);
    }

    // Mobile Modal Sticky Dock Handlers
    if (dom.btnMobModalFrame && dom.btnModalViewInFrame) {
      dom.btnMobModalFrame.addEventListener('click', () => dom.btnModalViewInFrame.click());
    }
    if (dom.btnMobModalAutoTake && dom.btnModalAutoTake) {
      dom.btnMobModalAutoTake.addEventListener('click', () => dom.btnModalAutoTake.click());
    }
    if (dom.btnMobModalCopyPrompt && dom.btnModalCopyPrompt) {
      dom.btnMobModalCopyPrompt.addEventListener('click', () => dom.btnModalCopyPrompt.click());
    }

    // Mobile Studio Tools Bottom Sheet Handlers
    const mobileToolsCard = dom.mobileToolsSheet
      ? dom.mobileToolsSheet.querySelector('.mobile-bottom-sheet-card')
      : null;

    function resetMobileSheetTransform() {
      if (!mobileToolsCard) return;
      mobileToolsCard.style.transition = '';
      mobileToolsCard.style.transform = '';
    }

    function openMobileToolsSheet() {
      if (!dom.mobileToolsSheet) return;
      resetMobileSheetTransform();
      updateHeaderAiIndicator();
      updateOrdersBadge();
      updateCounters();
      if (dom.mobSheetShowroomBadge) {
        dom.mobSheetShowroomBadge.textContent = state.clientMode ? 'Active' : 'Off';
        dom.mobSheetShowroomBadge.classList.toggle('is-active', state.clientMode);
      }
      dom.mobileToolsSheet.classList.add('active');
      document.body.style.overflow = 'hidden';
    }
    function closeMobileToolsSheet() {
      if (!dom.mobileToolsSheet) return;
      resetMobileSheetTransform();
      dom.mobileToolsSheet.classList.remove('active');
      if (!state.activeModalPin) {
        document.body.style.overflow = '';
      }
    }

    if (dom.btnMobileToolsTrigger) {
      dom.btnMobileToolsTrigger.addEventListener('click', openMobileToolsSheet);
    }
    if (dom.mobToolsCloseBtn) {
      dom.mobToolsCloseBtn.addEventListener('click', closeMobileToolsSheet);
    }
    if (dom.mobSheetDragClose) {
      dom.mobSheetDragClose.addEventListener('click', closeMobileToolsSheet);
    }
    if (mobileToolsCard) {
      let sheetTouchStartY = 0;
      let sheetTouchDeltaY = 0;
      let sheetDragging = false;
      mobileToolsCard.addEventListener('touchstart', (e) => {
        if (!e.touches || e.touches.length !== 1) return;
        if (mobileToolsCard.scrollTop > 4) return;
        sheetTouchStartY = e.touches[0].clientY;
        sheetTouchDeltaY = 0;
        sheetDragging = true;
        mobileToolsCard.style.transition = 'none';
      }, { passive: true });
      mobileToolsCard.addEventListener('touchmove', (e) => {
        if (!sheetDragging || !e.touches || e.touches.length !== 1) return;
        const delta = e.touches[0].clientY - sheetTouchStartY;
        if (delta > 0 && mobileToolsCard.scrollTop <= 4) {
          sheetTouchDeltaY = delta;
          mobileToolsCard.style.transform = `translateY(${Math.min(delta, 240)}px)`;
        } else {
          sheetTouchDeltaY = 0;
          mobileToolsCard.style.transform = '';
        }
      }, { passive: true });
      mobileToolsCard.addEventListener('touchend', () => {
        if (!sheetDragging) return;
        sheetDragging = false;
        if (sheetTouchDeltaY > 72) {
          closeMobileToolsSheet();
        } else {
          mobileToolsCard.style.transition = 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)';
          mobileToolsCard.style.transform = '';
          setTimeout(resetMobileSheetTransform, 220);
        }
      });
    }
    if (dom.mobileToolsSheet) {
      dom.mobileToolsSheet.addEventListener('click', (e) => {
        if (e.target === dom.mobileToolsSheet) closeMobileToolsSheet();
      });
    }
    if (dom.mobSheetAccountRow) {
      dom.mobSheetAccountRow.addEventListener('click', () => {
        closeMobileToolsSheet();
        openAccountPlanModal();
      });
    }
    if (dom.mobSheetAiTarget) {
      dom.mobSheetAiTarget.addEventListener('click', () => {
        closeMobileToolsSheet();
        const fallbackPin = getAllPrompts().find(p => hasPromptAccessForPin(p)) || getAllPrompts()[0];
        openAiLauncherModal(state.activeModalPin || fallbackPin);
      });
    }
    if (dom.mobSheetShowroomMode) {
      dom.mobSheetShowroomMode.addEventListener('click', () => {
        toggleClientMode();
        closeMobileToolsSheet();
      });
    }
    if (dom.mobSheetShopOrders) {
      dom.mobSheetShopOrders.addEventListener('click', () => {
        closeMobileToolsSheet();
        if (dom.btnHeaderShopOrders) dom.btnHeaderShopOrders.click();
      });
    }
    if (dom.mobSheetAddStyle) {
      dom.mobSheetAddStyle.addEventListener('click', () => {
        closeMobileToolsSheet();
        openAddStyleModal();
      });
    }
    if (dom.mobSheetHistory) {
      dom.mobSheetHistory.addEventListener('click', () => {
        closeMobileToolsSheet();
        switchView('history');
      });
    }
    if (dom.mobSheetInstallApp) {
      dom.mobSheetInstallApp.addEventListener('click', () => {
        closeMobileToolsSheet();
      });
    }

    // Legal, Policy & Contact Modal Helpers
    function setActiveLegalTab(tabName = 'terms') {
      const targetTab = ['terms', 'privacy', 'contact'].includes(tabName) ? tabName : 'terms';
      if (!dom.studioLegalModal) return;
      dom.studioLegalModal.querySelectorAll('[data-legal-tab]').forEach(btn => {
        const isActive = btn.getAttribute('data-legal-tab') === targetTab;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
      dom.studioLegalModal.querySelectorAll('[data-legal-panel]').forEach(panel => {
        panel.classList.toggle('active', panel.getAttribute('data-legal-panel') === targetTab);
      });
    }

    function openStudioLegalModal(tabName = 'terms') {
      if (!dom.studioLegalModal) return;
      if (dom.accountPlanModal && dom.accountPlanModal.classList.contains('active')) {
        closeAccountPlanModal();
      }
      setActiveLegalTab(tabName);
      dom.studioLegalModal.classList.add('active');
      document.body.style.overflow = 'hidden';
    }

    function closeStudioLegalModal() {
      if (!dom.studioLegalModal) return;
      dom.studioLegalModal.classList.remove('active');
      if (!state.activeModalPin && (!dom.accountPlanModal || !dom.accountPlanModal.classList.contains('active'))) {
        document.body.style.overflow = '';
      }
      if (['#terms', '#privacy', '#contact'].includes(window.location.hash)) {
        window.history.replaceState(null, '', `#${state.currentView || 'home'}`);
      }
    }

    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('[data-legal-open]');
      if (trigger) {
        const tab = trigger.getAttribute('data-legal-open') || 'terms';
        openStudioLegalModal(tab);
        return;
      }
      const tabBtn = e.target.closest('#studioLegalModal [data-legal-tab]');
      if (tabBtn) {
        setActiveLegalTab(tabBtn.getAttribute('data-legal-tab'));
      }
    });

    if (dom.studioLegalCloseBtn) {
      dom.studioLegalCloseBtn.addEventListener('click', closeStudioLegalModal);
    }
    if (dom.studioLegalModal) {
      dom.studioLegalModal.addEventListener('click', (e) => {
        if (e.target === dom.studioLegalModal) closeStudioLegalModal();
      });
    }
    if (dom.mobSheetLegalBtn) {
      dom.mobSheetLegalBtn.addEventListener('click', () => {
        closeMobileToolsSheet();
        openStudioLegalModal('terms');
      });
    }
    if (dom.btnLegalCopyEmail) {
      dom.btnLegalCopyEmail.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(PUBLIC_CONTACT_EMAIL);
          showToast(`Copied ${PUBLIC_CONTACT_EMAIL}`);
        } catch {
          showToast(PUBLIC_CONTACT_EMAIL);
        }
      });
    }

    // 8. Lightbox Handlers
    dom.lightboxCloseBtn.addEventListener('click', closeLightbox);
    dom.fullscreenLightbox.addEventListener('click', (e) => {
      if (e.target === dom.fullscreenLightbox) closeLightbox();
    });

    // 9. Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (state.adGate.active) {
          if (state.adGate.completed) closeAdGateModal(true);
          return;
        }
        if (state.notifications.open) setNotificationsPopoverOpen(false);
        else if (dom.studioLegalModal && dom.studioLegalModal.classList.contains('active')) closeStudioLegalModal();
        else if (dom.iosInstallGuideModal && dom.iosInstallGuideModal.classList.contains('active')) dom.iosInstallGuideModal.classList.remove('active');
        else if (dom.mobileToolsSheet && dom.mobileToolsSheet.classList.contains('active')) closeMobileToolsSheet();
        else if (dom.proPaymentProofModal && dom.proPaymentProofModal.classList.contains('active')) closeProPaymentProofModal();
        else if (dom.proPlanPopupModal && dom.proPlanPopupModal.classList.contains('active')) closeProPlanPopup();
        else if (dom.selectedPromptsModal && dom.selectedPromptsModal.classList.contains('active')) closeSelectedPromptsPicker();
        else if (dom.accountPlanModal && dom.accountPlanModal.classList.contains('active')) closeAccountPlanModal();
        else if (dom.aiAutoTakeModal && dom.aiAutoTakeModal.classList.contains('active')) closeAiLauncherModal();
        else if (dom.presetPickerModal && dom.presetPickerModal.classList.contains('active')) closePresetPicker();
        else if (dom.addStyleModal && dom.addStyleModal.classList.contains('active')) closeAddStyleModal();
        else if (dom.shopOrdersModal && dom.shopOrdersModal.classList.contains('active')) closeShopOrdersModal();
        else if (dom.shopJobSlipModal && dom.shopJobSlipModal.classList.contains('active')) closeJobSlipModal();
        else if (dom.fullscreenLightbox.classList.contains('active')) closeLightbox();
        else if (dom.pinSharePopover && dom.pinSharePopover.style.display !== 'none') closePinSharePopover();
        else if (dom.pinDetailModal.classList.contains('active')) closePinModal();
      }

      if (e.key === '/' && document.activeElement !== dom.globalSearchInput && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
        e.preventDefault();
        dom.globalSearchInput.focus();
        dom.globalSearchInput.select();
      }
    });

    // 10. Hash Routing
    window.addEventListener('hashchange', () => {
      const hash = window.location.hash || '';
      if (hash.startsWith('#receipt')) {
        checkAndOpenReceiptFromUrl();
        return;
      }
      if (/^#pin(?:\/|=)/i.test(hash)) {
        const pinIdFromHash = getPinIdFromUrl();
        if (pinIdFromHash) void openPinByDeepLink(pinIdFromHash);
        return;
      }
      if (document.body.classList.contains('receipt-portal-active')) {
        document.body.classList.remove('receipt-portal-active');
        if (dom.clientReceiptPortal) dom.clientReceiptPortal.style.display = 'none';
      }
      const cleanHash = hash.replace('#', '');
      if (['terms', 'privacy', 'contact'].includes(cleanHash)) {
        openStudioLegalModal(cleanHash);
        return;
      }
      if (cleanHash && ['home', 'explore', 'boards', 'framing', 'saved', 'history', 'admin'].includes(cleanHash)) {
        if (state.currentView !== cleanHash) switchView(cleanHash);
      }
    });

    return { openStudioLegalModal };
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ==========================================================================
  // INITIALIZE APP
  // ==========================================================================
  function init() {
    try {
      state.push.optInDismissed = sessionStorage.getItem('yashraj_push_optin_dismissed') === '1';
    } catch {
      state.push.optInDismissed = false;
    }
    loadStorage();
    updateHeaderAiIndicator();
    updateAccountAndSubscriptionUI();
    renderCategoryChips();
    const { openStudioLegalModal } = setupEventListeners();
    initPwaSupport({
      installButtons: [dom.btnHeaderInstallApp, dom.mobSheetInstallApp],
      iosGuideModal: dom.iosInstallGuideModal,
      iosGuideCloseBtn: dom.iosInstallCloseBtn,
      iosGuideGotItBtn: dom.btnIosInstallGotIt,
      offlineIndicator: dom.pwaOfflineIndicator,
      onToast: showToast,
      onSwReady: () => {
        void refreshWebPushStatus({ syncToCloud: true });
      },
      onPushReceived: (msg) => {
        if (msg?.notifId) {
          const cleanId = String(msg.notifId).trim();
          if (cleanId) {
            state.push.poppedIds.add(cleanId);
            markSeenNotifIds([cleanId]);
          }
        }
        void loadNotifications(true);
      },
      onNotificationClick: (msg) => {
        if (msg?.actionType && msg.actionType !== 'none') {
          triggerNotificationAction(msg.notifId || '', msg.actionType);
        } else {
          setNotificationsPopoverOpen(true);
        }
      },
      onPushSubscriptionChanged: () => {
        state.push.syncedUserId = '';
        void refreshWebPushStatus({ syncToCloud: true });
      }
    });
    cloudSync.init();
    void refreshWebPushStatus({ syncToCloud: true });
    void loadSharedStudioStyles();
    void loadUpiConfig();
    void loadAdCampaign();
    void loadNotifications(true);

    // Poll notifications periodically (30s) & on tab return so minimized/background tabs also raise OS pop-ups
    setInterval(() => {
      if (typeof cloudSync !== 'undefined' && cloudSync.user) {
        void loadNotifications(true);
      }
    }, 30000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && typeof cloudSync !== 'undefined' && cloudSync.user) {
        void loadNotifications(true);
      }
    });

    // Auto-lock access immediately if a timed validity period expires mid-session
    setInterval(() => {
      if (typeof cloudSync !== 'undefined' && cloudSync.user && !cloudSync.isAdmin()) {
        const plan = cloudSync.getActivePlanMeta();
        if (plan.isExpired && !document.body.classList.contains('subscription-locked')) {
          void cloudSync.refreshSubscriptionFromServer();
          updateAccountAndSubscriptionUI();
          void loadSharedStudioStyles();
          showToast('Your studio access validity has expired.');
        }
      }
    }, 60000);

    if (cloudSync.hasPendingCallbackHash()) {
      openClerkAuthModal('signIn');
    }

    if (checkAndOpenReceiptFromUrl()) {
      return;
    }

    const initialPinDeepLink = getPinIdFromUrl();
    const initialParams = new URLSearchParams(window.location.search);
    const initialSearchQuery = (initialParams.get('q') || '').trim();
    if (initialSearchQuery) {
      state.searchQuery = initialSearchQuery;
      if (dom.globalSearchInput) dom.globalSearchInput.value = initialSearchQuery;
      if (dom.searchClearBtn) dom.searchClearBtn.style.display = 'flex';
      syncSearchExpandState();
    }
    const initialNotifAction = initialParams.get('notifAction') || '';
    const initialNotifId = initialParams.get('notifId') || '';
    if (initialNotifAction) {
      initialParams.delete('notifAction');
      initialParams.delete('notifId');
      const nextSearch = initialParams.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash || ''}`;
      try {
        window.history.replaceState(null, '', nextUrl);
      } catch {
        // ignore URL cleanup error
      }
    }

    updateSeoHeadMetadata(
      initialSearchQuery
        ? {
            title: `${initialSearchQuery} | Yashraj Frames & Choundeshwari Digital`,
            url: `${window.location.origin}${window.location.pathname}?q=${encodeURIComponent(initialSearchQuery)}`
          }
        : {}
    );

    const initialHash = window.location.hash.replace('#', '');
    if (['terms', 'privacy', 'contact'].includes(initialHash)) {
      switchView('home');
      openStudioLegalModal(initialHash);
    } else if (initialHash && ['home', 'explore', 'boards', 'framing', 'saved', 'history', 'admin'].includes(initialHash)) {
      switchView(initialHash);
    } else {
      switchView('home');
    }

    if (initialPinDeepLink) {
      void openPinByDeepLink(initialPinDeepLink);
    } else if (initialNotifAction) {
      triggerNotificationAction(initialNotifId, initialNotifAction);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
