/**
 * YASHRAJ FRAMES – AI STUDIO
 * Clerk Authentication + Supabase Realtime Cloud Sync Module
 * Handles cross-device realtime sync (mobile <-> desktop) and subscription tiers.
 */

import { Clerk } from '@clerk/clerk-js';
import { createClient } from '@supabase/supabase-js';

const CLERK_PUBLISHABLE_KEY = (
  [
    import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
    import.meta.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    import.meta.env.CLERK_PUBLISHABLE_KEY
  ].find((k) => typeof k === 'string' && k.trim().startsWith('pk_')) || ''
).trim();
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '')
  .trim()
  .replace(/\/rest\/v1\/?$/i, '')
  .replace(/\/+$/, '');
const SUPABASE_ANON_KEY = (
  [import.meta.env.VITE_SUPABASE_ANON_KEY].find(
    (k) => typeof k === 'string' && k.trim() && !k.trim().startsWith('sb_secret_')
  ) || ''
).trim();

let clerkUiLoadPromise = null;

function deriveClerkFrontendDomain(publishableKey) {
  const parts = String(publishableKey || '').trim().split('_');
  if (parts.length < 3) return '';
  let b64 = parts.slice(2).join('_').replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  try {
    const decoded = atob(b64).trim();
    return decoded.endsWith('$') ? decoded.slice(0, -1) : decoded;
  } catch {
    return '';
  }
}

