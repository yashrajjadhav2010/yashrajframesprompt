import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as webpush from 'web-push';

export const ADMIN_EMAIL = 'yashrajart1999@gmail.com';
export const APPROVAL_WHATSAPP_NUMBER = '917588598293';

const SELECTION_CHANGE_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

const PLAN_DURATIONS = {
  '1m': { key: '1m', label: '1 Month', shortLabel: '1 mo', days: 30, validityPreset: '30d' },
  '3m': { key: '3m', label: '3 Months', shortLabel: '3 mo', days: 90, validityPreset: '90d' },
  '9m': { key: '9m', label: '9 Months', shortLabel: '9 mo', days: 270, validityPreset: '270d' },
  '1y': { key: '1y', label: '1 Year', shortLabel: '1 yr', days: 365, validityPreset: '365d' }
};

const PLAN_LIMITS = {
  free: {
    id: 'free',
    name: 'Free Trial',
    badge: 'TRIAL',
    category: 'Trial',
    promptLimit: 0,
    allAccess: false,
    styleLimit: 25,
    orderLimit: 50,
    prices: { '1m': 0, '3m': 0, '9m': 0, '1y': 0 }
  },
  starter: {
    id: 'starter',
    name: 'STARTER PLAN',
    badge: 'ENTRY PLAN',
    category: 'Selected Prompts',
    promptLimit: 10,
    allAccess: false,
    styleLimit: 100,
    orderLimit: 500,
    prices: { '1m': 29, '3m': 69, '9m': 149, '1y': 199 }
  },
  creator: {
    id: 'creator',
    name: 'CREATOR PLAN',
    badge: 'MOST POPULAR',
    category: 'Selected Prompts',
    promptLimit: 30,
    allAccess: false,
    styleLimit: 300,
    orderLimit: 1500,
    prices: { '1m': 49, '3m': 99, '9m': 249, '1y': 349 }
  },
  artist: {
    id: 'artist',
    name: 'ARTIST PLAN',
    badge: 'ADVANCED',
    category: 'Selected Prompts',
    promptLimit: 50,
    allAccess: false,
    styleLimit: 500,
    orderLimit: 3000,
    prices: { '1m': 59, '3m': 149, '9m': 299, '1y': 449 }
  },
  pro_elite: {
    id: 'pro_elite',
    name: 'PRO ELITE PLAN',
    badge: 'BEST VALUE',
    category: 'All Access',
    promptLimit: null,
    allAccess: true,
    styleLimit: 10000,
    orderLimit: 50000,
    prices: { '1m': 79, '3m': 199, '9m': 399, '1y': 599 }
  }
};

function normalizePlanTier(rawTier) {
  const clean = String(rawTier || '').trim().toLowerCase();
  if (clean === 'studio_pro' || clean === 'enterprise') return 'pro_elite';
  if (PLAN_LIMITS[clean]) return clean;
  return 'free';
}

function normalizeBillingDuration(rawDuration) {
  const clean = String(rawDuration || '').trim().toLowerCase();
  return PLAN_DURATIONS[clean] ? clean : '1m';
}

function mapTierForLegacySupabaseConstraint(tier) {
  if (tier === 'pro_elite') return 'enterprise';
  if (tier === 'starter' || tier === 'creator' || tier === 'artist') return 'studio_pro';
  if (tier === 'free' || tier === 'studio_pro' || tier === 'enterprise') return tier;
  return 'free';
}

function sanitizeSelectedPromptIds(rawIds, maxLimit = 50) {
  if (!Array.isArray(rawIds)) return [];
  const cap = Number.isFinite(Number(maxLimit)) && Number(maxLimit) >= 0 ? Math.floor(Number(maxLimit)) : 50;
  const out = [];
  const seen = new Set();
  for (const item of rawIds) {
    const clean = String(item ?? '').trim();
    if (!clean || !/^[a-zA-Z0-9_-]{1,64}$/.test(clean) || seen.has(clean)) continue;
    seen.add(clean);
    const asNum = Number(clean);
    out.push(Number.isSafeInteger(asNum) && String(asNum) === clean ? asNum : clean);
    if (out.length >= cap) break;
  }
  return out;
}

function formatPlanReceiptLabel(planTier, billingDuration = '1m') {
  const normTier = normalizePlanTier(planTier);
  const plan = PLAN_LIMITS[normTier] || PLAN_LIMITS.pro_elite;
  const dur = PLAN_DURATIONS[normalizeBillingDuration(billingDuration)];
  const price = Number(plan.prices?.[dur.key] || 0);
  const scope = plan.allAccess ? 'Unlimited Prompts' : `${plan.promptLimit} Selected Prompts`;
  return price > 0 ? `${plan.name} · ${scope} (${dur.label} - ₹${price})` : plan.name;
}

function getReceiptsStorageDir() {
  const candidates = [
    path.join(process.cwd(), '.yashraj_receipts'),
    '/tmp/yashraj_receipts'
  ];
  for (const dir of candidates) {
    try {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      return dir;
    } catch {
      // Try next directory
    }
  }
  return '/tmp';
}

const RECEIPT_STORAGE_BUCKET = 'payment-receipts';
let receiptBucketEnsured = false;

