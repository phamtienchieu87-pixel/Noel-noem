export const ORNAMENTS = [
  { type: 'bauble_red', symbol: '🔴', label: 'Châu đỏ' },
  { type: 'bauble_gold', symbol: '🟡', label: 'Châu vàng' },
  { type: 'bauble_green', symbol: '🟢', label: 'Châu xanh' },
  { type: 'star', symbol: '⭐', label: 'Ngôi sao' },
  { type: 'heart', symbol: '❤️', label: 'Trái tim' },
  { type: 'bell', symbol: '🔔', label: 'Chuông nhỏ' },
];

export function createOrnamentIcon(type) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('tree-ornament-icon');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  const symbol = type === 'tree' ? 'ui-pine'
    : ORNAMENTS.some((item) => item.type === type) ? `ornament-${type}` : 'ornament-bauble_red';
  use.setAttribute('href', `#${symbol}`);
  svg.append(use);
  return svg;
}

export function apiBaseURL() {
  const configured = document.querySelector('meta[name="api-base"]')?.content.trim();
  if (configured) return configured.replace(/\/$/, '');
  const url = new URL(window.location.href);
  // Server tĩnh khi phát triển dùng 5500; bản deploy gọi API tại cùng địa chỉ HTTPS.
  if (['5500', '5501'].includes(url.port)) url.port = '8000';
  url.pathname = '/api';
  url.search = '';
  url.hash = '';
  return url.href.replace(/\/$/, '');
}

export async function treeRequest(path, { method = 'GET', body, ownerToken } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (ownerToken) headers['X-Tree-Owner'] = ownerToken;
    const response = await fetch(`${apiBaseURL()}${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal, cache: 'no-store',
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = Array.isArray(result.detail)
        ? result.detail.map((error) => error.msg.replace(/^Value error, /, '')).join(' ')
        : result.detail;
      throw new Error(detail || 'Chưa thể hoàn tất thao tác. Bạn thử lại nhé.');
    }
    return result;
  } catch (error) {
    if (error.name === 'AbortError' || error instanceof TypeError) {
      throw new Error('Chưa kết nối được với cây thông. Kiểm tra kết nối và thử lại nhé.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function publicTreeLink(slug) {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('tree', slug);
  return url.href;
}

export function localDateInput(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export function defaultUnlockDate(now = new Date()) {
  const christmas = new Date(now.getFullYear(), 11, 25, 0, 0);
  if (christmas <= now) christmas.setFullYear(christmas.getFullYear() + 1);
  return christmas;
}

export function newWishNonce() {
  return globalThis.crypto?.randomUUID?.()
    || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
