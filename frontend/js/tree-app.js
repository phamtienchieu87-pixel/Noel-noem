import { ORNAMENTS, treeRequest, publicTreeLink, localDateInput,
  defaultUnlockDate, newWishNonce, createOrnamentIcon } from './tree-client.js';

const STORAGE_KEY = 'noel-owned-trees-v1';
const DEVICE_STATE_KEY = 'noel-device-state-v1';
const SQUARE_TREE = 'christmas-town-square';
const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

export function mountTreeExperience({ onTreeChange }) {
  return new TreeExperience(onTreeChange);
}

class TreeExperience {
  constructor(onTreeChange) {
    this.onTreeChange = onTreeChange;
    this.tree = null;
    this.slug = null;
    this.generation = 0;
    this.serverOffset = 0;
    this.loading = false;
    this.dockOpen = false;
    this.lastUnlockCheck = 0;
    this.pending = new Set();
    this.owned = {};
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) this.owned = saved;
    } catch { /* Mã vẫn dùng được trong phiên hiện tại. */ }
    this.deviceState = null;
    try {
      const saved = JSON.parse(localStorage.getItem(DEVICE_STATE_KEY) || 'null');
      if (saved && (saved.slug === null || (typeof saved.slug === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(saved.slug)))) {
        this.deviceState = { slug: saved.slug, dockOpen: saved.dockOpen === true };
      }
    } catch { /* Vẫn mở cây bằng link nếu bộ nhớ trình duyệt không khả dụng. */ }
    this.root = document.getElementById('tree-experience');
    this.bindUI();
    this.enableTownFlow();
    this.routeFromURL();
    this.timer = setInterval(() => {
      this.updateCountdown();
      if (this.tree && !document.hidden && Date.now() - this.lastFetch > 15000) this.refresh();
    }, 1000);
  }

  element(id) { return document.getElementById(id); }
  isDialogOpen() { return Boolean(document.querySelector('.tree-dialog[open]')); }
  setFlightMode(mode) { this.root.hidden = mode !== 'free' && mode !== 'walk'; this.root.dataset.mode = mode; }

  enableTownFlow() {
    this.townFlow = true; this.root.dataset.townFlow = 'true';
  }
  setSenderProfile(profile) { this.senderName = profile?.name || ''; }
  async composeFromTree() {
    if (!this.tree) await this.refresh();
    if (this.tree) this.openDecorate();
    else this.notice('Chưa tải được cây thông. Bạn thử bấm lại cây nhé.', true);
  }

  setDockOpen(open, focus = false) {
    this.dockOpen = Boolean(open);
    const active = Boolean(this.tree);
    this.element('tree-dock').hidden = !active || !this.dockOpen;
    this.element('tree-dock-toggle').hidden = !active || this.dockOpen;
    this.element('tree-dock-toggle').setAttribute('aria-expanded', String(this.dockOpen));
    this.root.dataset.dockOpen = String(this.dockOpen);
    if (active) this.saveDeviceState(this.slug, this.dockOpen);
    if (active && focus) this.element(this.dockOpen ? 'decorate-button' : 'tree-dock-toggle').focus();
  }

  saveDeviceState(slug, dockOpen = false) {
    this.deviceState = { slug, dockOpen };
    try { localStorage.setItem(DEVICE_STATE_KEY, JSON.stringify(this.deviceState)); }
    catch { /* Không chặn việc sử dụng cây trong phiên hiện tại. */ }
  }

  saveOwner(tree, token) {
    this.owned[tree.slug] = { slug: tree.slug, owner_name: tree.owner_name, owner_token: token };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.owned)); return true; }
    catch { return false; }
  }

  notice(message, retry = false) {
    clearTimeout(this.noticeTimer);
    this.element('tree-notice-text').textContent = message;
    this.element('tree-retry-button').hidden = !retry;
    this.element('tree-notice').hidden = false;
    const dialog = document.querySelector('.tree-dialog[open]');
    if (dialog) {
      let status = dialog.querySelector('.tree-dialog-notice');
      if (!status) {
        status = document.createElement('p'); status.className = 'tree-small tree-dialog-notice';
        status.setAttribute('role', 'status'); dialog.append(status);
      }
      status.textContent = message;
    }
    if (!retry) this.noticeTimer = setTimeout(() => { this.element('tree-notice').hidden = true; }, 5500);
  }

  openDialog(id) {
    for (const dialog of document.querySelectorAll('.tree-dialog[open]')) dialog.close();
    this.element(id).querySelector('.tree-dialog-notice')?.remove();
    this.element(id).showModal();
  }

  async runForm(form, action) {
    if (this.pending.has(form)) return;
    this.pending.add(form);
    const button = form.querySelector('button[type="submit"]');
    const error = form.querySelector('[data-form-error]');
    const label = button.textContent;
    error.hidden = true;
    button.disabled = true;
    button.textContent = 'Đang gửi…';
    try { await action(); }
    catch (issue) { error.textContent = issue.message; error.hidden = false; }
    finally { this.pending.delete(form); button.disabled = false; button.textContent = label; }
  }

  bindUI() {
    const create = () => {
      const input = this.element('tree-unlock-input');
      input.min = localDateInput(new Date(Date.now() + 60000));
      if (!input.value || new Date(input.value) <= new Date()) input.value = localDateInput(defaultUnlockDate());
      this.openDialog('create-tree-dialog');
    };
    for (const id of ['welcome-create-button', 'nav-create-button']) this.element(id).addEventListener('click', create);
    this.element('tree-home-button').addEventListener('click', () => this.navigate(SQUARE_TREE));
    this.element('tree-retry-button').addEventListener('click', () => this.refresh());
    this.element('decorate-button').addEventListener('click', () => this.openDecorate());
    this.element('tree-dock-toggle').addEventListener('click', () => this.setDockOpen(true, true));
    this.element('tree-dock-close').addEventListener('click', () => this.setDockOpen(false, true));
    this.element('share-tree-button').addEventListener('click', () => this.openShare());
    this.element('open-letters-button').addEventListener('click', () => this.openLetters());
    this.element('my-trees-button').addEventListener('click', () => this.openMyTrees());
    this.element('compose-view-letters')?.addEventListener('click', () => this.openLetters());
    this.element('compose-share-tree')?.addEventListener('click', () => this.openShare());
    window.addEventListener('popstate', () => this.routeFromURL());
    for (const button of document.querySelectorAll('[data-close-dialog]')) {
      button.addEventListener('click', () => button.closest('dialog').close());
    }
    for (const dialog of document.querySelectorAll('.tree-dialog')) {
      dialog.addEventListener('click', (event) => {
        if (event.target !== dialog || (dialog.id === 'character-dialog' && this.element('character-close').hidden)) return;
        const box = dialog.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
      });
    }
    const options = this.element('ornament-options');
    ORNAMENTS.forEach((ornament, index) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio'; input.name = 'ornament_type'; input.value = ornament.type;
      input.checked = input.defaultChecked = index === 0;
      const contents = document.createElement('span');
      const icon = createOrnamentIcon(ornament.type);
      const title = document.createElement('span'); title.textContent = ornament.label;
      contents.append(icon, title); label.append(input, contents); options.append(label);
    });
    this.element('create-tree-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      this.runForm(form, async () => {
        const values = new FormData(form);
        const result = await treeRequest('/trees', { method: 'POST', body: {
          owner_name: values.get('owner_name').trim(), theme: values.get('theme'),
          unlock_at: new Date(values.get('unlock_at')).toISOString(),
        } });
        const saved = this.saveOwner(result, result.owner_token);
        this.element('create-tree-dialog').close();
        this.navigate(result.slug, result);
        this.openShare();
        if (!saved) this.notice('Trình duyệt chưa lưu được quyền chủ cây. Hãy sao chép mã quản lý riêng để giữ cây của bạn.');
      });
    });
    const wishForm = this.element('decorate-form');
    wishForm.elements.message.addEventListener('input', () => {
      this.element('wish-character-count').textContent = `${wishForm.elements.message.value.length} / 500`;
    });
    wishForm.elements.anonymous.addEventListener('change', () => {
      wishForm.elements.sender_name.disabled = wishForm.elements.anonymous.checked;
    });
    wishForm.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!this.tree) return;
      const slug = this.tree.slug;
      this.runForm(wishForm, async () => {
        const values = new FormData(wishForm);
        await treeRequest(`/trees/${encodeURIComponent(slug)}/wishes`, { method: 'POST', body: {
          sender_name: values.has('anonymous') ? 'Người gửi bí mật' : values.get('sender_name')?.trim(),
          ornament_type: values.get('ornament_type'), message: values.get('message').trim(),
          client_nonce: this.wishNonce,
        } });
        this.element('decorate-dialog').close();
        wishForm.reset(); wishForm.elements.sender_name.disabled = false;
        this.element('wish-character-count').textContent = '0 / 500';
        this.notice('Đã treo lời chúc của bạn lên cây. Cảm ơn một điều ấm áp!');
        if (this.slug === slug) await this.refresh(true);
      });
    });
    this.element('copy-tree-link').addEventListener('click', () => this.copy(publicTreeLink(this.tree.slug), 'Đã sao chép link cây. Gửi cho một người bạn nhé!'));
    this.element('copy-owner-code').addEventListener('click', () => {
      this.copy(this.owned[this.tree.slug]?.owner_token, 'Đã sao chép mã quản lý riêng. Hãy giữ mã ở nơi chỉ bạn biết.');
    });
    this.element('restore-tree-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      this.runForm(form, async () => {
        const values = new FormData(form);
        const slug = new URL(values.get('tree_link').trim(), window.location.href).searchParams.get('tree');
        if (!slug) throw new Error('Link cây chưa đúng. Hãy dán đầy đủ link cây thông.');
        const token = values.get('owner_token').trim();
        const result = await treeRequest(`/trees/${encodeURIComponent(slug)}`, { ownerToken: token });
        if (!result.is_owner) throw new Error('Mã quản lý chưa đúng với cây này.');
        const saved = this.saveOwner(result, token);
        this.element('my-trees-dialog').close();
        this.navigate(slug, result);
        form.reset();
        this.notice(saved ? 'Đã khôi phục cây của bạn.' : 'Đã mở cây trong phiên này. Trình duyệt chưa lưu được mã quản lý.');
      });
    });
  }

  routeFromURL() {
    const url = new URL(window.location.href);
    const slug = url.searchParams.get('tree');
    this.setRoute(slug || SQUARE_TREE);
  }
  navigate(slug, data = null) {
    const url = new URL(window.location.href);
    url.search = ''; url.hash = '';
    if (slug) url.searchParams.set('tree', slug);
    history.pushState(null, '', url);
    this.setRoute(slug, data);
  }
  setRoute(slug, data = null) {
    for (const dialog of document.querySelectorAll('.tree-dialog[open]')) dialog.close();
    clearTimeout(this.noticeTimer);
    this.generation++;
    this.slug = slug;
    this.tree = null;
    this.loading = false;
    this.element('tree-welcome').hidden = Boolean(slug);
    this.element('tree-identity').hidden = true;
    this.element('tree-dock').hidden = true;
    this.dockOpen = this.deviceState?.slug === slug && this.deviceState.dockOpen;
    this.element('tree-dock-toggle').hidden = true;
    this.element('tree-notice').hidden = true;
    this.onTreeChange(null);
    if (!slug) this.saveDeviceState(null);
    if (data) this.renderTree(data);
    else if (slug) this.refresh();
  }
  async refresh(force = false) {
    if (!this.slug || (this.loading && !force)) return;
    if (force) this.generation++;
    this.loading = true;
    this.lastFetch = Date.now();
    const generation = this.generation;
    const slug = this.slug;
    try {
      const data = await treeRequest(slug === SQUARE_TREE ? '/square-tree' : `/trees/${encodeURIComponent(slug)}`, {
        ownerToken: this.owned[slug]?.owner_token,
      });
      if (generation !== this.generation) return;
      this.renderTree(data);
      if (!this.element('tree-retry-button').hidden) this.element('tree-notice').hidden = true;
    } catch (error) {
      if (generation === this.generation) this.notice(error.message, true);
    } finally { if (generation === this.generation) this.loading = false; }
  }
  renderTree(tree) {
    this.tree = tree;
    this.lastFetch = Date.now();
    this.serverOffset = Date.parse(tree.server_time) - Date.now();
    this.element('tree-welcome').hidden = true;
    this.element('tree-identity').hidden = false;
    this.setDockOpen(this.dockOpen);
    this.element('tree-owner-name').textContent = tree.owner_name;
    this.element('tree-wish-count').textContent = `${tree.wish_count} lời chúc đang ở đây`;
    this.element('tree-owner-badge').hidden = !tree.is_owner;
    this.element('tree-letter-count').textContent = tree.wish_count;
    this.element('tree-toggle-count').textContent = tree.wish_count;
    this.element('tree-empty-note').hidden = tree.wish_count > 0;
    this.element('decorate-button').disabled = tree.wish_count >= tree.max_wishes;
    this.onTreeChange(tree);
    this.updateCountdown();
    if (this.element('letters-dialog').open) this.renderLetters();
    if (this.element('read-wish-dialog').open && this.openWishId) this.renderWish(this.openWishId);
  }
  updateCountdown() {
    if (!this.tree) return;
    const tree = this.tree;
    const remaining = Math.max(0, Date.parse(tree.unlock_at) - (Date.now() + this.serverOffset));
    const seconds = Math.floor(remaining / 1000);
    this.element('tree-unlock-label').textContent = tree.is_unlocked
      ? tree.is_owner ? 'Đã đến ngày mở những lời thương' : 'Cây đã đến ngày mở thư'
      : 'Ngày hẹn mở những lời thương';
    this.element('tree-countdown-value').textContent = tree.is_unlocked
      ? tree.is_owner ? 'Mở hộp thư của bạn nhé ✦' : 'Nội dung dành riêng cho chủ cây'
      : `${Math.floor(seconds / 86400)} ngày · ${String(Math.floor(seconds / 3600) % 24).padStart(2, '0')}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    if (!tree.is_unlocked && remaining === 0 && Date.now() - this.lastUnlockCheck > 5000) {
      this.lastUnlockCheck = Date.now(); this.refresh();
    }
  }
  openDecorate() {
    if (!this.tree) return;
    this.wishNonce = newWishNonce();
    this.element('decorate-recipient').textContent = this.tree.is_public ? 'Một lời chúc của bạn, một món quà trên cây chung.' : `Dành cho cây thông của ${this.tree.owner_name}.`;
    this.element('wish-privacy-note').textContent = this.tree.is_public
      ? 'Lời chúc sẽ được công khai trên cây ở quảng trường.'
      : `Chỉ chủ cây đọc được lời nhắn, từ ${dateFormat.format(new Date(this.tree.unlock_at))}.`;
    const form = this.element('decorate-form');
    if (!form.elements.sender_name.value) form.elements.sender_name.value = this.senderName || '';
    this.element('decorate-form').querySelector('[data-form-error]').hidden = true;
    this.openDialog('decorate-dialog');
  }
  openShare() {
    if (!this.tree) return;
    this.element('public-tree-link').value = publicTreeLink(this.tree.slug);
    this.element('owner-access-details').hidden = !this.tree.is_owner;
    this.element('tree-owner-code').value = this.tree.is_owner ? this.owned[this.tree.slug]?.owner_token || '' : '';
    this.element('local-sharing-note').hidden = !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
    this.openDialog('share-tree-dialog');
  }
  async copy(value, message) {
    try {
      if (!value) return;
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
      else {
        const input = document.createElement('textarea'); input.value = value;
        input.style.position = 'fixed'; input.style.left = '-9999px';
        (document.querySelector('.tree-dialog[open]') || document.body).append(input);
        input.select();
        const copied = document.execCommand('copy'); input.remove();
        if (!copied) throw new Error('copy');
      }
      this.notice(message);
    } catch { this.notice('Chưa sao chép tự động được. Bạn có thể chọn và sao chép nội dung trong ô.'); }
  }
  openLetters() {
    if (!this.tree) return;
    this.renderLetters();
    this.openDialog('letters-dialog');
  }
  renderLetters() {
    const tree = this.tree;
    this.element('letters-description').textContent = tree.is_public ? 'Những lời thương mọi người đã gửi lên cây ở quảng trường.' : tree.is_owner && tree.is_unlocked
      ? 'Chạm vào từng món quà để đọc lời nhắn dành cho bạn.'
      : `Bạn có thể xem ai đã ghé qua. Chỉ chủ cây được đọc nội dung từ ${dateFormat.format(new Date(tree.unlock_at))}.`;
    const list = this.element('letters-list'); list.replaceChildren();
    if (!tree.wishes.length) {
      this.emptyState(list, 'Chưa có lời chúc nào. Một chiếc link gửi đi có thể mang về điều bất ngờ.');
    }
    [...tree.wishes].reverse().forEach((wish) => {
      list.append(this.card(this.ornament(wish).type, wish.sender_name,
        dateFormat.format(new Date(wish.created_at)), wish.message === null ? 'Giữ kín' : 'Mở thư', () => this.openWish(wish.id)));
    });
  }
  ornament(wish) { return ORNAMENTS.find((item) => item.type === wish.ornament_type) || ORNAMENTS[0]; }
  openWish(id) {
    if (!this.tree) return;
    this.openWishId = id;
    if (!this.renderWish(id)) return;
    this.openDialog('read-wish-dialog');
  }
  renderWish(id) {
    const wish = this.tree.wishes.find((item) => item.id === id);
    if (!wish) return false;
    this.element('read-wish-symbol').replaceChildren(createOrnamentIcon(this.ornament(wish).type));
    this.element('read-wish-dialog').dataset.sealed = String(wish.message === null);
    this.element('read-wish-title').textContent = `Từ ${wish.sender_name}`;
    this.element('read-wish-message').textContent = wish.message !== null ? wish.message
      : this.tree.is_owner
        ? `Lời nhắn đang được giữ kín đến ${dateFormat.format(new Date(this.tree.unlock_at))}. Một điều ấm áp đang chờ bạn.`
        : 'Món quà này có một lời nhắn dành riêng cho chủ cây. Bạn cũng có thể treo một lời chúc của mình lên đây.';
    this.element('read-wish-date').textContent = `Đã ghé qua lúc ${dateFormat.format(new Date(wish.created_at))}`;
    return true;
  }
  card(type, title, subtitle, status, action) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'tree-letter-card';
    button.dataset.ornament = type;
    button.dataset.state = status === 'Giữ kín' ? 'sealed' : 'open';
    const icon = document.createElement('span'); icon.className = 'tree-letter-card__symbol'; icon.append(createOrnamentIcon(type));
    const text = document.createElement('span'); text.className = 'tree-letter-card__text';
    const heading = document.createElement('strong'); heading.textContent = title;
    const detail = document.createElement('small'); detail.textContent = subtitle; text.append(heading, detail);
    const badge = document.createElement('span'); badge.className = 'tree-letter-card__status'; badge.textContent = status;
    button.append(icon, text, badge); button.addEventListener('click', action); return button;
  }
  emptyState(parent, description) {
    const empty = document.createElement('div'); empty.className = 'tree-empty-state';
    const caption = document.createElement('p'); caption.className = 'tree-small'; caption.textContent = description;
    empty.append(createOrnamentIcon('tree'), caption); parent.append(empty);
  }
  openMyTrees() {
    const list = this.element('my-trees-list'); list.replaceChildren();
    const owned = Object.values(this.owned).filter((tree) => tree?.slug && tree?.owner_token);
    if (!owned.length) {
      this.emptyState(list, 'Chưa có cây nào được lưu trên trình duyệt này. Tạo một cây mới hoặc khôi phục bằng mã quản lý riêng.');
    }
    owned.forEach((tree) => list.append(this.card('tree', tree.owner_name, 'Cây được lưu trên trình duyệt này', 'Mở cây', () => {
      this.element('my-trees-dialog').close(); this.navigate(tree.slug);
    })));
    this.openDialog('my-trees-dialog');
  }
}
