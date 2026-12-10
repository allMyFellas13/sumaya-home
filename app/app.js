// Sumaya Home · Telegram Mini App для каталога. Работает с телефона: список, добавить, изменить, «сдано», предпросмотр.
// Все данные через сервер (worker/worker.js). Без Telegram (обычный браузер) только демо на localhost.
(() => {
  const tg = window.Telegram && window.Telegram.WebApp;
  const CFG = window.SUMAYA_APP;
  const DEMO = !(tg && tg.initData) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const $app = document.getElementById('app');
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const LOC = { 'Алмазар': 'Алмазаре', 'Бектемир': 'Бектемире', 'Мирабад': 'Мирабаде', 'Мирзо-Улугбек': 'Мирзо-Улугбеке', 'Сергели': 'Сергели', 'Учтепа': 'Учтепе', 'Чиланзар': 'Чиланзаре', 'Шайхантахур': 'Шайхантахуре', 'Юнусабад': 'Юнусабаде', 'Яккасарай': 'Яккасарае', 'Янгихаёт': 'Янгихаёте', 'Яшнабад': 'Яшнабаде' };
  const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
  const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

  // те же подписи, что на сайте (build.js)
  const money = (n) => `${Number(n).toLocaleString('ru-RU')} $`;
  const priceText = (l) => (l.price ? `${money(l.price)}${l.deal === 'rent' ? ' / мес' : ''}` : 'Цена по запросу');
  const kindText = (l) => (l.type === 'Квартира' && l.rooms ? `${l.rooms}-комн. квартира` : l.rooms && l.type !== 'Квартира' ? `${l.type}, ${l.rooms}-комн.` : l.type);
  const specLine = (l) => [kindText(l), l.area ? `${l.area} м²` : '', l.floor ? `${l.floor}${l.floors ? '/' + l.floors : ''} эт.` : ''].filter(Boolean).join(' · ');
  const placeLine = (l) => [l.district, l.address].filter(Boolean).join(', ');
  const fmtShort = (d) => (d ? new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const autoTitle = (f) => {
    const what = f.type === 'Квартира' ? (f.rooms ? `${f.rooms}-комнатная квартира` : 'Квартира') : f.type === 'Коммерческая' ? 'Коммерческое помещение' : f.type;
    return f.district ? `${what} в ${LOC[f.district] || f.district}` : what;
  };

  let S = { listings: [], site: CFG.site, districts: Object.keys(LOC), types: ['Квартира', 'Студия', 'Дом', 'Коммерческая'], tab: 'on', q: '' };

  // ---------- сервер ----------
  async function api(path, body, onProgress) {
    if (DEMO) return demoApi(path, body);
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open(body ? 'POST' : 'GET', CFG.api + path);
      x.setRequestHeader('X-Init-Data', tg.initData);
      if (body) x.setRequestHeader('Content-Type', 'application/json');
      if (onProgress) x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
      x.onload = () => {
        let j = {}; try { j = JSON.parse(x.responseText); } catch {}
        x.status < 400 ? resolve(j) : reject(new Error(j.error || 'Ошибка сервера, попробуйте ещё раз'));
      };
      x.onerror = () => reject(new Error('Нет связи. Проверьте интернет и попробуйте ещё раз'));
      x.send(body ? JSON.stringify(body) : null);
    });
  }
  async function demoApi(path, body) {
    if (path === '/api/listings') { const list = await fetch(CFG.base + '/app/demo-listings.json').then((r) => r.json()); return { listings: list, site: CFG.site, me: 'демо' }; }
    if (path === '/api/draft') {
      return new URLSearchParams(location.search).get('draft')
        ? { draft: { text: 'Чиланзар 2 квартал\nВторичка\n1/3/4\n28/30 м2\nЦена 500$\nОплата первый последний месяц проживания без депозита\nОриентир центр Гематологии\n+998947917879\nСалимахон', photos: [], src: '', id: '' } }
        : { draft: null };
    }
    await new Promise((r) => setTimeout(r, 600));
    if (path === '/api/save') return { ok: true, id: body.id || 'demo', url: '#', listing: { ...body.listing, id: body.id || 'demo', photos: [] } };
    if (path === '/api/archive') { const l = S.listings.find((x) => x.id === body.id); if (body.archived) l.archived = '2026-12-10'; else delete l.archived; return { ok: true, listing: l }; }
    throw new Error('демо');
  }

  // фото из репозитория: на сайте уже есть уменьшенная копия; если сайт ещё не пересобран, берём через сервер
  const thumbUrl = (name, w = 480) => `${S.site}/img/${name.replace(/\.\w+$/, '')}-${w}.jpg`;
  const blobCache = {};
  function fixImg(img) {
    const n = img.dataset.name; if (!n || img.dataset.fixed) return;
    img.dataset.fixed = '1';
    if (DEMO) { img.src = `${CFG.base}/img/${n.replace(/\.\w+$/, '')}-480.jpg`; return; }
    (blobCache[n] ||= fetch(`${CFG.api}/api/img?n=${encodeURIComponent(n)}`, { headers: { 'X-Init-Data': tg.initData } })
      .then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => URL.createObjectURL(b)))
      .then((u) => { img.src = u; }).catch(() => {});
  }
  document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG' && e.target.dataset.name) fixImg(e.target); }, true);
  const tgUrl = {};
  function tgPhotoUrl(f) {
    return (tgUrl[f] ||= DEMO ? Promise.resolve('') : fetch(`${CFG.api}/api/tgphoto?f=${encodeURIComponent(f)}`, { headers: { 'X-Init-Data': tg.initData } })
      .then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => URL.createObjectURL(b)));
  }

  // ---------- общее ----------
  const toast = (t, ms = 2600) => { const el = document.querySelector('.a-toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, ms); };
  const haptic = (k) => { try { k === 'ok' ? tg.HapticFeedback.notificationOccurred('success') : tg.HapticFeedback.impactOccurred('light'); } catch {} };
  const confirmAsk = (t) => new Promise((res) => (tg && tg.showConfirm && !DEMO ? tg.showConfirm(t, res) : res(confirm(t))));
  let backFn = null;
  function setBack(fn) {
    backFn = fn;
    if (!tg || !tg.BackButton) return;
    fn ? tg.BackButton.show() : tg.BackButton.hide();
  }
  if (tg && tg.BackButton) tg.BackButton.onClick(() => backFn && backFn());
  const scrollTop = () => window.scrollTo(0, 0);

  // Выпадающий список как на сайте (main.js): настоящий <select> остаётся источником значения
  let openDd = null;
  document.addEventListener('click', (e) => { if (openDd && !e.target.closest('.dd-menu, .dd-btn')) openDd.close(); });
  window.addEventListener('scroll', () => openDd && openDd.close(), { passive: true });
  function dropdown(sel) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'dd-btn'; btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
    const val = document.createElement('span'); btn.appendChild(val);
    const menu = document.createElement('ul'); menu.className = 'dd-menu'; menu.setAttribute('role', 'listbox'); menu.hidden = true;
    sel.classList.add('dd-native'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
    sel.after(btn); document.body.appendChild(menu);
    const sync = () => { const o = sel.options[sel.selectedIndex]; val.textContent = o ? o.text : ''; };
    const close = () => { if (menu.hidden) return; menu.classList.remove('in'); menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); openDd = null; };
    const open = () => {
      if (openDd) openDd.close();
      menu.innerHTML = [...sel.options].map((o, i) => `<li role="option" data-i="${i}" aria-selected="${i === sel.selectedIndex}">${esc(o.text)}</li>`).join('');
      menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
      const r = btn.getBoundingClientRect();
      menu.style.minWidth = `${r.width}px`; menu.style.left = `${Math.min(r.left, innerWidth - menu.offsetWidth - 8)}px`;
      const h = menu.offsetHeight, below = r.bottom + 6;
      menu.style.top = `${below + h > innerHeight - 8 && r.top - 6 - h > 8 ? r.top - 6 - h : below}px`;
      requestAnimationFrame(() => menu.classList.add('in'));
      openDd = api;
    };
    btn.addEventListener('click', () => (menu.hidden ? open() : close()));
    menu.addEventListener('click', (e) => {
      const li = e.target.closest('li'); if (!li) return;
      if (sel.selectedIndex !== +li.dataset.i) { sel.selectedIndex = +li.dataset.i; sel.dispatchEvent(new Event('change', { bubbles: true })); }
      sync(); close(); haptic();
    });
    const api = { close, sync, menu };
    sync();
    return api;
  }
  function clearMenus() { document.querySelectorAll('body > .dd-menu').forEach((m) => m.remove()); openDd = null; }

  // ---------- список ----------
  function listView() {
    clearMenus(); setBack(null);
    const on = S.listings.filter((l) => !l.archived), off = S.listings.filter((l) => l.archived);
    const src = S.tab === 'on' ? on : off;
    const q = S.q.trim().toLowerCase();
    const list = q ? src.filter((l) => [l.title, l.address, l.district, l.id, l.price, l.terms, l.description].join(' ').toLowerCase().includes(q)) : src;
    $app.innerHTML = `
<section class="a-top">
  <h1>Каталог</h1>
  <button class="btn a-add" data-act="new">${PLUS}<span>Добавить объект</span></button>
  <p class="a-hint">Или перешлите боту пост из канала: форма откроется уже заполненной.</p>
</section>
<div class="a-tabs" role="tablist">
  <button role="tab" aria-selected="${S.tab === 'on'}" data-tab="on">На сайте <span>${on.length}</span></button>
  <button role="tab" aria-selected="${S.tab === 'off'}" data-tab="off">Сдано и продано <span>${off.length}</span></button>
</div>
<label class="a-search"><span class="sr">Поиск</span><input type="search" placeholder="Поиск: район, адрес, цена" value="${esc(S.q)}" enterkeyhint="search"></label>
<ul class="a-list">${list.map(row).join('') || `<li class="a-empty">${q ? 'Ничего не нашлось' : S.tab === 'on' ? 'Объектов пока нет' : 'Архив пуст'}</li>`}</ul>`;
    const inp = $app.querySelector('.a-search input');
    inp.addEventListener('input', () => { S.q = inp.value; const pos = inp.selectionStart; listView(); const i2 = $app.querySelector('.a-search input'); i2.focus(); i2.setSelectionRange(pos, pos); });
  }
  function row(l) {
    const ph = l.photos && l.photos[0];
    return `<li class="a-row${l.archived ? ' is-off' : ''}">
  <button class="a-row-main" data-edit="${esc(l.id)}">
    <span class="a-thumb">${ph ? `<img src="${esc(thumbUrl(ph))}" data-name="${esc(ph)}" alt="" loading="lazy">` : ''}</span>
    <span class="a-row-txt">
      <b>${esc(priceText(l))}</b>
      <span>${esc(l.title)}</span>
      <span class="a-muted">${esc(specLine(l))}</span>
      <span class="a-muted">${l.archived ? `Снят ${esc(fmtShort(l.archived))}` : `Добавлен ${esc(fmtShort(l.added))}`}</span>
    </span>
  </button>
  <button class="btn btn-line btn-sm a-row-act" data-arch="${esc(l.id)}">${l.archived ? 'Вернуть на сайт' : l.deal === 'sale' ? 'Продано' : 'Сдано'}</button>
</li>`;
  }
  async function toggleArchive(id) {
    const l = S.listings.find((x) => x.id === id); if (!l) return;
    const on = !l.archived;
    const ok = await confirmAsk(on ? `«${l.title}» ${l.deal === 'sale' ? 'продан' : 'сдан'}? Объект пропадёт с сайта и останется в архиве.` : `Вернуть «${l.title}» на сайт?`);
    if (!ok) return;
    try {
      const r = await api('/api/archive', { id, archived: on });
      Object.assign(l, r.listing); if (!r.listing.archived) delete l.archived;
      haptic('ok'); toast(on ? 'Снят с сайта. Сайт обновится через 2–3 минуты' : 'Вернётся на сайт через 2–3 минуты');
      listView();
    } catch (e) { toast(e.message, 4000); }
  }

  // ---------- форма ----------
  let F = null; // {id, data, photos:[{name}|{tg,url}|{file,url}], titleTouched, src, srcId}
  function startForm(l, draft) {
    const d = l ? { ...l } : { deal: 'rent', type: 'Квартира' };
    F = { id: l ? l.id : '', data: d, photos: l ? (l.photos || []).map((name) => ({ name })) : [], titleTouched: !!l, src: '', srcId: '' };
    if (draft) {
      const p = window.parsePost(draft.text);
      Object.assign(d, Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== '')));
      F.photos = draft.photos.map((f) => ({ tg: f, url: '' }));
      F.src = draft.src; F.srcId = draft.id;
    }
    if (!F.titleTouched) d.title = autoTitle(d);
    formView();
  }
  const field = (name, label, input, hint) => `<div class="a-f a-f-${name}"><label for="f-${name}">${label}</label>${input}${hint ? `<p class="a-fhint">${hint}</p>` : ''}</div>`;
  const inp = (name, v, attrs = '') => `<input id="f-${name}" name="${name}" value="${esc(v ?? '')}" ${attrs}>`;
  const numInp = (name, v, ph = '') => inp(name, v, `inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="${ph}"`);
  function formView() {
    clearMenus(); scrollTop();
    const d = F.data;
    setBack(async () => { if (await confirmAsk('Выйти без сохранения?')) { F = null; listView(); } });
    const sel = (name, opts, v, empty) => `<select id="f-${name}" name="${name}">${empty ? `<option value="">${empty}</option>` : ''}${opts.map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    const rooms = [1, 2, 3, 4, 5, 6].map((n) => `<label class="a-chip"><input type="radio" name="rooms" value="${n}"${+d.rooms === n ? ' checked' : ''}><span>${n === 6 ? '6+' : n}</span></label>`).join('');
    $app.innerHTML = `
<section class="a-top a-top-form">
  <h1>${F.id ? 'Изменить объект' : 'Новый объект'}</h1>
  ${F.srcId || F.src ? `<p class="a-hint">Поля заполнены из поста. Проверьте каждое, особенно цену и район.</p>` : ''}
  ${F.id ? `<p class="a-hint">${d.archived ? 'Объект в архиве, на сайте не показывается.' : `На сайте: <a href="${esc(S.site)}/catalog/${esc(F.id)}/" target="_blank" rel="noopener">открыть страницу</a>`}</p>` : ''}
</section>
<form class="a-form" novalidate autocomplete="off">
  <div class="a-seg" role="radiogroup" aria-label="Сделка">
    <label><input type="radio" name="deal" value="rent"${d.deal !== 'sale' ? ' checked' : ''}><span>Аренда</span></label>
    <label><input type="radio" name="deal" value="sale"${d.deal === 'sale' ? ' checked' : ''}><span>Продажа</span></label>
  </div>

  <section class="a-fs"><h2 class="a-leg">Фото</h2>
    <div class="a-photos"></div>
    <label class="btn btn-line a-photo-add">${PLUS}<span>Добавить фото</span><input type="file" accept="image/*" multiple hidden></label>
    <p class="a-fhint">Можно выбрать сразу много. Первое фото будет на карточке в каталоге.</p>
  </section>

  <section class="a-fs"><h2 class="a-leg">Объект</h2>
    <div class="a-2">${field('type', 'Тип', sel('type', S.types, d.type))}${field('district', 'Район', sel('district', S.districts, d.district, 'Не указан'))}</div>
    <div class="a-f"><span class="a-lbl">Комнат</span><div class="a-chips">${rooms}<button type="button" class="a-chip-clear"${d.rooms ? '' : ' hidden'}>Не указано</button></div></div>
    ${field('address', 'Адрес или ориентир', inp('address', d.address, 'placeholder="ул. Абдуллы Кадыри, у метро…"'))}
    <div class="a-3">${field('floor', 'Этаж', numInp('floor', d.floor))}${field('floors', 'Этажей в доме', numInp('floors', d.floors))}${field('area', 'Площадь, м²', numInp('area', d.area))}</div>
  </section>

  <section class="a-fs"><h2 class="a-leg">Цена и условия</h2>
    ${field('price', d.deal === 'sale' ? 'Цена, $' : 'Цена, $ в месяц', numInp('price', d.price, 'Пусто = «Цена по запросу»'))}
    ${field('terms', 'Условия', `<textarea id="f-terms" name="terms" rows="2" placeholder="Депозит, предоплата, торг">${esc(d.terms)}</textarea>`)}
    ${field('available', 'Свободна', `<div class="a-date">${inp('available', d.available, 'placeholder="например, с 22 декабря 2026"')}<label class="btn btn-line btn-sm">Дата<input type="date" name="availableDate" tabindex="-1"></label></div>`)}
  </section>

  <section class="a-fs"><h2 class="a-leg">Текст</h2>
    ${field('title', 'Заголовок', inp('title', d.title, 'maxlength="120"'), 'Составляется сам из типа, комнат и района. Можно изменить.')}
    ${field('description', 'Описание', `<textarea id="f-description" name="description" rows="6">${esc(d.description)}</textarea>`)}
  </section>

  <div class="a-bottom">
    <button type="submit" class="btn">Предпросмотр</button>
    ${F.id ? `<button type="button" class="btn btn-line" data-arch="${esc(F.id)}">${d.archived ? 'Вернуть на сайт' : d.deal === 'sale' ? 'Продано' : 'Сдано'}</button>` : ''}
  </div>
</form>`;
    const form = $app.querySelector('form');
    form.querySelectorAll('select').forEach((s) => dropdown(s));
    renderPhotos();
    form.addEventListener('input', onInput);
    form.addEventListener('change', onInput);
    form.querySelector('.a-chip-clear').addEventListener('click', () => { form.querySelectorAll('input[name=rooms]').forEach((r) => { r.checked = false; }); onInput({ target: { name: 'rooms' } }); });
    form.querySelector('.a-photo-add input').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
    form.addEventListener('submit', (e) => { e.preventDefault(); const err = check(); if (err) { toast(err, 3500); return; } previewView(); });
  }
  function readForm() {
    const fd = new FormData($app.querySelector('form'));
    const d = F.data;
    for (const k of ['deal', 'type', 'district', 'address', 'terms', 'available', 'title', 'description']) d[k] = (fd.get(k) ?? '').toString();
    for (const k of ['floor', 'floors', 'area', 'price']) { const v = (fd.get(k) || '').toString().replace(/\D/g, ''); d[k] = v ? +v : null; }
    d.rooms = fd.get('rooms') ? +fd.get('rooms') : null;
  }
  function onInput(e) {
    const form = $app.querySelector('form'); if (!form) return;
    const name = e.target.name;
    if (name === 'title') F.titleTouched = true;
    if (name === 'availableDate' && e.target.value) {
      const [y, m, dd] = e.target.value.split('-').map(Number);
      form.elements.available.value = `с ${dd} ${MONTHS[m - 1]} ${y}`;
    }
    readForm();
    if (name === 'deal') { form.querySelector('.a-f-price label').textContent = F.data.deal === 'sale' ? 'Цена, $' : 'Цена, $ в месяц'; const b = form.querySelector('[data-arch]'); if (b && !F.data.archived) b.textContent = F.data.deal === 'sale' ? 'Продано' : 'Сдано'; }
    if (name === 'rooms') form.querySelector('.a-chip-clear').hidden = !F.data.rooms;
    if (!F.titleTouched && ['type', 'rooms', 'district'].includes(name)) { F.data.title = autoTitle(F.data); form.elements.title.value = F.data.title; }
  }
  function check() {
    readForm();
    const d = F.data;
    if (!F.photos.length) return 'Добавьте хотя бы одно фото';
    if (!d.title.trim()) return 'Заполните заголовок';
    if (d.floor && d.floors && d.floor > d.floors) return 'Этаж больше, чем этажей в доме';
    if (F.photos.some((p) => p.busy)) return 'Подождите, фото ещё готовятся';
    return '';
  }

  // фото: уменьшаем на телефоне до 2000 px (быстрее грузить), поворот по EXIF учитывает браузер
  async function shrink(file) {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
    if (!bmp) throw new Error('Это не фото или формат не поддерживается');
    const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.86));
  }
  function addFiles(files) {
    const room = 30 - F.photos.length;
    if (files.length > room) toast(`Не больше 30 фото у объекта, добавлено ${Math.max(room, 0)}`);
    for (const file of files.slice(0, Math.max(room, 0))) {
      const p = { file: null, url: '', busy: true };
      F.photos.push(p);
      shrink(file).then((blob) => { p.file = blob; p.url = URL.createObjectURL(blob); p.busy = false; renderPhotos(); })
        .catch((e) => { F.photos.splice(F.photos.indexOf(p), 1); toast(e.message); renderPhotos(); });
    }
    renderPhotos();
  }
  function renderPhotos() {
    const box = $app.querySelector('.a-photos'); if (!box) return;
    box.innerHTML = F.photos.map((p, i) => `<div class="a-ph${p.busy ? ' busy' : ''}" data-i="${i}">
      ${p.name ? `<img src="${esc(thumbUrl(p.name))}" data-name="${esc(p.name)}" alt="">` : p.url ? `<img src="${esc(p.url)}" alt="">` : ''}
      ${i === 0 ? '<span class="a-ph-main">Обложка</span>' : `<button type="button" class="a-ph-first" data-first="${i}">Сделать обложкой</button>`}
      <button type="button" class="a-ph-x" data-del="${i}" aria-label="Убрать фото ${i + 1}">${X}</button>
      ${i > 0 ? `<button type="button" class="a-ph-l" data-left="${i}" aria-label="Сдвинуть влево">${ARROW}</button>` : ''}
    </div>`).join('');
    // фото из пересланного поста грузим через сервер
    F.photos.forEach((p, i) => {
      if (p.tg && !p.url) tgPhotoUrl(p.tg).then((u) => { p.url = u; const im = box.querySelector(`[data-i="${i}"]`); if (im && u) im.insertAdjacentHTML('afterbegin', `<img src="${u}" alt="">`); }).catch(() => {});
    });
  }

  // ---------- предпросмотр: так же, как на сайте ----------
  function previewView() {
    clearMenus(); scrollTop();
    setBack(() => formView());
    const l = { ...F.data, added: F.data.added || new Date().toISOString().slice(0, 10) };
    const urls = F.photos.map((p) => (p.name ? thumbUrl(p.name, 800) : p.url));
    const params = [['Тип', l.type], ['Комнат', l.rooms], ['Площадь', l.area ? `${l.area} м²` : ''], ['Этаж', l.floor ? `${l.floor}${l.floors ? ` из ${l.floors}` : ''}` : ''], ['Район', l.district], ['Свободна', l.available]]
      .filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
    const where = [l.address, l.district ? `${l.district} район` : ''].filter(Boolean).join(', ');
    const para = (s) => esc(s).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
    $app.innerHTML = `
<section class="a-top"><h1>Предпросмотр</h1><p class="a-hint">Так объект будет выглядеть в каталоге и на своей странице.</p></section>
<p class="a-cap">Карточка в каталоге</p>
<article class="card a-card">
  <div class="card-ph"><div class="card-track">${urls.map((u, i) => `<a tabindex="-1"><img src="${esc(u)}" ${F.photos[i].name ? `data-name="${esc(F.photos[i].name)}"` : ''} alt=""></a>`).join('')}</div>
    <span class="card-tags"><span class="card-n">${urls.length} фото</span></span></div>
  <div class="card-body"><b class="card-price">${esc(priceText(l))}</b><span class="card-spec">${esc(specLine(l))}</span>${placeLine(l) ? `<span class="card-place">${esc(placeLine(l))}</span>` : ''}<span class="card-date">${esc(fmtShort(l.added))}</span></div>
</article>
<p class="a-cap">Страница объекта</p>
<div class="a-objprev">
  <header class="obj-head"><b class="obj-price">${esc(priceText(l))}</b><h1>${esc(l.title)}</h1>${where ? `<p class="obj-where">${esc(where)}</p>` : ''}</header>
  ${params ? `<section class="obj-sec"><h2>Параметры</h2><dl class="params">${params}</dl></section>` : ''}
  ${l.terms ? `<section class="obj-sec"><h2>Условия</h2><p>${esc(l.terms)}</p></section>` : ''}
  ${l.description ? `<section class="obj-sec"><h2>Описание</h2><div class="obj-desc">${para(l.description)}</div></section>` : ''}
</div>
<div class="a-bottom">
  <button class="btn" data-act="publish">${F.id ? 'Сохранить на сайте' : 'Опубликовать'}</button>
  <button class="btn btn-line" data-act="back">Изменить</button>
</div>`;
  }
  async function publish(btn) {
    btn.disabled = true;
    const label = btn.textContent;
    try {
      const photos = [];
      for (const p of F.photos) {
        if (p.name) photos.push({ name: p.name });
        else if (p.tg) photos.push({ tg: p.tg });
        else photos.push({ b64: await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(p.file); }) });
      }
      btn.textContent = 'Отправляем…';
      const r = await api('/api/save', { id: F.id, listing: F.data, photos, src: F.src, srcId: F.srcId },
        (k) => { btn.textContent = k < 1 ? `Загрузка фото ${Math.round(k * 100)}%` : 'Сохраняем…'; });
      const i = S.listings.findIndex((x) => x.id === r.id);
      if (i >= 0) S.listings[i] = r.listing; else S.listings.unshift(r.listing);
      haptic('ok');
      doneView(r);
    } catch (e) { toast(e.message, 4500); btn.disabled = false; btn.textContent = label; }
  }
  function doneView(r) {
    clearMenus(); scrollTop(); setBack(null);
    const was = F.id; F = null;
    $app.innerHTML = `<section class="a-top a-done">
  <h1>${was ? 'Сохранено' : 'Опубликовано'}</h1>
  <p>Сайт обновится через 2–3 минуты. Бот пришлёт ссылку, когда объект появится на сайте.</p>
  <div class="a-bottom"><button class="btn" data-act="list">К списку</button><button class="btn btn-line" data-act="new">Добавить ещё</button></div>
</section>`;
  }

  // ---------- события ----------
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, [data-act]'); if (!t) return;
    if (t.dataset.tab) { S.tab = t.dataset.tab; haptic(); listView(); }
    else if (t.dataset.edit) { const l = S.listings.find((x) => x.id === t.dataset.edit); if (l) startForm(l); }
    else if (t.dataset.arch) { e.preventDefault(); toggleArchive(t.dataset.arch).then(() => { if (F && F.id === t.dataset.arch) { F = null; } }); }
    else if (t.dataset.act === 'new') startForm(null);
    else if (t.dataset.act === 'list') listView();
    else if (t.dataset.act === 'back') formView();
    else if (t.dataset.act === 'publish') publish(t);
    else if (t.dataset.del) { F.photos.splice(+t.dataset.del, 1); haptic(); renderPhotos(); }
    else if (t.dataset.first) { const [p] = F.photos.splice(+t.dataset.first, 1); F.photos.unshift(p); haptic(); renderPhotos(); }
    else if (t.dataset.left) { const i = +t.dataset.left; [F.photos[i - 1], F.photos[i]] = [F.photos[i], F.photos[i - 1]]; haptic(); renderPhotos(); }
  });

  // ---------- старт ----------
  (async () => {
    if (tg) {
      tg.ready(); tg.expand();
      try { tg.setHeaderColor('#F8F5E9'); tg.setBackgroundColor('#F8F5E9'); tg.setBottomBarColor && tg.setBottomBarColor('#F8F5E9'); } catch {}
      try { tg.disableVerticalSwipes && tg.disableVerticalSwipes(); } catch {}
    }
    if (!DEMO && !(tg && tg.initData)) { $app.innerHTML = '<p class="a-note">Откройте каталог из Telegram: бот @SumayaHomeBot, кнопка «Открыть каталог».</p>'; return; }
    try {
      const r = await api('/api/listings');
      S.listings = r.listings; S.site = r.site || S.site;
      if (r.me) document.querySelector('.a-who').textContent = r.me;
      const want = new URLSearchParams(location.search).get('draft') || (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param === 'draft');
      if (want) {
        const { draft } = await api('/api/draft');
        if (draft && draft.exists) { toast('Этот пост уже на сайте. Открыт для изменения', 4000); startForm(S.listings.find((l) => l.id === draft.exists)); return; }
        if (draft) { startForm(null, draft); return; }
      }
      listView();
    } catch (e) { $app.innerHTML = `<p class="a-note">${esc(e.message)}</p>`; }
  })();
})();