function loadClerkUiBundle(publishableKey) {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (window.__internal_ClerkUICtor) {
    return Promise.resolve(window.__internal_ClerkUICtor);
  }
  if (clerkUiLoadPromise) {
    return clerkUiLoadPromise;
  }
  const clerkDomain = deriveClerkFrontendDomain(publishableKey);
  if (!clerkDomain) {
    return Promise.reject(new Error('Invalid Clerk publishable key domain'));
  }

  clerkUiLoadPromise = new Promise((resolve, reject) => {
    const finish = () => {
      if (window.__internal_ClerkUICtor) {
        resolve(window.__internal_ClerkUICtor);
      } else {
        clerkUiLoadPromise = null;
        reject(new Error('Clerk UI bundle loaded without __internal_ClerkUICtor'));
      }
    };

    const existing = document.querySelector('script[data-clerk-ui-bundle="true"]');
    if (existing) {
      if (existing.getAttribute('data-loaded') === 'true') {
        finish();
        return;
      }
      existing.addEventListener('load', finish, { once: true });
      existing.addEventListener('error', () => {
        clerkUiLoadPromise = null;
        reject(new Error('Failed to load @clerk/ui bundle'));
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = `https://${clerkDomain}/npm/@clerk/ui@1/dist/ui.browser.js`;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.setAttribute('data-clerk-ui-bundle', 'true');
    script.onload = () => {
      script.setAttribute('data-loaded', 'true');
      finish();
    };
    script.onerror = () => {
      clerkUiLoadPromise = null;
      script.remove();
      reject(new Error('Failed to load @clerk/ui bundle'));
    };
    document.head.appendChild(script);
  });

  return clerkUiLoadPromise;
}

function getAppBaseUrl() {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}`;
}

export const ADMIN_EMAIL = 'yashrajart1999@gmail.com';
export const PUBLIC_CONTACT_EMAIL = 'tech.yashrajframes@gmail.com';
export const APPROVAL_WHATSAPP_NUMBER = '917588598293';
export const APPROVAL_WHATSAPP_DISPLAY = '7588598293';

export function isClerkAdminUser(user) {
  if (!user) return false;
  const target = ADMIN_EMAIL.toLowerCase();
  const primary = user.primaryEmailAddress?.emailAddress;
  if (typeof primary === 'string' && primary.trim().toLowerCase() === target) {
    return true;
  }
  if (Array.isArray(user.emailAddresses)) {
    return user.emailAddresses.some(
      (entry) => typeof entry?.emailAddress === 'string' && entry.emailAddress.trim().toLowerCase() === target
    );
  }
  return false;
}

export function isClerkHashRoute(hashValue = '') {
  const h = String(hashValue || '');
  return /^#\/($|create|sso-callback|verify|factor-|reset-password|protect-check|choose|tasks)/.test(h);
}

export const PLAN_DURATION_OPTIONS = {
  '1m': { key: '1m', label: '1 Month', shortLabel: '1 mo', days: 30, validityPreset: '30d', savingsHint: '' },
  '3m': { key: '3m', label: '3 Months', shortLabel: '3 mo', days: 90, validityPreset: '90d', savingsHint: 'Save ~20%' },
  '9m': { key: '9m', label: '9 Months', shortLabel: '9 mo', days: 270, validityPreset: '270d', savingsHint: 'Save ~38%' },
  '1y': { key: '1y', label: '1 Year', shortLabel: '1 yr', days: 365, validityPreset: '365d', savingsHint: 'Save ~45%' }
};

export const PLAN_CATALOG = {
  free: {
    id: 'free',
    name: 'Free Trial',
    badge: 'TRIAL',
    categoryLabel: '5 Trial Prompts',
    promptLimit: 0,
    isAllAccess: false,
    priceLabel: '₹0 · 5 Trial Prompts',
    prices: { '1m': 0, '3m': 0, '9m': 0, '1y': 0 },
    styleLimit: 25,
    orderLimit: 50,
    features: [
      '5 free trial prompts (with 21s preview ad)',
      'Up to 25 synced custom styles',
      'Up to 50 cloud workshop job slips'
    ]
  },
  starter: {
    id: 'starter',
    name: 'STARTER PLAN',
    badge: 'ENTRY PLAN',
    categoryLabel: 'Selected Prompts',
    promptLimit: 10,
    isAllAccess: false,
    priceLabel: '₹29 / 1 mo',
    prices: { '1m': 29, '3m': 69, '9m': 149, '1y': 199 },
    styleLimit: 100,
    orderLimit: 500,
    features: [
      'Select up to 10 favourite prompts',
      'Access only selected prompts (ad-free)',
      'Selection can be changed once per month',
      'Newly uploaded prompts are not auto-included'
    ]
  },
  creator: {
    id: 'creator',
    name: 'CREATOR PLAN',
    badge: 'MOST POPULAR',
    categoryLabel: 'Selected Prompts',
    promptLimit: 30,
    isAllAccess: false,
    priceLabel: '₹49 / 1 mo',
    prices: { '1m': 49, '3m': 99, '9m': 249, '1y': 349 },
    styleLimit: 300,
    orderLimit: 1500,
    features: [
      'Select up to 30 favourite prompts',
      'Access only selected prompts (ad-free)',
      'Selection can be changed once per month',
      'Newly uploaded prompts are not auto-included'
    ]
  },
  artist: {
    id: 'artist',
    name: 'ARTIST PLAN',
    badge: 'ADVANCED',
    categoryLabel: 'Selected Prompts',
    promptLimit: 50,
    isAllAccess: false,
    priceLabel: '₹59 / 1 mo',
    prices: { '1m': 59, '3m': 149, '9m': 299, '1y': 449 },
    styleLimit: 500,
    orderLimit: 3000,
    features: [
      'Select up to 50 favourite prompts',
      'Access only selected prompts (ad-free)',
      'Selection can be changed once per month',
      'Newly uploaded prompts are not auto-included'
    ]
  },
  pro_elite: {
    id: 'pro_elite',
    name: 'PRO ELITE PLAN',
    badge: 'BEST VALUE',
    categoryLabel: 'All Access',
    promptLimit: null,
    isAllAccess: true,
    priceLabel: '₹79 / 1 mo',
    prices: { '1m': 79, '3m': 199, '9m': 399, '1y': 599 },
    styleLimit: 10000,
    orderLimit: 50000,
    features: [
      'Unlimited access to all existing prompts',
      'Unlimited prompt copying & AI Auto Take',
      'Automatically access newly uploaded prompts',
      'All future premium categories · No restrictions'
    ]
  }
};

export function normalizePlanTier(rawTier) {
  const clean = String(rawTier || '').trim().toLowerCase();
  if (clean === 'studio_pro' || clean === 'enterprise') return 'pro_elite';
  if (PLAN_CATALOG[clean]) return clean;
  return 'free';
}

export function normalizeBillingDuration(rawDuration) {
  const clean = String(rawDuration || '').trim().toLowerCase();
  return PLAN_DURATION_OPTIONS[clean] ? clean : '1m';
}

export function getPlanPriceMeta(tier, duration = '1m') {
  const normTier = normalizePlanTier(tier);
  const dur = PLAN_DURATION_OPTIONS[normalizeBillingDuration(duration)];
  const plan = PLAN_CATALOG[normTier] || PLAN_CATALOG.starter;
  const price = Number(plan.prices?.[dur.key] ?? 0);
  const summaryLabel = price > 0 ? `₹${price} / ${dur.label}` : plan.priceLabel;
  return {
    tier: normTier,
    plan,
    name: plan.name,
    badge: plan.badge,
    categoryLabel: plan.categoryLabel,
    promptLimit: plan.promptLimit ?? null,
    isAllAccess: Boolean(plan.isAllAccess),
    duration: dur.key,
    durationLabel: dur.label,
    shortLabel: dur.shortLabel,
    validityPreset: dur.validityPreset,
    amount: price,
    price,
    priceFormatted: `₹${price}`,
    priceLabel: summaryLabel,
    summaryLabel
  };
}

function normalizeClientStyle(item) {
  if (!item) return null;
  const img = item.referenceImage || item.thumbnail || item.image || 'assets/prompts/01.jpeg';
  return {
    ...item,
    id: Number(item.id),
    referenceImage: img,
    thumbnail: item.thumbnail || img,
    image: img
  };
}

function mapStyleFromDb(row) {
  if (!row) return null;
  const img = row.reference_image || row.thumbnail || 'assets/prompts/01.jpeg';
  return {
    id: Number(row.id),
    title: row.title || 'Untitled Style',
    category: row.category || 'Other',
    prompt: row.prompt || '',
    referenceImage: img,
    thumbnail: row.thumbnail || img,
    image: img,
    aspectRatio: row.aspect_ratio || '2:3',
    description: row.description || `${row.category || 'Studio'} photography with studio lighting`,
    tags: Array.isArray(row.tags) ? row.tags : [],
    isCustom: true,
    createdAt: row.created_at || new Date().toISOString()
  };
}

function mapStyleToDb(style, userId) {
  const img = style.referenceImage || style.image || style.thumbnail || 'assets/prompts/01.jpeg';
  return {
    id: Number(style.id),
    user_id: userId,
    title: style.title,
    category: style.category || 'Other',
    prompt: style.prompt,
    reference_image: img,
    thumbnail: style.thumbnail || img,
    aspect_ratio: style.aspectRatio || '2:3',
    description: style.description || '',
    tags: Array.isArray(style.tags) ? style.tags : [],
    is_custom: true,
    created_at: style.createdAt || new Date().toISOString()
  };
}

function mapOrderFromDb(row) {
  if (!row) return null;
  return {
    orderNum: row.order_num,
    customerName: row.customer_name,
    customerPhone: row.customer_phone || '',
    styleName: row.style_name || '',
    photoUrl: row.photo_url || 'assets/prompts/01.jpeg',
    frameDetails: row.frame_details || '',
    mediaLabel: row.media_label || 'Museum Fine Art Canvas',
    price: Number(row.price) || 0,
    advance: Number(row.advance) || 0,
    balance: Number(row.balance) || 0,
    delivery: row.delivery || 'Tomorrow by 6:00 PM',
    notes: row.notes || '',
    status: row.status || 'in-progress',
    date: row.order_date || '',
    contact: row.contact || {},
    createdAt: row.created_at || new Date().toISOString()
  };
}

function mapOrderToDb(order, userId) {
  return {
    user_id: userId,
    order_num: String(order.orderNum),
    customer_name: order.customerName || 'Valued Customer',
    customer_phone: order.customerPhone || '',
    style_name: order.styleName || '',
    photo_url: order.photoUrl || 'assets/prompts/01.jpeg',
    frame_details: order.frameDetails || '',
    media_label: order.mediaLabel || 'Museum Fine Art Canvas',
    price: Number(order.price) || 0,
    advance: Number(order.advance) || 0,
    balance: Number(order.balance) || 0,
    delivery: order.delivery || 'Tomorrow by 6:00 PM',
    notes: order.notes || '',
    status: order.status || 'in-progress',
    order_date: order.date || '',
    contact: order.contact || {},
    created_at: order.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
}

export class StudioCloudSync {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.clerk = null;
    this.supabase = null;
    this.realtimeChannel = null;
    this.user = null;
    this.subscription = null;
    this.realtimeConnected = false;
    this.lastSyncedUserId = null;
    this.clerkConfigured = Boolean(CLERK_PUBLISHABLE_KEY);
    this.supabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
    this.clerkLoaded = false;
    this.clerkError = null;
    this.initPromise = null;
    this.mountedButtonEl = null;
    this.mountedAuthEl = null;
    this.adminRealtimeChannel = null;
    this.adminPollTimer = null;
    this.inFlightStyleRequests = new Map();
    this.lastStylePromptUnlocked = null;
    this.pinBadges = {};
    this.upiConfig = {
      upiId: '',
      payeeName: 'Yashraj Frames Studio',
      configured: false,
      updatedAt: null
    };
    this.adCampaign = {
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
    };
  }

  async getSessionJwt() {
    if (!this.clerkLoaded && this.initPromise) {
      try {
        await this.initPromise;
      } catch {
        // ignore init failure
      }
    }
    const session = this.clerk?.session || this.clerk?.client?.activeSessions?.[0] || null;
    if (!session || typeof session.getToken !== 'function') return null;
    try {
      const token = await session.getToken();
      if (token) return token;
      return await session.getToken({ skipCache: true });
    } catch {
      return null;
    }
  }

  async getClerkSessionToken() {
    return this.getSessionJwt();
  }

  async apiFetch(endpoint, options = {}) {
    const token = await this.getSessionJwt();
    if (!token) {
      return { ok: false, status: 401, data: { error: 'Session token unavailable — please sign out and sign in again' } };
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 15000) : null;
    try {
      const res = await fetch(endpoint, {
        method: options.method || 'GET',
        signal: controller ? controller.signal : undefined,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...(options.headers || {})
        },
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined
      });
      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        const snippet = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
        data = {
          error: `HTTP ${res.status} (${endpoint}): Non-JSON response${snippet ? ` — ${snippet}` : ''}`
        };
      }
      if (!res.ok && !data.error) {
        data.error = `HTTP ${res.status} (${endpoint})`;
      }
      return { ok: res.ok, status: res.status, data };
    } catch (err) {
      const msg = err?.name === 'AbortError'
        ? `Request timed out (${endpoint})`
        : (err?.message || 'Network error');
      return { ok: false, status: 0, data: { error: msg } };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  isAdmin() {
    return isClerkAdminUser(this.user);
  }

  getUserIdentityMeta() {
    if (!this.user) {
      return { email: '', fullName: '', avatarUrl: '' };
    }
    const email = (
      this.user.primaryEmailAddress?.emailAddress ||
      (this.user.emailAddresses && this.user.emailAddresses[0]?.emailAddress) ||
      ''
    ).trim();
    const fullName = (
      this.user.fullName ||
      [this.user.firstName, this.user.lastName].filter(Boolean).join(' ') ||
      this.user.username ||
      ''
    ).trim();
    const avatarUrl = (this.user.imageUrl || '').trim();
    return { email, fullName, avatarUrl };
  }

  getConfigStatus() {
    return {
      clerkConfigured: this.clerkConfigured,
      clerkLoaded: this.clerkLoaded,
      clerkError: this.clerkError,
      supabaseConfigured: this.supabaseConfigured,
      isSignedIn: Boolean(this.user),
      realtimeConnected: this.realtimeConnected,
      isFullyReady: this.clerkConfigured && this.supabaseConfigured
    };
  }

  async getClerkToken() {
    if (!this.clerk || !this.clerk.session) return null;
    try {
      const templated = await this.clerk.session.getToken({ template: 'supabase' });
      if (templated) return templated;
    } catch {
      // Fallback to default Clerk session token (Clerk Third-Party Auth integration)
    }
    try {
      return await this.clerk.session.getToken();
    } catch {
      return null;
    }
  }

  init() {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      if (this.supabaseConfigured) {
        this.supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          accessToken: () => this.getClerkToken()
        });
      }

      if (this.clerkConfigured) {
        try {
          const ClerkUI = await loadClerkUiBundle(CLERK_PUBLISHABLE_KEY);
          const appBaseUrl = getAppBaseUrl();
          const routerNavigate = (to, replace = false) => {
            try {
              const target = new URL(String(to || '/'), window.location.href);
              if (target.origin !== window.location.origin) {
                return;
              }
              const nextRelative = `${target.pathname}${target.search}${target.hash}`;
              window.history[replace ? 'replaceState' : 'pushState'](null, '', nextRelative);
              window.dispatchEvent(new Event('popstate'));
              window.dispatchEvent(new Event('hashchange'));
            } catch {
              // ignore invalid router target
            }
          };

          this.clerk = new Clerk(CLERK_PUBLISHABLE_KEY);
          await this.clerk.load({
            ui: ClerkUI ? { ClerkUI } : undefined,
            signInUrl: appBaseUrl,
            signInFallbackRedirectUrl: appBaseUrl,
            signUpFallbackRedirectUrl: appBaseUrl,
            signInForceRedirectUrl: appBaseUrl,
            signUpForceRedirectUrl: appBaseUrl,
            afterSignOutUrl: appBaseUrl,
            routerPush: (to) => routerNavigate(to, false),
            routerReplace: (to) => routerNavigate(to, true),
            appearance: {
              variables: {
                colorPrimary: '#D6B879',
                colorPrimaryForeground: '#111215',
                colorBackground: '#18191E',
                colorForeground: '#F8FAFC',
                colorMuted: '#242731',
                colorMutedForeground: '#CBD5E1',
                colorInput: '#242731',
                colorInputForeground: '#FFFFFF',
                colorNeutral: '#E2E8F0',
                colorBorder: 'rgba(255, 255, 255, 0.18)',
                colorRing: 'rgba(214, 184, 121, 0.45)',
                colorDanger: '#F87171',
                colorSuccess: '#4ADE80',
                colorWarning: '#FBBF24',
                colorModalBackdrop: 'rgba(10, 11, 14, 0.8)',
                colorText: '#F8FAFC',
                colorTextSecondary: '#CBD5E1',
                colorTextOnPrimaryBackground: '#111215',
                colorInputBackground: '#242731',
                colorInputText: '#FFFFFF',
                borderRadius: '14px'
              },
              elements: {
                rootBox: {
                  width: '100%'
                },
                cardBox: {
                  width: '100%',
                  boxShadow: 'none'
                },
                card: {
                  backgroundColor: '#18191E',
                  border: '1px solid rgba(214, 184, 121, 0.25)',
                  color: '#F8FAFC'
                },
                headerTitle: {
                  color: '#FFFFFF'
                },
                headerSubtitle: {
                  color: '#CBD5E1'
                },
                socialButtonsBlockButton: {
                  backgroundColor: '#FFFFFF',
                  color: '#111215',
                  borderColor: '#E2E8F0'
                },
                socialButtonsBlockButtonText: {
                  color: '#111215',
                  fontWeight: '600'
                },
                dividerLine: {
                  backgroundColor: 'rgba(255, 255, 255, 0.16)'
                },
                dividerText: {
                  color: '#CBD5E1'
                },
                formFieldLabel: {
                  color: '#F1F5F9'
                },
                formFieldHintText: {
                  color: '#CBD5E1'
                },
                formFieldInput: {
                  backgroundColor: '#242731',
                  color: '#FFFFFF',
                  borderColor: 'rgba(255, 255, 255, 0.22)'
                },
                formFieldAction: {
                  color: '#E8D09E'
                },
                formButtonPrimary: {
                  backgroundColor: '#D6B879',
                  color: '#111215',
                  fontWeight: '700'
                },
                footer: {
                  background: '#141519',
                  borderTop: '1px solid rgba(255, 255, 255, 0.08)'
                },
                footerActionText: {
                  color: '#CBD5E1'
                },
                footerActionLink: {
                  color: '#E8D09E',
                  fontWeight: '600'
                },
                identityPreviewText: {
                  color: '#FFFFFF'
                },
                identityPreviewEditButton: {
                  color: '#E8D09E'
                },
                otpCodeFieldInput: {
                  backgroundColor: '#242731',
                  color: '#FFFFFF',
                  borderColor: 'rgba(255, 255, 255, 0.28)'
                },
                userButtonPopoverCard: {
                  backgroundColor: '#18191E',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  color: '#F8FAFC'
                },
                userButtonPopoverActionButton: {
                  color: '#F8FAFC'
                },
                userButtonPopoverActionButtonText: {
                  color: '#F8FAFC'
                },
                userButtonPopoverFooter: {
                  background: '#141519'
                }
              }
            }
          });

          this.clerkLoaded = true;
          this.clerkError = null;
          this.user = this.clerk.user || null;
          this.clerk.addListener(({ user }) => {
            const prevId = this.user ? this.user.id : null;
            const nextId = user ? user.id : null;
            this.user = user || null;
            if (prevId !== nextId) {
              if (!prevId && nextId) {
                this.unmountAuthComponent();
                if (typeof window !== 'undefined' && (isClerkHashRoute(window.location.hash) || window.location.search.includes('__clerk') || window.location.search.includes('intent='))) {
                  window.history.replaceState(null, '', getAppBaseUrl());
                }
                if (typeof this.callbacks.onAuthSuccess === 'function') {
                  this.callbacks.onAuthSuccess(user);
                }
              }
              this.handleAuthTransition();
            } else {
              this.notifyAuthChange();
            }
          });

          void this.handleAuthTransition();
        } catch (err) {
          this.clerkLoaded = false;
          this.clerkError = err?.message || 'Unable to load Clerk Sign-In';
          this.initPromise = null;
          console.warn('Clerk initialization error:', err);
          this.notifyAuthChange();
        }
      } else {
        this.notifyAuthChange();
      }
    })();
    return this.initPromise;
  }

  async handleAuthTransition() {
    this.notifyAuthChange();
    if (!this.user) {
      this.lastSyncedUserId = null;
      this.subscription = null;
      await this.unsubscribeRealtime();
      this.notifyAuthChange();
      return;
    }

    if (this.lastSyncedUserId !== this.user.id) {
      this.lastSyncedUserId = this.user.id;
      await this.bootstrapCloudState();
      if (this.supabase) {
        await this.subscribeRealtime();
      }
    }
  }

  notifyAuthChange() {
    if (typeof this.callbacks.onAuthChange === 'function') {
      this.callbacks.onAuthChange({
        user: this.user,
        subscription: this.subscription,
        status: this.getConfigStatus()
      });
    }
  }

  mountUserButton(el) {
    if (!this.clerk || !this.clerkLoaded || !this.user || !el) return;
    if (this.mountedButtonEl === el && el.childElementCount > 0) return;
    try {
      if (this.mountedButtonEl && this.mountedButtonEl !== el) {
        this.clerk.unmountUserButton(this.mountedButtonEl);
      }
      this.clerk.mountUserButton(el);
      this.mountedButtonEl = el;
    } catch (err) {
      console.warn('Clerk UserButton mount failed:', err);
    }
  }

  unmountUserButton(el) {
    if (!this.clerk || !this.clerkLoaded || !el || this.mountedButtonEl !== el) return;
    try {
      this.clerk.unmountUserButton(el);
      this.mountedButtonEl = null;
    } catch {
      // ignore unmount error
    }
  }

  hasPendingCallbackHash() {
    return typeof window !== 'undefined' && isClerkHashRoute(window.location.hash);
  }

  unmountAuthComponent() {
    const slot = this.mountedAuthEl;
    this.mountedAuthEl = null;
    if (this.clerk && slot) {
      try {
        this.clerk.unmountSignIn(slot);
      } catch {
        // ignore unmount error
      }
      // Do NOT clear slot.innerHTML synchronously: Clerk/React unmounts portal children asynchronously.
      setTimeout(() => {
        if (slot.childNodes.length === 0 && slot.parentNode) {
          slot.parentNode.removeChild(slot);
        }
      }, 600);
    }
    if (typeof window !== 'undefined' && isClerkHashRoute(window.location.hash)) {
      window.history.replaceState(null, '', getAppBaseUrl());
    }
  }

  async openSignIn(mountEl, initialMode = 'signIn') {
    if (!this.clerkConfigured) return { ok: false, reason: 'missing_key' };
    if (this.initPromise) {
      await this.initPromise;
    } else if (!this.clerkLoaded) {
      await this.init();
    }
    if (!this.clerk || !this.clerkLoaded) {
      return { ok: false, reason: this.clerkError || 'not_loaded' };
    }
    const appBaseUrl = getAppBaseUrl();
    try {
      if (mountEl) {
        this.unmountAuthComponent();
        const currentHash = window.location.hash || '';
        if (!isClerkHashRoute(currentHash) || (initialMode === 'signUp' && !currentHash.startsWith('#/create') && !currentHash.startsWith('#/sso-callback'))) {
          const targetHash = initialMode === 'signUp' ? '#/create' : '#/';
          window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${targetHash}`);
        }
        const slot = document.createElement('div');
        slot.className = 'clerk-auth-slot';
        mountEl.appendChild(slot);
        this.mountedAuthEl = slot;
        this.clerk.mountSignIn(slot, {
          routing: 'hash',
          oauthFlow: 'popup',
          withSignUp: true,
          fallbackRedirectUrl: appBaseUrl,
          forceRedirectUrl: appBaseUrl
        });
        return { ok: true };
      }
      this.clerk.openSignIn({
        oauthFlow: 'popup',
        withSignUp: true,
        fallbackRedirectUrl: appBaseUrl,
        forceRedirectUrl: appBaseUrl
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: err?.message || 'open_signin_failed' };
    }
  }

  async openSignUp(mountEl) {
    return this.openSignIn(mountEl, 'signUp');
  }

  openUserProfile() {
    if (!this.clerk || !this.clerkLoaded || !this.user) return false;
    try {
      this.clerk.openUserProfile();
      return true;
    } catch (err) {
      console.warn('Clerk openUserProfile failed:', err);
      return false;
    }
  }

  async signOut() {
    if (!this.clerk) return;
    await this.unsubscribeRealtime();
    await this.clerk.signOut();
    this.user = null;
    this.subscription = null;
    this.lastSyncedUserId = null;
    this.notifyAuthChange();
  }

  getActivePlanMeta() {
    const pubMeta = (this.user && this.user.publicMetadata && typeof this.user.publicMetadata === 'object')
      ? this.user.publicMetadata
      : {};
    const isAdmin = this.isAdmin();
    const rawTier = (this.subscription && this.subscription.plan_tier) || pubMeta.planTier || 'free';
    const tier = isAdmin ? 'pro_elite' : normalizePlanTier(rawTier);
    const isFreeTrial = !isAdmin && tier === 'free';
    const base = PLAN_CATALOG[tier] || PLAN_CATALOG.free;
    const defaultStatus = (isAdmin || isFreeTrial) ? 'active' : 'pending';
    const accessExpiresAt = isAdmin
      ? null
      : (this.subscription?.access_expires_at ?? this.subscription?.current_period_end ?? pubMeta.accessExpiresAt ?? null);
    const expiresMs = accessExpiresAt ? Date.parse(String(accessExpiresAt)) : NaN;
    const isExpired = !isAdmin && (
      Boolean(this.subscription?.is_expired) ||
      (Boolean(accessExpiresAt) && Number.isFinite(expiresMs) && expiresMs <= Date.now())
    );
    const baseStatusRaw = (this.subscription && this.subscription.plan_status) || pubMeta.planStatus || defaultStatus;
    const baseStatus = (isFreeTrial && baseStatusRaw === 'pending') ? 'active' : baseStatusRaw;
    const rawStatus = (isExpired && baseStatus === 'active') ? 'pending' : baseStatus;
    const isAccessAllowed = isAdmin || (!isFreeTrial && rawStatus === 'active' && !isExpired);
    const billingDuration = normalizeBillingDuration(
      this.subscription?.billing_duration || pubMeta.billingDuration || pubMeta.paymentProof?.billingDuration || '1m'
    );
    const isAllAccess = Boolean(isAdmin || base.isAllAccess);
    const promptLimit = isAllAccess ? null : (Number(this.subscription?.prompt_limit) || base.promptLimit || 0);

    const rawSelected = Array.isArray(this.subscription?.selected_prompt_ids)
      ? this.subscription.selected_prompt_ids
      : (Array.isArray(pubMeta.selectedPromptIds) ? pubMeta.selectedPromptIds : []);
    const selectedPromptIds = promptLimit && promptLimit > 0
      ? rawSelected.slice(0, promptLimit)
      : [];

    const selectionLastChangedAt = this.subscription?.selection_last_changed_at || pubMeta.selectionLastChangedAt || null;
    const lastChangedMs = selectionLastChangedAt ? Date.parse(String(selectionLastChangedAt)) : NaN;
    const cooldownMs = 30 * 24 * 60 * 60 * 1000;
    const computedNextChangeMs = Number.isFinite(lastChangedMs) ? (lastChangedMs + cooldownMs) : NaN;
    const nextSelectionChangeAt = this.subscription?.next_selection_change_at
      || (!isAllAccess && Number.isFinite(computedNextChangeMs) && computedNextChangeMs > Date.now()
        ? new Date(computedNextChangeMs).toISOString()
        : null);
    const canModifySelection = isAllAccess || !nextSelectionChangeAt;
    const durInfo = PLAN_DURATION_OPTIONS[billingDuration];
    const activePrice = Number(base.prices?.[billingDuration] ?? 0);

    return {
      ...base,
      priceLabel: activePrice > 0 ? `₹${activePrice} / ${durInfo.label}` : base.priceLabel,
      billingDuration,
      durationLabel: durInfo.label,
      isAllAccess,
      promptLimit,
      selectedPromptIds,
      selectionLastChangedAt,
      nextSelectionChangeAt,
      canModifySelection,
      status: rawStatus,
      isAdmin,
      isFreeTrial,
      isExpired,
      isAccessAllowed,
      accessExpiresAt,
      validityLabel: isAdmin
        ? 'Lifetime (Admin)'
        : (isFreeTrial && !accessExpiresAt
          ? 'Ad Trial (5 Prompts)'
          : (this.subscription?.validity_label || pubMeta.validityLabel || (accessExpiresAt ? 'Timed Access' : 'Lifetime'))),
      validityPreset: this.subscription?.validity_preset || pubMeta.validityPreset || (accessExpiresAt ? 'custom' : 'lifetime'),
      styleLimit: Number(this.subscription?.style_limit) || base.styleLimit,
      orderLimit: Number(this.subscription?.order_limit) || base.orderLimit,
      promptCopyCount: Number(this.subscription?.prompt_copy_count ?? pubMeta.promptCopyCount) || 0,
      aiRedirectCount: Number(this.subscription?.ai_redirect_count ?? pubMeta.aiRedirectCount) || 0,
      freeTrialUsed: Number(this.subscription?.free_trial_used ?? pubMeta.freeTrialUsed) || 0,
      freeTrialCycle: Number(this.subscription?.free_trial_cycle ?? pubMeta.freeTrialCycle) || 0,
      freeTrialAllottedAt: this.subscription?.free_trial_allotted_at || pubMeta.freeTrialAllottedAt || null,
      lastPromptTitle: this.subscription?.last_prompt_title || pubMeta.lastPromptTitle || '',
      adminNote: this.subscription?.admin_note || pubMeta.adminNote || '',
      approvedAt: this.subscription?.approved_at || pubMeta.approvedAt || null,
      pausedAt: this.subscription?.paused_at || pubMeta.pausedAt || null,
      currentPeriodEnd: accessExpiresAt
    };
  }

  async refreshSubscriptionFromServer() {
    if (!this.user) return null;
    const prevAllowed = this.isAdmin() || (
      this.subscription?.plan_tier !== 'free' &&
      this.subscription?.plan_status === 'active' &&
      !this.subscription?.is_expired
    );
    const hadSubscription = Boolean(this.subscription);
    const res = await this.apiFetch('/api/subscription/status');
    if (res.ok && res.data?.subscription) {
      this.subscription = res.data.subscription;
      const nextAllowed = this.isAdmin() || (
        this.subscription?.plan_tier !== 'free' &&
        this.subscription?.plan_status === 'active' &&
        !this.subscription?.is_expired
      );
      this.notifyAuthChange();
      if (hadSubscription && prevAllowed !== nextAllowed && typeof this.callbacks.onAccessUnlocked === 'function') {
        this.callbacks.onAccessUnlocked();
      }
      return this.subscription;
    }
    return null;
  }

  async fetchSharedStyles(options = {}) {
    const limit = Number.isFinite(Number(options.limit)) && Number(options.limit) > 0
      ? Math.min(Math.floor(Number(options.limit)), 48)
      : 12;
    const offset = Number.isFinite(Number(options.offset)) && Number(options.offset) >= 0
      ? Math.floor(Number(options.offset))
      : 0;
    const category = String(options.category || '').trim();
    const q = String(options.q || '').trim();

    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset)
    });
    if (category && category.toLowerCase() !== 'all') params.set('category', category);
    if (q) params.set('q', q);

    const requestKey = `${this.user?.id || 'anon'}::${params.toString()}`;
    if (this.inFlightStyleRequests.has(requestKey)) {
      return this.inFlightStyleRequests.get(requestKey);
    }

    const promise = (async () => {
      const headers = {};
      if (this.user) {
        const token = await this.getSessionJwt();
        if (token) headers.Authorization = `Bearer ${token}`;
      }
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 15000) : null;
      try {
        const res = await fetch(`/api/styles?${params.toString()}`, {
          method: 'GET',
          signal: controller ? controller.signal : undefined,
          headers
        });
        if (!res.ok) {
          return { ok: false, styles: null, hasMore: false, nextOffset: offset, promptUnlocked: false };
        }
        const data = await res.json();
        const styles = Array.isArray(data?.styles)
          ? data.styles.map(normalizeClientStyle).filter(Boolean)
          : [];
        const pinBadges = (data?.pinBadges && typeof data.pinBadges === 'object') ? data.pinBadges : null;
        if (pinBadges) {
          this.pinBadges = { ...pinBadges };
        }
        const promptUnlocked = Boolean(data?.promptUnlocked);
        this.lastStylePromptUnlocked = promptUnlocked;
        return {
          ok: true,
          styles,
          pinBadges,
          hasMore: Boolean(data?.hasMore),
          nextOffset: Number.isFinite(Number(data?.nextOffset)) ? Number(data.nextOffset) : (offset + styles.length),
          limit,
          offset,
          promptUnlocked
        };
      } catch (err) {
        console.warn('fetchSharedStyles failed:', err);
        return { ok: false, styles: null, pinBadges: null, hasMore: false, nextOffset: offset, promptUnlocked: false };
      } finally {
        if (timer) clearTimeout(timer);
        this.inFlightStyleRequests.delete(requestKey);
      }
    })();

    this.inFlightStyleRequests.set(requestKey, promise);
    return promise;
  }

  async fetchPinBadges() {
    try {
      const res = await fetch('/api/pin-badges', { method: 'GET' });
      if (!res.ok) return { ok: false, badges: null };
      const data = await res.json();
      if (data?.ok && data.badges && typeof data.badges === 'object') {
        this.pinBadges = { ...data.badges };
        return { ok: true, badges: this.pinBadges };
      }
      return { ok: false, badges: null };
    } catch (err) {
      console.warn('fetchPinBadges failed:', err);
      return { ok: false, badges: null };
    }
  }

  async savePinBadge({ pinId, label = '', tone = 'crimson', remove = false } = {}) {
    if (!this.user || !this.isAdmin()) {
      return { ok: false, error: 'Managing spotlight badges is restricted to Studio Admin' };
    }
    const res = await this.apiFetch('/api/pin-badges', {
      method: 'POST',
      body: { pinId: String(pinId), label, tone, remove }
    });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Failed to save badge' };
    }
    if (res.data?.badges && typeof res.data.badges === 'object') {
      this.pinBadges = { ...res.data.badges };
    }
    return {
      ok: true,
      pinId: String(pinId),
      badge: res.data?.badge || null,
      badges: this.pinBadges
    };
  }

  async fetchUpiConfig() {
    try {
      const res = await fetch('/api/upi-config', { method: 'GET', cache: 'no-store' });
      if (!res.ok) return { ok: false, config: this.upiConfig };
      const data = await res.json();
      if (data?.ok) {
        this.upiConfig = {
          upiId: String(data.upiId || '').trim(),
          payeeName: String(data.payeeName || 'Yashraj Frames Studio').trim() || 'Yashraj Frames Studio',
          configured: Boolean(data.configured && data.upiId),
          updatedAt: data.updatedAt || null
        };
        return { ok: true, config: this.upiConfig };
      }
      return { ok: false, config: this.upiConfig };
    } catch (err) {
      console.warn('fetchUpiConfig failed:', err);
      return { ok: false, config: this.upiConfig };
    }
  }

  async saveUpiConfig({ upiId = '', payeeName = '', clear = false } = {}) {
    if (!this.user || !this.isAdmin()) {
      return { ok: false, error: 'Managing studio UPI settings is restricted to Studio Admin' };
    }
    const res = await this.apiFetch('/api/admin/upi-config', {
      method: 'POST',
      body: {
        upiId: String(upiId || '').trim(),
        payeeName: String(payeeName || '').trim(),
        clear: Boolean(clear)
      }
    });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Failed to save UPI configuration' };
    }
    this.upiConfig = {
      upiId: String(res.data?.upiId || '').trim(),
      payeeName: String(res.data?.payeeName || 'Yashraj Frames Studio').trim() || 'Yashraj Frames Studio',
      configured: Boolean(res.data?.configured && res.data?.upiId),
      updatedAt: res.data?.updatedAt || null
    };
    return {
      ok: true,
      config: this.upiConfig
    };
  }

  async fetchAdCampaign() {
    try {
      const res = await fetch('/api/ad-campaign', { method: 'GET', cache: 'no-store' });
      if (!res.ok) return { ok: false, campaign: this.adCampaign };
      const data = await res.json();
      if (data?.ok && data.campaign) {
        this.adCampaign = data.campaign;
        return { ok: true, campaign: this.adCampaign };
      }
      return { ok: false, campaign: this.adCampaign };
    } catch (err) {
      console.warn('fetchAdCampaign failed:', err);
      return { ok: false, campaign: this.adCampaign };
    }
  }

  async fetchAdminAdCampaign() {
    if (!this.user || !this.isAdmin()) {
      return { ok: false, error: 'Restricted to Studio Admin' };
    }
    const res = await this.apiFetch('/api/admin/ad-campaign', { method: 'GET' });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Could not load ad campaign settings' };
    }
    if (res.data?.campaign) {
      this.adCampaign = res.data.campaign;
    }
    return {
      ok: true,
      campaign: res.data?.campaign || this.adCampaign,
      stats: res.data?.stats || { impressions: 0, clicks: 0, lastEventAt: null },
      announcements: Array.isArray(res.data?.announcements) ? res.data.announcements : []
    };
  }

  async saveAdminAdCampaign(payload = {}) {
    if (!this.user || !this.isAdmin()) {
      return { ok: false, error: 'Managing ad campaigns is restricted to Studio Admin' };
    }
    const res = await this.apiFetch('/api/admin/ad-campaign', {
      method: 'POST',
      body: payload
    });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Failed to save ad campaign' };
    }
    if (res.data?.campaign) {
      this.adCampaign = res.data.campaign;
    }
    return {
      ok: true,
      campaign: res.data?.campaign || this.adCampaign,
      stats: res.data?.stats || { impressions: 0, clicks: 0, lastEventAt: null }
    };
  }

  async trackAdCampaignEvent(eventType = 'impression') {
    if (!this.user) return { ok: false };
    const clean = String(eventType || '').toLowerCase() === 'click' ? 'click' : 'impression';
    const res = await this.apiFetch('/api/ad-campaign/event', {
      method: 'POST',
      body: { event: clean }
    });
    return {
      ok: Boolean(res.ok),
      stats: res.data?.stats || null
    };
  }

  async fetchNotifications() {
    if (!this.user) {
      return { ok: true, notifications: [], unreadCount: 0 };
    }
    const res = await this.apiFetch('/api/notifications', { method: 'GET' });
    if (!res.ok) {
      return { ok: false, notifications: [], unreadCount: 0, error: res.data?.error || 'Unable to load notifications' };
    }
    return {
      ok: true,
      notifications: Array.isArray(res.data?.notifications) ? res.data.notifications : [],
      unreadCount: Number(res.data?.unreadCount) || 0
    };
  }

  async markNotificationsRead(idsOrId) {
    if (!this.user) return { ok: false };
    const body = Array.isArray(idsOrId)
      ? { ids: idsOrId }
      : { id: String(idsOrId || '') };
    const res = await this.apiFetch('/api/notifications/read', {
      method: 'POST',
      body
    });
    return {
      ok: Boolean(res.ok),
      readIds: Array.isArray(res.data?.readIds) ? res.data.readIds : []
    };
  }

  async sendAdminBroadcast(payload = {}) {
    if (!this.user || !this.isAdmin()) {
      return { ok: false, error: 'Publishing announcements is restricted to Studio Admin' };
    }
    const res = await this.apiFetch('/api/admin/notifications/broadcast', {
      method: 'POST',
      body: payload
    });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Failed to publish studio announcement' };
    }
    return {
      ok: true,
      announcement: res.data?.announcement || null,
      announcements: Array.isArray(res.data?.announcements) ? res.data.announcements : []
    };
  }

  async deleteAdminBroadcast(id) {
    if (!this.user || !this.isAdmin()) {
      return { ok: false, error: 'Removing announcements is restricted to Studio Admin' };
    }
    const res = await this.apiFetch('/api/admin/notifications/broadcast', {
      method: 'DELETE',
      body: { id: String(id || '') }
    });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Failed to remove announcement' };
    }
    return {
      ok: true,
      announcements: Array.isArray(res.data?.announcements) ? res.data.announcements : []
    };
  }

  async fetchVapidPublicKey() {
    try {
      const res = await fetch('/api/push/vapid-public-key', {
        method: 'GET',
        cache: 'no-store'
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.publicKey) {
        return { ok: false, publicKey: '', error: data?.error || 'Push notifications are not configured yet' };
      }
      return {
        ok: true,
        publicKey: String(data.publicKey),
        configured: Boolean(data.configured)
      };
    } catch (err) {
      return { ok: false, publicKey: '', error: err?.message || 'Unable to load notification key' };
    }
  }

  async savePushSubscription(subscriptionJson, deviceLabel = '') {
    if (!this.user) {
      return { ok: false, error: 'Sign in first to enable phone & desktop push notifications' };
    }
    if (!subscriptionJson || !subscriptionJson.endpoint) {
      return { ok: false, error: 'Invalid browser push subscription' };
    }
    const res = await this.apiFetch('/api/push/subscribe', {
      method: 'POST',
      body: {
        subscription: subscriptionJson,
        deviceLabel: String(deviceLabel || '')
      }
    });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Failed to register device for push alerts' };
    }
    return {
      ok: true,
      deviceCount: Number(res.data?.deviceCount) || 1
    };
  }

  async removePushSubscription(endpoint = '', clearAll = false) {
    if (!this.user) return { ok: false };
    const res = await this.apiFetch('/api/push/unsubscribe', {
      method: 'POST',
      body: {
        endpoint: String(endpoint || ''),
        clearAll: Boolean(clearAll)
      }
    });
    return {
      ok: Boolean(res.ok),
      deviceCount: Number(res.data?.deviceCount) || 0,
      error: res.data?.error || ''
    };
  }

  async sendTestWebPush(delaySec = 4) {
    if (!this.user) {
      return { ok: false, error: 'Sign in first to test phone & desktop push notifications' };
    }
    const res = await this.apiFetch('/api/push/test', {
      method: 'POST',
      body: { delaySec: Number(delaySec) || 0 }
    });
    if (!res.ok) {
      return {
        ok: false,
        error: res.data?.error || 'Could not send test push notification'
      };
    }
    return {
      ok: Boolean(res.data?.ok),
      attempted: Number(res.data?.attempted) || 0,
      delivered: Number(res.data?.delivered) || 0,
      failed: Number(res.data?.failed) || 0,
      error: res.data?.error || ''
    };
  }

  async sendAdminNotification(payload = {}) {
    if (!this.user || !this.isAdmin()) {
      return { ok: false, error: 'Sending notices is restricted to Studio Admin' };
    }
    const res = await this.apiFetch('/api/admin/notifications/send', {
      method: 'POST',
      body: payload
    });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Failed to send custom studio notice' };
    }
    return {
      ok: true,
      targetType: res.data?.targetType || 'all',
      targetTier: res.data?.targetTier || '',
      recipientCount: Number(res.data?.recipientCount) || 0,
      recipientName: res.data?.recipientName || '',
      notice: res.data?.notice || null,
      announcement: res.data?.announcement || null,
      announcements: Array.isArray(res.data?.announcements) ? res.data.announcements : null,
      deviceCount: Number(res.data?.deviceCount) || 0,
      pushDelivered: Number(res.data?.pushDelivered) || 0,
      pushFailed: Number(res.data?.pushFailed) || 0,
      pushError: res.data?.pushError || ''
    };
  }

  async fetchPinComments(pinId, { sort = 'top' } = {}) {
    const cleanId = String(pinId ?? '').trim();
    const cleanSort = String(sort || '').toLowerCase() === 'newest' ? 'newest' : 'top';
    if (!cleanId) return { ok: false, comments: [], totalCount: 0, error: 'Missing pin ID' };
    try {
      const headers = {};
      if (this.user) {
        const token = await this.getSessionJwt();
        if (token) headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(`/api/pin-comments?pinId=${encodeURIComponent(cleanId)}&sort=${encodeURIComponent(cleanSort)}`, {
        method: 'GET',
        cache: 'no-store',
        headers
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        return {
          ok: false,
          comments: [],
          totalCount: 0,
          error: data?.error || 'Could not load comments'
        };
      }
      return {
        ok: true,
        sort: data.sort || cleanSort,
        comments: Array.isArray(data.comments) ? data.comments : [],
        totalCount: Number(data.totalCount) || 0
      };
    } catch (err) {
      console.warn('fetchPinComments failed:', err);
      return { ok: false, comments: [], totalCount: 0, error: 'Network error loading comments' };
    }
  }

  async postPinComment({ pinId, body, perspective = '', parentId = '', sort = 'top' } = {}) {
    if (!this.user) {
      return { ok: false, requiresAuth: true, error: 'Please sign in to post a comment.' };
    }
    const cleanSort = String(sort || '').toLowerCase() === 'newest' ? 'newest' : 'top';
    const res = await this.apiFetch('/api/pin-comments', {
      method: 'POST',
      body: {
        pinId: String(pinId ?? '').trim(),
        body: String(body ?? ''),
        perspective: String(perspective ?? ''),
        parentId: String(parentId ?? '').trim(),
        sort: cleanSort
      }
    });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Could not post comment' };
    }
    return {
      ok: true,
      comment: res.data?.comment || null,
      comments: Array.isArray(res.data?.comments) ? res.data.comments : [],
      totalCount: Number(res.data?.totalCount) || 0
    };
  }

  async editPinComment({ pinId, commentId, body, sort = 'top' } = {}) {
    if (!this.user) {
      return { ok: false, requiresAuth: true, error: 'Please sign in first.' };
    }
    const cleanSort = String(sort || '').toLowerCase() === 'newest' ? 'newest' : 'top';
    const res = await this.apiFetch('/api/pin-comments', {
      method: 'PATCH',
      body: {
        pinId: String(pinId ?? '').trim(),
        commentId: String(commentId ?? '').trim(),
        action: 'edit',
        body: String(body ?? ''),
        sort: cleanSort
      }
    });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Could not update comment' };
    }
    return {
      ok: true,
      updatedId: res.data?.updatedId || String(commentId),
      comments: Array.isArray(res.data?.comments) ? res.data.comments : [],
      totalCount: Number(res.data?.totalCount) || 0
    };
  }

  async toggleLikePinComment({ pinId, commentId, sort = 'top' } = {}) {
    if (!this.user) {
      return { ok: false, requiresAuth: true, error: 'Please sign in to like comments.' };
    }
    const cleanSort = String(sort || '').toLowerCase() === 'newest' ? 'newest' : 'top';
    const res = await this.apiFetch('/api/pin-comments', {
      method: 'PATCH',
      body: {
        pinId: String(pinId ?? '').trim(),
        commentId: String(commentId ?? '').trim(),
        action: 'toggle_like',
        sort: cleanSort
      }
    });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Could not update like' };
    }
    return {
      ok: true,
      updatedId: res.data?.updatedId || String(commentId),
      comments: Array.isArray(res.data?.comments) ? res.data.comments : [],
      totalCount: Number(res.data?.totalCount) || 0
    };
  }

  async togglePinComment({ pinId, commentId, sort = 'top' } = {}) {
    if (!this.user) {
      return { ok: false, requiresAuth: true, error: 'Please sign in first.' };
    }
    const cleanSort = String(sort || '').toLowerCase() === 'newest' ? 'newest' : 'top';
    const res = await this.apiFetch('/api/pin-comments', {
      method: 'PATCH',
      body: {
        pinId: String(pinId ?? '').trim(),
        commentId: String(commentId ?? '').trim(),
        action: 'toggle_pin',
        sort: cleanSort
      }
    });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Could not pin comment' };
    }
    return {
      ok: true,
      updatedId: res.data?.updatedId || String(commentId),
      comments: Array.isArray(res.data?.comments) ? res.data.comments : [],
      totalCount: Number(res.data?.totalCount) || 0
    };
  }

  async deletePinComment({ pinId, commentId, sort = 'top' } = {}) {
    if (!this.user) {
      return { ok: false, requiresAuth: true, error: 'Please sign in first.' };
    }
    const cleanSort = String(sort || '').toLowerCase() === 'newest' ? 'newest' : 'top';
    const res = await this.apiFetch('/api/pin-comments', {
      method: 'DELETE',
      body: {
        pinId: String(pinId ?? '').trim(),
        commentId: String(commentId ?? '').trim(),
        sort: cleanSort
      }
    });
    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Could not delete comment' };
    }
    return {
      ok: true,
      deletedId: res.data?.deletedId || String(commentId),
      comments: Array.isArray(res.data?.comments) ? res.data.comments : [],
      totalCount: Number(res.data?.totalCount) || 0
    };
  }

  async fetchSharedStyleById(styleId) {
    const cleanId = String(styleId || '').trim();
    if (!cleanId) return null;
    try {
      const headers = {};
      if (this.user) {
        const token = await this.getSessionJwt();
        if (token) headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(`/api/styles?id=${encodeURIComponent(cleanId)}&limit=1`, {
        method: 'GET',
        headers
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.pinBadges && typeof data.pinBadges === 'object') {
        this.pinBadges = { ...data.pinBadges };
      }
      const first = Array.isArray(data?.styles) && data.styles[0] ? data.styles[0] : null;
      return first ? normalizeClientStyle(first) : null;
    } catch (err) {
      console.warn('fetchSharedStyleById failed:', err);
      return null;
    }
  }

  async bootstrapCloudState() {
    if (!this.user) return;
    const userId = this.user.id;

    try {
      // 1. Fetch authoritative subscription & lock status from server API (zero RLS/JWT dependency)
      await this.refreshSubscriptionFromServer();

      // 2. Fetch first page of shared studio styles ONLY if user can unlock prompts OR initial styles haven't loaded yet
      const canUnlock = this.isAdmin() || (
        this.subscription?.plan_tier !== 'free' &&
        this.subscription?.plan_status === 'active' &&
        !this.subscription?.is_expired
      );
      const shouldFetchUnlockedStyles = canUnlock || this.lastStylePromptUnlocked === null;
      const sharedPromise = shouldFetchUnlockedStyles
        ? this.fetchSharedStyles({ limit: 12, offset: 0 })
        : Promise.resolve({ ok: false, skipped: true, styles: null, hasMore: false, nextOffset: 0, promptUnlocked: false });

      let remoteOrders = [];
      let remotePrefs = null;

      if (this.supabase) {
        const [sharedStylesRes, ordersRes, prefsRes] = await Promise.all([
          sharedPromise,
          this.supabase
            .from('shop_orders')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false }),
          this.supabase
            .from('user_preferences')
            .select('*')
            .eq('user_id', userId)
            .maybeSingle()
        ]);

        remoteOrders = Array.isArray(ordersRes.data)
          ? ordersRes.data.map(mapOrderFromDb).filter(Boolean)
          : [];
        remotePrefs = prefsRes.data || null;

        if (typeof this.callbacks.onCloudBootstrap === 'function') {
          await this.callbacks.onCloudBootstrap({
            styles: sharedStylesRes.ok ? sharedStylesRes.styles : null,
            pinBadges: sharedStylesRes.ok ? sharedStylesRes.pinBadges : null,
            stylesPageMeta: sharedStylesRes.ok ? {
              hasMore: sharedStylesRes.hasMore,
              nextOffset: sharedStylesRes.nextOffset,
              promptUnlocked: sharedStylesRes.promptUnlocked
            } : null,
            orders: remoteOrders,
            preferences: remotePrefs,
            subscription: this.subscription
          });
        }
      } else {
        const sharedStylesRes = await sharedPromise;
        if (typeof this.callbacks.onCloudBootstrap === 'function') {
          await this.callbacks.onCloudBootstrap({
            styles: sharedStylesRes.ok ? sharedStylesRes.styles : null,
            pinBadges: sharedStylesRes.ok ? sharedStylesRes.pinBadges : null,
            stylesPageMeta: sharedStylesRes.ok ? {
              hasMore: sharedStylesRes.hasMore,
              nextOffset: sharedStylesRes.nextOffset,
              promptUnlocked: sharedStylesRes.promptUnlocked
            } : null,
            orders: remoteOrders,
            preferences: remotePrefs,
            subscription: this.subscription
          });
        }
      }

      this.notifyAuthChange();
    } catch (err) {
      console.warn('Cloud bootstrap error:', err);
    }
  }

  async subscribeRealtime() {
    if (!this.supabase || !this.user) return;
    await this.unsubscribeRealtime();

    const userId = this.user.id;
    const token = await this.getClerkToken();
    if (token && this.supabase.realtime && typeof this.supabase.realtime.setAuth === 'function') {
      this.supabase.realtime.setAuth(token);
    }

    this.realtimeChannel = this.supabase
      .channel(`studio-sync-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'studio_styles', filter: `user_id=eq.${userId}` },
        (payload) => {
          if (typeof this.callbacks.onStyleRealtime === 'function') {
            this.callbacks.onStyleRealtime({
              eventType: payload.eventType,
              style: payload.new ? mapStyleFromDb(payload.new) : null,
              oldId: payload.old ? Number(payload.old.id) : null
            });
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shop_orders', filter: `user_id=eq.${userId}` },
        (payload) => {
          if (typeof this.callbacks.onOrderRealtime === 'function') {
            this.callbacks.onOrderRealtime({
              eventType: payload.eventType,
              order: payload.new ? mapOrderFromDb(payload.new) : null,
              oldOrderNum: payload.old ? payload.old.order_num : null
            });
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_subscriptions', filter: `user_id=eq.${userId}` },
        async () => {
          await this.refreshSubscriptionFromServer();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_preferences', filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.new && typeof this.callbacks.onPreferencesRealtime === 'function') {
            this.callbacks.onPreferencesRealtime(payload.new);
          }
        }
      )
      .subscribe((status) => {
        this.realtimeConnected = status === 'SUBSCRIBED';
        this.notifyAuthChange();
      });
  }

  async unsubscribeRealtime() {
    this.realtimeConnected = false;
    if (this.supabase && this.realtimeChannel) {
      try {
        await this.supabase.removeChannel(this.realtimeChannel);
      } catch {
        // ignore channel cleanup errors
      }
      this.realtimeChannel = null;
    }
    await this.unsubscribeAdminRealtime();
  }

  async recordPromptUsage({ pinId = null, pinTitle = '', category = '', actionType = 'copy', aiTarget = null, isTrial = false } = {}) {
    if (!this.user) return { ok: false };
    const isRedirect = actionType === 'ai_redirect';

    const res = await this.apiFetch('/api/telemetry/track', {
      method: 'POST',
      body: {
        pinId: pinId ? Number(pinId) : null,
        pinTitle: pinTitle || '',
        category: category || '',
        actionType: isRedirect ? 'ai_redirect' : 'copy',
        aiTarget: aiTarget || null,
        isTrial: Boolean(isTrial)
      }
    });

    if (res.status === 403 && res.data?.locked) {
      if (!this.subscription) this.subscription = {};
      this.subscription.plan_status = res.data.status || 'paused';
      if (typeof res.data.freeTrialUsed === 'number') {
        this.subscription.free_trial_used = res.data.freeTrialUsed;
      }
      this.notifyAuthChange();
      return { ok: false, locked: true };
    }

    if (res.ok && this.subscription) {
      this.subscription.prompt_copy_count = Number(res.data.promptCopyCount) || this.subscription.prompt_copy_count;
      this.subscription.ai_redirect_count = Number(res.data.aiRedirectCount) || this.subscription.ai_redirect_count;
      if (typeof res.data.freeTrialUsed === 'number') {
        this.subscription.free_trial_used = res.data.freeTrialUsed;
      }
      if (pinTitle) this.subscription.last_prompt_title = pinTitle;
      this.subscription.last_active_at = new Date().toISOString();
    }
    return { ok: res.ok, freeTrialUsed: res.data?.freeTrialUsed };
  }

  async unlockTrialPrompt({ styleId, actionType = 'copy', aiTarget = null } = {}) {
    if (!this.user) {
      return { ok: false, status: 401, requiresSignIn: true, error: 'Sign in required to use Free Trial prompts.' };
    }
    if (!styleId) return { ok: false, error: 'Missing styleId' };
    try {
      const token = await this.getSessionJwt();
      if (!token) {
        return { ok: false, status: 401, requiresSignIn: true, error: 'Sign in required to use Free Trial prompts.' };
      }
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      };
      const resp = await fetch('/api/trial/unlock-prompt', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          styleId: String(styleId),
          actionType: actionType === 'ai_redirect' ? 'ai_redirect' : 'copy',
          aiTarget: aiTarget || null
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && this.subscription && typeof data.freeTrialUsed === 'number') {
        this.subscription.free_trial_used = data.freeTrialUsed;
      }
      return {
        ok: resp.ok && Boolean(data.ok),
        status: resp.status,
        prompt: data.prompt || '',
        freeTrialUsed: typeof data.freeTrialUsed === 'number' ? data.freeTrialUsed : null,
        trialExhausted: Boolean(data.trialExhausted),
        requiresSignIn: Boolean(data.requiresSignIn || resp.status === 401),
        error: data.error || ''
      };
    } catch (err) {
      return { ok: false, error: err?.message || 'Network error' };
    }
  }

  async requestSubscriptionUpgrade(planTier, proof = {}) {
    if (!this.user) return { ok: false, error: 'Sign in first' };
    const normTier = normalizePlanTier(planTier);
    const billingDuration = normalizeBillingDuration(proof?.billingDuration || '1m');
    if (!PLAN_CATALOG[normTier] || normTier === 'free') return { ok: false, error: 'Invalid subscription plan' };
    if (!proof || !proof.receiptDataUrl) {
      return { ok: false, error: 'Please upload your payment receipt screenshot first.' };
    }

    const res = await this.apiFetch('/api/subscription/request', {
      method: 'POST',
      body: {
        planTier: normTier,
        billingDuration,
        utrRef: String(proof.utrRef || '').trim(),
        payerNote: String(proof.payerNote || '').trim(),
        receiptFileName: String(proof.receiptFileName || 'payment-receipt.jpg').trim(),
        receiptDataUrl: String(proof.receiptDataUrl || '')
      }
    });

    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Unable to submit request' };
    }
    if (res.data?.subscription) {
      this.subscription = res.data.subscription;
      this.notifyAuthChange();
    }
    return {
      ok: true,
      subscription: res.data?.subscription || null,
      paymentProof: res.data?.paymentProof || null,
      whatsappNumber: res.data?.whatsappNumber || APPROVAL_WHATSAPP_NUMBER
    };
  }

  async saveSelectedPrompts(payload = {}) {
    if (!this.user) return { ok: false, error: 'Sign in first' };
    const res = await this.apiFetch('/api/subscription/selections', {
      method: 'POST',
      body: payload
    });
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        monthlyCooldownActive: Boolean(res.data?.monthlyCooldownActive),
        limitExceeded: Boolean(res.data?.limitExceeded),
        nextSelectionChangeAt: res.data?.nextSelectionChangeAt || null,
        error: res.data?.error || 'Unable to update selected prompts'
      };
    }
    if (res.data?.subscription) {
      this.subscription = res.data.subscription;
      this.notifyAuthChange();
    }
    return {
      ok: true,
      subscription: res.data?.subscription || this.subscription,
      cooldownTriggered: Boolean(res.data?.cooldownTriggered)
    };
  }

  async fetchPaymentReceiptObjectUrl(receiptApiPath) {
    if (!receiptApiPath || !this.user) return '';
    try {
      const token = await this.getSessionJwt();
      if (!token) return '';
      const resp = await fetch(receiptApiPath, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!resp.ok) return '';
      const blob = await resp.blob();
      return URL.createObjectURL(blob);
    } catch {
      return '';
    }
  }

  async fetchAdminDashboardData() {
    if (!this.isAdmin()) return { ok: false, error: 'Admin access restricted to Studio Admin' };
    const res = await this.apiFetch('/api/admin/dashboard');
    if (!res.ok) {
      let detail = res.data?.error || `Failed to load admin console (HTTP ${res.status || 0})`;
      try {
        const healthRes = await fetch('/api/health');
        if (healthRes.ok) {
          const health = await healthRes.json();
          if (!health.clerkReady) {
            detail = 'Server missing CLERK_SECRET_KEY in deployed Environment Variables.';
          } else if (!health.supabaseReady) {
            detail = 'Server missing SUPABASE_SECRET_KEY or VITE_SUPABASE_URL in deployed Environment Variables.';
          }
        } else {
          detail = `${detail} (API health returned HTTP ${healthRes.status})`;
        }
      } catch {
        // ignore secondary health error
      }
      return {
        ok: false,
        status: res.status,
        error: detail
      };
    }
    return {
      ok: true,
      users: Array.isArray(res.data?.users) ? res.data.users : [],
      logs: Array.isArray(res.data?.logs) ? res.data.logs : [],
      pushStats: {
        subscribedUsers: Number(res.data?.pushStats?.subscribedUsers) || 0,
        subscribedDevices: Number(res.data?.pushStats?.subscribedDevices) || 0
      },
      needsSqlMigration: false,
      onlySelfVisible: false
    };
  }

  async adminUpdateSubscription(targetUserId, updates = {}) {
    if (!this.isAdmin()) return { ok: false, error: 'Unauthorized' };
    if (!targetUserId) return { ok: false, error: 'Missing user ID' };

    const res = await this.apiFetch('/api/admin/subscription', {
      method: 'POST',
      body: {
        targetUserId,
        ...updates
      }
    });

    if (!res.ok) {
      return { ok: false, error: res.data?.error || 'Update failed' };
    }

    if (res.data?.row && this.user && res.data.row.user_id === this.user.id) {
      this.subscription = res.data.row;
      this.notifyAuthChange();
    }

    return { ok: true, row: res.data?.row || null };
  }

  async subscribeAdminRealtime(onUpdate) {
    if (!this.isAdmin()) return;
    await this.unsubscribeAdminRealtime();

    if (this.supabase) {
      const token = await this.getClerkToken();
      if (token && this.supabase.realtime && typeof this.supabase.realtime.setAuth === 'function') {
        this.supabase.realtime.setAuth(token);
      }

      this.adminRealtimeChannel = this.supabase
        .channel('studio-admin-console')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'user_subscriptions' }, () => {
          if (typeof onUpdate === 'function') onUpdate('subscriptions');
        })
        .subscribe();
    }

    this.adminPollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible' && typeof onUpdate === 'function') {
        onUpdate('poll');
      }
    }, 15000);
  }

  async unsubscribeAdminRealtime() {
    if (this.adminPollTimer) {
      clearInterval(this.adminPollTimer);
      this.adminPollTimer = null;
    }
    if (this.supabase && this.adminRealtimeChannel) {
      try {
        await this.supabase.removeChannel(this.adminRealtimeChannel);
      } catch {
        // ignore cleanup error
      }
      this.adminRealtimeChannel = null;
    }
  }

  async upsertStyle(style) {
    if (!this.user || !this.isAdmin()) return { synced: false };
    const apiRes = await this.apiFetch('/api/styles', {
      method: 'POST',
      body: { style }
    });
    if (apiRes.ok) return { synced: true };
    if (!this.supabase) return { synced: false, error: apiRes.data?.error };
    const row = mapStyleToDb(style, this.user.id);
    const { error } = await this.supabase
      .from('studio_styles')
      .upsert(row, { onConflict: 'id' });
    if (error) {
      console.warn('Supabase upsertStyle failed:', error);
      return { synced: false, error };
    }
    return { synced: true };
  }

  async upsertStylesBatch(styles) {
    if (!this.user || !this.isAdmin() || !Array.isArray(styles) || styles.length === 0) {
      return { synced: false };
    }
    const apiRes = await this.apiFetch('/api/styles', {
      method: 'POST',
      body: { styles }
    });
    if (apiRes.ok) return { synced: true };
    if (!this.supabase) return { synced: false, error: apiRes.data?.error };
    const rows = styles.map(s => mapStyleToDb(s, this.user.id));
    const { error } = await this.supabase
      .from('studio_styles')
      .upsert(rows, { onConflict: 'id' });
    if (error) {
      console.warn('Supabase batch upsertStyles failed:', error);
      return { synced: false, error };
    }
    return { synced: true };
  }

  async deleteStyle(styleId) {
    if (!this.user || !this.isAdmin()) return { synced: false };
    const apiRes = await this.apiFetch(`/api/styles?id=${encodeURIComponent(String(Number(styleId)))}`, {
      method: 'DELETE'
    });
    if (apiRes.ok) return { synced: true };
    if (!this.supabase) return { synced: false, error: apiRes.data?.error };
    const { error } = await this.supabase
      .from('studio_styles')
      .delete()
      .eq('id', Number(styleId))
      .eq('user_id', this.user.id);
    if (error) {
      console.warn('Supabase deleteStyle failed:', error);
      return { synced: false, error };
    }
    return { synced: true };
  }

  async upsertOrder(order) {
    if (!this.supabase || !this.user) return { synced: false };
    const row = mapOrderToDb(order, this.user.id);
    const { error } = await this.supabase
      .from('shop_orders')
      .upsert(row, { onConflict: 'user_id,order_num' });
    if (error) {
      console.warn('Supabase upsertOrder failed:', error);
      return { synced: false, error };
    }
    return { synced: true };
  }

  async upsertOrdersBatch(orders) {
    if (!this.supabase || !this.user || !Array.isArray(orders) || orders.length === 0) {
      return { synced: false };
    }
    const rows = orders.map(o => mapOrderToDb(o, this.user.id));
    const { error } = await this.supabase
      .from('shop_orders')
      .upsert(rows, { onConflict: 'user_id,order_num' });
    if (error) {
      console.warn('Supabase batch upsertOrders failed:', error);
      return { synced: false, error };
    }
    return { synced: true };
  }

  async upsertPreferences(prefs) {
    if (!this.supabase || !this.user) return { synced: false };
    const row = {
      user_id: this.user.id,
      favorites: Array.isArray(prefs.favorites) ? prefs.favorites : [],
      recent_ids: Array.isArray(prefs.recentIds) ? prefs.recentIds : [],
      default_ai_app: prefs.defaultAiApp || null,
      shop_contact: prefs.shopContact || {},
      updated_at: new Date().toISOString()
    };
    const { error } = await this.supabase
      .from('user_preferences')
      .upsert(row, { onConflict: 'user_id' });
    if (error) {
      console.warn('Supabase upsertPreferences failed:', error);
      return { synced: false, error };
    }
    return { synced: true };
  }
}

export function compressImageFileForCloud(file, maxEdge = 960, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result;
      if (typeof dataUrl !== 'string') {
        reject(new Error('Invalid image payload'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h || (w <= maxEdge && h <= maxEdge && dataUrl.length < 350000)) {
          resolve(dataUrl);
          return;
        }
        const scale = Math.min(1, maxEdge / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