function escapeHtmlSafe(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function verifyShareToken(expected, provided) {
  const a = String(expected || '').trim();
  const b = String(provided || '').trim();
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

async function ensureSupabaseReceiptBucket(cfg) {
  if (receiptBucketEnsured || !cfg.supabaseUrl || !cfg.supabaseSecretKey) return receiptBucketEnsured;
  try {
    const res = await fetch(`${cfg.supabaseUrl}/storage/v1/bucket`, {
      method: 'POST',
      headers: {
        apikey: cfg.supabaseSecretKey,
        Authorization: `Bearer ${cfg.supabaseSecretKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        id: RECEIPT_STORAGE_BUCKET,
        name: RECEIPT_STORAGE_BUCKET,
        public: false,
        file_size_limit: 3145728
      })
    });
    if (res.ok || res.status === 409) {
      receiptBucketEnsured = true;
    }
  } catch {
    // Non-fatal; disk fallback still works
  }
  return receiptBucketEnsured;
}

async function uploadReceiptToSupabaseStorage(safeId, ext, mime, buf, metaObj) {
  const cfg = getEnvConfig();
  if (!cfg.supabaseUrl || !cfg.supabaseSecretKey) return false;
  try {
    await ensureSupabaseReceiptBucket(cfg);
    const headersBase = {
      apikey: cfg.supabaseSecretKey,
      Authorization: `Bearer ${cfg.supabaseSecretKey}`,
      'x-upsert': 'true'
    };
    const [imgRes, metaRes] = await Promise.all([
      fetch(`${cfg.supabaseUrl}/storage/v1/object/${RECEIPT_STORAGE_BUCKET}/${encodeURIComponent(safeId)}.${ext}`, {
        method: 'POST',
        headers: { ...headersBase, 'Content-Type': mime },
        body: buf
      }),
      fetch(`${cfg.supabaseUrl}/storage/v1/object/${RECEIPT_STORAGE_BUCKET}/${encodeURIComponent(safeId)}.json`, {
        method: 'POST',
        headers: { ...headersBase, 'Content-Type': 'application/json' },
        body: JSON.stringify(metaObj)
      })
    ]);
    return imgRes.ok && metaRes.ok;
  } catch {
    return false;
  }
}

async function readReceiptFromSupabaseStorage(safeId) {
  const cfg = getEnvConfig();
  if (!cfg.supabaseUrl || !cfg.supabaseSecretKey) return null;
  try {
    const headers = {
      apikey: cfg.supabaseSecretKey,
      Authorization: `Bearer ${cfg.supabaseSecretKey}`
    };
    const metaRes = await fetch(
      `${cfg.supabaseUrl}/storage/v1/object/${RECEIPT_STORAGE_BUCKET}/${encodeURIComponent(safeId)}.json`,
      { headers }
    );
    if (!metaRes.ok) return null;
    const meta = await metaRes.json();
    const ext = ['jpeg', 'png', 'webp'].includes(meta?.ext) ? meta.ext : 'jpeg';
    const imgRes = await fetch(
      `${cfg.supabaseUrl}/storage/v1/object/${RECEIPT_STORAGE_BUCKET}/${encodeURIComponent(safeId)}.${ext}`,
      { headers }
    );
    if (!imgRes.ok) return null;
    const arrayBuf = await imgRes.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    try {
      const dir = getReceiptsStorageDir();
      fs.writeFileSync(path.join(dir, `${safeId}.${ext}`), buffer);
      fs.writeFileSync(path.join(dir, `${safeId}.json`), JSON.stringify(meta));
    } catch {
      // Ignore cache write error
    }
    return { meta, buffer };
  } catch {
    return null;
  }
}

async function savePaymentReceiptImage(requestId, ownerUserId, receiptDataUrl, details = {}) {
  const raw = String(receiptDataUrl || '').trim();
  const match = raw.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    return { ok: false, error: 'Invalid payment receipt image. Please upload a JPG, PNG, or WebP screenshot.' };
  }
  const rawExt = match[1].toLowerCase();
  const ext = rawExt === 'jpg' ? 'jpeg' : rawExt;
  const mime = `image/${ext}`;
  const b64 = match[2].replace(/\s+/g, '');
  const buf = Buffer.from(b64, 'base64');
  if (!buf.length || buf.length < 120) {
    return { ok: false, error: 'Payment receipt image appears empty or corrupted.' };
  }
  if (buf.length > 2.2 * 1024 * 1024) {
    return { ok: false, error: 'Payment receipt image is too large (max 2 MB).' };
  }
  const safeId = String(requestId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  if (!safeId) {
    return { ok: false, error: 'Invalid receipt reference ID.' };
  }
  const shareToken = crypto.randomBytes(16).toString('hex');
  const metaObj = {
    requestId: safeId,
    ownerUserId: String(ownerUserId || ''),
    shareToken,
    planTier: normalizePlanTier(details.planTier || 'pro_elite'),
    billingDuration: normalizeBillingDuration(details.billingDuration || '1m'),
    userName: String(details.userName || '').slice(0, 80),
    userEmail: String(details.userEmail || '').slice(0, 120),
    utrRef: String(details.utrRef || '').slice(0, 80),
    payerNote: String(details.payerNote || '').slice(0, 180),
    fileName: String(details.fileName || 'payment-receipt.jpg').slice(0, 80),
    mime,
    ext,
    sizeBytes: buf.length,
    savedAt: new Date().toISOString()
  };

  let diskSaved = false;
  try {
    const dir = getReceiptsStorageDir();
    fs.writeFileSync(path.join(dir, `${safeId}.${ext}`), buf);
    fs.writeFileSync(path.join(dir, `${safeId}.json`), JSON.stringify(metaObj));
    diskSaved = true;
  } catch (err) {
    console.warn('[Yashraj Studio API] Could not write receipt to disk:', err?.message || err);
  }

  const cloudSaved = await uploadReceiptToSupabaseStorage(safeId, ext, mime, buf, metaObj);
  return { ok: true, mime, ext, sizeBytes: buf.length, shareToken, diskSaved, cloudSaved };
}

async function readPaymentReceiptImage(requestId) {
  const safeId = String(requestId || '').trim();
  if (!/^[a-zA-Z0-9_-]{8,48}$/.test(safeId)) return null;
  const dirs = [
    path.join(process.cwd(), '.yashraj_receipts'),
    '/tmp/yashraj_receipts'
  ];
  for (const dir of dirs) {
    try {
      const metaPath = path.join(dir, `${safeId}.json`);
      if (!fs.existsSync(metaPath)) continue;
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      const ext = ['jpeg', 'png', 'webp'].includes(meta?.ext) ? meta.ext : 'jpeg';
      const imgPath = path.join(dir, `${safeId}.${ext}`);
      if (!fs.existsSync(imgPath)) continue;
      const buffer = fs.readFileSync(imgPath);
      return { meta, buffer };
    } catch {
      // Try next dir
    }
  }
  return await readReceiptFromSupabaseStorage(safeId);
}

const COMMENTS_STORAGE_BUCKET = 'pin-comments';
let commentsBucketEnsured = false;
const VALID_COMMENT_PERSPECTIVES = new Set([
  '',
  'Creative Idea',
  'Lighting Tip',
  'Framing Note',
  'Client Feedback'
]);
const commentRateLimitByUser = new Map();

function sanitizePinCommentId(rawPinId) {
  const clean = String(rawPinId ?? '').trim();
  return /^[a-zA-Z0-9_-]{1,64}$/.test(clean) ? clean : '';
}

function sanitizeCommentRecordId(rawId) {
  const clean = String(rawId ?? '').trim();
  return /^[a-zA-Z0-9_-]{6,64}$/.test(clean) ? clean : '';
}

function sanitizeCommentPerspective(raw) {
  const clean = String(raw ?? '').trim();
  return VALID_COMMENT_PERSPECTIVES.has(clean) ? clean : '';
}

function sanitizeCommentBody(raw) {
  const clean = String(raw ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!clean) return '';
  return clean.slice(0, 500);
}

function computeAuthorInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getCommentsStorageDir() {
  const candidates = [
    path.join(process.cwd(), '.yashraj_comments'),
    '/tmp/yashraj_comments'
  ];
  for (const dir of candidates) {
    try {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      return path.resolve(dir);
    } catch {
      // Try next dir
    }
  }
  return path.resolve('/tmp');
}

function resolveCommentsDiskFile(baseDir, safePinId) {
  const resolvedBase = path.resolve(baseDir);
  const target = path.resolve(resolvedBase, `pin_${safePinId}.json`);
  if (!target.startsWith(resolvedBase + path.sep)) {
    throw new Error('Invalid comments file path');
  }
  return target;
}

async function ensureSupabaseCommentsBucket(cfg) {
  if (commentsBucketEnsured || !cfg.supabaseUrl || !cfg.supabaseSecretKey) return commentsBucketEnsured;
  try {
    const res = await fetch(`${cfg.supabaseUrl}/storage/v1/bucket`, {
      method: 'POST',
      headers: {
        apikey: cfg.supabaseSecretKey,
        Authorization: `Bearer ${cfg.supabaseSecretKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        id: COMMENTS_STORAGE_BUCKET,
        name: COMMENTS_STORAGE_BUCKET,
        public: false,
        file_size_limit: 524288
      })
    });
    if (res.ok || res.status === 409) {
      commentsBucketEnsured = true;
    }
  } catch {
    // Fallback to disk still works
  }
  return commentsBucketEnsured;
}

function isMissingCommentsTableError(errMsg, status) {
  const msg = String(errMsg || '').toLowerCase();
  return (
    status === 404 ||
    msg.includes('pin_comments') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache') ||
    msg.includes('pgrst204') ||
    msg.includes('42703') ||
    msg.includes('column')
  );
}

function normalizeCommentSortMode(raw) {
  return String(raw ?? '').trim().toLowerCase() === 'newest' ? 'newest' : 'top';
}

function normalizeLikedByList(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  for (const val of raw) {
    const clean = String(val ?? '').trim();
    if (clean && clean.length <= 128 && !seen.has(clean)) {
      seen.add(clean);
    }
    if (seen.size >= 1000) break;
  }
  return Array.from(seen);
}

function normalizeStoredComment(row) {
  if (!row || typeof row !== 'object') return null;
  const id = sanitizeCommentRecordId(row.id);
  const pinId = sanitizePinCommentId(row.pin_id ?? row.pinId);
  const body = sanitizeCommentBody(row.body);
  if (!id || !pinId || !body) return null;
  const parentId = sanitizeCommentRecordId(row.parent_id ?? row.parentId);
  const authorName = String(row.author_name ?? row.authorName ?? 'Studio Member')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 60) || 'Studio Member';
  const rawEditedAt = row.edited_at ?? row.editedAt;
  return {
    id,
    pinId,
    parentId,
    userId: String(row.user_id ?? row.userId ?? '').trim(),
    authorName,
    authorInitials: String(row.author_initials ?? row.authorInitials ?? computeAuthorInitials(authorName)).slice(0, 3) || 'SM',
    isAdminAuthor: Boolean(row.is_admin_author ?? row.isAdminAuthor),
    perspective: parentId ? '' : sanitizeCommentPerspective(row.perspective),
    body,
    likedBy: normalizeLikedByList(row.liked_by ?? row.likedBy),
    isPinned: !parentId && Boolean(row.is_pinned ?? row.isPinned),
    adminHearted: Boolean(row.admin_hearted ?? row.adminHearted),
    editedAt: (typeof rawEditedAt === 'string' && rawEditedAt.trim()) ? rawEditedAt.trim() : null,
    createdAt: typeof (row.created_at ?? row.createdAt) === 'string'
      ? (row.created_at ?? row.createdAt)
      : new Date().toISOString()
  };
}

function sortCommentsForDisplay(records, sortMode = 'top') {
  const mode = normalizeCommentSortMode(sortMode);
  const list = Array.isArray(records) ? [...records] : [];
  const replyCountMap = new Map();
  for (const item of list) {
    if (item.parentId) {
      replyCountMap.set(item.parentId, (replyCountMap.get(item.parentId) || 0) + 1);
    }
  }
  const topLevel = list.filter(item => !item.parentId);
  const replies = list.filter(item => Boolean(item.parentId));

  topLevel.sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    if (mode === 'top') {
      const likeDiff = (b.likedBy?.length || 0) - (a.likedBy?.length || 0);
      if (likeDiff !== 0) return likeDiff;
      const replyDiff = (replyCountMap.get(b.id) || 0) - (replyCountMap.get(a.id) || 0);
      if (replyDiff !== 0) return replyDiff;
      if (Boolean(a.adminHearted) !== Boolean(b.adminHearted)) {
        return a.adminHearted ? -1 : 1;
      }
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  replies.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  return [...topLevel, ...replies];
}

function formatCommentForClient(record, viewerUserId = '', isViewerAdmin = false) {
  const likedBy = Array.isArray(record.likedBy) ? record.likedBy : [];
  const isOwner = Boolean(viewerUserId && record.userId && record.userId === viewerUserId);
  return {
    id: record.id,
    pinId: record.pinId,
    parentId: record.parentId || '',
    authorName: record.authorName,
    authorInitials: record.authorInitials,
    isAdminAuthor: Boolean(record.isAdminAuthor),
    perspective: record.perspective || '',
    body: record.body,
    likeCount: likedBy.length,
    isLiked: Boolean(viewerUserId && likedBy.includes(viewerUserId)),
    isAdminHearted: Boolean(record.adminHearted),
    isPinned: Boolean(record.isPinned && !record.parentId),
    editedAt: record.editedAt || null,
    createdAt: record.createdAt,
    isOwner,
    canEdit: isOwner,
    canDelete: Boolean(isViewerAdmin || isOwner),
    canPin: Boolean(isViewerAdmin && !record.parentId)
  };
}

async function readCommentsFromBucketOrDisk(safePinId) {
  const cfg = getEnvConfig();
  if (cfg.supabaseUrl && cfg.supabaseSecretKey) {
    try {
      const res = await fetch(
        `${cfg.supabaseUrl}/storage/v1/object/${COMMENTS_STORAGE_BUCKET}/pin_${encodeURIComponent(safePinId)}.json`,
        {
          headers: {
            apikey: cfg.supabaseSecretKey,
            Authorization: `Bearer ${cfg.supabaseSecretKey}`
          }
        }
      );
      if (res.ok) {
        const parsed = await res.json();
        if (Array.isArray(parsed)) {
          return parsed.map(normalizeStoredComment).filter(Boolean);
        }
      }
    } catch {
      // Fall through to disk cache
    }
  }

  try {
    const dir = getCommentsStorageDir();
    const filePath = resolveCommentsDiskFile(dir, safePinId);
    if (fs.existsSync(filePath)) {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (Array.isArray(raw)) {
        return raw.map(normalizeStoredComment).filter(Boolean);
      }
    }
  } catch {
    // Ignore disk read error
  }
  return [];
}

async function writeCommentsToBucketAndDisk(safePinId, commentsList) {
  const trimmed = commentsList.slice(0, 300);
  try {
    const dir = getCommentsStorageDir();
    const filePath = resolveCommentsDiskFile(dir, safePinId);
    fs.writeFileSync(filePath, JSON.stringify(trimmed));
  } catch (err) {
    console.warn('[Yashraj Studio API] Could not cache comments to disk:', err?.message || err);
  }

  const cfg = getEnvConfig();
  if (cfg.supabaseUrl && cfg.supabaseSecretKey) {
    try {
      await ensureSupabaseCommentsBucket(cfg);
      await fetch(
        `${cfg.supabaseUrl}/storage/v1/object/${COMMENTS_STORAGE_BUCKET}/pin_${encodeURIComponent(safePinId)}.json`,
        {
          method: 'POST',
          headers: {
            apikey: cfg.supabaseSecretKey,
            Authorization: `Bearer ${cfg.supabaseSecretKey}`,
            'x-upsert': 'true',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(trimmed)
        }
      );
    } catch {
      // Disk copy already persisted
    }
  }
}

async function loadPinComments(safePinId, sortMode = 'top') {
  const cfg = getEnvConfig();
  if (cfg.supabaseUrl && cfg.supabaseSecretKey) {
    const dbRes = await supaRest(
      `pin_comments?pin_id=eq.${encodeURIComponent(safePinId)}&select=id,pin_id,parent_id,user_id,author_name,author_initials,is_admin_author,perspective,body,liked_by,is_pinned,admin_hearted,edited_at,created_at&order=created_at.desc&limit=200`
    );
    if (dbRes.ok && Array.isArray(dbRes.data)) {
      const normalized = dbRes.data.map(normalizeStoredComment).filter(Boolean);
      return sortCommentsForDisplay(normalized, sortMode);
    }
    if (dbRes.error && !isMissingCommentsTableError(dbRes.error, dbRes.status)) {
      console.warn('[Yashraj Studio API] pin_comments DB read fallback:', dbRes.error);
    }
  }
  const stored = await readCommentsFromBucketOrDisk(safePinId);
  return sortCommentsForDisplay(stored, sortMode);
}

async function createPinComment(record, sortMode = 'top') {
  const cfg = getEnvConfig();
  let savedInDb = false;
  if (cfg.supabaseUrl && cfg.supabaseSecretKey) {
    const dbRes = await supaRest('pin_comments', {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        id: record.id,
        pin_id: record.pinId,
        parent_id: record.parentId || '',
        user_id: record.userId,
        author_name: record.authorName,
        author_initials: record.authorInitials,
        is_admin_author: Boolean(record.isAdminAuthor),
        perspective: record.perspective || '',
        body: record.body,
        liked_by: Array.isArray(record.likedBy) ? record.likedBy : [],
        is_pinned: Boolean(record.isPinned),
        admin_hearted: Boolean(record.adminHearted),
        edited_at: record.editedAt || null,
        created_at: record.createdAt
      }
    });
    if (dbRes.ok) {
      savedInDb = true;
    } else if (dbRes.error && !isMissingCommentsTableError(dbRes.error, dbRes.status)) {
      console.warn('[Yashraj Studio API] pin_comments DB insert fallback:', dbRes.error);
    }
  }

  if (!savedInDb) {
    const existing = await readCommentsFromBucketOrDisk(record.pinId);
    const updated = [record, ...existing.filter(item => item.id !== record.id)];
    await writeCommentsToBucketAndDisk(record.pinId, updated);
    return sortCommentsForDisplay(updated, sortMode);
  }

  return await loadPinComments(record.pinId, sortMode);
}

async function mutatePinComment({ safePinId, commentId, action, bodyText = '', authUserId, isAdmin, sortMode = 'top' }) {
  const cfg = getEnvConfig();
  let useDb = Boolean(cfg.supabaseUrl && cfg.supabaseSecretKey);

  if (useDb) {
    const dbRes = await supaRest(
      `pin_comments?pin_id=eq.${encodeURIComponent(safePinId)}&select=id,pin_id,parent_id,user_id,author_name,author_initials,is_admin_author,perspective,body,liked_by,is_pinned,admin_hearted,edited_at,created_at&limit=200`
    );
    if (dbRes.ok && Array.isArray(dbRes.data)) {
      const list = dbRes.data.map(normalizeStoredComment).filter(Boolean);
      const target = list.find(item => item.id === commentId);
      if (!target) {
        return { ok: false, status: 404, error: 'Comment not found' };
      }

      if (action === 'edit') {
        if (target.userId !== authUserId) {
          return { ok: false, status: 403, error: 'You can only edit your own comments' };
        }
        const cleanBody = sanitizeCommentBody(bodyText);
        if (!cleanBody) {
          return { ok: false, status: 400, error: 'Comment text cannot be empty' };
        }
        const editedAt = new Date().toISOString();
        const patchRes = await supaRest(
          `pin_comments?id=eq.${encodeURIComponent(commentId)}&pin_id=eq.${encodeURIComponent(safePinId)}`,
          { method: 'PATCH', body: { body: cleanBody, edited_at: editedAt } }
        );
        if (!patchRes.ok) {
          if (isMissingCommentsTableError(patchRes.error, patchRes.status)) {
            useDb = false;
          } else {
            return { ok: false, status: 500, error: patchRes.error || 'Failed to update comment' };
          }
        } else {
          const comments = await loadPinComments(safePinId, sortMode);
          return { ok: true, status: 200, comments, updatedId: commentId };
        }
      } else if (action === 'toggle_like') {
        const likedSet = new Set(Array.isArray(target.likedBy) ? target.likedBy : []);
        const nextLiked = !likedSet.has(authUserId);
        if (nextLiked) likedSet.add(authUserId);
        else likedSet.delete(authUserId);
        const nextLikedBy = Array.from(likedSet);
        const nextAdminHearted = isAdmin ? nextLiked : Boolean(target.adminHearted);
        const patchRes = await supaRest(
          `pin_comments?id=eq.${encodeURIComponent(commentId)}&pin_id=eq.${encodeURIComponent(safePinId)}`,
          {
            method: 'PATCH',
            body: {
              liked_by: nextLikedBy,
              admin_hearted: nextAdminHearted
            }
          }
        );
        if (!patchRes.ok) {
          if (isMissingCommentsTableError(patchRes.error, patchRes.status)) {
            useDb = false;
          } else {
            return { ok: false, status: 500, error: patchRes.error || 'Failed to update comment like' };
          }
        } else {
          const comments = await loadPinComments(safePinId, sortMode);
          return { ok: true, status: 200, comments, updatedId: commentId };
        }
      } else if (action === 'toggle_pin') {
        if (!isAdmin) {
          return { ok: false, status: 403, error: 'Only Studio Admin can pin comments' };
        }
        if (target.parentId) {
          return { ok: false, status: 400, error: 'Only top-level comments can be pinned' };
        }
        const nextPinned = !target.isPinned;
        // Unpin any currently pinned comment on this pin first
        const unpinRes = await supaRest(
          `pin_comments?pin_id=eq.${encodeURIComponent(safePinId)}&is_pinned=eq.true`,
          { method: 'PATCH', body: { is_pinned: false } }
        );
        if (!unpinRes.ok && isMissingCommentsTableError(unpinRes.error, unpinRes.status)) {
          useDb = false;
        } else {
          if (nextPinned) {
            const pinRes = await supaRest(
              `pin_comments?id=eq.${encodeURIComponent(commentId)}&pin_id=eq.${encodeURIComponent(safePinId)}`,
              { method: 'PATCH', body: { is_pinned: true } }
            );
            if (!pinRes.ok) {
              return { ok: false, status: 500, error: pinRes.error || 'Failed to pin comment' };
            }
          }
          const comments = await loadPinComments(safePinId, sortMode);
          return { ok: true, status: 200, comments, updatedId: commentId };
        }
      } else {
        return { ok: false, status: 400, error: 'Unsupported comment action' };
      }
    } else if (dbRes.error && !isMissingCommentsTableError(dbRes.error, dbRes.status)) {
      console.warn('[Yashraj Studio API] pin_comments DB mutate fallback:', dbRes.error);
    }
  }

  // Bucket + disk fallback
  const existing = await readCommentsFromBucketOrDisk(safePinId);
  const idx = existing.findIndex(item => item.id === commentId);
  if (idx === -1) {
    return { ok: false, status: 404, error: 'Comment not found' };
  }
  const target = existing[idx];
  const updatedList = existing.map(item => ({ ...item }));

  if (action === 'edit') {
    if (target.userId !== authUserId) {
      return { ok: false, status: 403, error: 'You can only edit your own comments' };
    }
    const cleanBody = sanitizeCommentBody(bodyText);
    if (!cleanBody) {
      return { ok: false, status: 400, error: 'Comment text cannot be empty' };
    }
    updatedList[idx].body = cleanBody;
    updatedList[idx].editedAt = new Date().toISOString();
  } else if (action === 'toggle_like') {
    const likedSet = new Set(Array.isArray(target.likedBy) ? target.likedBy : []);
    const nextLiked = !likedSet.has(authUserId);
    if (nextLiked) likedSet.add(authUserId);
    else likedSet.delete(authUserId);
    updatedList[idx].likedBy = Array.from(likedSet);
    if (isAdmin) {
      updatedList[idx].adminHearted = nextLiked;
    }
  } else if (action === 'toggle_pin') {
    if (!isAdmin) {
      return { ok: false, status: 403, error: 'Only Studio Admin can pin comments' };
    }
    if (target.parentId) {
      return { ok: false, status: 400, error: 'Only top-level comments can be pinned' };
    }
    const nextPinned = !target.isPinned;
    for (const entry of updatedList) {
      entry.isPinned = entry.id === commentId ? nextPinned : false;
    }
  } else {
    return { ok: false, status: 400, error: 'Unsupported comment action' };
  }

  await writeCommentsToBucketAndDisk(safePinId, updatedList);
  return {
    ok: true,
    status: 200,
    comments: sortCommentsForDisplay(updatedList, sortMode),
    updatedId: commentId
  };
}

async function removePinComment(safePinId, commentId, authUserId, isAdmin, sortMode = 'top') {
  const cfg = getEnvConfig();
  if (cfg.supabaseUrl && cfg.supabaseSecretKey) {
    const fetchOne = await supaRest(
      `pin_comments?id=eq.${encodeURIComponent(commentId)}&pin_id=eq.${encodeURIComponent(safePinId)}&select=id,user_id,parent_id`
    );
    if (fetchOne.ok && Array.isArray(fetchOne.data)) {
      const target = fetchOne.data[0];
      if (!target) {
        return { ok: false, status: 404, error: 'Comment not found' };
      }
      if (!isAdmin && target.user_id !== authUserId) {
        return { ok: false, status: 403, error: 'You can only delete your own comments' };
      }
      // Also remove child replies when deleting a top-level comment
      if (!target.parent_id) {
        await supaRest(
          `pin_comments?parent_id=eq.${encodeURIComponent(commentId)}&pin_id=eq.${encodeURIComponent(safePinId)}`,
          { method: 'DELETE' }
        );
      }
      const delRes = await supaRest(
        `pin_comments?id=eq.${encodeURIComponent(commentId)}&pin_id=eq.${encodeURIComponent(safePinId)}`,
        { method: 'DELETE' }
      );
      if (!delRes.ok) {
        return { ok: false, status: 500, error: delRes.error || 'Failed to delete comment' };
      }
      const nextList = await loadPinComments(safePinId, sortMode);
      return { ok: true, status: 200, comments: nextList };
    }
  }

  const existing = await readCommentsFromBucketOrDisk(safePinId);
  const target = existing.find(item => item.id === commentId);
  if (!target) {
    return { ok: false, status: 404, error: 'Comment not found' };
  }
  if (!isAdmin && target.userId !== authUserId) {
    return { ok: false, status: 403, error: 'You can only delete your own comments' };
  }
  const remaining = existing.filter(item => item.id !== commentId && item.parentId !== commentId);
  await writeCommentsToBucketAndDisk(safePinId, remaining);
  return { ok: true, status: 200, comments: sortCommentsForDisplay(remaining, sortMode) };
}

let cachedEnv = null;
let cachedJwks = { fetchedAt: 0, keys: [] };
let cachedAdminDir = {
  fetchedAt: 0,
  ids: null,
  pinBadges: {},
  upiConfig: null,
  adCampaign: null,
  adCampaignStats: null,
  announcements: [],
  vapidKeys: null
};
const adEventRateLimitByUser = new Map();

const DEFAULT_UPI_PAYEE_NAME = 'Yashraj Frames Studio';
const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/;

function normalizeUpiId(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  return UPI_ID_REGEX.test(clean) ? clean : '';
}

function normalizeUpiPayeeName(raw) {
  const clean = String(raw || '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return clean || DEFAULT_UPI_PAYEE_NAME;
}

function normalizeUpiConfig(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const upiId = normalizeUpiId(raw.upiId);
  const payeeName = normalizeUpiPayeeName(raw.payeeName);
  const cleared = Boolean(raw.cleared);
  const updatedAt = typeof raw.updatedAt === 'string' && raw.updatedAt.trim() ? raw.updatedAt.trim() : null;
  if (!upiId && !cleared) return null;
  return { upiId, payeeName, cleared, updatedAt };
}

function resolveUpiConfig(metaConfig) {
  const cfg = getEnvConfig();
  const normalizedMeta = normalizeUpiConfig(metaConfig);
  if (normalizedMeta) {
    if (normalizedMeta.cleared && !normalizedMeta.upiId) {
      return {
        upiId: '',
        payeeName: normalizedMeta.payeeName || cfg.studioUpiName || DEFAULT_UPI_PAYEE_NAME,
        configured: false,
        updatedAt: normalizedMeta.updatedAt || null
      };
    }
    if (normalizedMeta.upiId) {
      return {
        upiId: normalizedMeta.upiId,
        payeeName: normalizedMeta.payeeName || cfg.studioUpiName || DEFAULT_UPI_PAYEE_NAME,
        configured: true,
        updatedAt: normalizedMeta.updatedAt || null
      };
    }
  }
  const envUpiId = normalizeUpiId(cfg.studioUpiId);
  return {
    upiId: envUpiId,
    payeeName: normalizeUpiPayeeName(cfg.studioUpiName),
    configured: Boolean(envUpiId),
    updatedAt: null
  };
}

const DEFAULT_AD_CAMPAIGN = {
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

const VALID_AD_CTA_TYPES = new Set(['whatsapp', 'plans', 'url']);
const VALID_NOTIFICATION_TONES = new Set(['gold', 'info', 'success', 'warning', 'danger']);
const VALID_NOTIFICATION_ACTIONS = new Set(['none', 'open_plans', 'explore_home', 'open_framing', 'open_orders']);

function sanitizeSafeMediaOrWebUrl(raw, { allowRelativeAssets = false, maxLen = 500 } = {}) {
  const clean = String(raw || '').trim().slice(0, maxLen);
  if (!clean) return '';
  if (/[\x00-\x1f\s<>]/.test(clean) && !clean.includes(' ')) {
    // Allow normal URLs without control chars
  }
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

function cleanPlainStudioText(raw, fallback = '', maxLen = 120) {
  const clean = String(raw ?? '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
  return clean || fallback;
}

function normalizeAdCampaign(raw) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  const ctaTypeRaw = String(src.ctaType || DEFAULT_AD_CAMPAIGN.ctaType).trim().toLowerCase();
  const ctaType = VALID_AD_CTA_TYPES.has(ctaTypeRaw) ? ctaTypeRaw : 'whatsapp';
  const safeVideo = sanitizeSafeMediaOrWebUrl(src.videoUrl, { allowRelativeAssets: true, maxLen: 500 })
    || DEFAULT_AD_CAMPAIGN.videoUrl;
  const safeCtaUrl = ctaType === 'url'
    ? sanitizeSafeMediaOrWebUrl(src.ctaUrl, { allowRelativeAssets: false, maxLen: 500 })
    : '';
  return {
    enabled: src.enabled !== false,
    sponsorName: cleanPlainStudioText(src.sponsorName, DEFAULT_AD_CAMPAIGN.sponsorName, 40),
    badgeText: cleanPlainStudioText(src.badgeText, DEFAULT_AD_CAMPAIGN.badgeText, 20),
    headline: cleanPlainStudioText(src.headline, DEFAULT_AD_CAMPAIGN.headline, 70),
    subtext: cleanPlainStudioText(src.subtext, DEFAULT_AD_CAMPAIGN.subtext, 120),
    videoUrl: safeVideo,
    ctaLabel: cleanPlainStudioText(src.ctaLabel, DEFAULT_AD_CAMPAIGN.ctaLabel, 32),
    ctaType: (ctaType === 'url' && !safeCtaUrl) ? 'whatsapp' : ctaType,
    ctaUrl: safeCtaUrl,
    whatsappMessage: cleanPlainStudioText(src.whatsappMessage, DEFAULT_AD_CAMPAIGN.whatsappMessage, 160),
    updatedAt: typeof src.updatedAt === 'string' && src.updatedAt.trim() ? src.updatedAt.trim() : null
  };
}

function normalizeAdCampaignStats(raw) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  const impressions = Math.max(0, Math.floor(Number(src.impressions) || 0));
  const clicks = Math.max(0, Math.floor(Number(src.clicks) || 0));
  const lastEventAt = typeof src.lastEventAt === 'string' && src.lastEventAt.trim() ? src.lastEventAt.trim() : null;
  return { impressions, clicks, lastEventAt };
}

function normalizeAnnouncementsList(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const id = String(item.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{4,48}$/.test(id) || seen.has(id)) continue;
    const title = cleanPlainStudioText(item.title, '', 64);
    const message = cleanPlainStudioText(item.message, '', 200);
    if (!title || !message) continue;
    seen.add(id);
    const toneRaw = String(item.tone || 'gold').trim().toLowerCase();
    const actionRaw = String(item.actionType || 'none').trim().toLowerCase();
    out.push({
      id,
      title,
      message,
      tone: VALID_NOTIFICATION_TONES.has(toneRaw) ? toneRaw : 'gold',
      actionType: VALID_NOTIFICATION_ACTIONS.has(actionRaw) ? actionRaw : 'none',
      createdAt: typeof item.createdAt === 'string' && item.createdAt.trim() ? item.createdAt.trim() : new Date().toISOString()
    });
    if (out.length >= 10) break;
  }
  return out;
}

function normalizeCustomNotificationsList(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const id = String(item.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{4,56}$/.test(id) || seen.has(id)) continue;
    const title = cleanPlainStudioText(item.title, '', 64);
    const message = cleanPlainStudioText(item.message, '', 240);
    if (!title || !message) continue;
    seen.add(id);
    const toneRaw = String(item.tone || 'gold').trim().toLowerCase();
    const actionRaw = String(item.actionType || 'none').trim().toLowerCase();
    const targetTypeRaw = String(item.targetType || 'user').trim().toLowerCase();
    out.push({
      id,
      title,
      message,
      tone: VALID_NOTIFICATION_TONES.has(toneRaw) ? toneRaw : 'gold',
      actionType: VALID_NOTIFICATION_ACTIONS.has(actionRaw) ? actionRaw : 'none',
      targetType: ['all', 'tier', 'user'].includes(targetTypeRaw) ? targetTypeRaw : 'user',
      createdAt: typeof item.createdAt === 'string' && item.createdAt.trim() ? item.createdAt.trim() : new Date().toISOString()
    });
    if (out.length >= 15) break;
  }
  return out;
}

function isDisallowedPushHostname(rawHost) {
  const host = String(rawHost || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const parts = host.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  if (
    host.includes(':') &&
    (
      /^(fc|fd)[0-9a-f]{2}:/i.test(host) ||
      /^fe[89ab][0-9a-f]:/i.test(host) ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:192.168.') ||
      host === '::' ||
      host === '::1'
    )
  ) {
    return true;
  }
  return false;
}

function normalizePushKeyBase64Url(rawKey) {
  const clean = String(rawKey || '').trim();
  if (!clean || !/^[A-Za-z0-9+/_-]+={0,2}$/.test(clean)) return '';
  return clean.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function validateWebPushSubscription(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const rawEndpoint = String(raw.endpoint || '').trim();
  if (!rawEndpoint || rawEndpoint.length > 2048) return null;
  let parsed;
  try {
    parsed = new URL(rawEndpoint);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (isDisallowedPushHostname(parsed.hostname)) return null;

  const keys = raw.keys && typeof raw.keys === 'object' ? raw.keys : {};
  const p256dh = normalizePushKeyBase64Url(keys.p256dh);
  const authKey = normalizePushKeyBase64Url(keys.auth);
  if (!p256dh || !authKey) return null;
  try {
    if (Buffer.from(p256dh, 'base64url').length !== 65) return null;
    if (Buffer.from(authKey, 'base64url').length < 16) return null;
  } catch {
    return null;
  }

  return {
    endpoint: parsed.toString(),
    keys: {
      p256dh,
      auth: authKey
    },
    deviceLabel: cleanPlainStudioText(raw.deviceLabel, 'Studio Device', 48),
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt.trim() ? raw.updatedAt.trim() : new Date().toISOString()
  };
}

function normalizeStoredPushSubscriptions(raw) {
  if (!Array.isArray(raw)) return [];
  const byEndpoint = new Map();
  for (const item of raw) {
    const valid = validateWebPushSubscription(item);
    if (!valid) continue;
    byEndpoint.set(valid.endpoint, valid);
  }
  return Array.from(byEndpoint.values()).slice(-6);
}

function resolveNotificationActionMeta(actionType) {
  const clean = VALID_NOTIFICATION_ACTIONS.has(String(actionType || '').trim().toLowerCase())
    ? String(actionType).trim().toLowerCase()
    : 'none';
  if (clean === 'open_plans') return { actionType: clean, actionLabel: 'View Plans', url: '/?notifAction=open_plans' };
  if (clean === 'open_framing') return { actionType: clean, actionLabel: 'Framing Studio', url: '/?notifAction=open_framing#framing' };
  if (clean === 'open_orders') return { actionType: clean, actionLabel: 'View Orders', url: '/?notifAction=open_orders' };
  if (clean === 'explore_home') return { actionType: clean, actionLabel: 'Explore Styles', url: '/?notifAction=explore_home#home' };
  if (clean === 'open_selection_picker') return { actionType: clean, actionLabel: 'Select Prompts', url: '/?notifAction=open_selection_picker' };
  return { actionType: 'none', actionLabel: '', url: '/' };
}

function sanitizeReadNotificationIds(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of raw) {
    const clean = String(entry || '').trim();
    if (!/^[a-zA-Z0-9_.:-]{2,80}$/.test(clean) || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out.slice(-80);
}

function shortNotificationHash(input) {
  let hash = 2166136261;
  const s = String(input || '');
  for (let i = 0; i < s.length; i += 1) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

const VALID_BADGE_TONES = new Set(['crimson', 'amazon', 'flipkart', 'gold', 'emerald', 'violet']);

function normalizeSpotlightBadgeEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const rawLabel = typeof entry.label === 'string'
    ? entry.label
    : (typeof entry.l === 'string' ? entry.l : '');
  const cleanLabel = rawLabel
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
  if (!cleanLabel) return null;
  const rawTone = String(entry.tone || entry.t || 'crimson').trim().toLowerCase();
  const cleanTone = VALID_BADGE_TONES.has(rawTone) ? rawTone : 'crimson';
  return { l: cleanLabel, t: cleanTone };
}

function compactPinBadgesMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  const keys = Object.keys(raw).slice(-140);
  for (const key of keys) {
    const cleanId = String(key || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(cleanId)) continue;
    const norm = normalizeSpotlightBadgeEntry(raw[key]);
    if (norm) out[cleanId] = norm;
  }
  return out;
}

function expandPinBadgesMap(raw) {
  const compact = compactPinBadgesMap(raw);
  const expanded = {};
  for (const [pinId, entry] of Object.entries(compact)) {
    expanded[pinId] = { label: entry.l, tone: entry.t };
  }
  return expanded;
}

function readDotEnvFiles() {
  const result = {};
  const root = process.cwd();
  for (const file of ['.env', '.env.local']) {
    const full = path.join(root, file);
    if (!fs.existsSync(full)) continue;
    const raw = fs.readFileSync(full, 'utf8');
    for (const line of raw.split('\n')) {
      const m = line.match(/^\s*([^#=]+?)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      const key = m[1].trim();
      const val = m[2].trim().replace(/^["']|["']$/g, '');
      if (val) result[key] = val;
    }
  }
  return result;
}

function getEnvConfig() {
  if (cachedEnv && cachedEnv.clerkSecretKey && cachedEnv.supabaseUrl && cachedEnv.supabaseSecretKey) {
    return cachedEnv;
  }
  const fileEnv = readDotEnvFiles();
  const pick = (keys) => {
    for (const k of keys) {
      const v = (process.env[k] || fileEnv[k] || '').trim();
      if (v) return v;
    }
    return '';
  };

  const supabaseUrl = pick(['VITE_SUPABASE_URL', 'SUPABASE_URL'])
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');

  cachedEnv = {
    clerkSecretKey: pick(['CLERK_SECRET_KEY']),
    clerkPublishableKey: pick(['VITE_CLERK_PUBLISHABLE_KEY', 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'CLERK_PUBLISHABLE_KEY']),
    supabaseUrl,
    supabaseSecretKey: pick(['SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY']),
    studioUpiId: pick(['STUDIO_UPI_ID', 'VITE_STUDIO_UPI_ID']),
    studioUpiName: pick(['STUDIO_UPI_NAME', 'VITE_STUDIO_UPI_NAME']),
    vapidPublicKey: pick(['VAPID_PUBLIC_KEY']),
    vapidPrivateKey: pick(['VAPID_PRIVATE_KEY']),
    vapidSubject: pick(['VAPID_SUBJECT']) || 'mailto:tech.yashrajframes@gmail.com'
  };
  return cachedEnv;
}

function base64UrlDecode(str) {
  let b64 = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  return Buffer.from(b64, 'base64');
}

function deriveClerkFrontendDomain(publishableKey) {
  const parts = String(publishableKey || '').trim().split('_');
  if (parts.length < 3) return '';
  try {
    const decoded = base64UrlDecode(parts.slice(2).join('_')).toString('utf8').trim();
    return decoded.endsWith('$') ? decoded.slice(0, -1) : decoded;
  } catch {
    return '';
  }
}

async function getClerkJwks(forceRefresh = false, issuerUrl = '') {
  const now = Date.now();
  if (!forceRefresh && cachedJwks.keys.length > 0 && now - cachedJwks.fetchedAt < 10 * 60 * 1000) {
    return cachedJwks.keys;
  }
  const cfg = getEnvConfig();
  let keys = [];

  if (cfg.clerkSecretKey) {
    try {
      const res = await fetch('https://api.clerk.com/v1/jwks', {
        headers: { Authorization: `Bearer ${cfg.clerkSecretKey}` }
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.keys)) keys = json.keys;
      }
    } catch {
      // fall through to issuer / domain JWKS
    }
  }

  if (keys.length === 0 && issuerUrl && /^https:\/\/[^/]+/i.test(issuerUrl)) {
    try {
      const cleanIss = issuerUrl.replace(/\/+$/, '');
      const res = await fetch(`${cleanIss}/.well-known/jwks.json`);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.keys)) keys = json.keys;
      }
    } catch {
      // fall through
    }
  }

  if (keys.length === 0 && cfg.clerkPublishableKey) {
    const domain = deriveClerkFrontendDomain(cfg.clerkPublishableKey);
    if (domain) {
      try {
        const res = await fetch(`https://${domain}/.well-known/jwks.json`);
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.keys)) keys = json.keys;
        }
      } catch {
        // ignore
      }
    }
  }

  if (keys.length > 0) {
    cachedJwks = { fetchedAt: now, keys };
  }
  return keys;
}

async function verifyClerkJwt(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return { ok: false, reason: 'Malformed session token' };

  let header;
  let payload;
  try {
    header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8'));
    payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8'));
  } catch {
    return { ok: false, reason: 'Unable to decode session token' };
  }

  if (!payload?.sub) return { ok: false, reason: 'Session token missing subject' };
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp === 'number' && payload.exp < nowSec - 60) {
    return { ok: false, reason: 'Session token expired — please sign in again' };
  }
  if (typeof payload.nbf === 'number' && payload.nbf > nowSec + 60) {
    return { ok: false, reason: 'Session token not active yet' };
  }

  const issuerUrl = typeof payload.iss === 'string' ? payload.iss : '';
  let keys = await getClerkJwks(false, issuerUrl);
  let jwk = keys.find(k => !header.kid || k.kid === header.kid);
  if (!jwk) {
    keys = await getClerkJwks(true, issuerUrl);
    jwk = keys.find(k => !header.kid || k.kid === header.kid);
  }
  if (!jwk) return { ok: false, reason: 'Unable to fetch Clerk JWKS verification keys' };

  try {
    const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    const signingInput = Buffer.from(`${parts[0]}.${parts[1]}`);
    const signature = base64UrlDecode(parts[2]);
    const valid = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);
    if (!valid) return { ok: false, reason: 'Invalid session token signature' };
    return { ok: true, sub: String(payload.sub) };
  } catch {
    return { ok: false, reason: 'JWT signature verification error' };
  }
}

function getClerkPrimaryEmail(user) {
  const list = Array.isArray(user?.email_addresses) ? user.email_addresses : [];
  const primary = list.find(e => e.id === user.primary_email_address_id) || list[0];
  return (primary?.email_address || '').trim();
}

function isClerkRecordAdmin(user) {
  const target = ADMIN_EMAIL.toLowerCase();
  const list = Array.isArray(user?.email_addresses) ? user.email_addresses : [];
  return list.some(e => typeof e?.email_address === 'string' && e.email_address.trim().toLowerCase() === target);
}

function getClerkDisplayName(user) {
  const full = [user?.first_name, user?.last_name].filter(Boolean).join(' ').trim();
  if (full) return full;
  if (user?.username) return user.username;
  const email = getClerkPrimaryEmail(user);
  return email ? email.split('@')[0] : 'Studio Member';
}

async function clerkRequest(endpoint, init = {}) {
  const cfg = getEnvConfig();
  if (!cfg.clerkSecretKey) {
    return { ok: false, status: 500, data: { error: 'CLERK_SECRET_KEY is not configured on the server' } };
  }
  const res = await fetch(`https://api.clerk.com/v1${endpoint}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${cfg.clerkSecretKey}`,
      'Content-Type': 'application/json',
      ...(init.headers || {})
    }
  });
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  return { ok: res.ok, status: res.status, data };
}

