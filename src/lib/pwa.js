/**
 * YASHRAJ FRAMES – AI STUDIO
 * Progressive Web App (PWA) Registration, Install Prompt, Connectivity & Web Push Controller
 */

import { registerSW } from 'virtual:pwa-register';

let activeSwRegistration = null;

function detectIosDevice() {
  if (typeof window === 'undefined') return false;
  const ua = (window.navigator.userAgent || '').toLowerCase();
  return /iphone|ipad|ipod/.test(ua);
}

function detectStandaloneDisplay() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

export function isWebPushSupported() {
  if (typeof window === 'undefined') return false;
  return (
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function needsIosHomeScreenForPush() {
  return detectIosDevice() && !detectStandaloneDisplay();
}

export function isEmbeddedFrame() {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function getWebPushPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return window.Notification.permission || 'default';
}

export function detectPushDeviceLabel() {
  if (typeof navigator === 'undefined') return 'Studio Device';
  const ua = (navigator.userAgent || '').toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'iPhone / iPad PWA';
  if (/android/.test(ua)) return 'Android Phone';
  if (/macintosh|mac os x/.test(ua)) return 'Mac Desktop';
  if (/windows/.test(ua)) return 'Windows PC';
  if (/linux/.test(ua)) return 'Linux Desktop';
  return 'Studio Browser';
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (String(base64String || '') + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(bufferLike) {
  if (!bufferLike) return '';
  const bytes = bufferLike instanceof Uint8Array ? bufferLike : new Uint8Array(bufferLike);
  if (bytes.length === 0) return '';
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function normalizeToBase64Url(str) {
  return String(str || '').trim().replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function serializePushSubscription(sub) {
  if (!sub) return null;
  const json = typeof sub.toJSON === 'function' ? sub.toJSON() : sub;
  const endpoint = String(sub.endpoint || json?.endpoint || '').trim();
  if (!endpoint) return null;

  let p256dh = '';
  let auth = '';
  if (typeof sub.getKey === 'function') {
    try {
      p256dh = arrayBufferToBase64Url(sub.getKey('p256dh'));
      auth = arrayBufferToBase64Url(sub.getKey('auth'));
    } catch {
      // Fallback to toJSON keys below
    }
  }
  if (!p256dh && json?.keys?.p256dh) {
    p256dh = normalizeToBase64Url(json.keys.p256dh);
  }
  if (!auth && json?.keys?.auth) {
    auth = normalizeToBase64Url(json.keys.auth);
  }

  return {
    endpoint,
    keys: {
      p256dh,
      auth
    }
  };
}

export async function getActiveSwRegistration(timeoutMs = 7000) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  if (activeSwRegistration && activeSwRegistration.active && activeSwRegistration.pushManager) {
    return activeSwRegistration;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing && existing.active && existing.pushManager) {
      activeSwRegistration = existing;
      return existing;
    }
    const readyPromise = navigator.serviceWorker.ready;
    const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs));
    const reg = await Promise.race([readyPromise, timeoutPromise]);
    if (reg && reg.active && reg.pushManager) {
      activeSwRegistration = reg;
      return reg;
    }
    if (existing && existing.pushManager) {
      activeSwRegistration = existing;
      return existing;
    }
  } catch (err) {
    console.warn('Service worker registration lookup failed:', err);
  }
  return null;
}

export async function getExistingPushSubscription() {
  if (!isWebPushSupported()) return null;
  try {
    const reg = await getActiveSwRegistration(4000);
    if (!reg || !reg.pushManager) return null;
    return await reg.pushManager.getSubscription();
  } catch (err) {
    console.warn('getExistingPushSubscription failed:', err);
    return null;
  }
}

export async function showLocalSwNotification({
  title = 'Yashraj Frames Studio',
  body = '',
  tag = '',
  actionType = 'none',
  actionLabel = 'Open Studio',
  notifId = '',
  url = '/'
} = {}) {
  if (getWebPushPermission() !== 'granted') return false;
  try {
    const reg = await getActiveSwRegistration(3500);
    if (!reg || typeof reg.showNotification !== 'function') return false;
    await reg.showNotification(String(title || 'Yashraj Frames Studio').slice(0, 80), {
      body: String(body || '').slice(0, 240),
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: String(tag || notifId || `yashraj-local-${Date.now()}`).slice(0, 64),
      renotify: true,
      requireInteraction: true,
      silent: false,
      vibrate: [240, 100, 240, 100, 240],
      timestamp: Date.now(),
      actions: [
        {
          action: 'open',
          title: String(actionLabel || 'Open Studio').slice(0, 32)
        }
      ],
      data: {
        url: String(url || '/'),
        actionType: String(actionType || 'none'),
        notifId: String(notifId || '')
      }
    });
    return true;
  } catch (err) {
    console.warn('showLocalSwNotification failed:', err);
    return false;
  }
}

export async function subscribeToWebPush(vapidPublicKey) {
  if (needsIosHomeScreenForPush() && !isWebPushSupported()) {
    return {
      ok: false,
      reason: 'ios_homescreen_required',
      error: 'On iPhone/iPad, tap Share -> "Add to Home Screen" first, then open the installed app to turn on alerts.'
    };
  }
  if (!isWebPushSupported()) {
    return {
      ok: false,
      reason: 'unsupported',
      error: 'Background push alerts are not supported in this browser.'
    };
  }
  const cleanKey = String(vapidPublicKey || '').trim();
  if (!cleanKey) {
    return {
      ok: false,
      reason: 'missing_vapid',
      error: 'Push notification key is unavailable right now.'
    };
  }

  let permission = getWebPushPermission();
  if (permission === 'default') {
    permission = await window.Notification.requestPermission();
  }
  if (permission !== 'granted') {
    if (isEmbeddedFrame()) {
      return {
        ok: false,
        reason: 'embedded_frame_blocked',
        error: 'Preview frames block phone/browser pop-up permission. Open this app in a full Chrome/Safari tab or install it to your Home Screen, then tap Enable.'
      };
    }
    return {
      ok: false,
      reason: 'permission_denied',
      error: permission === 'denied'
        ? 'Notifications are blocked in your browser site settings. Allow notifications and try again.'
        : 'Notification permission was dismissed.'
    };
  }

  const reg = await getActiveSwRegistration(8000);
  if (!reg || !reg.pushManager) {
    return {
      ok: false,
      reason: 'sw_unavailable',
      error: 'Studio service worker is still initializing. Reload once and try again.'
    };
  }

  try {
    const applicationServerKey = urlBase64ToUint8Array(cleanKey);
    const expectedKeyUrl = normalizeToBase64Url(cleanKey);
    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options?.applicationServerKey) {
      const existingKeyUrl = arrayBufferToBase64Url(sub.options.applicationServerKey);
      if (existingKeyUrl && existingKeyUrl !== expectedKeyUrl) {
        try {
          await sub.unsubscribe();
        } catch {
          // Ignore stale key unsubscribe failure
        }
        sub = null;
      }
    }
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey
      });
    }
    const serialized = serializePushSubscription(sub);
    if (!serialized || !serialized.keys?.p256dh || !serialized.keys?.auth) {
      return {
        ok: false,
        reason: 'missing_keys',
        error: 'Browser did not generate encryption keys for push notifications. Try reloading or opening in Chrome/Safari.'
      };
    }
    return {
      ok: true,
      subscription: serialized,
      deviceLabel: detectPushDeviceLabel()
    };
  } catch (err) {
    return {
      ok: false,
      reason: 'subscribe_failed',
      error: err?.message || 'Unable to activate device push notifications.'
    };
  }
}

