const SQUARE = 'christmas-town-square';
const MAX_WISHES = 500;
const ornaments = ['bauble_red', 'bauble_gold', 'bauble_green', 'star', 'heart', 'bell'];
const themes = ['starlight', 'aurora', 'warmnight'];
const now = () => new Date().toISOString();
const fail = (status, detail) => { throw Object.assign(new Error(detail), { status }); };
const random = size => crypto.getRandomValues(new Uint8Array(size));
const hex = bytes => [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
const token = size => btoa(String.fromCharCode(...random(size))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const digest = async value => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
function sameHash(left, right) {
  if (left.length !== right.length) return false;
  let different = 0;
  for (let i = 0; i < left.length; i++) different |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return different === 0;
}
function text(value, max, label, { optional = false, fallback = '' } = {}) {
  if (value === undefined && optional) return fallback;
  if (typeof value !== 'string' || Array.from(value).length > max) fail(422, `${label} không hợp lệ (tối đa ${max} ký tự).`);
  const cleaned = value.trim();
  if (!cleaned && !optional) fail(422, `Vui lòng nhập ${label.toLowerCase()}.`);
  return cleaned || fallback;
}
async function body(request) {
  if (Number(request.headers.get('content-length')) > 8192) fail(413, 'Nội dung gửi quá dài.');
  const raw = await request.text();
  if (raw.length > 8192) fail(413, 'Nội dung gửi quá dài.');
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail(422, 'Biểu mẫu không hợp lệ.');
    return value;
  } catch (error) { if (error.status) throw error; fail(422, 'Biểu mẫu không hợp lệ.'); }
}
const headers = {
  'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Tree-Owner',
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
async function getTree(db, slug) {
  const tree = await db.prepare('SELECT * FROM trees WHERE slug = ?').bind(slug).first();
  if (!tree) fail(404, 'Không tìm thấy cây thông này.');
  return tree;
}
async function publicTree(db, tree, ownerToken) {
  const isPublic = tree.slug === SQUARE;
  const isOwner = Boolean(ownerToken) && sameHash(await digest(ownerToken), tree.owner_token_hash);
  const isUnlocked = Date.now() >= Date.parse(tree.unlock_at);
  const { results } = await db.prepare('SELECT * FROM wishes WHERE tree_slug = ? ORDER BY slot').bind(tree.slug).all();
  return {
    slug: tree.slug, owner_name: tree.owner_name, theme: tree.theme, unlock_at: tree.unlock_at,
    created_at: tree.created_at, server_time: now(), is_owner: isOwner, is_public: isPublic,
    is_unlocked: isUnlocked, wish_count: results.length, max_wishes: MAX_WISHES,
    wishes: results.map(row => ({ id: row.id, sender_name: row.sender_name, ornament_type: row.ornament_type,
      slot: row.slot, created_at: row.created_at, message: isPublic || (isOwner && isUnlocked) ? row.message : null })),
  };
}
async function square(db) {
  await db.prepare('INSERT OR IGNORE INTO trees VALUES (?, ?, ?, ?, ?, ?)').bind(
    SQUARE, 'Quảng trường Giáng sinh', await digest(token(32)), 'starlight', '2020-01-01T00:00:00+00:00', now(),
  ).run();
  return publicTree(db, await getTree(db, SQUARE));
}
async function createTree(db, input) {
  const ownerName = text(input.owner_name, 40, 'Tên chủ cây');
  const theme = input.theme === undefined ? 'starlight' : input.theme;
  if (!themes.includes(theme)) fail(422, 'Không khí cây thông không hợp lệ.');
  const unlockAt = input.unlock_at, unlockTime = Date.parse(unlockAt);
  if (typeof unlockAt !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/i.test(unlockAt) || !Number.isFinite(unlockTime)) fail(422, 'Ngày mở thư phải có múi giờ.');
  if (unlockTime <= Date.now()) fail(422, 'Hãy chọn thời điểm mở thư trong tương lai.');
  if (unlockTime > Date.now() + 366 * 2 * 86400000) fail(422, 'Ngày mở thư phải nằm trong hai năm tới.');
  const ownerToken = token(32), slug = token(8).toLowerCase();
  await db.prepare('INSERT INTO trees VALUES (?, ?, ?, ?, ?, ?)').bind(
    slug, ownerName, await digest(ownerToken), theme, new Date(unlockTime).toISOString(), now(),
  ).run();
  return { ...await publicTree(db, await getTree(db, slug), ownerToken), owner_token: ownerToken };
}
function sameWish(wish, sender, ornament, message) {
  if (wish.sender_name !== sender || wish.ornament_type !== ornament || wish.message !== message) {
    fail(409, 'Lần gửi này đã được dùng. Hãy mở lại biểu mẫu để gửi lời chúc mới.');
  }
  return { status: 'created', wish_id: wish.id };
}
async function addWish(db, slug, input) {
  const sender = text(input.sender_name, 32, 'Tên người gửi', { optional: true, fallback: 'Người gửi bí mật' });
  const message = text(input.message, 500, 'Lời chúc');
  const ornament = input.ornament_type === undefined ? 'bauble_red' : input.ornament_type;
  if (!ornaments.includes(ornament)) fail(422, 'Món trang trí không hợp lệ.');
  const nonce = input.client_nonce ?? null;
  if (nonce !== null && (typeof nonce !== 'string' || nonce.length < 8 || nonce.length > 80)) fail(422, 'Mã lần gửi không hợp lệ.');
  await getTree(db, slug);
  const previous = () => db.prepare('SELECT * FROM wishes WHERE tree_slug = ? AND client_nonce = ?').bind(slug, nonce).first();
  if (nonce) { const existing = await previous(); if (existing) return sameWish(existing, sender, ornament, message); }
  const wishId = hex(random(12));
  // Slot và giới hạn được tính trong cùng một câu lệnh ghi, tránh trùng khi gửi đồng thời.
  const result = await db.prepare(`INSERT OR IGNORE INTO wishes
    (id, tree_slug, sender_name, ornament_type, message, slot, created_at, client_nonce)
    SELECT ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(slot), -1) + 1 FROM wishes WHERE tree_slug = ?), ?, ?
    FROM trees WHERE slug = ? AND (SELECT COUNT(*) FROM wishes WHERE tree_slug = ?) < ?`)
    .bind(wishId, slug, sender, ornament, message, slug, now(), nonce, slug, slug, MAX_WISHES).run();
  if (!result.meta.changes) {
    if (nonce) { const existing = await previous(); if (existing) return sameWish(existing, sender, ornament, message); }
    fail(409, 'Cây đã nhận đủ 500 lời chúc.');
  }
  return { status: 'created', wish_id: wishId };
}
export async function api(request, env) {
  const path = new URL(request.url).pathname, method = request.method;
  if (method === 'OPTIONS') return new Response(null, { status: 200, headers });
  try {
    const db = env.DB;
    if (!db) fail(503, 'Cơ sở dữ liệu chưa sẵn sàng.');
    const ownerToken = request.headers.get('X-Tree-Owner');
    if (ownerToken?.length > 200) fail(422, 'Mã quản lý không hợp lệ.');
    if (method === 'GET' && path === '/api/health') {
      await db.prepare('SELECT COUNT(*) AS count FROM trees').first();
      return json({ status: 'ok', service: 'christmas-tree-3d-backend', storage: 'cloudflare-d1' });
    }
    if (method === 'GET' && path === '/api/square-tree') return json(await square(db));
    if (method === 'POST' && path === '/api/trees') return json(await createTree(db, await body(request)), 201);
    const match = path.match(/^\/api\/trees\/([^/]+)(\/wishes)?$/);
    if (match) {
      const slug = decodeURIComponent(match[1]);
      if (method === 'GET' && !match[2]) return json(await publicTree(db, await getTree(db, slug), ownerToken));
      if (method === 'POST' && match[2]) return json(await addWish(db, slug, await body(request)), 201);
    }
    return json({ detail: 'Không tìm thấy địa chỉ này.' }, 404);
  } catch (error) {
    if (!error.status) console.error('Christmas API failed:', error.message);
    return json({ detail: error.status ? error.message : 'Chưa xử lý được yêu cầu. Bạn thử lại nhé.' }, error.status || 500);
  }
}