async function supaRest(tablePath, options = {}) {
  const cfg = getEnvConfig();
  if (!cfg.supabaseUrl || !cfg.supabaseSecretKey) {
    return { ok: false, status: 500, data: null, error: 'SUPABASE_SECRET_KEY or VITE_SUPABASE_URL not configured on server' };
  }
  const headers = {
    apikey: cfg.supabaseSecretKey,
    Authorization: `Bearer ${cfg.supabaseSecretKey}`,
    'Content-Type': 'application/json'
  };
  if (options.prefer) {
    headers.Prefer = options.prefer;
  }
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/${tablePath}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  if (!res.ok) {
    const errMsg = (parsed && typeof parsed === 'object' && 'message' in parsed)
      ? String(parsed.message)
      : `HTTP ${res.status}`;
    return { ok: false, status: res.status, data: null, error: errMsg };
  }
  return { ok: true, status: res.status, data: parsed };
}

function mapStatusForLegacySupabaseConstraint(status) {
  if (status === 'paused') return 'canceled';
  if (status === 'pending') return 'trialing';
  return status;
}

function mapSupabaseStatusBack(supaStatus, metaStatus, isAdmin = false) {
  if (isAdmin) return 'active';
  if (typeof metaStatus === 'string' && ['active', 'paused', 'pending'].includes(metaStatus)) {
    return metaStatus;
  }
  if (metaStatus === 'trialing') return 'pending';
  if (metaStatus === 'canceled' || metaStatus === 'past_due') return 'paused';
  if (supaStatus === 'active') return 'active';
  if (supaStatus === 'canceled' || supaStatus === 'past_due') return 'paused';
  if (supaStatus === 'trialing' || supaStatus === 'pending') return 'pending';
  return 'pending';
}

const VALIDITY_PRESET_DAYS = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '270d': 270,
  '365d': 365
};

function resolveValidityUpdate(body, prevMeta = {}, isTargetAdmin = false) {
  if (isTargetAdmin) {
    return { provided: true, expiresAt: null, validityLabel: 'Lifetime (Admin)', validityPreset: 'lifetime' };
  }

  const preset = typeof body?.validity_preset === 'string' ? body.validity_preset.trim() : '';
  if (preset === 'lifetime') {
    return { provided: true, expiresAt: null, validityLabel: 'Lifetime', validityPreset: 'lifetime' };
  }
  if (VALIDITY_PRESET_DAYS[preset]) {
    const days = VALIDITY_PRESET_DAYS[preset];
    const labelMap = {
      '7d': '7-Day Trial',
      '30d': '1 Month (30 Days)',
      '90d': '3 Months (90 Days)',
      '270d': '9 Months (270 Days)',
      '365d': '1 Year (365 Days)'
    };
    return {
      provided: true,
      expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString(),
      validityLabel: labelMap[preset] || `${days} Days`,
      validityPreset: preset
    };
  }

  if (Object.prototype.hasOwnProperty.call(body || {}, 'access_expires_at')) {
    const rawExp = body.access_expires_at;
    if (rawExp === null || rawExp === '') {
      return { provided: true, expiresAt: null, validityLabel: 'Lifetime', validityPreset: 'lifetime' };
    }
    if (typeof rawExp === 'string') {
      const normalized = /^\d{4}-\d{2}-\d{2}$/.test(rawExp.trim())
        ? `${rawExp.trim()}T23:59:59.999Z`
        : rawExp.trim();
      const ms = Date.parse(normalized);
      if (!Number.isNaN(ms)) {
        return {
          provided: true,
          expiresAt: new Date(ms).toISOString(),
          validityLabel: 'Custom Date',
          validityPreset: 'custom'
        };
      }
    }
  }

  // If approving an expired user without specifying a new validity, clear stale expiry to Lifetime
  if (body?.plan_status === 'active' && typeof prevMeta.accessExpiresAt === 'string') {
    const prevMs = Date.parse(prevMeta.accessExpiresAt);
    if (!Number.isNaN(prevMs) && prevMs <= Date.now()) {
      return { provided: true, expiresAt: null, validityLabel: 'Lifetime', validityPreset: 'lifetime' };
    }
  }

  return { provided: false };
}

function buildMergedSubscriber(clerkUser, supaRow = null, styleCount = 0, orderCount = 0) {
  const meta = (clerkUser?.public_metadata && typeof clerkUser.public_metadata === 'object')
    ? clerkUser.public_metadata
    : {};
  const email = getClerkPrimaryEmail(clerkUser) || (typeof supaRow?.email === 'string' ? supaRow.email : '');
  const fullName = getClerkDisplayName(clerkUser);
  const rawMetaTier = typeof meta.planTier === 'string' ? meta.planTier : '';
  const rawSupaTier = typeof supaRow?.plan_tier === 'string' ? supaRow.plan_tier : '';
  const isTargetAdmin = isClerkRecordAdmin(clerkUser);
  const tier = isTargetAdmin
    ? 'pro_elite'
    : (rawMetaTier ? normalizePlanTier(rawMetaTier) : normalizePlanTier(rawSupaTier));
  const planDef = PLAN_LIMITS[tier] || PLAN_LIMITS.free;
  const baseStatus = mapSupabaseStatusBack(
    typeof supaRow?.plan_status === 'string' ? supaRow.plan_status : undefined,
    meta.planStatus,
    isTargetAdmin
  );

  const hasExplicitNullExpiry = meta.accessExpiresAt === null;
  const isFreeTrialTier = !isTargetAdmin && tier === 'free';
  const rawExpiresAt = isTargetAdmin || hasExplicitNullExpiry
    ? null
    : ((typeof meta.accessExpiresAt === 'string' && meta.accessExpiresAt)
      ? meta.accessExpiresAt
      : (typeof supaRow?.current_period_end === 'string' && supaRow.current_period_end ? supaRow.current_period_end : null));

  const expiresMs = rawExpiresAt ? Date.parse(rawExpiresAt) : NaN;
  const isPastExpiry = !isTargetAdmin && Boolean(rawExpiresAt) && Number.isFinite(expiresMs) && expiresMs <= Date.now();
  const isExpired = isPastExpiry && baseStatus === 'active';
  // Free Trial runs immediately with 21s ads and never waits for manual admin approval
  const effectiveStatus = isExpired
    ? 'pending'
    : (isFreeTrialTier && baseStatus === 'pending' ? 'active' : baseStatus);

  const billingDuration = normalizeBillingDuration(
    meta.billingDuration || meta.paymentProof?.billingDuration || '1m'
  );
  const isAllAccess = Boolean(isTargetAdmin || planDef.allAccess);
  const promptLimit = isAllAccess ? null : (planDef.promptLimit || 0);
  const isPaidPlan = Boolean(isTargetAdmin || (!isFreeTrialTier && effectiveStatus === 'active' && !isExpired));
  const selectedPromptIds = promptLimit && promptLimit > 0
    ? sanitizeSelectedPromptIds(meta.selectedPromptIds, promptLimit)
    : [];
  const selectionLastChangedAt = typeof meta.selectionLastChangedAt === 'string' && meta.selectionLastChangedAt
    ? meta.selectionLastChangedAt
    : null;
  const lastChangedMs = selectionLastChangedAt ? Date.parse(selectionLastChangedAt) : NaN;
  const nextChangeMs = Number.isFinite(lastChangedMs) ? (lastChangedMs + SELECTION_CHANGE_COOLDOWN_MS) : NaN;
  const isSelectionLockedForMonth = !isAllAccess && Number.isFinite(nextChangeMs) && nextChangeMs > Date.now();
  const nextSelectionChangeAt = isSelectionLockedForMonth ? new Date(nextChangeMs).toISOString() : null;

  const copyCount = Math.max(
    Number(meta.promptCopyCount) || 0,
    Number(supaRow?.prompt_copy_count) || 0
  );
  const redirectCount = Math.max(
    Number(meta.aiRedirectCount) || 0,
    Number(supaRow?.ai_redirect_count) || 0
  );

  const lastActiveMs = Math.max(
    meta.lastActiveAt ? Date.parse(String(meta.lastActiveAt)) || 0 : 0,
    supaRow?.last_active_at ? Date.parse(String(supaRow.last_active_at)) || 0 : 0,
    Number(clerkUser?.last_active_at) || 0,
    Number(clerkUser?.last_sign_in_at) || 0,
    Number(clerkUser?.created_at) || 0
  );

  return {
    user_id: clerkUser.id,
    email,
    full_name: fullName,
    avatar_url: clerkUser.image_url || '',
    plan_tier: tier,
    plan_status: effectiveStatus,
    is_paid_plan: isPaidPlan,
    billing_duration: billingDuration,
    prompt_limit: promptLimit,
    is_all_access: isAllAccess,
    selected_prompt_ids: selectedPromptIds,
    selection_last_changed_at: selectionLastChangedAt,
    next_selection_change_at: nextSelectionChangeAt,
    can_modify_selection: isAllAccess || !isSelectionLockedForMonth,
    is_expired: isExpired,
    access_expires_at: rawExpiresAt,
    current_period_end: rawExpiresAt,
    validity_preset: isTargetAdmin ? 'lifetime' : (typeof meta.validityPreset === 'string' ? meta.validityPreset : (rawExpiresAt ? 'custom' : 'lifetime')),
    validity_label: isTargetAdmin
      ? 'Lifetime (Admin)'
      : (isFreeTrialTier && !rawExpiresAt
        ? 'Ad Trial (5 Prompts)'
        : (typeof meta.validityLabel === 'string' && meta.validityLabel ? meta.validityLabel : (rawExpiresAt ? 'Timed Access' : 'Lifetime'))),
    style_limit: Number(supaRow?.style_limit) || planDef.styleLimit,
    order_limit: Number(supaRow?.order_limit) || planDef.orderLimit,
    prompt_copy_count: copyCount,
    ai_redirect_count: redirectCount,
    free_trial_used: Number(meta.freeTrialUsed) || 0,
    free_trial_limit: 5,
    free_trial_cycle: Number(meta.freeTrialCycle) || 0,
    free_trial_allotted_at: typeof meta.freeTrialAllottedAt === 'string' ? meta.freeTrialAllottedAt : null,
    last_prompt_title: (typeof meta.lastPromptTitle === 'string' ? meta.lastPromptTitle : '') || (typeof supaRow?.last_prompt_title === 'string' ? supaRow.last_prompt_title : ''),
    last_active_at: lastActiveMs ? new Date(lastActiveMs).toISOString() : new Date().toISOString(),
    created_at: clerkUser.created_at ? new Date(clerkUser.created_at).toISOString() : (typeof supaRow?.created_at === 'string' ? supaRow.created_at : new Date().toISOString()),
    admin_note: (typeof meta.adminNote === 'string' ? meta.adminNote : '') || (typeof supaRow?.admin_note === 'string' ? supaRow.admin_note : ''),
    approved_at: (typeof meta.approvedAt === 'string' ? meta.approvedAt : null) || (typeof supaRow?.approved_at === 'string' ? supaRow.approved_at : null),
    paused_at: (typeof meta.pausedAt === 'string' ? meta.pausedAt : null) || (typeof supaRow?.paused_at === 'string' ? supaRow.paused_at : null),
    payment_proof: (meta.paymentProof && typeof meta.paymentProof === 'object') ? meta.paymentProof : null,
    push_devices_count: normalizeStoredPushSubscriptions(meta.pushSubscriptions).length,
    customStyleCount: styleCount,
    shopOrderCount: orderCount
  };
}

async function syncUserSubscriptionRowToSupabase(userId, payload) {
  const row = {
    user_id: userId,
    updated_at: new Date().toISOString()
  };
  if (payload.email !== undefined) row.email = payload.email;
  if (payload.plan_tier !== undefined) row.plan_tier = payload.plan_tier;
  if (payload.plan_status !== undefined) row.plan_status = payload.plan_status;
  if (payload.style_limit !== undefined) row.style_limit = payload.style_limit;
  if (payload.order_limit !== undefined) row.order_limit = payload.order_limit;
  if (payload.current_period_end !== undefined) row.current_period_end = payload.current_period_end;

  const firstAttempt = await supaRest('user_subscriptions?on_conflict=user_id', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=representation',
    body: row
  });
  if (firstAttempt.ok) return firstAttempt;

  // Fallback for un-migrated Supabase CHECK constraints on plan_status or plan_tier
  const legacyRow = {
    ...row,
    ...(payload.plan_status !== undefined ? { plan_status: mapStatusForLegacySupabaseConstraint(payload.plan_status) } : {}),
    ...(payload.plan_tier !== undefined ? { plan_tier: mapTierForLegacySupabaseConstraint(payload.plan_tier) } : {})
  };
  return supaRest('user_subscriptions?on_conflict=user_id', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=representation',
    body: legacyRow
  });
}

async function readJsonBody(req) {
  const preParsed = req?.body;
  if (preParsed && typeof preParsed === 'object' && !Buffer.isBuffer(preParsed)) {
    return preParsed;
  }
  if (typeof preParsed === 'string') {
    try {
      return preParsed.trim() ? JSON.parse(preParsed) : {};
    } catch {
      return {};
    }
  }
  if (req?.readableEnded) {
    return {};
  }
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function sendJson(res, statusCode, data, extraHeaders = {}) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', extraHeaders['Cache-Control'] || 'no-store');
  for (const [k, v] of Object.entries(extraHeaders)) {
    if (k.toLowerCase() !== 'cache-control' && v !== undefined) {
      res.setHeader(k, v);
    }
  }
  res.end(JSON.stringify(data));
}

