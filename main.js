// Sumaya Home: анимации как у BlueSky + меню. Без библиотек.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. Шторка при появлении (revealIn): элемент раскрывается, когда его верх заходит в экран.
  // Проверяем позицию при прокрутке, а не IntersectionObserver: элемент, целиком закрытый clip-path,
  // браузер может не считать видимым, и шторка не открывалась (фото объектов на главной).
  // 2. Привязка к скроллу (slideScroll) точно как у BlueSky: CSS-анимация с диапазоном «cover 0% → cover 50%», линейно.
  // Начинает выезжать справа, когда верх элемента появляется внизу экрана, встаёт на место, когда элемент
  // проходит половину пути «вошёл снизу → ушёл вверх» (примерно середина экрана). Внизу страницы доводим до конца.
  // Прокрутили наверх: уезжает обратно. 30.12: пользователь попросил вернуть эту плавность после ускорения 29.12. Не ускорять.
  // Телефон: всё, что ниже первого экрана, ведёт сам браузер (.sda и .sv в style.css), скрипт при прокрутке не работает.
  // Если телефон старый и так не умеет, ведёт скрипт: строки мягко догоняют прокрутку, тексты проявляются и гаснут.
  const reveal = [...document.querySelectorAll('.rv, .rv-up')];
  const slides = [...document.querySelectorAll('.sl')];
  const phone = matchMedia('(max-width:900px)'), sda = document.documentElement.classList.contains('sda');
  if (reduce) {
    reveal.forEach((el) => el.classList.add('in'));
  } else {
    let pending = reveal, ticking = false, raf = 0, last = 0;
    const native = () => sda && phone.matches;
    // Плитка открывается уже с рисунком. На медленной сети ждём его не дольше 5 секунд
    const ready = (el) => {
      const wait = [...el.querySelectorAll('.tile-art img')].filter((i) => !i.complete);
      if (!wait.length || el._late) return true;
      if (!el._wait) { el._wait = 1; wait.forEach((i) => { i.onload = i.onerror = req; }); setTimeout(() => { el._late = 1; req(); }, 5000); }
      return false;
    };
    const put = (el, p) => {
      const t = `translate3d(${((1 - p) * 100).toFixed(2)}%,0,0)`;
      if (el._t !== t) el.style.transform = el._t = t;
    };
    const glide = (now) => {
      const k = 1 - Math.exp(-Math.min(50, Math.max(8, now - last)) / 90); last = now;
      let on = false;
      for (const el of slides) {
        const d = el._to - el._at;
        if (Math.abs(d) > .0005) { el._at += d * k; on = true; } else el._at = el._to;
        put(el, el._at);
      }
      raf = on && phone.matches ? requestAnimationFrame(glide) : 0;
    };
    const update = () => {
      ticking = false;
      const vh = innerHeight, back = phone.matches && !sda;
      if (back) {
        for (const el of reveal) {
          const top = el.getBoundingClientRect().top, on = el.classList.contains('in');
          if (!on && top < vh * 0.92 && ready(el)) el.classList.add('in');
          else if (on && top > vh * 0.94) el.classList.remove('in');
        }
        pending = reveal.filter((el) => !el.classList.contains('in'));
      } else if (pending.length) pending = pending.filter((el) => {
        const r = el.getBoundingClientRect();
        if ((r.top < vh * 0.92 || r.bottom < 0) && ready(el)) { el.classList.add('in'); return false; }
        return true;
      });
      if (native()) return;
      const atEnd = scrollY + vh >= document.documentElement.scrollHeight - 2;
      for (const el of slides) {
        const r = el.getBoundingClientRect();
        el._to = atEnd ? 1 : Math.min(1, Math.max(0, (vh - r.top) / ((vh + r.height) * 0.5)));
        if (!back || el._at === undefined) put(el, el._at = el._to);
      }
      if (back && !raf) { last = performance.now(); raf = requestAnimationFrame(glide); }
    };
    const req = () => { if (!ticking && (pending.length || !native())) { ticking = true; requestAnimationFrame(update); } };
    // Кому отдаём анимацию: первый экран открывается сам, остальное ведёт браузер. Повернули телефон: раздаём заново
    const share = () => {
      reveal.forEach((el) => el.classList.remove('sv'));
      pending = reveal.filter((el) => !el.classList.contains('in'));
      if (native()) {
        slides.forEach((el) => { el.style.transform = el._t = ''; });
        const low = new Set(pending.filter((el) => el.getBoundingClientRect().top + scrollY >= innerHeight * 0.9));
        low.forEach((el) => el.classList.add('sv'));
        pending = pending.filter((el) => !low.has(el));
      }
      update();
    };
    addEventListener('scroll', req, { passive: true });
    addEventListener('resize', req);
    addEventListener('load', req);
    phone.addEventListener('change', share);
    share();
  }

  // 3. Длинные отзывы: «Читать целиком»
  document.querySelectorAll('blockquote.clip').forEach((q) => {
    const btn = q.nextElementSibling;
    if (q.scrollHeight > q.clientHeight + 4 && btn) {
      btn.hidden = false;
      btn.addEventListener('click', () => { q.classList.add('open'); btn.remove(); });
    } else q.classList.add('open');
  });

  // 3b. «О нас»: блок отзывов свёрнут, стрелка плавно разворачивает до конца
  const revWrap = document.querySelector('.rev-wrap');
  if (revWrap) {
    const btn = revWrap.querySelector('.rev-more');
    if (revWrap.scrollHeight <= revWrap.clientHeight + 40) revWrap.classList.add('open');
    btn.addEventListener('click', () => {
      revWrap.style.maxHeight = revWrap.scrollHeight + 'px';
      revWrap.querySelector('.rev-fade').style.display = 'none';
      btn.setAttribute('aria-expanded', 'true');
      revWrap.addEventListener('transitionend', () => { revWrap.classList.add('open'); revWrap.style.maxHeight = ''; }, { once: true });
    });
  }

  // 3c. Шапка как у BlueSky: прячется при прокрутке вниз, появляется при прокрутке вверх
  const hdr = document.querySelector('.hdr');
  if (hdr) {
    // Запас против дрожания тачпада: прячем после 12px вниз, показываем после 40px вверх
    let lastY = scrollY, anchor = scrollY, dir = 0, tick = false;
    addEventListener('scroll', () => {
      if (tick) return; tick = true;
      requestAnimationFrame(() => {
        const y = Math.max(0, scrollY), d = Math.sign(y - lastY);
        if (d && d !== dir) { dir = d; anchor = lastY; }
        lastY = y;
        const menuOpen = document.querySelector('.burger[aria-expanded=true]');
        if (y <= hdr.offsetHeight || menuOpen) hdr.classList.remove('up');
        else if (dir > 0 && y - anchor > 12) hdr.classList.add('up');
        else if (dir < 0 && anchor - y > 40) hdr.classList.remove('up');
        tick = false;
      });
    }, { passive: true });
  }

  // 4. Меню на телефоне
  const burger = document.querySelector('.burger');
  const mnav = document.querySelector('.mnav');
  if (burger && mnav) {
    burger.addEventListener('click', () => {
      const open = burger.getAttribute('aria-expanded') !== 'true';
      burger.setAttribute('aria-expanded', String(open));
      mnav.hidden = !open;
      document.body.style.overflow = open ? 'hidden' : '';
    });
  }

  // 5. Круглая кнопка связи на телефоне
  const fab = document.querySelector('.fab');
  if (fab) {
    const btn = fab.querySelector('.fab-b'), list = fab.querySelector('.fab-l');
    const set = (on) => {
      fab.classList.toggle('on', on); list.inert = !on;
      btn.setAttribute('aria-expanded', String(on)); btn.setAttribute('aria-label', on ? 'Закрыть' : 'Связаться с нами');
    };
    btn.addEventListener('click', () => set(!fab.classList.contains('on')));
    list.addEventListener('click', () => set(false));
    document.addEventListener('pointerdown', (e) => { if (!fab.contains(e.target)) set(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && fab.classList.contains('on')) { set(false); btn.focus(); } });
    // Не закрываем собой карточку квиза: там справа внизу кнопка «Дальше»
    const qz = document.querySelector('.qz');
    if (qz) {
      new IntersectionObserver((es) => { const off = es[es.length - 1].isIntersecting; fab.classList.toggle('away', off); if (off) set(false); }, { rootMargin: '-88% 0px 0px 0px' }).observe(qz);
    }
  }
})();