export async function unsubscribeFromWebPush() {
  if (!isWebPushSupported()) return { ok: true, endpoint: '' };
  try {
    const sub = await getExistingPushSubscription();
    if (!sub) return { ok: true, endpoint: '' };
    const endpoint = sub.endpoint || '';
    await sub.unsubscribe();
    return { ok: true, endpoint };
  } catch (err) {
    return { ok: false, endpoint: '', error: err?.message || 'Failed to turn off push alerts' };
  }
}

export function initPwaSupport(options = {}) {
  const {
    installButtons = [],
    iosGuideModal = null,
    iosGuideCloseBtn = null,
    iosGuideGotItBtn = null,
    offlineIndicator = null,
    onToast = null,
    onSwReady = null,
    onPushReceived = null,
    onNotificationClick = null,
    onPushSubscriptionChanged = null
  } = options;

  let deferredPrompt = null;
  let isInstalled = false;
  let isIOS = false;

  if (typeof window !== 'undefined') {
    isInstalled = detectStandaloneDisplay();
    isIOS = detectIosDevice();

    try {
      registerSW({
        immediate: true,
        onRegisteredSW(_swUrl, registration) {
          if (registration) {
            activeSwRegistration = registration;
            if (typeof onSwReady === 'function') {
              onSwReady(registration);
            }
          }
        },
        onOfflineReady() {
          if (typeof onToast === 'function') {
            onToast('Yashraj Frames is ready for offline studio browsing');
          }
        },
        onRegisterError(err) {
          console.warn('PWA service worker registration skipped:', err);
        }
      });
    } catch (err) {
      console.warn('PWA SW setup error:', err);
    }

    if (import.meta.env?.DEV && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' })
        .then((registration) => {
          if (registration) {
            activeSwRegistration = registration;
            if (typeof onSwReady === 'function') {
              onSwReady(registration);
            }
          }
        })
        .catch((err) => {
          console.warn('Dev SW registration skipped:', err);
        });
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (event) => {
        const msg = event?.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'STUDIO_PUSH_RECEIVED' && typeof onPushReceived === 'function') {
          onPushReceived(msg);
        } else if (msg.type === 'STUDIO_NOTIFICATION_CLICK' && typeof onNotificationClick === 'function') {
          onNotificationClick(msg);
        } else if (msg.type === 'STUDIO_PUSH_SUBSCRIPTION_CHANGED' && typeof onPushSubscriptionChanged === 'function') {
          onPushSubscriptionChanged(msg);
        }
      });
    }
  }

  const updateInstallButtonsUI = () => {
    const canShow = !isInstalled && (Boolean(deferredPrompt) || isIOS);
    installButtons.forEach((btn) => {
      if (!btn) return;
      btn.style.display = canShow ? '' : 'none';
      const labelEl = btn.querySelector('[data-pwa-install-label]');
      if (labelEl) {
        labelEl.textContent = isIOS && !deferredPrompt ? 'Install on iOS' : 'Install App';
      }
    });
  };

  const updateOnlineUI = () => {
    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    if (offlineIndicator) {
      offlineIndicator.style.display = online ? 'none' : 'flex';
    }
  };

  const openIosGuide = () => {
    if (iosGuideModal) {
      iosGuideModal.classList.add('active');
    }
  };

  const closeIosGuide = () => {
    if (iosGuideModal) {
      iosGuideModal.classList.remove('active');
    }
  };

  const triggerInstall = async () => {
    if (isInstalled) return false;
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          isInstalled = true;
          deferredPrompt = null;
          updateInstallButtonsUI();
          if (typeof onToast === 'function') {
            onToast('Installing Yashraj Frames AI Studio...');
          }
          return true;
        }
      } catch (err) {
        console.warn('PWA install prompt error:', err);
      }
      return false;
    }
    if (isIOS) {
      openIosGuide();
      return true;
    }
    return false;
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      updateInstallButtonsUI();
    });

    window.addEventListener('appinstalled', () => {
      isInstalled = true;
      deferredPrompt = null;
      updateInstallButtonsUI();
      if (typeof onToast === 'function') {
        onToast('Yashraj Frames installed to home screen!');
      }
    });

    const displayModeMq = window.matchMedia('(display-mode: standalone)');
    if (typeof displayModeMq.addEventListener === 'function') {
      displayModeMq.addEventListener('change', (e) => {
        if (e.matches) {
          isInstalled = true;
          deferredPrompt = null;
          updateInstallButtonsUI();
        }
      });
    }

    window.addEventListener('online', () => {
      updateOnlineUI();
      if (typeof onToast === 'function') {
        onToast('Back online — syncing studio cloud');
      }
    });

    window.addEventListener('offline', () => {
      updateOnlineUI();
    });
  }

  installButtons.forEach((btn) => {
    if (!btn) return;
    btn.addEventListener('click', () => {
      void triggerInstall();
    });
  });

  if (iosGuideCloseBtn) {
    iosGuideCloseBtn.addEventListener('click', closeIosGuide);
  }
  if (iosGuideGotItBtn) {
    iosGuideGotItBtn.addEventListener('click', closeIosGuide);
  }
  if (iosGuideModal) {
    iosGuideModal.addEventListener('click', (e) => {
      if (e.target === iosGuideModal) closeIosGuide();
    });
  }

  updateInstallButtonsUI();
  updateOnlineUI();

  return {
    triggerInstall,
    openIosGuide,
    closeIosGuide,
    isInstalled: () => isInstalled,
    isInstallable: () => Boolean(deferredPrompt),
    isIOS: () => isIOS
  };
}