async function authenticateRequest(req) {
  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return { ok: false, status: 401, error: 'Authentication required' };
  }

  const verified = await verifyClerkJwt(token);
  if (!verified.ok) {
    return { ok: false, status: 401, error: verified.reason || 'Invalid Clerk session token' };
  }

  const clerkRes = await clerkRequest(`/users/${encodeURIComponent(verified.sub)}`);
  if (!clerkRes.ok || !clerkRes.data?.id) {
    return {
      ok: false,
      status: clerkRes.status >= 400 ? clerkRes.status : 500,
      error: clerkRes.data?.error || clerkRes.data?.errors?.[0]?.message || 'Unable to verify user with Clerk API (check CLERK_SECRET_KEY)'
    };
  }

  return {
    ok: true,
    user: clerkRes.data,
    isAdmin: isClerkRecordAdmin(clerkRes.data)
  };
}

async function resolveAdminDirectory(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedAdminDir.ids && now - cachedAdminDir.fetchedAt < 60 * 1000) {
    return cachedAdminDir;
  }
  const res = await clerkRequest(`/users?email_address[]=${encodeURIComponent(ADMIN_EMAIL)}&limit=10`);
  if (res.ok && Array.isArray(res.data)) {
    const ids = new Set(res.data.map(u => u.id).filter(Boolean));
    let mergedBadges = {};
    let resolvedMetaUpi = null;
    let resolvedAdCampaign = null;
    let resolvedAdStats = null;
    let resolvedAnnouncements = [];
    let resolvedVapidKeys = null;
    for (const adminUser of res.data) {
      const metaBadges = adminUser?.public_metadata?.pinBadges;
      if (metaBadges && typeof metaBadges === 'object') {
        mergedBadges = { ...mergedBadges, ...compactPinBadgesMap(metaBadges) };
      }
      const metaUpi = normalizeUpiConfig(adminUser?.public_metadata?.upiConfig);
      if (metaUpi) {
        if (!resolvedMetaUpi) {
          resolvedMetaUpi = metaUpi;
        } else {
          const prevTs = new Date(resolvedMetaUpi.updatedAt || 0).getTime() || 0;
          const nextTs = new Date(metaUpi.updatedAt || 0).getTime() || 0;
          if (nextTs >= prevTs) {
            resolvedMetaUpi = metaUpi;
          }
        }
      }
      if (adminUser?.public_metadata?.adCampaign && typeof adminUser.public_metadata.adCampaign === 'object') {
        const candidateCamp = normalizeAdCampaign(adminUser.public_metadata.adCampaign);
        if (!resolvedAdCampaign || (Date.parse(candidateCamp.updatedAt || '') || 0) >= (Date.parse(resolvedAdCampaign.updatedAt || '') || 0)) {
          resolvedAdCampaign = candidateCamp;
        }
      }
      if (adminUser?.public_metadata?.adCampaignStats && typeof adminUser.public_metadata.adCampaignStats === 'object') {
        const candidateStats = normalizeAdCampaignStats(adminUser.public_metadata.adCampaignStats);
        if (!resolvedAdStats || candidateStats.impressions + candidateStats.clicks >= resolvedAdStats.impressions + resolvedAdStats.clicks) {
          resolvedAdStats = candidateStats;
        }
      }
      if (Array.isArray(adminUser?.public_metadata?.studioAnnouncements)) {
        const anns = normalizeAnnouncementsList(adminUser.public_metadata.studioAnnouncements);
        if (anns.length > resolvedAnnouncements.length) {
          resolvedAnnouncements = anns;
        }
      }
      const vk = adminUser?.private_metadata?.vapidKeys || adminUser?.public_metadata?.vapidKeys;
      if (vk && typeof vk === 'object' && typeof vk.publicKey === 'string' && typeof vk.privateKey === 'string' && vk.publicKey && vk.privateKey) {
        resolvedVapidKeys = {
          publicKey: vk.publicKey.trim(),
          privateKey: vk.privateKey.trim()
        };
      }
    }
    cachedAdminDir = {
      fetchedAt: now,
      ids,
      pinBadges: mergedBadges,
      upiConfig: resolvedMetaUpi,
      adCampaign: resolvedAdCampaign || normalizeAdCampaign(null),
      adCampaignStats: resolvedAdStats || normalizeAdCampaignStats(null),
      announcements: resolvedAnnouncements,
      vapidKeys: resolvedVapidKeys
    };
    return cachedAdminDir;
  }
  return cachedAdminDir;
}

async function resolveAdminUserIds() {
  const dir = await resolveAdminDirectory(false);
  return dir.ids || null;
}

async function ensureVapidKeys() {
  const cfg = getEnvConfig();
  const subject = /^mailto:|^https?:\/\//i.test(cfg.vapidSubject || '')
    ? cfg.vapidSubject
    : 'mailto:tech.yashrajframes@gmail.com';

  if (cfg.vapidPublicKey && cfg.vapidPrivateKey) {
    return {
      publicKey: cfg.vapidPublicKey,
      privateKey: cfg.vapidPrivateKey,
      subject
    };
  }

  const dir = await resolveAdminDirectory(false);
  if (dir.vapidKeys?.publicKey && dir.vapidKeys?.privateKey) {
    return {
      publicKey: dir.vapidKeys.publicKey,
      privateKey: dir.vapidKeys.privateKey,
      subject
    };
  }

  // Generate persistent VAPID keys once and store in Admin Clerk private_metadata (never exposed to browser)
  const adminRes = await clerkRequest(`/users?email_address[]=${encodeURIComponent(ADMIN_EMAIL)}&limit=5`);
  const adminUser = Array.isArray(adminRes.data) && adminRes.data[0] ? adminRes.data[0] : null;
  const existingVk = adminUser?.private_metadata?.vapidKeys || adminUser?.public_metadata?.vapidKeys;
  if (existingVk?.publicKey && existingVk?.privateKey) {
    cachedAdminDir = {
      ...cachedAdminDir,
      vapidKeys: { publicKey: existingVk.publicKey, privateKey: existingVk.privateKey }
    };
    if (adminUser?.id && !adminUser?.private_metadata?.vapidKeys && adminUser?.public_metadata?.vapidKeys) {
      const nextPublic = { ...(adminUser.public_metadata || {}) };
      delete nextPublic.vapidKeys;
      const nextPrivate = { ...(adminUser.private_metadata || {}), vapidKeys: existingVk };
      void clerkRequest(`/users/${encodeURIComponent(adminUser.id)}/metadata`, {
        method: 'PATCH',
        body: JSON.stringify({ public_metadata: nextPublic, private_metadata: nextPrivate })
      });
    }
    return {
      publicKey: existingVk.publicKey,
      privateKey: existingVk.privateKey,
      subject
    };
  }

  const generated = webpush.generateVAPIDKeys();
  if (adminUser?.id) {
    const adminPrivate = (adminUser.private_metadata && typeof adminUser.private_metadata === 'object')
      ? { ...adminUser.private_metadata }
      : {};
    await clerkRequest(`/users/${encodeURIComponent(adminUser.id)}/metadata`, {
      method: 'PATCH',
      body: JSON.stringify({
        private_metadata: {
          ...adminPrivate,
          vapidKeys: {
            publicKey: generated.publicKey,
            privateKey: generated.privateKey,
            createdAt: new Date().toISOString()
          }
        }
      })
    });
  }
  cachedAdminDir = {
    ...cachedAdminDir,
    vapidKeys: {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey
    }
  };
  return {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject
  };
}

async function dispatchWebPushToClerkUsers(clerkUsers = [], notificationPayload = {}) {
  const users = Array.isArray(clerkUsers) ? clerkUsers.filter(Boolean) : [];
  if (users.length === 0) {
    return { attempted: 0, delivered: 0, failed: 0, pruned: 0, firstError: '' };
  }
  let vapid;
  try {
    vapid = await ensureVapidKeys();
  } catch (err) {
    console.warn('[Yashraj Studio Push] Unable to load VAPID keys:', err?.message || err);
    return { attempted: 0, delivered: 0, failed: 0, pruned: 0, firstError: 'VAPID configuration unavailable' };
  }
  if (!vapid?.publicKey || !vapid?.privateKey) {
    return { attempted: 0, delivered: 0, failed: 0, pruned: 0, firstError: 'Missing VAPID keys' };
  }

  const actionMeta = resolveNotificationActionMeta(notificationPayload.actionType);
  const bodyJson = JSON.stringify({
    id: String(notificationPayload.id || `push_${Date.now().toString(36)}`),
    title: cleanPlainStudioText(notificationPayload.title, 'Yashraj Frames Studio', 80),
    body: cleanPlainStudioText(notificationPayload.message || notificationPayload.body, 'New update in Yashraj Frames Studio.', 240),
    tone: String(notificationPayload.tone || 'gold'),
    actionType: actionMeta.actionType,
    actionLabel: actionMeta.actionLabel,
    url: actionMeta.url,
    tag: String(notificationPayload.tag || notificationPayload.id || `yashraj-studio-${Date.now()}`)
  });

  const tasks = [];
  const staleByUser = new Map();

  for (const user of users) {
    const subs = normalizeStoredPushSubscriptions(user?.public_metadata?.pushSubscriptions);
    for (const sub of subs) {
      tasks.push(
        webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          bodyJson,
          {
            TTL: 86400,
            urgency: 'high',
            vapidDetails: {
              subject: vapid.subject,
              publicKey: vapid.publicKey,
              privateKey: vapid.privateKey
            }
          }
        ).then(
          () => ({ ok: true, userId: user.id, endpoint: sub.endpoint }),
          (err) => {
            const statusCode = Number(err?.statusCode) || 0;
            const errMsg = cleanPlainStudioText(err?.body || err?.message, statusCode ? `HTTP ${statusCode}` : 'Push delivery failed', 120);
            if (statusCode === 404 || statusCode === 410) {
              const set = staleByUser.get(user.id) || new Set();
              set.add(sub.endpoint);
              staleByUser.set(user.id, set);
            }
            console.warn(`[Yashraj Studio Push] Send failed (${statusCode || 'ERR'}): ${errMsg}`);
            return { ok: false, statusCode, error: errMsg, userId: user.id, endpoint: sub.endpoint };
          }
        )
      );
    }
  }

  if (tasks.length === 0) {
    return { attempted: 0, delivered: 0, failed: 0, pruned: 0, firstError: '' };
  }

  const settled = await Promise.all(tasks);
  let delivered = 0;
  let failed = 0;
  let firstError = '';
  for (const item of settled) {
    if (item.ok) delivered += 1;
    else {
      failed += 1;
      if (!firstError) firstError = item.error || (item.statusCode ? `HTTP ${item.statusCode}` : 'Push delivery failed');
    }
  }

  let pruned = 0;
  if (staleByUser.size > 0) {
    await Promise.all(
      Array.from(staleByUser.entries()).map(async ([userId, deadEndpoints]) => {
        const userRecord = users.find(u => u.id === userId);
        if (!userRecord) return;
        const meta = (userRecord.public_metadata && typeof userRecord.public_metadata === 'object')
          ? { ...userRecord.public_metadata }
          : {};
        const remaining = normalizeStoredPushSubscriptions(meta.pushSubscriptions)
          .filter(s => !deadEndpoints.has(s.endpoint));
        pruned += deadEndpoints.size;
        await clerkRequest(`/users/${encodeURIComponent(userId)}/metadata`, {
          method: 'PATCH',
          body: JSON.stringify({
            public_metadata: {
              ...meta,
              pushSubscriptions: remaining
            }
          })
        });
      })
    );
  }

  return {
    attempted: tasks.length,
    delivered,
    failed,
    pruned,
    firstError
  };
}

function mapDbStyleToClient(row, includePrompt) {
  if (!row) return null;
  const img = row.reference_image || row.thumbnail || 'assets/prompts/01.jpeg';
  const distinctThumb = row.thumbnail && row.thumbnail !== img ? row.thumbnail : undefined;
  return {
    id: Number(row.id),
    title: row.title || 'Untitled Style',
    category: row.category || 'Other',
    prompt: includePrompt ? (row.prompt || '') : '',
    promptLocked: !includePrompt,
    referenceImage: img,
    ...(distinctThumb ? { thumbnail: distinctThumb } : {}),
    aspectRatio: row.aspect_ratio || '2:3',
    description: row.description || `${row.category || 'Studio'} photography with studio lighting`,
    tags: Array.isArray(row.tags) ? row.tags : [],
    isCustom: true,
    createdAt: row.created_at || new Date().toISOString()
  };
}