// ---------- Каталог и страница объекта ----------
(() => {
  // Листание фото внутри прокрутки: стрелки, точки, номер
  function slider(track, { prev, next, onChange }) {
    const n = track.children.length;
    const idx = () => Math.round(track.scrollLeft / track.clientWidth);
    const go = (i) => track.scrollTo({ left: Math.max(0, Math.min(n - 1, i)) * track.clientWidth, behavior: 'smooth' });
    const sync = () => {
      const i = idx();
      if (prev) prev.disabled = i <= 0;
      if (next) next.disabled = i >= n - 1;
      onChange && onChange(i);
    };
    prev && prev.addEventListener('click', (e) => { e.preventDefault(); go(idx() - 1); });
    next && next.addEventListener('click', (e) => { e.preventDefault(); go(idx() + 1); });
    let t; track.addEventListener('scroll', () => { cancelAnimationFrame(t); t = requestAnimationFrame(sync); }, { passive: true });
    sync();
    return { go, idx };
  }

  // Карточки: листаем фото, не заходя в объявление
  document.querySelectorAll('.card').forEach((c) => {
    const track = c.querySelector('.card-track');
    const dots = [...c.querySelectorAll('.card-dots i')];
    if (!track || track.children.length < 2) return;
    slider(track, {
      prev: c.querySelector('.card-prev'), next: c.querySelector('.card-next'),
      onChange: (i) => dots.forEach((d, k) => d.classList.toggle('on', k === i)),
    });
  });

  // Каталог: вкладки Аренда/Покупка, фильтры, подгрузка при прокрутке
  const form = document.querySelector('.filters');
  const grid = document.querySelector('.grid');
  if (form && grid && document.querySelector('.sentinel')) {
    const cards = [...grid.querySelectorAll('.card')];
    const found = document.querySelector('.found b');
    const empty = document.querySelector('.empty');
    const emptySale = document.querySelector('.empty-sale');
    const feedEnd = document.querySelector('.feed-end');
    const sentinel = document.querySelector('.sentinel');
    const reset = document.querySelector('.reset');
    const row = form.querySelector('.f-row');
    const bar = document.querySelector('.cat-bar');
    const priceSel = form.elements.price, priceLabel = form.querySelector('.f-price-label');
    const PRICES = { rent: [400, 500, 700, 1000], sale: [50000, 80000, 120000, 200000] };
    const PAGE = 12;
    let shown = PAGE, list = [], dds = [];
    const fillPrices = (deal) => {
      const keep = priceSel.value;
      priceSel.innerHTML = '<option value="">Любая</option>' + PRICES[deal].map((v) => `<option value="${v}">до ${v.toLocaleString('ru-RU')} $</option>`).join('');
      priceSel.value = PRICES[deal].includes(+keep) ? keep : '';
      priceLabel.textContent = deal === 'rent' ? 'Цена в месяц' : 'Цена';
    };
    const q = new URLSearchParams(location.search);
    fillPrices(q.get('deal') === 'sale' ? 'sale' : 'rent');
    for (const [k, v] of q) { const el = form.elements[k]; if (el) el.value = v; }

    // Плавное появление карточек (лёгкое, по колонкам)
    const io = 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches
      ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -5% 0px' })
      : null;
    if (io) { document.documentElement.classList.add('cards-anim'); cards.forEach((c) => io.observe(c)); }

    const render = () => {
      list.forEach((c, i) => {
        const was = c.hidden;
        c.hidden = i >= shown;
        if (was && !c.hidden) c.style.setProperty('--d', `${(i % 4) * 70}ms`);
      });
      const done = shown >= list.length;
      feedEnd.hidden = !(done && list.length > PAGE);
      feedEnd.textContent = `Это все объекты: ${list.length}`;
    };
    const apply = () => {
      shown = PAGE;
      const f = Object.fromEntries(new FormData(form));
      const deal = f.deal || 'rent';
      list = cards.filter((c) => {
        const d = c.dataset, rooms = +d.rooms, price = +d.price;
        if (d.deal !== deal) return false;
        if (f.district && d.district !== f.district) return false;
        if (f.rooms && (f.rooms === '3' ? rooms < 3 : rooms !== +f.rooms)) return false;
        if (f.price && (!price || price > +f.price)) return false;
        return true;
      });
      const by = { new: (a, b) => b.dataset.added.localeCompare(a.dataset.added),
        cheap: (a, b) => (+a.dataset.price || 1e12) - (+b.dataset.price || 1e12),
        dear: (a, b) => (+b.dataset.price || 0) - (+a.dataset.price || 0) }[f.sort || 'new'];
      list.sort(by);
      cards.forEach((c) => { c.hidden = true; c.classList.remove('in'); if (io) io.observe(c); });
      list.forEach((c) => grid.appendChild(c));
      const dealCount = cards.filter((c) => c.dataset.deal === deal).length;
      const noDeal = dealCount === 0;
      row.hidden = noDeal; bar.hidden = noDeal;
      emptySale.hidden = !(noDeal && deal === 'sale');
      empty.hidden = list.length > 0 || noDeal;
      found.textContent = list.length;
      reset.hidden = !['district', 'rooms', 'price'].some((k) => f[k]);
      render();
      dds.forEach((d) => d.sync());
      requestAnimationFrame(more);
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(f)) if (v && !(k === 'sort' && v === 'new') && !(k === 'deal' && v === 'rent')) p.set(k, v);
      history.replaceState(null, '', p.toString() ? `?${p}` : location.pathname);
    };
    form.addEventListener('change', (e) => { if (e.target.name === 'deal') fillPrices(e.target.value); apply(); });
    reset.addEventListener('click', () => { const deal = new FormData(form).get('deal'); form.reset(); form.elements.deal.value = deal; fillPrices(deal); apply(); });
    // Бесконечная лента: когда низ списка близко, показываем следующие 12
    // Дозагружаем, пока низ ленты ближе 900px к экрану (сигнал IO приходит только при смене состояния)
    const near = () => sentinel.getBoundingClientRect().top < innerHeight + 900;
    const more = () => { if (shown < list.length && near()) { shown += PAGE; render(); requestAnimationFrame(more); } };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((es) => { if (es[0].isIntersecting) more(); }, { rootMargin: '0px 0px 900px 0px' }).observe(sentinel);
    } else { shown = 1e9; }
    // Свои выпадающие списки в стиле сайта вместо системных (на Mac это серое меню macOS).
    // Настоящий <select> остаётся в форме (фильтры и адресная строка работают как раньше), список только его показывает.
    let openDd = null;
    const dropdown = (sel) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'dd-btn';
      btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
      const label = sel.previousElementSibling;
      if (label) { label.id = label.id || `dd-${sel.name}`; btn.setAttribute('aria-labelledby', `${label.id} dd-v-${sel.name}`); }
      const val = document.createElement('span'); val.id = `dd-v-${sel.name}`; btn.appendChild(val);
      const menu = document.createElement('ul');
      menu.className = 'dd-menu'; menu.setAttribute('role', 'listbox'); menu.tabIndex = -1; menu.hidden = true;
      sel.classList.add('dd-native'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
      sel.after(btn); document.body.appendChild(menu);
      let active = 0;
      const sync = () => { const o = sel.options[sel.selectedIndex]; val.textContent = o ? o.text : ''; };
      const mark = (i) => {
        active = Math.max(0, Math.min(sel.options.length - 1, i));
        [...menu.children].forEach((li, k) => li.classList.toggle('on', k === active));
        const li = menu.children[active]; if (li) { li.scrollIntoView({ block: 'nearest' }); menu.setAttribute('aria-activedescendant', li.id); }
      };
      const place = () => {
        const r = btn.getBoundingClientRect();
        menu.style.minWidth = `${r.width}px`;
        menu.style.left = `${Math.min(r.left, innerWidth - menu.offsetWidth - 8)}px`;
        const below = r.bottom + 6, h = menu.offsetHeight;
        menu.style.top = `${below + h > innerHeight - 8 && r.top - 6 - h > 8 ? r.top - 6 - h : below}px`;
      };
      const close = (focus) => {
        if (menu.hidden) return;
        menu.classList.remove('in'); menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); openDd = null;
        if (focus) btn.focus();
      };
      const open = () => {
        if (openDd) openDd.close();
        menu.innerHTML = [...sel.options].map((o, i) => `<li role="option" id="dd-${sel.name}-${i}" data-i="${i}" aria-selected="${i === sel.selectedIndex}">${o.text}</li>`).join('');
        menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
        place(); mark(sel.selectedIndex); menu.focus({ preventScroll: true });
        requestAnimationFrame(() => menu.classList.add('in'));
        openDd = api;
      };
      const choose = (i) => {
        if (sel.selectedIndex !== i) { sel.selectedIndex = i; sel.dispatchEvent(new Event('change', { bubbles: true })); }
        sync(); close(true);
      };
      btn.addEventListener('click', () => (menu.hidden ? open() : close()));
      btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); } });
      menu.addEventListener('click', (e) => { const li = e.target.closest('li'); if (li) choose(+li.dataset.i); });
      menu.addEventListener('mousemove', (e) => { const li = e.target.closest('li'); if (li && +li.dataset.i !== active) mark(+li.dataset.i); });
      menu.addEventListener('keydown', (e) => {
        const n = sel.options.length;
        if (e.key === 'ArrowDown') mark(active + 1);
        else if (e.key === 'ArrowUp') mark(active - 1);
        else if (e.key === 'Home') mark(0);
        else if (e.key === 'End') mark(n - 1);
        else if (e.key === 'Enter' || e.key === ' ') choose(active);
        else if (e.key === 'Escape') close(true);
        else if (e.key === 'Tab') { close(); return; }
        else return;
        e.preventDefault();
      });
      const api = { sync, close, menu, btn };
      sync();
      return api;
    };
    dds = [...form.querySelectorAll('.f-sel select')].map(dropdown);
    document.addEventListener('pointerdown', (e) => { if (openDd && !openDd.menu.contains(e.target) && !openDd.btn.contains(e.target)) openDd.close(); });
    addEventListener('resize', () => openDd && openDd.close());
    addEventListener('scroll', () => openDd && openDd.close(), { passive: true });
    form.querySelector('.f-row').addEventListener('scroll', () => openDd && openDd.close(), { passive: true });

    apply();
    requestAnimationFrame(more);
  }

  // Галерея объекта + просмотр на весь экран
  const gv = document.querySelector('.gv');
  if (gv) {
    const track = gv.querySelector('.gv-track');
    const count = gv.querySelector('.gv-count b');
    const thumbs = [...gv.querySelectorAll('.gv-thumbs button')];
    const s = slider(track, {
      prev: gv.querySelector('.gv-prev'), next: gv.querySelector('.gv-next'),
      onChange: (i) => {
        count.textContent = i + 1;
        thumbs.forEach((t, k) => { if (k === i) { t.setAttribute('aria-current', 'true'); t.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else t.removeAttribute('aria-current'); });
      },
    });
    thumbs.forEach((t) => t.addEventListener('click', () => s.go(+t.dataset.i)));

    const lb = document.querySelector('.lb');
    const photos = JSON.parse(lb.dataset.photos);
    const img = lb.querySelector('img'), num = lb.querySelector('.lb-n');
    let cur = 0, lastFocus;
    const show = (i) => { cur = (i + photos.length) % photos.length; img.src = photos[cur]; num.textContent = `${cur + 1} / ${photos.length}`; };
    const open = (i) => { lastFocus = document.activeElement; show(i); lb.hidden = false; document.body.style.overflow = 'hidden'; lb.querySelector('.lb-x').focus(); };
    const close = () => { lb.hidden = true; document.body.style.overflow = ''; s.go(cur); lastFocus && lastFocus.focus(); };
    track.querySelectorAll('.gv-slide').forEach((b) => b.addEventListener('click', () => open(+b.dataset.i)));
    lb.querySelector('.lb-x').addEventListener('click', close);
    lb.querySelector('.lb-p').addEventListener('click', () => show(cur - 1));
    lb.querySelector('.lb-nx').addEventListener('click', () => show(cur + 1));
    lb.addEventListener('click', (e) => { if (e.target === lb) close(); });
    addEventListener('keydown', (e) => {
      if (lb.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(cur - 1);
      if (e.key === 'ArrowRight') show(cur + 1);
    });
    let x0 = null;
    lb.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1)); x0 = null; });
  }

  // Метка «Новое»: объект добавлен за последние 7 дней (считаем в браузере, чтобы не устаревала без пересборки)
  const WEEK = 7 * 864e5;
  document.querySelectorAll('.card-new[data-added]').forEach((b) => {
    if (Date.now() - new Date(b.dataset.added + 'T00:00:00').getTime() < WEEK) b.hidden = false;
  });

  // «Поделиться»: на телефоне системное меню, на компьютере копируем ссылку
  const share = document.querySelector('.share');
  if (share) {
    const toast = (t) => {
      let el = document.querySelector('.toast');
      if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
      el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2200);
    };
    share.addEventListener('click', async () => {
      const data = { title: share.dataset.title, text: share.dataset.title, url: location.href.split('?')[0] };
      if (navigator.share) { try { await navigator.share(data); } catch (e) { /* закрыли меню */ } return; }
      try { await navigator.clipboard.writeText(data.url); toast('Ссылка скопирована'); return; } catch (e) { /* запасной способ ниже */ }
      const ta = document.createElement('textarea');
      ta.value = data.url; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;top:0';
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      toast(ok ? 'Ссылка скопирована' : 'Скопируйте ссылку из адресной строки');
    });
  }
  // Заявка со страницы объекта → сервер (worker/) → группа заявок в Telegram. text/plain: без лишнего запроса CORS
  const lead = document.querySelector('.lead-form');
  if (lead) {
    const msg = lead.querySelector('.lead-msg');
    lead.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(lead);
      const contact = String(f.get('contact') || '').trim();
      if (contact.replace(/\D/g, '').length < 7 && !/^@?[a-z]\w{3,31}$/i.test(contact)) { msg.textContent = 'Укажите телефон или Telegram, чтобы мы могли ответить.'; lead.contact.focus(); return; }
      const btn = lead.querySelector('button'); btn.disabled = true; msg.textContent = 'Отправляем…';
      try {
        const r = await fetch(lead.dataset.api + '/lead', { method: 'POST', headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({ id: lead.dataset.id, title: lead.dataset.title, name: f.get('name'), contact, message: f.get('message'), website: f.get('website') }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'Не получилось отправить.');
        lead.reset(); msg.textContent = 'Заявка отправлена. Мы свяжемся с вами в ближайшее время.';
      } catch (err) { msg.textContent = err.message + ' Напишите нам в Telegram или позвоните.'; }
      btn.disabled = false;
    });
  }
})();