export async function handleStudioApiRequest(req, res) {
  const rawUrl = req.url || '/';
  const pathname = rawUrl.split('?')[0];
  if (!pathname.startsWith('/api/')) return false;

  const method = (req.method || 'GET').toUpperCase();

  if (pathname === '/api/health' && method === 'GET') {
    const cfg = getEnvConfig();
    sendJson(res, 200, {
      ok: true,
      clerkReady: Boolean(cfg.clerkSecretKey),
      clerkPublishableReady: Boolean(cfg.clerkPublishableKey),
      supabaseReady: Boolean(cfg.supabaseUrl && cfg.supabaseSecretKey),
      platform: process.env.VERCEL ? 'vercel' : 'node'
    });
    return true;
  }

  if (pathname === '/api/pin-badges' && method === 'GET') {
    const dir = await resolveAdminDirectory(false);
    sendJson(res, 200, {
      ok: true,
      badges: expandPinBadgesMap(dir.pinBadges)
    });
    return true;
  }

  if (pathname === '/api/upi-config' && method === 'GET') {
    const dir = await resolveAdminDirectory(false);
    const resolved = resolveUpiConfig(dir.upiConfig);
    sendJson(res, 200, {
      ok: true,
      upiId: resolved.upiId,
      payeeName: resolved.payeeName,
      configured: resolved.configured,
      updatedAt: resolved.updatedAt
    }, { 'Cache-Control': 'no-store' });
    return true;
  }

  if (pathname === '/api/ad-campaign' && method === 'GET') {
    const dir = await resolveAdminDirectory(false);
    const campaign = normalizeAdCampaign(dir.adCampaign);
    sendJson(res, 200, {
      ok: true,
      campaign
    }, { 'Cache-Control': 'no-store' });
    return true;
  }

  if (pathname === '/api/push/vapid-public-key' && method === 'GET') {
    const vapid = await ensureVapidKeys();
    sendJson(res, 200, {
      ok: true,
      publicKey: vapid.publicKey,
      configured: Boolean(vapid.publicKey)
    }, { 'Cache-Control': 'no-store' });
    return true;
  }

  // Public read of community comments & perspectives on any pin
  // Optional Bearer token determines per-comment ownership & like flags without exposing user IDs/emails.
  if (pathname === '/api/pin-comments' && method === 'GET') {
    const parsedUrl = new URL(rawUrl, 'http://localhost');
    const safePinId = sanitizePinCommentId(parsedUrl.searchParams.get('pinId'));
    const sortMode = normalizeCommentSortMode(parsedUrl.searchParams.get('sort'));
    if (!safePinId) {
      sendJson(res, 400, { ok: false, error: 'Valid pinId query parameter is required' });
      return true;
    }

    let viewerUserId = '';
    let isViewerAdmin = false;
    const authHeader = String(req.headers.authorization || '');
    if (authHeader.startsWith('Bearer ')) {
      const maybeAuth = await authenticateRequest(req);
      if (maybeAuth.ok && maybeAuth.user?.id) {
        viewerUserId = maybeAuth.user.id;
        isViewerAdmin = Boolean(maybeAuth.isAdmin);
      }
    }

    const items = await loadPinComments(safePinId, sortMode);
    sendJson(res, 200, {
      ok: true,
      pinId: safePinId,
      sort: sortMode,
      totalCount: items.length,
      topLevelCount: items.filter(c => !c.parentId).length,
      comments: items.map(c => formatCommentForClient(c, viewerUserId, isViewerAdmin))
    }, { 'Cache-Control': 'no-store' });
    return true;
  }

  // Signed public payment receipt image (for WhatsApp link preview & direct Admin viewing from WhatsApp chat)
  const publicReceiptImgMatch = pathname.match(/^\/api\/receipt-image\/([a-zA-Z0-9_-]{8,48})\/([a-f0-9]{16,64})$/i);
  if (publicReceiptImgMatch && method === 'GET') {
    const reqId = publicReceiptImgMatch[1];
    const token = publicReceiptImgMatch[2];
    const found = await readPaymentReceiptImage(reqId);
    if (!found) {
      sendJson(res, 404, { ok: false, error: 'Payment receipt not found.' });
      return true;
    }
    if (!verifyShareToken(found.meta?.shareToken, token)) {
      sendJson(res, 403, { ok: false, error: 'Invalid receipt share token.' });
      return true;
    }
    const ext = ['jpeg', 'png', 'webp'].includes(found.meta?.ext) ? found.meta.ext : 'jpeg';
    res.statusCode = 200;
    res.setHeader('Content-Type', found.meta?.mime || 'image/jpeg');
    res.setHeader('Content-Disposition', `inline; filename="${reqId}.${ext}"`);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.end(found.buffer);
    return true;
  }

  // Signed public payment receipt viewer page with OpenGraph og:image preview card for WhatsApp
  const publicReceiptPageMatch = pathname.match(/^\/api\/receipt-proof\/([a-zA-Z0-9_-]{8,48})\/([a-f0-9]{16,64})$/i);
  if (publicReceiptPageMatch && method === 'GET') {
    const reqId = publicReceiptPageMatch[1];
    const token = publicReceiptPageMatch[2];
    const found = await readPaymentReceiptImage(reqId);
    if (!found) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<!doctype html><html><body style="background:#0f0e0c;color:#f5f2eb;font-family:system-ui;padding:32px;text-align:center;"><h2>Receipt Not Found</h2><p>This payment receipt link is no longer available.</p></body></html>');
      return true;
    }
    if (!verifyShareToken(found.meta?.shareToken, token)) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<!doctype html><html><body style="background:#0f0e0c;color:#f5f2eb;font-family:system-ui;padding:32px;text-align:center;"><h2>Invalid Receipt Link</h2></body></html>');
      return true;
    }
    const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0].trim();
    const origin = `${proto}://${host}`;
    const imgUrl = `${origin}/api/receipt-image/${encodeURIComponent(reqId)}/${encodeURIComponent(token)}`;
    const pageUrl = `${origin}/api/receipt-proof/${encodeURIComponent(reqId)}/${encodeURIComponent(token)}`;
    const planLabel = formatPlanReceiptLabel(found.meta?.planTier, found.meta?.billingDuration);
    const ogTitle = `Payment Receipt · ${reqId} · Yashraj Frames Studio`;
    const ogDesc = `${planLabel}${found.meta?.userName ? ` · ${found.meta.userName}` : ''}${found.meta?.utrRef ? ` · UTR: ${found.meta.utrRef}` : ''}`;

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.end(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtmlSafe(ogTitle)}</title>
  <meta name="description" content="${escapeHtmlSafe(ogDesc)}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escapeHtmlSafe(ogTitle)}" />
  <meta property="og:description" content="${escapeHtmlSafe(ogDesc)}" />
  <meta property="og:url" content="${escapeHtmlSafe(pageUrl)}" />
  <meta property="og:image" content="${escapeHtmlSafe(imgUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtmlSafe(ogTitle)}" />
  <meta name="twitter:description" content="${escapeHtmlSafe(ogDesc)}" />
  <meta name="twitter:image" content="${escapeHtmlSafe(imgUrl)}" />
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; background: #0d0c0a; color: #f5f2eb; font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; padding: 20px; }
    .card { width: 100%; max-width: 560px; background: #171512; border: 1px solid rgba(212,175,55,0.35); border-radius: 18px; padding: 22px; box-shadow: 0 24px 64px rgba(0,0,0,0.65); }
    .top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 12px; }
    .badge { padding: 4px 10px; border-radius: 8px; background: rgba(37,211,102,0.16); border: 1px solid rgba(37,211,102,0.42); color: #86efac; font-size: 12px; font-weight: 700; }
    .reqid { font-family: ui-monospace, monospace; font-size: 12px; color: #f4d272; font-weight: 700; }
    h1 { margin: 0 0 10px; font-size: 20px; color: #fffdf7; }
    .meta { display: grid; gap: 6px; padding: 12px; border-radius: 12px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); font-size: 13px; color: #d6d0c4; margin-bottom: 14px; }
    .meta strong { color: #ffffff; }
    .img-wrap { background: #070706; border-radius: 12px; border: 1px solid rgba(255,255,255,0.12); padding: 8px; text-align: center; margin-bottom: 14px; }
    img { max-width: 100%; max-height: 70vh; object-fit: contain; border-radius: 8px; display: block; margin: 0 auto; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; }
    .btn { flex: 1 1 180px; text-align: center; padding: 12px 16px; border-radius: 10px; font-weight: 700; font-size: 14px; text-decoration: none; }
    .btn-primary { background: linear-gradient(135deg,#25d366,#16a34a); color: #052010; }
    .btn-secondary { background: rgba(212,175,55,0.14); border: 1px solid rgba(212,175,55,0.42); color: #f4d272; }
  </style>
</head>
<body>
  <div class="card">
    <div class="top">
      <span class="badge">YASHRAJ FRAMES · PAYMENT RECEIPT</span>
      <span class="reqid">${escapeHtmlSafe(reqId)}</span>
    </div>
    <h1>Pro Upgrade Payment Proof</h1>
    <div class="meta">
      <div>Plan: <strong>${escapeHtmlSafe(planLabel)}</strong></div>
      ${found.meta?.userName ? `<div>Customer: <strong>${escapeHtmlSafe(found.meta.userName)}</strong></div>` : ''}
      ${found.meta?.userEmail ? `<div>Account Email: <strong>${escapeHtmlSafe(found.meta.userEmail)}</strong></div>` : ''}
      ${found.meta?.utrRef ? `<div>UTR / Ref ID: <strong>${escapeHtmlSafe(found.meta.utrRef)}</strong></div>` : ''}
      ${found.meta?.payerNote ? `<div>Note: <strong>${escapeHtmlSafe(found.meta.payerNote)}</strong></div>` : ''}
      ${found.meta?.savedAt ? `<div>Submitted: <strong>${escapeHtmlSafe(new Date(found.meta.savedAt).toLocaleString('en-IN'))}</strong></div>` : ''}
    </div>
    <div class="img-wrap">
      <img src="${escapeHtmlSafe(imgUrl)}" alt="Payment receipt screenshot for ${escapeHtmlSafe(reqId)}" />
    </div>
    <div class="actions">
      <a class="btn btn-primary" href="${escapeHtmlSafe(imgUrl)}" download="${escapeHtmlSafe(reqId)}.${escapeHtmlSafe(found.meta?.ext || 'jpg')}">Download Receipt Image</a>
      <a class="btn btn-secondary" href="${escapeHtmlSafe(origin)}/#admin">Open Admin Panel</a>
    </div>
  </div>
</body>
</html>`);
    return true;
  }

  // Public shared Studio Styles catalog (Paginated to prevent loading all cards/images at once):
  // Visual cards are visible to ALL users; prompts are included ONLY for Admin or approved active subscribers.
  if (pathname === '/api/styles' && method === 'GET') {
    const parsedUrl = new URL(rawUrl, 'http://localhost');
    const rawLimit = Number(parsedUrl.searchParams.get('limit'));
    const rawOffset = Number(parsedUrl.searchParams.get('offset'));
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 48) : 12;
    const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;
    const category = String(parsedUrl.searchParams.get('category') || '').trim();
    const searchQ = String(parsedUrl.searchParams.get('q') || '').trim();
    const styleId = String(parsedUrl.searchParams.get('id') || '').trim();

    let allAccessPrompts = false;
    let selectedActivePrompts = false;
    let selectedSet = new Set();

    const authHeader = String(req.headers.authorization || '');
    if (authHeader.startsWith('Bearer ')) {
      const maybeAuth = await authenticateRequest(req);
      if (maybeAuth.ok) {
        if (maybeAuth.isAdmin) {
          allAccessPrompts = true;
        } else {
          const subRes = await supaRest(
            `user_subscriptions?user_id=eq.${encodeURIComponent(maybeAuth.user.id)}&select=plan_tier,plan_status,current_period_end`
          );
          const supaRow = Array.isArray(subRes.data) && subRes.data[0] ? subRes.data[0] : null;
          const merged = buildMergedSubscriber(maybeAuth.user, supaRow);
          if (merged.plan_tier !== 'free' && merged.plan_status === 'active' && !merged.is_expired) {
            if (merged.is_all_access) {
              allAccessPrompts = true;
            } else if (merged.prompt_limit > 0) {
              selectedActivePrompts = true;
              selectedSet = new Set((merged.selected_prompt_ids || []).map(String));
            }
          }
        }
      }
    }

    const canFetchPromptCol = allAccessPrompts || (selectedActivePrompts && selectedSet.size > 0);
    const adminDir = await resolveAdminDirectory(false);
    const adminIds = adminDir.ids || null;
    const pinBadges = expandPinBadgesMap(adminDir.pinBadges);
    const selectFields = canFetchPromptCol
      ? 'id,user_id,title,category,prompt,reference_image,thumbnail,aspect_ratio,description,tags,is_custom,created_at'
      : 'id,user_id,title,category,reference_image,thumbnail,aspect_ratio,description,tags,is_custom,created_at';

    const queryParts = [
      `select=${selectFields}`,
      'order=created_at.desc',
      `limit=${styleId ? 1 : limit + 1}`,
      `offset=${styleId ? 0 : offset}`
    ];

    if (adminIds && adminIds.size > 0) {
      const safeIds = Array.from(adminIds).filter(id => /^[a-zA-Z0-9_-]+$/.test(id));
      if (safeIds.length === 1) {
        queryParts.push(`user_id=eq.${encodeURIComponent(safeIds[0])}`);
      } else if (safeIds.length > 1) {
        queryParts.push(`user_id=in.(${safeIds.join(',')})`);
      }
    }

    if (styleId && /^[a-zA-Z0-9_-]{1,64}$/.test(styleId)) {
      queryParts.push(`id=eq.${encodeURIComponent(styleId)}`);
    } else {
      if (category && category.toLowerCase() !== 'all') {
        queryParts.push(`category=eq.${encodeURIComponent(category)}`);
      }

      if (searchQ) {
        const cleanQ = searchQ.replace(/[*(),]/g, ' ').trim();
        if (cleanQ) {
          queryParts.push(`or=(title.ilike.*${encodeURIComponent(cleanQ)}*,category.ilike.*${encodeURIComponent(cleanQ)}*,description.ilike.*${encodeURIComponent(cleanQ)}*)`);
        }
      }
    }

    const stylesRes = await supaRest(`studio_styles?${queryParts.join('&')}`);
    const cacheHeaders = !authHeader
      ? { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120' }
      : { 'Cache-Control': 'private, no-store' };

    if (!stylesRes.ok || !Array.isArray(stylesRes.data)) {
      sendJson(res, 200, {
        ok: true,
        styles: [],
        pinBadges,
        hasMore: false,
        nextOffset: offset,
        limit,
        offset,
        promptUnlocked: allAccessPrompts
      }, cacheHeaders);
      return true;
    }

    const filteredRows = (adminIds && adminIds.size > 0)
      ? stylesRes.data.filter(r => adminIds.has(r.user_id))
      : stylesRes.data;

    const hasMore = filteredRows.length > limit;
    const slicedRows = hasMore ? filteredRows.slice(0, limit) : filteredRows;
    const styles = slicedRows
      .map((r) => {
        const allowRowPrompt = allAccessPrompts || (selectedActivePrompts && selectedSet.has(String(r.id)));
        return mapDbStyleToClient(r, allowRowPrompt);
      })
      .filter(Boolean);

    sendJson(res, 200, {
      ok: true,
      styles,
      pinBadges,
      hasMore,
      nextOffset: offset + slicedRows.length,
      limit,
      offset,
      promptUnlocked: allAccessPrompts
    }, cacheHeaders);
    return true;
  }

  // Free-trial on-demand prompt unlock (requires signed-in Clerk account, called after completing the 21s unskippable ad)
  if (pathname === '/api/trial/unlock-prompt' && method === 'POST') {
    const FREE_TRIAL_LIMIT = 5;
    const trialAuth = await authenticateRequest(req);
    if (!trialAuth.ok || !trialAuth.user) {
      sendJson(res, 401, {
        ok: false,
        requiresSignIn: true,
        error: 'Sign in required to use your 5 Free Trial prompts.'
      });
      return true;
    }

    const body = await readJsonBody(req);
    const styleId = String(body?.styleId ?? '').trim();
    const actionType = body?.actionType === 'ai_redirect' ? 'ai_redirect' : 'copy';
    const aiTarget = body?.aiTarget ? String(body.aiTarget).slice(0, 40) : null;

    if (!styleId || !/^[a-zA-Z0-9_-]{1,64}$/.test(styleId)) {
      sendJson(res, 400, { ok: false, error: 'Valid styleId is required.' });
      return true;
    }

    const authedUser = trialAuth.user;
    let isPaidUser = Boolean(trialAuth.isAdmin);
    let freeTrialUsed = null;

    if (!isPaidUser) {
      const subRes = await supaRest(
        `user_subscriptions?user_id=eq.${encodeURIComponent(authedUser.id)}&select=plan_tier,plan_status,current_period_end`
      );
      const supaRow = Array.isArray(subRes.data) && subRes.data[0] ? subRes.data[0] : null;
      const merged = buildMergedSubscriber(authedUser, supaRow);
      if (merged.plan_tier !== 'free' && merged.plan_status === 'active' && !merged.is_expired) {
        if (!merged.is_all_access) {
          const selectedSet = new Set((merged.selected_prompt_ids || []).map(String));
          if (!selectedSet.has(String(styleId))) {
            sendJson(res, 403, {
              ok: false,
              locked: true,
              unselectedPrompt: true,
              error: `This prompt is not in your ${merged.prompt_limit}-prompt selection. Select it first or upgrade to PRO ELITE.`
            });
            return true;
          }
        }
        isPaidUser = true;
      } else if (merged.plan_status === 'paused' || merged.is_expired) {
        sendJson(res, 403, {
          ok: false,
          locked: true,
          status: merged.plan_status,
          error: merged.is_expired
            ? 'Your access validity period has expired. Please contact Studio Admin to renew.'
            : 'Prompt access is currently paused by Studio Admin.'
        });
        return true;
      } else {
        const currentMeta = (authedUser.public_metadata && typeof authedUser.public_metadata === 'object')
          ? authedUser.public_metadata
          : {};
        const usedSoFar = Number(currentMeta.freeTrialUsed) || 0;
        if (usedSoFar >= FREE_TRIAL_LIMIT) {
          sendJson(res, 403, {
            ok: false,
            trialExhausted: true,
            freeTrialUsed: usedSoFar,
            error: 'All 5 free trial prompt unlocks have been used. Choose a subscription plan for ad-free access.'
          });
          return true;
        }
        freeTrialUsed = usedSoFar;
      }
    }

    const adminDir = await resolveAdminDirectory(false);
    const adminIds = adminDir.ids || null;
    const styleRes = await supaRest(
      `studio_styles?id=eq.${encodeURIComponent(styleId)}&select=id,user_id,title,category,prompt&limit=1`
    );
    const row = Array.isArray(styleRes.data) && styleRes.data[0] ? styleRes.data[0] : null;
    if (!row || (adminIds && adminIds.size > 0 && !adminIds.has(row.user_id))) {
      sendJson(res, 404, { ok: false, error: 'Style not found in studio catalog.' });
      return true;
    }

    if (!isPaidUser) {
      const currentMeta = (authedUser.public_metadata && typeof authedUser.public_metadata === 'object')
        ? authedUser.public_metadata
        : {};
      const nextTrialUsed = (Number(currentMeta.freeTrialUsed) || 0) + 1;
      const nowIso = new Date().toISOString();
      const prevLogs = Array.isArray(currentMeta.recentPromptLogs) ? currentMeta.recentPromptLogs : [];
      const newLog = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        user_id: authedUser.id,
        email: getClerkPrimaryEmail(authedUser),
        pin_id: Number(row.id) || null,
        pin_title: `${String(row.title || 'Studio Prompt').slice(0, 100)} (Free Trial)`,
        category: String(row.category || 'Studio').slice(0, 60),
        action_type: actionType,
        ai_target: aiTarget,
        created_at: nowIso
      };
      const nextMeta = {
        ...currentMeta,
        freeTrialUsed: nextTrialUsed,
        promptCopyCount: (Number(currentMeta.promptCopyCount) || 0) + (actionType === 'copy' ? 1 : 0),
        aiRedirectCount: (Number(currentMeta.aiRedirectCount) || 0) + (actionType === 'ai_redirect' ? 1 : 0),
        lastPromptTitle: String(row.title || 'Studio Prompt').slice(0, 120),
        lastActiveAt: nowIso,
        recentPromptLogs: [newLog, ...prevLogs].slice(0, 25)
      };
      const clerkPatch = await clerkRequest(`/users/${encodeURIComponent(authedUser.id)}/metadata`, {
        method: 'PATCH',
        body: JSON.stringify({ public_metadata: nextMeta })
      });
      if (!clerkPatch.ok) {
        sendJson(res, 500, { ok: false, error: 'Could not update free trial credit right now. Please try again.' });
        return true;
      }
      freeTrialUsed = nextTrialUsed;
    }

    sendJson(res, 200, {
      ok: true,
      styleId: Number(row.id),
      prompt: row.prompt || '',
      freeTrialUsed: freeTrialUsed,
      freeTrialLimit: FREE_TRIAL_LIMIT
    });
    return true;
  }

  const auth = await authenticateRequest(req);
  if (!auth.ok) {
    sendJson(res, auth.status, { ok: false, error: auth.error });
    return true;
  }

  // 1. Current user's authoritative subscription & telemetry
  if (pathname === '/api/subscription/status' && method === 'GET') {
    const email = getClerkPrimaryEmail(auth.user);
    const currentMeta = (auth.user.public_metadata && typeof auth.user.public_metadata === 'object')
      ? { ...auth.user.public_metadata }
      : {};
    const subRes = await supaRest(
      `user_subscriptions?user_id=eq.${encodeURIComponent(auth.user.id)}&select=*`
    );
    let supaRow = Array.isArray(subRes.data) && subRes.data[0] ? subRes.data[0] : null;
    const rawCurrentTier = typeof currentMeta.planTier === 'string' ? normalizePlanTier(currentMeta.planTier) : 'free';
    // Free Trial is immediately active (ad-supported) without manual Admin approval
    const needsInitialFreeSetup = !auth.isAdmin && typeof currentMeta.planStatus !== 'string';
    const isLegacyPendingFreeTrial = !auth.isAdmin && rawCurrentTier === 'free' && currentMeta.planStatus === 'pending';
    const defaultStatus = (auth.isAdmin || rawCurrentTier === 'free') ? 'active' : 'pending';
    let userRecord = auth.user;

    if (needsInitialFreeSetup || isLegacyPendingFreeTrial) {
      const nextMeta = {
        ...currentMeta,
        planTier: rawCurrentTier,
        planStatus: 'active',
        lastActiveAt: new Date().toISOString()
      };
      const clerkPatch = await clerkRequest(
        `/users/${encodeURIComponent(auth.user.id)}/metadata`,
        { method: 'PATCH', body: JSON.stringify({ public_metadata: nextMeta }) }
      );
      if (clerkPatch.ok && clerkPatch.data?.id) {
        userRecord = clerkPatch.data;
      }
    }

    if (!supaRow || needsInitialFreeSetup || isLegacyPendingFreeTrial) {
      const created = await syncUserSubscriptionRowToSupabase(auth.user.id, {
        email,
        plan_tier: rawCurrentTier,
        plan_status: defaultStatus,
        style_limit: (PLAN_LIMITS[rawCurrentTier] || PLAN_LIMITS.free).styleLimit,
        order_limit: (PLAN_LIMITS[rawCurrentTier] || PLAN_LIMITS.free).orderLimit
      });
      if (Array.isArray(created.data) && created.data[0]) {
        supaRow = created.data[0];
      }
    }

    let subscription = buildMergedSubscriber(userRecord, supaRow);

    // If an approved user's validity period has expired, persist the automatic lock back to Clerk + Supabase
    if (!auth.isAdmin && subscription.is_expired) {
      const expiredMeta = {
        ...((userRecord.public_metadata && typeof userRecord.public_metadata === 'object') ? userRecord.public_metadata : {}),
        planStatus: 'pending'
      };
      const [clerkLockRes] = await Promise.all([
        clerkRequest(`/users/${encodeURIComponent(auth.user.id)}/metadata`, {
          method: 'PATCH',
          body: JSON.stringify({ public_metadata: expiredMeta })
        }),
        syncUserSubscriptionRowToSupabase(auth.user.id, {
          email,
          plan_status: 'pending'
        })
      ]);
      if (clerkLockRes.ok && clerkLockRes.data?.id) {
        userRecord = clerkLockRes.data;
      }
      subscription = buildMergedSubscriber(userRecord, supaRow);
      subscription.is_expired = true;
    }

    sendJson(res, 200, {
      ok: true,
      isAdmin: auth.isAdmin,
      subscription
    });
    return true;
  }

  // 2. Request plan upgrade with mandatory payment receipt proof (puts user into 'pending' approval)
  if (pathname === '/api/subscription/request' && method === 'POST') {
    const body = await readJsonBody(req);
    const planTier = normalizePlanTier(body.planTier);
    const billingDuration = normalizeBillingDuration(body.billingDuration || '1m');
    if (!PLAN_LIMITS[planTier] || planTier === 'free') {
      sendJson(res, 400, { ok: false, error: 'Invalid subscription plan selected.' });
      return true;
    }

    const receiptDataUrl = String(body.receiptDataUrl || '').trim();
    if (!receiptDataUrl) {
      sendJson(res, 400, {
        ok: false,
        error: 'Payment receipt screenshot is required to submit a plan approval request.'
      });
      return true;
    }

    const currentMeta = (auth.user.public_metadata && typeof auth.user.public_metadata === 'object')
      ? auth.user.public_metadata
      : {};
    if (currentMeta.planStatus === 'paused') {
      sendJson(res, 403, { ok: false, error: 'Account is currently paused by Studio Admin' });
      return true;
    }

    const planDef = PLAN_LIMITS[planTier];
    const durDef = PLAN_DURATIONS[billingDuration];
    const priceInr = Number(planDef.prices?.[durDef.key] || 0);
    const cleanUtrRef = String(body.utrRef || '').replace(/[<>]/g, '').trim().slice(0, 80);
    const cleanPayerNote = String(body.payerNote || '').replace(/[<>]/g, '').trim().slice(0, 180);
    const cleanFileName = String(body.receiptFileName || 'payment-receipt.jpg').replace(/[<>]/g, '').trim().slice(0, 80);
    const userEmail = getClerkPrimaryEmail(auth.user);
    const userName = getClerkDisplayName(auth.user);

    const requestId = `YFPRO-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const savedReceipt = await savePaymentReceiptImage(requestId, auth.user.id, receiptDataUrl, {
      planTier,
      billingDuration: durDef.key,
      durationLabel: durDef.label,
      priceInr,
      userName,
      userEmail,
      utrRef: cleanUtrRef,
      payerNote: cleanPayerNote,
      fileName: cleanFileName
    });
    if (!savedReceipt.ok) {
      sendJson(res, 400, { ok: false, error: savedReceipt.error || 'Invalid payment receipt image.' });
      return true;
    }

    const nowIso = new Date().toISOString();
    const shareToken = savedReceipt.shareToken || '';
    const receiptSharePath = shareToken ? `/api/receipt-proof/${requestId}/${shareToken}` : '';
    const receiptImageSharePath = shareToken ? `/api/receipt-image/${requestId}/${shareToken}` : '';

    const paymentProof = {
      requestId,
      planTier,
      billingDuration: durDef.key,
      durationLabel: durDef.label,
      priceInr,
      promptLimit: planDef.promptLimit,
      utrRef: cleanUtrRef,
      payerNote: cleanPayerNote,
      fileName: cleanFileName,
      receiptAttached: true,
      receiptApiPath: `/api/subscription/receipt/${requestId}`,
      receiptSharePath,
      receiptImageSharePath,
      whatsappNumber: APPROVAL_WHATSAPP_NUMBER,
      submittedAt: nowIso
    };

    const nextMeta = {
      ...currentMeta,
      planTier,
      billingDuration: durDef.key,
      planStatus: 'pending',
      paymentProof,
      lastActiveAt: nowIso
    };

    const clerkPatch = await clerkRequest(
      `/users/${encodeURIComponent(auth.user.id)}/metadata`,
      { method: 'PATCH', body: JSON.stringify({ public_metadata: nextMeta }) }
    );
    if (!clerkPatch.ok) {
      sendJson(res, 500, { ok: false, error: 'Unable to save subscription request' });
      return true;
    }

    await syncUserSubscriptionRowToSupabase(auth.user.id, {
      email: userEmail,
      plan_tier: planTier,
      plan_status: 'pending',
      style_limit: planDef.styleLimit,
      order_limit: planDef.orderLimit
    });

    const subscription = buildMergedSubscriber(clerkPatch.data || auth.user, null);
    sendJson(res, 200, {
      ok: true,
      subscription,
      paymentProof,
      whatsappNumber: APPROVAL_WHATSAPP_NUMBER
    });
    return true;
  }

  // 2a. Save Selected Favourite Prompts (Starter: 10, Creator: 30, Artist: 50; changes allowed 1x per month)
  if (pathname === '/api/subscription/selections' && method === 'POST') {
    const body = await readJsonBody(req);
    const subRes = await supaRest(
      `user_subscriptions?user_id=eq.${encodeURIComponent(auth.user.id)}&select=plan_tier,plan_status,current_period_end`
    );
    const supaRow = Array.isArray(subRes.data) && subRes.data[0] ? subRes.data[0] : null;
    const merged = buildMergedSubscriber(auth.user, supaRow);

    if (!auth.isAdmin) {
      if (merged.plan_tier === 'free' || merged.plan_status !== 'active' || merged.is_expired) {
        sendJson(res, 403, {
          ok: false,
          error: merged.is_expired
            ? 'Your subscription validity has expired. Please renew to manage selected prompts.'
            : 'Active Starter, Creator, or Artist plan approval is required before selecting prompts.'
        });
        return true;
      }
      if (merged.is_all_access) {
        sendJson(res, 200, {
          ok: true,
          subscription: merged,
          message: 'Pro Elite includes unlimited all access with no prompt selection limits.'
        });
        return true;
      }
    }

    const promptLimit = merged.prompt_limit || 10;
    const prevIds = Array.isArray(merged.selected_prompt_ids) ? merged.selected_prompt_ids : [];
    const prevStrSet = new Set(prevIds.map(String));

    let nextRawIds = Array.isArray(body.selectedPromptIds) ? body.selectedPromptIds : [...prevIds];
    if (body.addPromptId !== undefined) {
      nextRawIds = [...prevIds, body.addPromptId];
    } else if (body.removePromptId !== undefined) {
      const rem = String(body.removePromptId);
      nextRawIds = prevIds.filter(id => String(id) !== rem);
    }

    const sanitizedUnique = sanitizeSelectedPromptIds(nextRawIds, 100);
    if (sanitizedUnique.length > promptLimit) {
      sendJson(res, 400, {
        ok: false,
        limitExceeded: true,
        promptLimit,
        error: `Your ${PLAN_LIMITS[merged.plan_tier]?.name || 'Selected'} allows up to ${promptLimit} favourite prompts.`
      });
      return true;
    }

    const nextStrSet = new Set(sanitizedUnique.map(String));
    const removedOrReplaced = prevIds.some(id => !nextStrSet.has(String(id)));
    const addedNew = sanitizedUnique.some(id => !prevStrSet.has(String(id)));
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const lastChangedMs = merged.selection_last_changed_at ? Date.parse(merged.selection_last_changed_at) : NaN;
    const cooldownActive = Number.isFinite(lastChangedMs) && (lastChangedMs + SELECTION_CHANGE_COOLDOWN_MS) > nowMs;

    if (!auth.isAdmin && removedOrReplaced && cooldownActive) {
      const nextDate = new Date(lastChangedMs + SELECTION_CHANGE_COOLDOWN_MS).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
      sendJson(res, 403, {
        ok: false,
        monthlyCooldownActive: true,
        nextSelectionChangeAt: new Date(lastChangedMs + SELECTION_CHANGE_COOLDOWN_MS).toISOString(),
        error: `Prompt selection can only be changed once per month. Next change unlocks on ${nextDate}.`
      });
      return true;
    }

    const currentMeta = (auth.user.public_metadata && typeof auth.user.public_metadata === 'object')
      ? { ...auth.user.public_metadata }
      : {};

    // Filling empty slots initially is free; replacing/removing an existing prompt starts the 30-day lock
    const nextChangedAt = removedOrReplaced
      ? nowIso
      : (currentMeta.selectionLastChangedAt || null);

    if (!removedOrReplaced && !addedNew) {
      sendJson(res, 200, { ok: true, subscription: merged });
      return true;
    }

    const nextMeta = {
      ...currentMeta,
      selectedPromptIds: sanitizedUnique,
      ...(nextChangedAt ? { selectionLastChangedAt: nextChangedAt } : {}),
      lastActiveAt: nowIso
    };

    const clerkPatch = await clerkRequest(
      `/users/${encodeURIComponent(auth.user.id)}/metadata`,
      { method: 'PATCH', body: JSON.stringify({ public_metadata: nextMeta }) }
    );
    if (!clerkPatch.ok) {
      sendJson(res, 500, { ok: false, error: 'Unable to save selected prompts right now.' });
      return true;
    }

    const updatedSubscription = buildMergedSubscriber(clerkPatch.data || auth.user, supaRow);
    sendJson(res, 200, {
      ok: true,
      subscription: updatedSubscription,
      cooldownTriggered: removedOrReplaced
    });
    return true;
  }

  // 2b. Retrieve uploaded payment receipt image (strictly Admin or submitting owner)
  const receiptMatch = pathname.match(/^\/api\/subscription\/receipt\/([a-zA-Z0-9_-]{8,48})$/);
  if (receiptMatch && method === 'GET') {
    const reqId = receiptMatch[1];
    const found = await readPaymentReceiptImage(reqId);
    if (!found) {
      sendJson(res, 404, { ok: false, error: 'Payment receipt image not found.' });
      return true;
    }
    const isOwner = String(found.meta?.ownerUserId || '') === String(auth.user.id || '');
    if (!auth.isAdmin && !isOwner) {
      sendJson(res, 403, { ok: false, error: 'Forbidden' });
      return true;
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', found.meta?.mime || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.end(found.buffer);
    return true;
  }

  // 3. Track prompt copy or AI Auto Take redirect (allows up to 5 free trial uses for pending accounts, blocks paused/expired)
  if (pathname === '/api/telemetry/track' && method === 'POST') {
    const FREE_TRIAL_LIMIT = 5;
    const body = await readJsonBody(req);
    const subRes = await supaRest(
      `user_subscriptions?user_id=eq.${encodeURIComponent(auth.user.id)}&select=plan_tier,plan_status,current_period_end`
    );
    const supaRow = Array.isArray(subRes.data) && subRes.data[0] ? subRes.data[0] : null;
    const currentMerged = buildMergedSubscriber(auth.user, supaRow);
    const currentMeta = (auth.user.public_metadata && typeof auth.user.public_metadata === 'object')
      ? auth.user.public_metadata
      : {};
    const isTrialRequest = Boolean(body?.isTrial);
    const prevTrialUsed = Number(currentMeta.freeTrialUsed) || 0;
    const isPaidActive = Boolean(
      auth.isAdmin ||
      (currentMerged.plan_tier !== 'free' && currentMerged.plan_status === 'active' && !currentMerged.is_expired)
    );
    const allowAsFreeTrial = (
      !isPaidActive &&
      currentMerged.plan_status !== 'paused' &&
      !currentMerged.is_expired &&
      isTrialRequest &&
      prevTrialUsed < FREE_TRIAL_LIMIT
    );

    if (!isPaidActive && !allowAsFreeTrial) {
      sendJson(res, 403, {
        ok: false,
        locked: true,
        expired: Boolean(currentMerged.is_expired),
        status: currentMerged.plan_status,
        freeTrialUsed: prevTrialUsed,
        error: currentMerged.is_expired
          ? 'Your access validity period has expired. Please contact Studio Admin to renew.'
          : 'Prompt access is locked. Upgrade to a plan or watch a Free Trial ad.'
      });
      return true;
    }

    const actionType = body.actionType === 'ai_redirect' ? 'ai_redirect' : 'copy';
    const pinId = body.pinId ? Number(body.pinId) : null;

    if (!auth.isAdmin && isPaidActive && !currentMerged.is_all_access) {
      const selectedSet = new Set((currentMerged.selected_prompt_ids || []).map(String));
      if (!pinId || !selectedSet.has(String(pinId))) {
        sendJson(res, 403, {
          ok: false,
          locked: true,
          unselectedPrompt: true,
          error: `This prompt is not in your ${currentMerged.prompt_limit}-prompt selection. Select it first or upgrade to PRO ELITE.`
        });
        return true;
      }
    }
    const pinTitle = String(body.pinTitle || 'Studio Prompt').slice(0, 120);
    const category = String(body.category || 'Studio').slice(0, 60);
    const aiTarget = body.aiTarget ? String(body.aiTarget).slice(0, 40) : null;
    const nowIso = new Date().toISOString();

    const prevLogs = Array.isArray(currentMeta.recentPromptLogs) ? currentMeta.recentPromptLogs : [];
    const newLog = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      user_id: auth.user.id,
      email: getClerkPrimaryEmail(auth.user),
      pin_id: pinId,
      pin_title: allowAsFreeTrial ? `${pinTitle.slice(0, 104)} (Free Trial)` : pinTitle,
      category,
      action_type: actionType,
      ai_target: aiTarget,
      created_at: nowIso
    };

    const nextCopyCount = (Number(currentMeta.promptCopyCount) || 0) + (actionType === 'copy' ? 1 : 0);
    const nextRedirectCount = (Number(currentMeta.aiRedirectCount) || 0) + (actionType === 'ai_redirect' ? 1 : 0);
    const nextTrialUsed = allowAsFreeTrial ? (prevTrialUsed + 1) : prevTrialUsed;

    const nextMeta = {
      ...currentMeta,
      planTier: currentMerged.plan_tier,
      planStatus: currentMerged.plan_status,
      promptCopyCount: nextCopyCount,
      aiRedirectCount: nextRedirectCount,
      freeTrialUsed: nextTrialUsed,
      lastPromptTitle: pinTitle,
      lastActiveAt: nowIso,
      recentPromptLogs: [newLog, ...prevLogs].slice(0, 25)
    };

    await clerkRequest(`/users/${encodeURIComponent(auth.user.id)}/metadata`, {
      method: 'PATCH',
      body: JSON.stringify({ public_metadata: nextMeta })
    });

    sendJson(res, 200, {
      ok: true,
      promptCopyCount: nextCopyCount,
      aiRedirectCount: nextRedirectCount,
      freeTrialUsed: nextTrialUsed,
      lastPromptTitle: pinTitle
    });
    return true;
  }

  // 4. Admin Dashboard (Strictly yashrajart1999@gmail.com)
  if (pathname === '/api/admin/dashboard' && method === 'GET') {
    if (!auth.isAdmin) {
      sendJson(res, 403, { ok: false, error: 'Admin access restricted to Studio Admin' });
      return true;
    }

    const [clerkUsersRes, subsRes, stylesRes, ordersRes] = await Promise.all([
      clerkRequest('/users?limit=100&order_by=-last_active_at'),
      supaRest('user_subscriptions?select=*'),
      supaRest('studio_styles?select=id,user_id'),
      supaRest('shop_orders?select=order_num,user_id')
    ]);

    if (!clerkUsersRes.ok || !Array.isArray(clerkUsersRes.data)) {
      sendJson(res, 500, {
        ok: false,
        error: clerkUsersRes.data?.error || 'Unable to fetch Clerk users directory (check CLERK_SECRET_KEY)'
      });
      return true;
    }

    const subMap = new Map();
    if (Array.isArray(subsRes.data)) {
      for (const r of subsRes.data) {
        if (typeof r.user_id === 'string') subMap.set(r.user_id, r);
      }
    }

    const styleCounts = {};
    if (Array.isArray(stylesRes.data)) {
      for (const s of stylesRes.data) {
        styleCounts[s.user_id] = (styleCounts[s.user_id] || 0) + 1;
      }
    }

    const orderCounts = {};
    if (Array.isArray(ordersRes.data)) {
      for (const o of ordersRes.data) {
        orderCounts[o.user_id] = (orderCounts[o.user_id] || 0) + 1;
      }
    }

    const users = clerkUsersRes.data.map(cu =>
      buildMergedSubscriber(
        cu,
        subMap.get(cu.id) || null,
        styleCounts[cu.id] || 0,
        orderCounts[cu.id] || 0
      )
    );

    const allLogs = [];
    for (const cu of clerkUsersRes.data) {
      const metaLogs = cu.public_metadata?.recentPromptLogs;
      if (Array.isArray(metaLogs)) {
        for (const item of metaLogs) {
          if (item && typeof item === 'object') {
            allLogs.push({
              ...item,
              user_id: cu.id,
              email: item.email || getClerkPrimaryEmail(cu)
            });
          }
        }
      }
    }
    allLogs.sort((a, b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || ''));

    const pushSubscribedUsers = users.filter(u => (Number(u.push_devices_count) || 0) > 0).length;
    const pushSubscribedDevices = users.reduce((acc, u) => acc + (Number(u.push_devices_count) || 0), 0);

    sendJson(res, 200, {
      ok: true,
      users,
      logs: allLogs.slice(0, 120),
      pushStats: {
        subscribedUsers: pushSubscribedUsers,
        subscribedDevices: pushSubscribedDevices
      }
    });
    return true;
  }

  // 5. Admin Approve / Pause / Change Tier / Save Note (Strictly yashrajart1999@gmail.com)
  if (pathname === '/api/admin/subscription' && method === 'POST') {
    if (!auth.isAdmin) {
      sendJson(res, 403, { ok: false, error: 'Admin access restricted to Studio Admin' });
      return true;
    }

    const body = await readJsonBody(req);
    const targetUserId = String(body.targetUserId || '').trim();
    if (!targetUserId) {
      sendJson(res, 400, { ok: false, error: 'Missing targetUserId' });
      return true;
    }

    const targetRes = await clerkRequest(`/users/${encodeURIComponent(targetUserId)}`);
    if (!targetRes.ok || !targetRes.data?.id) {
      sendJson(res, 404, { ok: false, error: 'Subscriber not found in Clerk' });
      return true;
    }

    const targetUser = targetRes.data;
    const isTargetAdmin = isClerkRecordAdmin(targetUser);
    const prevMeta = (targetUser.public_metadata && typeof targetUser.public_metadata === 'object')
      ? { ...targetUser.public_metadata }
      : {};

    const allotFreeTrial = body.allot_free_trial === true || body.reset_free_trial === true;
    const rawBodyTier = allotFreeTrial
      ? 'free'
      : (typeof body.plan_tier === 'string' ? normalizePlanTier(body.plan_tier) : '');
    const rawPrevTier = typeof prevMeta.planTier === 'string' ? normalizePlanTier(prevMeta.planTier) : 'free';
    const nextTier = (rawBodyTier && PLAN_LIMITS[rawBodyTier])
      ? rawBodyTier
      : ((rawPrevTier && PLAN_LIMITS[rawPrevTier]) ? rawPrevTier : 'free');

    if (isTargetAdmin && nextTier === 'free') {
      sendJson(res, 400, { ok: false, error: 'Admin account stays on PRO ELITE PLAN' });
      return true;
    }

    const limits = PLAN_LIMITS[nextTier] || PLAN_LIMITS.free;
    const isAllottingFreeTrial = !isTargetAdmin && (rawBodyTier === 'free' || allotFreeTrial);

    let nextStatus = typeof prevMeta.planStatus === 'string'
      ? prevMeta.planStatus
      : ((isTargetAdmin || nextTier === 'free') ? 'active' : 'pending');

    if (typeof body.plan_status === 'string' && ['active', 'paused', 'pending'].includes(body.plan_status)) {
      if (isTargetAdmin && body.plan_status === 'paused') {
        sendJson(res, 400, { ok: false, error: 'Admin account cannot be paused' });
        return true;
      }
      nextStatus = body.plan_status;
    } else if (isAllottingFreeTrial) {
      // Allotting Free Trial makes it immediately active (with 21s ads, no pending approval needed)
      nextStatus = 'active';
    } else if (rawPrevTier === 'free' && nextTier !== 'free') {
      // Moving from Free Trial to a paid tier without explicit active approval puts user into pending until approved
      nextStatus = 'pending';
    }

    // If approving without an explicit validity override, honor requested billingDuration preset if present
    let effectiveBody = body;
    if (
      body.plan_status === 'active'
      && nextTier !== 'free'
      && !body.validity_preset
      && !Object.prototype.hasOwnProperty.call(body, 'access_expires_at')
      && prevMeta.paymentProof?.billingDuration
      && PLAN_DURATIONS[prevMeta.paymentProof.billingDuration]
    ) {
      effectiveBody = {
        ...body,
        validity_preset: PLAN_DURATIONS[prevMeta.paymentProof.billingDuration].validityPreset
      };
    }

    const validityUpdate = resolveValidityUpdate(effectiveBody, prevMeta, isTargetAdmin);

    const nowIso = new Date().toISOString();
    const nextMeta = {
      ...prevMeta,
      planTier: nextTier,
      planStatus: nextStatus,
      styleLimit: limits.styleLimit,
      orderLimit: limits.orderLimit
    };

    if (isAllottingFreeTrial) {
      nextMeta.freeTrialUsed = 0;
      nextMeta.freeTrialCycle = (Number(prevMeta.freeTrialCycle) || 0) + 1;
      nextMeta.freeTrialAllottedAt = nowIso;
      nextMeta.freeTrialAllottedBy = getClerkPrimaryEmail(auth.user);
      if (!validityUpdate.provided) {
        nextMeta.accessExpiresAt = null;
        nextMeta.validityLabel = 'Ad Trial (5 Prompts)';
        nextMeta.validityPreset = 'lifetime';
      }
    }

    if (body.reset_selection_lock === true) {
      delete nextMeta.selectionLastChangedAt;
    }
    if (body.clear_selected_prompts === true) {
      nextMeta.selectedPromptIds = [];
      delete nextMeta.selectionLastChangedAt;
    } else if (limits.promptLimit && Array.isArray(nextMeta.selectedPromptIds) && nextMeta.selectedPromptIds.length > limits.promptLimit) {
      nextMeta.selectedPromptIds = sanitizeSelectedPromptIds(nextMeta.selectedPromptIds, limits.promptLimit);
    }

    if (validityUpdate.provided) {
      nextMeta.accessExpiresAt = validityUpdate.expiresAt;
      nextMeta.validityLabel = validityUpdate.validityLabel;
      nextMeta.validityPreset = validityUpdate.validityPreset;
    }

    if (nextStatus === 'active' && (body.plan_status === 'active' || isAllottingFreeTrial)) {
      nextMeta.approvedAt = nowIso;
    } else if (body.plan_status === 'paused') {
      nextMeta.pausedAt = nowIso;
    }

    if (typeof body.admin_note === 'string') {
      nextMeta.adminNote = body.admin_note.trim();
    }

    const clerkPatch = await clerkRequest(
      `/users/${encodeURIComponent(targetUserId)}/metadata`,
      {
        method: 'PATCH',
        body: JSON.stringify({ public_metadata: nextMeta })
      }
    );

    if (!clerkPatch.ok) {
      sendJson(res, 500, { ok: false, error: 'Failed to update subscriber metadata in Clerk' });
      return true;
    }

    const syncPayload = {
      email: getClerkPrimaryEmail(targetUser),
      plan_tier: nextTier,
      plan_status: nextStatus,
      style_limit: limits.styleLimit,
      order_limit: limits.orderLimit
    };
    if (validityUpdate.provided) {
      syncPayload.current_period_end = validityUpdate.expiresAt;
    } else if (isAllottingFreeTrial) {
      syncPayload.current_period_end = null;
    }

    await syncUserSubscriptionRowToSupabase(targetUserId, syncPayload);

    const row = buildMergedSubscriber(clerkPatch.data || targetUser, null);

    // Best-effort background push alert to subscriber when Admin updates plan status or allots Free Trial
    const updatedUserForPush = clerkPatch.data || { ...targetUser, public_metadata: nextMeta };
    if (normalizeStoredPushSubscriptions(updatedUserForPush?.public_metadata?.pushSubscriptions).length > 0) {
      let autoNotice = null;
      if (isAllottingFreeTrial) {
        autoNotice = {
          id: `trial-allot-${Date.now().toString(36)}`,
          title: '5 Free Trial Prompts Ready',
          message: 'Studio Admin allotted a fresh 5-prompt Free Trial to your account. Open the studio to unlock with 21s ads.',
          tone: 'gold',
          actionType: 'explore_home'
        };
      } else if (body.plan_status === 'active' && nextTier !== 'free') {
        autoNotice = {
          id: `plan-active-${Date.now().toString(36)}`,
          title: `${limits.name} Activated!`,
          message: 'Your subscription payment is approved and ad-free prompt access is now live.',
          tone: 'success',
          actionType: 'open_plans'
        };
      } else if (body.plan_status === 'paused') {
        autoNotice = {
          id: `plan-paused-${Date.now().toString(36)}`,
          title: 'Studio Access Paused',
          message: 'Your subscription has been paused by Studio Admin. Tap to check your account status.',
          tone: 'warning',
          actionType: 'open_plans'
        };
      }
      if (autoNotice) {
        void dispatchWebPushToClerkUsers([updatedUserForPush], autoNotice);
      }
    }

    sendJson(res, 200, { ok: true, row });
    return true;
  }

  // 6. Publish / Update Admin Studio Styles globally (Strictly yashrajart1999@gmail.com)
  if (pathname === '/api/styles' && method === 'POST') {
    if (!auth.isAdmin) {
      sendJson(res, 403, { ok: false, error: 'Adding styles is restricted to Studio Admin' });
      return true;
    }

    const body = await readJsonBody(req);
    const inputList = Array.isArray(body.styles)
      ? body.styles
      : (body.style ? [body.style] : []);

    const rows = inputList
      .filter(s => s && typeof s === 'object' && s.title && s.prompt)
      .map(s => {
        const img = s.referenceImage || s.image || s.thumbnail || 'assets/prompts/01.jpeg';
        return {
          id: Number(s.id) || (Date.now() * 100 + Math.floor(Math.random() * 100)),
          user_id: auth.user.id,
          title: String(s.title).trim(),
          category: String(s.category || 'Other').trim(),
          prompt: String(s.prompt).trim(),
          reference_image: img,
          thumbnail: s.thumbnail || img,
          aspect_ratio: String(s.aspectRatio || '2:3'),
          description: String(s.description || ''),
          tags: Array.isArray(s.tags) ? s.tags : [],
          is_custom: true,
          created_at: s.createdAt || new Date().toISOString()
        };
      });

    if (rows.length === 0) {
      sendJson(res, 400, { ok: false, error: 'No valid style payload provided' });
      return true;
    }

    const supaRes = await supaRest('studio_styles?on_conflict=id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: rows
    });

    if (!supaRes.ok) {
      sendJson(res, 500, { ok: false, error: supaRes.error || 'Failed to publish style to Supabase' });
      return true;
    }

    sendJson(res, 200, { ok: true, count: rows.length });
    return true;
  }

  // 7. Delete Admin Studio Style globally (Strictly yashrajart1999@gmail.com)
  if (pathname === '/api/styles' && method === 'DELETE') {
    if (!auth.isAdmin) {
      sendJson(res, 403, { ok: false, error: 'Deleting styles is restricted to Studio Admin' });
      return true;
    }

    const parsedUrl = new URL(rawUrl, 'http://localhost');
    const body = await readJsonBody(req);
    const id = Number(parsedUrl.searchParams.get('id') || body.id);
    if (!id) {
      sendJson(res, 400, { ok: false, error: 'Missing style id' });
      return true;
    }

    const delRes = await supaRest(`studio_styles?id=eq.${encodeURIComponent(String(id))}`, {
      method: 'DELETE'
    });
    if (!delRes.ok) {
      sendJson(res, 500, { ok: false, error: delRes.error || 'Failed to delete style' });
      return true;
    }

    sendJson(res, 200, { ok: true, deletedId: id });
    return true;
  }

  // 8. Assign / Clear Pin Spotlight Badge globally (Strictly yashrajart1999@gmail.com)
  if (pathname === '/api/pin-badges' && method === 'POST') {
    if (!auth.isAdmin) {
      sendJson(res, 403, { ok: false, error: 'Managing spotlight badges is restricted to Studio Admin' });
      return true;
    }

    const body = await readJsonBody(req);
    const pinId = String(body.pinId ?? '').trim();
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(pinId)) {
      sendJson(res, 400, { ok: false, error: 'Valid pinId is required' });
      return true;
    }

    const currentMeta = (auth.user.public_metadata && typeof auth.user.public_metadata === 'object')
      ? { ...auth.user.public_metadata }
      : {};
    const nextBadges = compactPinBadgesMap(currentMeta.pinBadges);

    const shouldRemove = Boolean(body.remove) || !String(body.label || '').trim();
    if (shouldRemove) {
      delete nextBadges[pinId];
    } else {
      const normalized = normalizeSpotlightBadgeEntry({ label: body.label, tone: body.tone });
      if (!normalized) {
        sendJson(res, 400, { ok: false, error: 'Valid badge label is required' });
        return true;
      }
      nextBadges[pinId] = normalized;
    }

    const nextMeta = { ...currentMeta, pinBadges: nextBadges };
    const clerkPatch = await clerkRequest(
      `/users/${encodeURIComponent(auth.user.id)}/metadata`,
      {
        method: 'PATCH',
        body: JSON.stringify({ public_metadata: nextMeta })
      }
    );

    if (!clerkPatch.ok) {
      sendJson(res, 500, { ok: false, error: 'Failed to save spotlight badges in Clerk metadata' });
      return true;
    }

    const existingIds = cachedAdminDir.ids instanceof Set ? cachedAdminDir.ids : new Set([auth.user.id]);
    existingIds.add(auth.user.id);
    cachedAdminDir = {
      ...cachedAdminDir,
      fetchedAt: Date.now(),
      ids: existingIds,
      pinBadges: nextBadges
    };

    const expandedAll = expandPinBadgesMap(nextBadges);
    sendJson(res, 200, {
      ok: true,
      pinId,
      badge: expandedAll[pinId] || null,
      badges: expandedAll
    });
    return true;
  }

  // 9. Save / Clear Global Studio UPI QR Config (Strictly yashrajart1999@gmail.com)
  if (pathname === '/api/admin/upi-config' && method === 'POST') {
    if (!auth.isAdmin) {
      sendJson(res, 403, { ok: false, error: 'Managing studio UPI settings is restricted to Studio Admin' });
      return true;
    }

    const body = await readJsonBody(req);
    const shouldClear = Boolean(body.clear) || !String(body.upiId ?? '').trim();
    const rawUpiId = String(body.upiId ?? '').trim();
    const payeeName = normalizeUpiPayeeName(body.payeeName);

    let nextUpiConfig;
    if (shouldClear) {
      nextUpiConfig = {
        upiId: '',
        payeeName,
        cleared: true,
        updatedAt: new Date().toISOString()
      };
    } else {
      const validUpi = normalizeUpiId(rawUpiId);
      if (!validUpi) {
        sendJson(res, 400, {
          ok: false,
          error: 'Enter a valid UPI ID (e.g. yourname@okaxis, 7588598293@ybl, or shop@paytm).'
        });
        return true;
      }
      nextUpiConfig = {
        upiId: validUpi,
        payeeName,
        cleared: false,
        updatedAt: new Date().toISOString()
      };
    }

    const currentMeta = (auth.user.public_metadata && typeof auth.user.public_metadata === 'object')
      ? { ...auth.user.public_metadata }
      : {};
    const nextMeta = { ...currentMeta, upiConfig: nextUpiConfig };

    const clerkPatch = await clerkRequest(
      `/users/${encodeURIComponent(auth.user.id)}/metadata`,
      {
        method: 'PATCH',
        body: JSON.stringify({ public_metadata: nextMeta })
      }
    );

    if (!clerkPatch.ok) {
      sendJson(res, 500, { ok: false, error: 'Failed to save Studio UPI config in Clerk metadata' });
      return true;
    }

    const existingIds = cachedAdminDir.ids instanceof Set ? cachedAdminDir.ids : new Set([auth.user.id]);
    existingIds.add(auth.user.id);
    cachedAdminDir = {
      ...cachedAdminDir,
      fetchedAt: Date.now(),
      ids: existingIds,
      upiConfig: nextUpiConfig
    };

    const resolved = resolveUpiConfig(nextUpiConfig);
    sendJson(res, 200, {
      ok: true,
      upiId: resolved.upiId,
      payeeName: resolved.payeeName,
      configured: resolved.configured,
      updatedAt: resolved.updatedAt
    });
    return true;
  }

  // 10. Post a comment or threaded reply on any pin (Authenticated Clerk user)
  if (pathname === '/api/pin-comments' && method === 'POST') {
    const body = await readJsonBody(req);
    const safePinId = sanitizePinCommentId(body.pinId);
    if (!safePinId) {
      sendJson(res, 400, { ok: false, error: 'Valid pinId is required' });
      return true;
    }

    const commentText = sanitizeCommentBody(body.body);
    if (!commentText) {
      sendJson(res, 400, { ok: false, error: 'Please write a comment before posting.' });
      return true;
    }

    const sortMode = normalizeCommentSortMode(body.sort);
    const requestedParentId = body.parentId ? sanitizeCommentRecordId(body.parentId) : '';
    if (body.parentId && !requestedParentId) {
      sendJson(res, 400, { ok: false, error: 'Invalid parent comment ID' });
      return true;
    }

    let resolvedParentId = '';
    if (requestedParentId) {
      const existingComments = await loadPinComments(safePinId, sortMode);
      const targetParent = existingComments.find(item => item.id === requestedParentId);
      if (!targetParent) {
        sendJson(res, 404, { ok: false, error: 'Parent comment no longer exists' });
        return true;
      }
      // Keep 1-level flat YouTube-style reply threading under root comment
      resolvedParentId = targetParent.parentId ? targetParent.parentId : targetParent.id;
    }

    const lastPostMs = commentRateLimitByUser.get(auth.user.id) || 0;
    const nowMs = Date.now();
    if (nowMs - lastPostMs < 1500) {
      sendJson(res, 429, { ok: false, error: 'Please wait a moment before posting another comment.' });
      return true;
    }
    commentRateLimitByUser.set(auth.user.id, nowMs);

    const authorName = getClerkDisplayName(auth.user);
    const newRecord = {
      id: `cmt_${crypto.randomBytes(8).toString('hex')}`,
      pinId: safePinId,
      parentId: resolvedParentId,
      userId: auth.user.id,
      authorName,
      authorInitials: computeAuthorInitials(authorName),
      isAdminAuthor: Boolean(auth.isAdmin),
      perspective: resolvedParentId ? '' : sanitizeCommentPerspective(body.perspective),
      body: commentText,
      likedBy: [],
      isPinned: false,
      adminHearted: false,
      editedAt: null,
      createdAt: new Date().toISOString()
    };

    const updatedList = await createPinComment(newRecord, sortMode);
    sendJson(res, 201, {
      ok: true,
      pinId: safePinId,
      sort: sortMode,
      comment: formatCommentForClient(newRecord, auth.user.id, Boolean(auth.isAdmin)),
      totalCount: updatedList.length,
      topLevelCount: updatedList.filter(c => !c.parentId).length,
      comments: updatedList.map(c => formatCommentForClient(c, auth.user.id, Boolean(auth.isAdmin)))
    });
    return true;
  }

  // 11. Like/Heart, Inline Edit, or Admin Pin/Unpin a comment (Authenticated Clerk user)
  if (pathname === '/api/pin-comments' && method === 'PATCH') {
    const body = await readJsonBody(req);
    const safePinId = sanitizePinCommentId(body.pinId);
    const commentId = sanitizeCommentRecordId(body.commentId);
    const action = String(body.action ?? '').trim().toLowerCase();
    const sortMode = normalizeCommentSortMode(body.sort);

    if (!safePinId || !commentId) {
      sendJson(res, 400, { ok: false, error: 'Valid pinId and commentId are required' });
      return true;
    }
    if (!['edit', 'toggle_like', 'toggle_pin'].includes(action)) {
      sendJson(res, 400, { ok: false, error: 'Unsupported comment action' });
      return true;
    }

    const result = await mutatePinComment({
      safePinId,
      commentId,
      action,
      bodyText: body.body,
      authUserId: auth.user.id,
      isAdmin: Boolean(auth.isAdmin),
      sortMode
    });

    if (!result.ok) {
      sendJson(res, result.status || 500, { ok: false, error: result.error || 'Failed to update comment' });
      return true;
    }

    sendJson(res, 200, {
      ok: true,
      pinId: safePinId,
      sort: sortMode,
      updatedId: result.updatedId || commentId,
      totalCount: result.comments.length,
      topLevelCount: result.comments.filter(c => !c.parentId).length,
      comments: result.comments.map(c => formatCommentForClient(c, auth.user.id, Boolean(auth.isAdmin)))
    });
    return true;
  }

  // 12. Delete own comment/reply (or any comment/reply as Studio Admin)
  if (pathname === '/api/pin-comments' && method === 'DELETE') {
    const parsedUrl = new URL(rawUrl, 'http://localhost');
    const body = await readJsonBody(req);
    const safePinId = sanitizePinCommentId(body.pinId || parsedUrl.searchParams.get('pinId'));
    const commentId = sanitizeCommentRecordId(body.commentId || parsedUrl.searchParams.get('commentId'));
    const sortMode = normalizeCommentSortMode(body.sort || parsedUrl.searchParams.get('sort'));
    if (!safePinId || !commentId) {
      sendJson(res, 400, { ok: false, error: 'Valid pinId and commentId are required' });
      return true;
    }

    const result = await removePinComment(safePinId, commentId, auth.user.id, Boolean(auth.isAdmin), sortMode);
    if (!result.ok) {
      sendJson(res, result.status || 500, { ok: false, error: result.error || 'Failed to delete comment' });
      return true;
    }

    sendJson(res, 200, {
      ok: true,
      pinId: safePinId,
      sort: sortMode,
      deletedId: commentId,
      totalCount: result.comments.length,
      topLevelCount: result.comments.filter(c => !c.parentId).length,
      comments: result.comments.map(c => formatCommentForClient(c, auth.user.id, Boolean(auth.isAdmin)))
    });
    return true;
  }

  // 13. Track Free Trial Ad Campaign Impressions & Offer Clicks (Authenticated Clerk user)
  if (pathname === '/api/ad-campaign/event' && method === 'POST') {
    const body = await readJsonBody(req);
    const eventType = String(body.event || '').trim().toLowerCase();
    if (eventType !== 'impression' && eventType !== 'click') {
      sendJson(res, 400, { ok: false, error: 'Event must be impression or click' });
      return true;
    }

    const rateKey = `${auth.user.id}:${eventType}`;
    const nowMs = Date.now();
    const minGapMs = eventType === 'impression' ? 2500 : 1000;
    const prevMs = adEventRateLimitByUser.get(rateKey) || 0;
    if (nowMs - prevMs < minGapMs) {
      const dir = await resolveAdminDirectory(false);
      const curStats = normalizeAdCampaignStats(dir.adCampaignStats);
      sendJson(res, 200, { ok: true, throttled: true, stats: curStats });
      return true;
    }
    adEventRateLimitByUser.set(rateKey, nowMs);

    const adminListRes = await clerkRequest(`/users?email_address[]=${encodeURIComponent(ADMIN_EMAIL)}&limit=5`);
    const adminUser = Array.isArray(adminListRes.data) && adminListRes.data[0] ? adminListRes.data[0] : null;
    if (!adminUser?.id) {
      sendJson(res, 200, { ok: true, stats: normalizeAdCampaignStats(cachedAdminDir.adCampaignStats) });
      return true;
    }

    const adminMeta = (adminUser.public_metadata && typeof adminUser.public_metadata === 'object')
      ? { ...adminUser.public_metadata }
      : {};
    const curStats = normalizeAdCampaignStats(adminMeta.adCampaignStats);
    const nextStats = {
      impressions: curStats.impressions + (eventType === 'impression' ? 1 : 0),
      clicks: curStats.clicks + (eventType === 'click' ? 1 : 0),
      lastEventAt: new Date(nowMs).toISOString()
    };

    const clerkPatch = await clerkRequest(`/users/${encodeURIComponent(adminUser.id)}/metadata`, {
      method: 'PATCH',
      body: JSON.stringify({
        public_metadata: {
          ...adminMeta,
          adCampaignStats: nextStats
        }
      })
    });

    if (clerkPatch.ok) {
      cachedAdminDir = {
        ...cachedAdminDir,
        fetchedAt: nowMs,
        adCampaignStats: nextStats
      };
    }

    sendJson(res, 200, {
      ok: true,
      stats: nextStats
    });
    return true;
  }

  // 14. Admin Ad Campaign Read & Save (Strictly yashrajart1999@gmail.com)
  if (pathname === '/api/admin/ad-campaign' && method === 'GET') {
    if (!auth.isAdmin) {
      sendJson(res, 403, { ok: false, error: 'Admin access restricted to Studio Admin' });
      return true;
    }
    const dir = await resolveAdminDirectory(true);
    sendJson(res, 200, {
      ok: true,
      campaign: normalizeAdCampaign(dir.adCampaign),
      stats: normalizeAdCampaignStats(dir.adCampaignStats),
      announcements: normalizeAnnouncementsList(dir.announcements)
    }, { 'Cache-Control': 'no-store' });
    return true;
  }

  if (pathname === '/api/admin/ad-campaign' && method === 'POST') {
    if (!auth.isAdmin) {
      sendJson(res, 403, { ok: false, error: 'Admin access restricted to Studio Admin' });
      return true;
    }
    const body = await readJsonBody(req);
    const currentMeta = (auth.user.public_metadata && typeof auth.user.public_metadata === 'object')
      ? { ...auth.user.public_metadata }
      : {};

    let nextCampaign = normalizeAdCampaign(currentMeta.adCampaign);
    let nextStats = normalizeAdCampaignStats(currentMeta.adCampaignStats);

    if (body.resetStats === true) {
      nextStats = { impressions: 0, clicks: 0, lastEventAt: null };
    }

    if (body.resetStatsOnly !== true) {
      const ctaTypeRaw = String(body.ctaType || 'whatsapp').trim().toLowerCase();
      if (!VALID_AD_CTA_TYPES.has(ctaTypeRaw)) {
        sendJson(res, 400, { ok: false, error: 'CTA action type must be whatsapp, plans, or url' });
        return true;
      }

      const rawVideo = String(body.videoUrl || '').trim();
      const safeVideo = rawVideo
        ? sanitizeSafeMediaOrWebUrl(rawVideo, { allowRelativeAssets: true, maxLen: 500 })
        : DEFAULT_AD_CAMPAIGN.videoUrl;
      if (rawVideo && !safeVideo) {
        sendJson(res, 400, { ok: false, error: 'Video URL must be a valid https:// link or /assets/... file path.' });
        return true;
      }

      const rawCtaUrl = String(body.ctaUrl || '').trim();
      const safeCtaUrl = ctaTypeRaw === 'url'
        ? sanitizeSafeMediaOrWebUrl(rawCtaUrl, { allowRelativeAssets: false, maxLen: 500 })
        : '';
      if (ctaTypeRaw === 'url' && !safeCtaUrl) {
        sendJson(res, 400, { ok: false, error: 'Please enter a valid https:// destination URL for Custom URL CTA.' });
        return true;
      }

      nextCampaign = normalizeAdCampaign({
        enabled: body.enabled !== false,
        sponsorName: body.sponsorName,
        badgeText: body.badgeText,
        headline: body.headline,
        subtext: body.subtext,
        videoUrl: safeVideo,
        ctaLabel: body.ctaLabel,
        ctaType: ctaTypeRaw,
        ctaUrl: safeCtaUrl,
        whatsappMessage: body.whatsappMessage,
        updatedAt: new Date().toISOString()
      });
    }

    const nextMeta = {
      ...currentMeta,
      adCampaign: nextCampaign,
      adCampaignStats: nextStats
    };
    const clerkPatch = await clerkRequest(`/users/${encodeURIComponent(auth.user.id)}/metadata`, {
      method: 'PATCH',
      body: JSON.stringify({ public_metadata: nextMeta })
    });
    if (!clerkPatch.ok) {
      sendJson(res, 500, { ok: false, error: 'Failed to save ad campaign in Clerk metadata' });
      return true;
    }

    const existingIds = cachedAdminDir.ids instanceof Set ? cachedAdminDir.ids : new Set([auth.user.id]);
    existingIds.add(auth.user.id);
    cachedAdminDir = {
      ...cachedAdminDir,
      fetchedAt: Date.now(),
      ids: existingIds,
      adCampaign: nextCampaign,
      adCampaignStats: nextStats
    };

    sendJson(res, 200, {
      ok: true,
      campaign: nextCampaign,
      stats: nextStats
    });
    return true;
  }

  // 15. User Web Push Subscription Registration & Removal (Authenticated Clerk user)
  if (pathname === '/api/push/subscribe' && method === 'POST') {
    const body = await readJsonBody(req);
    const validSub = validateWebPushSubscription({
      endpoint: body.subscription?.endpoint || body.endpoint,
      keys: body.subscription?.keys || body.keys,
      deviceLabel: body.deviceLabel || body.subscription?.deviceLabel
    });
    if (!validSub) {
      sendJson(res, 400, { ok: false, error: 'Invalid Web Push subscription payload.' });
      return true;
    }
    const currentMeta = (auth.user.public_metadata && typeof auth.user.public_metadata === 'object')
      ? { ...auth.user.public_metadata }
      : {};
    const existing = normalizeStoredPushSubscriptions(currentMeta.pushSubscriptions);
    const filtered = existing.filter(s => s.endpoint !== validSub.endpoint);
    const nextSubs = [...filtered, validSub].slice(-6);

    const clerkPatch = await clerkRequest(`/users/${encodeURIComponent(auth.user.id)}/metadata`, {
      method: 'PATCH',
      body: JSON.stringify({
        public_metadata: {
          ...currentMeta,
          pushSubscriptions: nextSubs
        }
      })
    });
    if (!clerkPatch.ok) {
      sendJson(res, 500, { ok: false, error: 'Could not save device notification subscription.' });
      return true;
    }

    sendJson(res, 200, {
      ok: true,
      deviceCount: nextSubs.length
    });
    return true;
  }

  if (pathname === '/api/push/unsubscribe' && method === 'POST') {
    const body = await readJsonBody(req);
    const endpoint = String(body.endpoint || '').trim();
    const clearAll = body.clearAll === true;
    const currentMeta = (auth.user.public_metadata && typeof auth.user.public_metadata === 'object')
      ? { ...auth.user.public_metadata }
      : {};
    const existing = normalizeStoredPushSubscriptions(currentMeta.pushSubscriptions);
    const nextSubs = clearAll
      ? []
      : existing.filter(s => s.endpoint !== endpoint);

    const clerkPatch = await clerkRequest(`/users/${encodeURIComponent(auth.user.id)}/metadata`, {
      method: 'PATCH',
      body: JSON.stringify({
        public_metadata: {
          ...currentMeta,
          pushSubscriptions: nextSubs
        }
      })
    });
    if (!clerkPatch.ok) {
      sendJson(res, 500, { ok: false, error: 'Could not update device notification settings.' });
      return true;
    }
    sendJson(res, 200, { ok: true, deviceCount: nextSubs.length });
    return true;
  }

  if (pathname === '/api/push/test' && method === 'POST') {
    const body = await readJsonBody(req);
    const delaySecRaw = Number(body.delaySec);
    const delaySec = Number.isFinite(delaySecRaw) ? Math.max(0, Math.min(8, Math.round(delaySecRaw))) : 0;
    const currentSubs = normalizeStoredPushSubscriptions(auth.user?.public_metadata?.pushSubscriptions);
    if (currentSubs.length === 0) {
      sendJson(res, 400, {
        ok: false,
        error: 'No device push subscription saved for this account yet. Tap Enable Alerts first.'
      });
      return true;
    }
    if (delaySec > 0) {
      await new Promise((resolve) => setTimeout(resolve, delaySec * 1000));
    }
    const pushStats = await dispatchWebPushToClerkUsers([auth.user], {
      id: `test_${Date.now().toString(36)}`,
      title: cleanPlainStudioText(body.title, 'Yashraj Frames · Pop-Up Alert Active', 64),
      message: cleanPlainStudioText(body.message, 'Background notifications are working! Studio notices pop up here even when the app is closed.', 220),
      tone: 'gold',
      actionType: 'explore_home'
    });
    sendJson(res, 200, {
      ok: pushStats.delivered > 0,
      attempted: pushStats.attempted,
      delivered: pushStats.delivered,
      failed: pushStats.failed,
      pruned: pushStats.pruned,
      error: pushStats.delivered === 0 ? (pushStats.firstError || 'Push service did not accept the alert.') : ''
    });
    return true;
  }

  // 15b. Unified Admin Custom Notification & Broadcast Sender (All / Tier / Specific User + Phone Web Push)
  if (pathname === '/api/admin/notifications/send' && method === 'POST') {
    if (!auth.isAdmin) {
      sendJson(res, 403, { ok: false, error: 'Sending studio notices is restricted to Studio Admin' });
      return true;
    }
    const body = await readJsonBody(req);
    const title = cleanPlainStudioText(body.title, '', 64);
    const message = cleanPlainStudioText(body.message, '', 240);
    if (!title || !message) {
      sendJson(res, 400, { ok: false, error: 'Please enter both a notice title and message.' });
      return true;
    }
    const targetTypeRaw = String(body.targetType || 'all').trim().toLowerCase();
    const targetType = ['all', 'tier', 'user'].includes(targetTypeRaw) ? targetTypeRaw : 'all';
    const toneRaw = String(body.tone || 'gold').trim().toLowerCase();
    const actionRaw = String(body.actionType || 'none').trim().toLowerCase();
    const sendPush = body.sendPush !== false;
    const tone = VALID_NOTIFICATION_TONES.has(toneRaw) ? toneRaw : 'gold';
    const actionType = VALID_NOTIFICATION_ACTIONS.has(actionRaw) ? actionRaw : 'none';
    const nowIso = new Date().toISOString();

    if (targetType === 'user') {
      const targetUserId = String(body.targetUserId || '').trim();
      if (!targetUserId) {
        sendJson(res, 400, { ok: false, error: 'Please select a subscriber to send this custom notice.' });
        return true;
      }
      const userRes = await clerkRequest(`/users/${encodeURIComponent(targetUserId)}`);
      if (!userRes.ok || !userRes.data?.id) {
        sendJson(res, 404, { ok: false, error: 'Selected subscriber was not found.' });
        return true;
      }
      const targetUser = userRes.data;
      const targetMeta = (targetUser.public_metadata && typeof targetUser.public_metadata === 'object')
        ? { ...targetUser.public_metadata }
        : {};
      const notice = {
        id: `usr_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
        title,
        message,
        tone,
        actionType,
        targetType: 'user',
        createdAt: nowIso
      };
      const existingCustom = normalizeCustomNotificationsList(targetMeta.customNotifications);
      const nextCustom = [notice, ...existingCustom].slice(0, 15);
      const patchRes = await clerkRequest(`/users/${encodeURIComponent(targetUser.id)}/metadata`, {
        method: 'PATCH',
        body: JSON.stringify({
          public_metadata: {
            ...targetMeta,
            customNotifications: nextCustom
          }
        })
      });
      if (!patchRes.ok) {
        sendJson(res, 500, { ok: false, error: 'Failed to save custom notice to subscriber profile.' });
        return true;
      }
      const pushStats = sendPush
        ? await dispatchWebPushToClerkUsers([targetUser], notice)
        : { attempted: 0, delivered: 0, failed: 0, pruned: 0, firstError: '' };

      sendJson(res, 201, {
        ok: true,
        targetType: 'user',
        recipientCount: 1,
        recipientName: getClerkDisplayName(targetUser),
        notice,
        deviceCount: pushStats.attempted,
        pushDelivered: pushStats.delivered,
        pushFailed: pushStats.failed,
        pushError: pushStats.firstError || ''
      });
      return true;
    }

    const clerkUsersRes = await clerkRequest('/users?limit=100&order_by=-last_active_at');
    const allUsers = clerkUsersRes.ok && Array.isArray(clerkUsersRes.data) ? clerkUsersRes.data : [];

    if (targetType === 'tier') {
      const targetTier = normalizePlanTier(body.targetTier || 'free');
      const matchedUsers = allUsers.filter(u => {
        if (isClerkRecordAdmin(u)) return false;
        const uTier = normalizePlanTier(u?.public_metadata?.planTier || 'free');
        return uTier === targetTier;
      });
      if (matchedUsers.length === 0) {
        sendJson(res, 404, { ok: false, error: `No subscribers are currently on ${PLAN_LIMITS[targetTier]?.name || targetTier}.` });
        return true;
      }
      const notice = {
        id: `tier_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
        title,
        message,
        tone,
        actionType,
        targetType: 'tier',
        createdAt: nowIso
      };

      const chunkSize = 8;
      for (let i = 0; i < matchedUsers.length; i += chunkSize) {
        const slice = matchedUsers.slice(i, i + chunkSize);
        await Promise.all(
          slice.map(u => {
            const meta = (u.public_metadata && typeof u.public_metadata === 'object') ? { ...u.public_metadata } : {};
            const nextCustom = [notice, ...normalizeCustomNotificationsList(meta.customNotifications)].slice(0, 15);
            return clerkRequest(`/users/${encodeURIComponent(u.id)}/metadata`, {
              method: 'PATCH',
              body: JSON.stringify({ public_metadata: { ...meta, customNotifications: nextCustom } })
            });
          })
        );
      }

      const pushStats = sendPush
        ? await dispatchWebPushToClerkUsers(matchedUsers, notice)
        : { attempted: 0, delivered: 0, failed: 0, pruned: 0, firstError: '' };

      sendJson(res, 201, {
        ok: true,
        targetType: 'tier',
        targetTier,
        recipientCount: matchedUsers.length,
        notice,
        deviceCount: pushStats.attempted,
        pushDelivered: pushStats.delivered,
        pushFailed: pushStats.failed,
        pushError: pushStats.firstError || ''
      });
      return true;
    }

    // Global Broadcast ('all')
    const currentMeta = (auth.user.public_metadata && typeof auth.user.public_metadata === 'object')
      ? { ...auth.user.public_metadata }
      : {};
    const existingList = normalizeAnnouncementsList(currentMeta.studioAnnouncements);
    const created = {
      id: `ann_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      title,
      message,
      tone,
      actionType,
      createdAt: nowIso
    };
    const nextList = [created, ...existingList].slice(0, 10);

    const clerkPatch = await clerkRequest(`/users/${encodeURIComponent(auth.user.id)}/metadata`, {
      method: 'PATCH',
      body: JSON.stringify({
        public_metadata: {
          ...currentMeta,
          studioAnnouncements: nextList
        }
      })
    });
    if (!clerkPatch.ok) {
      sendJson(res, 500, { ok: false, error: 'Failed to publish global studio notice.' });
      return true;
    }

    cachedAdminDir = {
      ...cachedAdminDir,
      fetchedAt: Date.now(),
      announcements: nextList
    };

    const pushRecipients = allUsers.filter(u => normalizeStoredPushSubscriptions(u?.public_metadata?.pushSubscriptions).length > 0);
    const pushStats = sendPush
      ? await dispatchWebPushToClerkUsers(pushRecipients, created)
      : { attempted: 0, delivered: 0, failed: 0, pruned: 0, firstError: '' };

    sendJson(res, 201, {
      ok: true,
      targetType: 'all',
      recipientCount: allUsers.length,
      announcement: created,
      notice: created,
      announcements: nextList,
      deviceCount: pushStats.attempted,
      pushDelivered: pushStats.delivered,
      pushFailed: pushStats.failed,
      pushError: pushStats.firstError || ''
    });
    return true;
  }

  // 15c. Admin Studio Broadcast Announcements (Strictly yashrajart1999@gmail.com)
  if (pathname === '/api/admin/notifications/broadcast' && method === 'POST') {
    if (!auth.isAdmin) {
      sendJson(res, 403, { ok: false, error: 'Broadcast announcements are restricted to Studio Admin' });
      return true;
    }
    const body = await readJsonBody(req);
    const title = cleanPlainStudioText(body.title, '', 64);
    const message = cleanPlainStudioText(body.message, '', 240);
    if (!title || !message) {
      sendJson(res, 400, { ok: false, error: 'Please provide both a title and announcement message.' });
      return true;
    }
    const toneRaw = String(body.tone || 'gold').trim().toLowerCase();
    const actionRaw = String(body.actionType || 'none').trim().toLowerCase();
    const sendPush = body.sendPush !== false;

    const currentMeta = (auth.user.public_metadata && typeof auth.user.public_metadata === 'object')
      ? { ...auth.user.public_metadata }
      : {};
    const existingList = normalizeAnnouncementsList(currentMeta.studioAnnouncements);
    const created = {
      id: `ann_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      title,
      message,
      tone: VALID_NOTIFICATION_TONES.has(toneRaw) ? toneRaw : 'gold',
      actionType: VALID_NOTIFICATION_ACTIONS.has(actionRaw) ? actionRaw : 'none',
      createdAt: new Date().toISOString()
    };
    const nextList = [created, ...existingList].slice(0, 10);

    const clerkPatch = await clerkRequest(`/users/${encodeURIComponent(auth.user.id)}/metadata`, {
      method: 'PATCH',
      body: JSON.stringify({
        public_metadata: {
          ...currentMeta,
          studioAnnouncements: nextList
        }
      })
    });
    if (!clerkPatch.ok) {
      sendJson(res, 500, { ok: false, error: 'Failed to publish studio announcement.' });
      return true;
    }

    cachedAdminDir = {
      ...cachedAdminDir,
      fetchedAt: Date.now(),
      announcements: nextList
    };

    let pushStats = { attempted: 0, delivered: 0, failed: 0 };
    if (sendPush) {
      const allUsersRes = await clerkRequest('/users?limit=100&order_by=-last_active_at');
      const allUsers = allUsersRes.ok && Array.isArray(allUsersRes.data) ? allUsersRes.data : [];
      const pushUsers = allUsers.filter(u => normalizeStoredPushSubscriptions(u?.public_metadata?.pushSubscriptions).length > 0);
      pushStats = await dispatchWebPushToClerkUsers(pushUsers, created);
    }

    sendJson(res, 201, {
      ok: true,
      announcement: created,
      announcements: nextList,
      deviceCount: pushStats.attempted,
      pushDelivered: pushStats.delivered,
      pushFailed: pushStats.failed
    });
    return true;
  }

  if (pathname === '/api/admin/notifications/broadcast' && method === 'DELETE') {
    if (!auth.isAdmin) {
      sendJson(res, 403, { ok: false, error: 'Broadcast management is restricted to Studio Admin' });
      return true;
    }
    const parsedUrl = new URL(rawUrl, 'http://localhost');
    const body = await readJsonBody(req);
    const annId = String(body.id || parsedUrl.searchParams.get('id') || '').trim();
    if (!/^[a-zA-Z0-9_-]{4,48}$/.test(annId)) {
      sendJson(res, 400, { ok: false, error: 'Valid announcement ID required' });
      return true;
    }

    const currentMeta = (auth.user.public_metadata && typeof auth.user.public_metadata === 'object')
      ? { ...auth.user.public_metadata }
      : {};
    const nextList = normalizeAnnouncementsList(currentMeta.studioAnnouncements).filter(a => a.id !== annId);

    const clerkPatch = await clerkRequest(`/users/${encodeURIComponent(auth.user.id)}/metadata`, {
      method: 'PATCH',
      body: JSON.stringify({
        public_metadata: {
          ...currentMeta,
          studioAnnouncements: nextList
        }
      })
    });
    if (!clerkPatch.ok) {
      sendJson(res, 500, { ok: false, error: 'Failed to remove announcement.' });
      return true;
    }

    cachedAdminDir = {
      ...cachedAdminDir,
      fetchedAt: Date.now(),
      announcements: nextList
    };

    sendJson(res, 200, { ok: true, announcements: nextList });
    return true;
  }

  // 16. User In-App Notification Feed & Renewal Alerts (Authenticated Clerk user)
  if (pathname === '/api/notifications' && method === 'GET') {
    const [subRes, adminDir] = await Promise.all([
      supaRest(`user_subscriptions?user_id=eq.${encodeURIComponent(auth.user.id)}&select=*`),
      resolveAdminDirectory(false)
    ]);
    const supaRow = Array.isArray(subRes.data) && subRes.data[0] ? subRes.data[0] : null;
    const sub = buildMergedSubscriber(auth.user, supaRow);
    const currentMeta = (auth.user.public_metadata && typeof auth.user.public_metadata === 'object')
      ? auth.user.public_metadata
      : {};
    const readSet = new Set(sanitizeReadNotificationIds(currentMeta.readNotificationIds));
    const notifications = [];
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (!auth.isAdmin) {
      const planMeta = PLAN_LIMITS[sub.plan_tier] || PLAN_LIMITS.free;

      if (sub.plan_status === 'paused') {
        notifications.push({
          id: `account-paused-${sub.paused_at || 'cur'}`,
          category: 'account',
          tone: 'danger',
          title: 'Account Access Paused',
          message: 'Your studio account is currently paused. Contact Studio Admin on WhatsApp or view plan details.',
          actionType: 'open_plans',
          actionLabel: 'View Account',
          createdAt: sub.paused_at || nowIso
        });
      } else if (sub.plan_tier !== 'free' && sub.plan_status === 'pending' && !sub.is_expired) {
        notifications.push({
          id: `plan-pending-${sub.payment_proof?.submittedAt || sub.plan_tier}`,
          category: 'billing',
          tone: 'gold',
          title: `${planMeta.name} Awaiting Verification`,
          message: 'Your payment receipt is under review by Studio Admin. Prompts unlock automatically once approved.',
          actionType: 'open_plans',
          actionLabel: 'Check Status',
          createdAt: sub.payment_proof?.submittedAt || nowIso
        });
      }

      if (sub.plan_tier !== 'free' && sub.access_expires_at) {
        const expMs = Date.parse(String(sub.access_expires_at));
        if (Number.isFinite(expMs)) {
          const diffMs = expMs - nowMs;
          const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
          if (sub.is_expired || diffMs <= 0) {
            notifications.push({
              id: `plan-expired-${String(sub.access_expires_at).slice(0, 10)}`,
              category: 'renewal',
              tone: 'danger',
              title: `${planMeta.name} Validity Expired`,
              message: `Your access validity ended on ${new Date(expMs).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}. Renew now to restore ad-free prompts.`,
              actionType: 'open_plans',
              actionLabel: 'Renew Plan',
              createdAt: sub.access_expires_at
            });
          } else if (diffMs <= threeDaysMs) {
            const hoursLeft = Math.max(1, Math.ceil(diffMs / (60 * 60 * 1000)));
            const remainText = hoursLeft >= 24
              ? `${Math.ceil(hoursLeft / 24)} day${Math.ceil(hoursLeft / 24) === 1 ? '' : 's'} left`
              : `${hoursLeft} hour${hoursLeft === 1 ? '' : 's'} left`;
            notifications.push({
              id: `plan-expiring-${String(sub.access_expires_at).slice(0, 10)}`,
              category: 'renewal',
              tone: 'warning',
              title: `Renewal Alert · ${remainText}`,
              message: `Your ${planMeta.name} expires on ${new Date(expMs).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}. Renew early for uninterrupted access.`,
              actionType: 'open_plans',
              actionLabel: 'Renew Now',
              createdAt: nowIso
            });
          }
        }
      }

      if (sub.plan_tier !== 'free' && sub.plan_status === 'active' && !sub.is_expired && sub.approved_at) {
        notifications.push({
          id: `plan-approved-${sub.approved_at}`,
          category: 'billing',
          tone: 'success',
          title: `${planMeta.name} Active`,
          message: `Ad-free prompt access is active (${sub.validity_label || 'Timed Access'}).`,
          actionType: 'open_plans',
          actionLabel: 'View Plan',
          createdAt: sub.approved_at
        });
      }

      if (sub.plan_tier !== 'free' && sub.plan_status === 'active' && !sub.is_expired && !sub.is_all_access && sub.prompt_limit > 0) {
        const chosenCount = Array.isArray(sub.selected_prompt_ids) ? sub.selected_prompt_ids.length : 0;
        if (chosenCount < sub.prompt_limit) {
          const openSlots = sub.prompt_limit - chosenCount;
          notifications.push({
            id: `slots-open-${sub.plan_tier}-${sub.prompt_limit}-${chosenCount}`,
            category: 'selection',
            tone: 'info',
            title: `${openSlots} Prompt Slot${openSlots === 1 ? '' : 's'} Available`,
            message: `You have chosen ${chosenCount} of ${sub.prompt_limit} prompts on ${planMeta.name}. Pick your favourites now.`,
            actionType: 'open_selection_picker',
            actionLabel: 'Select Prompts',
            createdAt: sub.approved_at || nowIso
          });
        } else if (sub.selection_last_changed_at && sub.can_modify_selection) {
          notifications.push({
            id: `swap-unlocked-${sub.selection_last_changed_at}`,
            category: 'selection',
            tone: 'success',
            title: 'Monthly Prompt Swap Unlocked',
            message: `Your 30-day swap window is open! You can now refresh your ${sub.prompt_limit} selected prompts.`,
            actionType: 'open_selection_picker',
            actionLabel: 'Swap Prompts',
            createdAt: sub.next_selection_change_at || nowIso
          });
        }
      }

      if (sub.plan_tier === 'free' && sub.plan_status !== 'paused') {
        const trialUsed = Number(sub.free_trial_used) || 0;
        const trialCycle = Number(sub.free_trial_cycle) || 0;
        if (trialUsed >= 5) {
          notifications.push({
            id: `trial-complete-${trialCycle}`,
            category: 'trial',
            tone: 'warning',
            title: 'Free Trial Complete (5/5 Used)',
            message: 'All 5 ad-supported prompts used. Choose Starter (₹29), Creator (₹49), Artist (₹59), or Pro Elite (₹79).',
            actionType: 'open_plans',
            actionLabel: 'View Plans',
            createdAt: sub.last_active_at || nowIso
          });
        } else if (sub.free_trial_allotted_at) {
          notifications.push({
            id: `trial-allotted-${trialCycle}`,
            category: 'trial',
            tone: 'gold',
            title: `${5 - trialUsed} Free Trial Prompts Ready`,
            message: 'Studio Admin allotted a fresh 5-prompt Free Trial. Watch a 21s showcase ad to unlock any prompt.',
            actionType: 'explore_home',
            actionLabel: 'Browse Prompts',
            createdAt: sub.free_trial_allotted_at
          });
        }
      }

      if (sub.admin_note && String(sub.admin_note).trim()) {
        const noteClean = cleanPlainStudioText(sub.admin_note, '', 200);
        if (noteClean) {
          notifications.push({
            id: `admin-note-${shortNotificationHash(noteClean)}`,
            category: 'admin_note',
            tone: 'info',
            title: 'Message from Studio Admin',
            message: noteClean,
            actionType: 'open_plans',
            actionLabel: 'Open Account',
            createdAt: sub.approved_at || sub.last_active_at || nowIso
          });
        }
      }
    }

    const customNotices = normalizeCustomNotificationsList(currentMeta.customNotifications);
    for (const notice of customNotices) {
      const actionMeta = resolveNotificationActionMeta(notice.actionType);
      notifications.push({
        id: notice.id,
        category: 'custom_notice',
        tone: notice.tone,
        title: notice.title,
        message: notice.message,
        actionType: actionMeta.actionType,
        actionLabel: actionMeta.actionLabel,
        createdAt: notice.createdAt
      });
    }

    const announcements = normalizeAnnouncementsList(adminDir.announcements);
    for (const ann of announcements) {
      const actionMeta = resolveNotificationActionMeta(ann.actionType);
      notifications.push({
        id: ann.id,
        category: 'announcement',
        tone: ann.tone,
        title: ann.title,
        message: ann.message,
        actionType: actionMeta.actionType,
        actionLabel: actionMeta.actionLabel,
        createdAt: ann.createdAt
      });
    }

    notifications.sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));

    const enriched = notifications.map(item => ({
      ...item,
      read: readSet.has(item.id)
    }));
    const unreadCount = enriched.filter(item => !item.read).length;

    sendJson(res, 200, {
      ok: true,
      notifications: enriched,
      unreadCount
    }, { 'Cache-Control': 'no-store' });
    return true;
  }

  // 17. Mark Notifications Read (Authenticated Clerk user)
  if (pathname === '/api/notifications/read' && method === 'POST') {
    const body = await readJsonBody(req);
    const currentMeta = (auth.user.public_metadata && typeof auth.user.public_metadata === 'object')
      ? { ...auth.user.public_metadata }
      : {};
    const existingRead = sanitizeReadNotificationIds(currentMeta.readNotificationIds);
    const nextSet = new Set(existingRead);

    if (Array.isArray(body.ids)) {
      for (const rawId of body.ids) {
        const clean = String(rawId || '').trim();
        if (/^[a-zA-Z0-9_.:-]{2,80}$/.test(clean)) nextSet.add(clean);
      }
    }
    if (typeof body.id === 'string') {
      const clean = body.id.trim();
      if (/^[a-zA-Z0-9_.:-]{2,80}$/.test(clean)) nextSet.add(clean);
    }

    const mergedRead = Array.from(nextSet).slice(-80);
    const clerkPatch = await clerkRequest(`/users/${encodeURIComponent(auth.user.id)}/metadata`, {
      method: 'PATCH',
      body: JSON.stringify({
        public_metadata: {
          ...currentMeta,
          readNotificationIds: mergedRead
        }
      })
    });

    if (!clerkPatch.ok) {
      sendJson(res, 500, { ok: false, error: 'Failed to save read notification state' });
      return true;
    }

    sendJson(res, 200, {
      ok: true,
      readIds: mergedRead
    });
    return true;
  }

  sendJson(res, 404, { ok: false, error: 'API route not found' });
  return true;
}