// ---------- Ряд объектов, квиз ----------
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Ряд объектов: стрелки на компьютере, палец на телефоне
  document.querySelectorAll('.row-sec').forEach((sec) => {
    const row = sec.querySelector('.row'), prev = sec.querySelector('.row-prev'), next = sec.querySelector('.row-next');
    const step = () => row.children[1].offsetLeft - row.children[0].offsetLeft;
    const go = (d) => row.scrollBy({ left: d * step() * Math.max(1, Math.floor(row.clientWidth / step()) - 1), behavior: reduce ? 'auto' : 'smooth' });
    const sync = () => { prev.disabled = row.scrollLeft < 4; next.disabled = row.scrollLeft > row.scrollWidth - row.clientWidth - 4; };
    prev.addEventListener('click', () => go(-1)); next.addEventListener('click', () => go(1));
    row.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
    addEventListener('resize', sync); sync();
  });

  // Способ ответа: под него меняются подпись, подсказка, клавиатура и проверка. Ник бывает только в Telegram
  const WAYS = {
    Telegram: { l: 'Ник или номер в Telegram', p: '@username или +998 …', mode: 'text', ac: 'off', err: 'Укажите ник или номер в Telegram, чтобы мы могли ответить.', q: 'Куда прислать ответ?' },
    WhatsApp: { l: 'Номер в WhatsApp', p: '+998 …', mode: 'tel', ac: 'tel', err: 'Укажите номер в WhatsApp, чтобы мы могли ответить.', q: 'Куда прислать ответ?' },
    'Звонок': { l: 'Номер телефона', p: '+998 …', mode: 'tel', ac: 'tel', err: 'Укажите номер телефона, чтобы мы могли позвонить.', q: 'Куда вам позвонить?' },
  };
  const contactField = (form, legend) => {
    const inp = form.elements.contact, lab = form.querySelector('.qz-l'), msg = form.querySelector('.qz-msg');
    const way = () => WAYS[form.elements.channel.value] || WAYS.Telegram;
    const sync = () => { const w = way(); lab.textContent = w.l; inp.placeholder = w.p; inp.inputMode = w.mode; inp.autocomplete = w.ac; if (legend) legend.textContent = w.q; msg.textContent = ''; };
    form.addEventListener('change', (e) => { if (e.target.name === 'channel') sync(); });
    sync();
    return () => { // контакт или '' с подсказкой
      const v = inp.value.trim(), w = way(), num = /^[+\d\s()-]+$/.test(v) && v.replace(/\D/g, '').length >= 7;
      if (num || (w === WAYS.Telegram && /^@?[a-z]\w{3,31}$/i.test(v))) return v;
      msg.textContent = w.err; inp.focus(); return '';
    };
  };
  // Заявка уходит туда же, куда и форма объекта (worker, POST /lead)
  const sendLead = async (form, btn, data, ok) => {
    const msg = form.querySelector('.qz-msg');
    btn.disabled = true; msg.textContent = 'Отправляем…';
    try {
      const r = await fetch(form.dataset.api + '/lead', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ ...data, website: form.elements.website.value }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Не получилось отправить.');
      form.classList.add('done'); msg.textContent = ok;
    } catch (err) { msg.textContent = (err instanceof TypeError ? 'Нет связи.' : err.message) + ' Напишите нам в Telegram или позвоните.'; }
    btn.disabled = false;
  };
  const DONE = { 'Звонок': 'Заявка у нас. Скоро позвоним.' };

  // Окошко заявки: кнопки «Получить варианты», «Узнать цену» и похожие
  const ld = document.querySelector('.ld');
  if (ld && ld.showModal) {
    const form = ld.querySelector('form'), h = ld.querySelector('h2'), read = contactField(form);
    let from = '';
    const close = () => ld.close();
    document.querySelectorAll('[data-lead]').forEach((a) => {
      a.setAttribute('aria-haspopup', 'dialog');
      a.addEventListener('click', (e) => {
        e.preventDefault();
        from = a.firstChild.textContent.trim(); h.textContent = from;
        form.classList.remove('done'); form.querySelector('.qz-msg').textContent = '';
        document.body.style.paddingRight = `${innerWidth - document.documentElement.clientWidth}px`; // место полосы прокрутки, чтобы страница не прыгала
        document.documentElement.classList.add('ld-on'); ld.showModal(); form.elements.name.focus({ preventScroll: true });
      });
    });
    ld.querySelector('.ld-x').addEventListener('click', close);
    let down = null; // закрываем, только если и нажали, и отпустили на фоне
    ld.addEventListener('pointerdown', (e) => { down = e.target; });
    ld.addEventListener('click', (e) => { if (e.target === ld && down === ld) close(); });
    ld.addEventListener('close', () => { document.documentElement.classList.remove('ld-on'); document.body.style.paddingRight = ''; });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const contact = read(); if (!contact) return;
      const way = form.elements.channel.value;
      sendLead(form, form.querySelector('[type=submit]'), { page: form.dataset.page, name: form.elements.name.value, contact, message: `Кнопка «${from}»\nОтветить: ${way}` }, DONE[way] || 'Заявка у нас. Скоро напишем вам.');
    });
  }

  // Квиз: вопросы и контакт
  const qz = document.querySelector('.qz');
  if (qz) {
    const all = [...qz.querySelectorAll('.qz-s')], last = qz.querySelector('.qz-last');
    const back = qz.querySelector('.qz-back'), next = qz.querySelector('.qz-next'), send = qz.querySelector('.qz-send'), msg = qz.querySelector('.qz-msg');
    const read = contactField(qz, last.querySelector('legend')), n = +qz.dataset.n;
    const val = (fs) => (fs.querySelector('input[type=radio]:checked') || {}).value || '';
    const path = () => { const first = val(all[0]); return all.filter((s) => !s.dataset.for || s.dataset.for.split('|').includes(first)); };
    let i = 0;
    const show = (k, focus) => {
      const p = path(); i = k; const s = p[i];
      all.forEach((x) => { x.hidden = x !== s; });
      const end = s === last;
      back.hidden = i === 0; next.hidden = end; send.hidden = !end; next.disabled = !end && !val(s); msg.textContent = '';
      qz.querySelector('.qz-n').textContent = `Шаг ${i + 1} из ${n}`;
      qz.querySelector('.qz-bar i').style.width = `${((i + 1) / n) * 100}%`;
      if (focus) { const el = end ? qz.elements.contact : s.querySelector('input:checked') || s.querySelector('input'); el.focus({ preventScroll: true }); }
    };
    let tm = 0;
    // Мышь и палец: ответ сразу ведёт дальше. С клавиатуры: стрелки выбирают, дальше кнопкой
    let byPointer = false;
    qz.addEventListener('pointerdown', () => { byPointer = true; });
    qz.addEventListener('keydown', () => { byPointer = false; });
    qz.addEventListener('click', (e) => {
      if (!e.target.matches('.qz-os input')) return;
      next.disabled = false;
      if (byPointer) { clearTimeout(tm); tm = setTimeout(() => show(i + 1), 220); }
    });
    next.addEventListener('click', () => { clearTimeout(tm); show(i + 1, true); });
    back.addEventListener('click', () => { clearTimeout(tm); show(i - 1, true); });
    qz.addEventListener('submit', (e) => {
      e.preventDefault();
      if (path()[i] !== last) { if (!next.disabled) show(i + 1, true); return; }
      const contact = read(); if (!contact) return;
      const way = qz.elements.channel.value, answers = path().filter((s) => s !== last).map((s) => `${s.dataset.q} ${val(s)}`);
      sendLead(qz, send, { page: `Квиз: ${qz.dataset.page}`, contact, message: [`Квиз «${qz.dataset.page}»`, ...answers, `Ответить: ${way}`].join('\n') }, DONE[way] || 'Заявка у нас. Посмотрим, что подходит, и напишем вам.');
    });
    show(0);
  }
})();
