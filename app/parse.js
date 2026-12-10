// Разбор поста из канала @Sumaya_Home в поля формы. Заполняем только то, что в тексте есть явно;
// остальное остаётся пустым, сотрудница проверяет и дописывает. Описание = весь текст поста без телефонов.
// Формат постов Салимы: «1/3/4» = комнат/этаж/этажность, «28/30 м2», «Цена 500$», район словом.
(function (root) {
  const DISTRICTS = {
    'Алмазар': /алмазар|олмазор/i, 'Бектемир': /бектемир/i, 'Мирабад': /мирабад|миробод/i,
    'Мирзо-Улугбек': /мирзо[\s-]*улугбек|мирзо[\s-]*улуғбек/i, 'Сергели': /сергел/i, 'Учтепа': /учтепа|учтепин/i,
    'Чиланзар': /чиланзар|чилонзор/i, 'Шайхантахур': /шайхантах|шайхонтоҳур|шайхонтохур/i, 'Юнусабад': /юнусабад|юнусобод/i,
    'Яккасарай': /яккасарай|яккасарой/i, 'Янгихаёт': /янгихаёт|янгиҳаёт/i, 'Яшнабад': /яшнабад|яшнобод/i,
  };
  const WORD_ROOMS = { 'одно': 1, 'одн': 1, 'двух': 2, 'трех': 3, 'трёх': 3, 'четырех': 4, 'четырёх': 4, 'пяти': 5 };
  const num = (s) => Number(String(s).replace(/[\s ]/g, '').replace(',', '.'));

  function parsePost(text) {
    const t = String(text || '').replace(/\r/g, '');
    const low = t.toLowerCase();
    const f = {};
    f.deal = /продает|продаётся|продается|продажа|продам|sotiladi/i.test(t) ? 'sale' : 'rent';
    if (/\bдом\b|особняк|коттедж|hovli|ховли|участ/i.test(t) && !/квартир/i.test(t)) f.type = 'Дом';
    else if (/студи/i.test(t)) f.type = 'Студия';
    else f.type = 'Квартира';

    // комнаты/этаж/этажность: «1/3/4»
    const tri = t.match(/(?:^|[\s,])(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{1,2})(?=[\s,.]|$)/m);
    if (tri && +tri[3] >= +tri[2]) { f.rooms = +tri[1]; f.floor = +tri[2]; f.floors = +tri[3]; }
    if (f.rooms == null) {
      const r = low.match(/(\d)\s*[-–]?\s*(?:х\s*)?(?:комн|ком\b)/) || low.match(/(одно|одн|двух|трех|трёх|четырех|четырёх|пяти)\s*комнат/);
      if (r) f.rooms = WORD_ROOMS[r[1]] || +r[1];
      else if (/евродвушк/.test(low)) f.rooms = 2;
    }
    if (f.floor == null) {
      const fl = low.match(/(\d{1,2})\s*\/\s*(\d{1,2})\s*эт/) || low.match(/(\d{1,2})\s*этаж\D{1,12}(\d{1,2})\s*этажн/);
      if (fl && +fl[2] >= +fl[1]) { f.floor = +fl[1]; f.floors = +fl[2]; }
      else { const f1 = low.match(/(\d{1,2})\s*[-–]?\s*(?:й\s*)?этаж(?!н)/); if (f1) f.floor = +f1[1]; }
    }
    // площадь: «35 м2», «28/30 м2» (берём большее: общая), «52 кв.м»
    const ar = low.match(/(\d{2,4}(?:[.,]\d)?)(?:\s*\/\s*(\d{2,4}(?:[.,]\d)?))?\s*(?:м\s*2|м²|кв\.?\s*м|квм|m2)/);
    if (ar) f.area = Math.round(Math.max(num(ar[1]), ar[2] ? num(ar[2]) : 0));
    // цена в долларах: «Цена 500$», «500 $», «$500», «500 у.е.»
    const pr = t.match(/(?:цена|стоимость|аренда|narxi)?[\s:]*\$\s*(\d[\d\s ]{0,9})|(\d[\d\s ]{0,9}?)\s*(?:\$|usd|у\.?\s?е\.?|долл)/i);
    if (pr) { const v = num(pr[1] || pr[2]); if (v > 0) f.price = v; }
    // район
    for (const [d, re] of Object.entries(DISTRICTS)) if (re.test(t)) { f.district = d; break; }
    // адрес: строка с районом без слова района («Чиланзар 2 квартал» → «2 квартал») + «Ориентир …»
    const lines = t.split('\n').map((x) => x.trim()).filter(Boolean);
    const used = new Set();
    const mark = (re) => lines.forEach((x, i) => { if (re.test(x)) used.add(i); });
    if (f.district) {
      const i = lines.findIndex((x) => DISTRICTS[f.district].test(x));
      const rest = lines[i].replace(DISTRICTS[f.district], '').replace(/\S*[её]т[сc]я|\S*ский|(^|\s)(район|р-н)\S*|^[\s,.:;-]+|[\s,.:;-]+$/gi, ' ').replace(/\s+/g, ' ').trim().replace(/^\S{0,3}\s+/, (m) => (/^\d/.test(m) ? m : '')).trim();
      if (rest && rest.length > 2) f.address = rest;
      used.add(i);
    }
    // «ЖК Бруклин», «Улица Глинка» → адрес
    const place = lines.findIndex((x, i) => !used.has(i) && /^(жк|ж\/к|улица|ул\.)\s+\S/i.test(x));
    if (place >= 0 && !f.address) { f.address = lines[place].replace(/^(жк|ж\/к)\s+/i, 'ЖК ').replace(/^улица\s+/i, 'ул. '); used.add(place); }
    const orient = lines.find((x) => /^ориентир/i.test(x));
    if (orient) { const o = orient.replace(/^ориентир[\s:,-]*/i, '').trim(); if (o) f.address = [f.address, 'ориентир: ' + o].filter(Boolean).join(', '); }
    mark(/^ориентир/i);
    // условия: строки про депозит, предоплату, торг, оплату
    const terms = lines.filter((x, i) => !used.has(i) && /депозит|предоплат|торг|оплат|залог/i.test(x));
    if (terms.length) { f.terms = terms.map((x) => x.replace(/^(цена|стоимость)\s*\d[\d\s]*\s*\$\s*/i, '')).join('. ').replace(/\.\./g, '.'); mark(/депозит|предоплат|торг|оплат|залог/i); }
    // строки, которые уже стали полями или не нужны на сайте
    mark(/(^|\s)\d{1,2}\s*\/\s*\d{1,2}\s*\/\s*\d{1,2}(\s|$)/);
    mark(/^\d{2,4}([.,]\d)?(\s*\/\s*\d{2,4}([.,]\d)?)?\s*(м\s*2|м²|кв\.?\s*м|квм|m2)\.?$/i);
    mark(/^(цена|стоимость)?[\s:]*\$?\s*\d[\d\s]*\s*(\$|usd|у\.?\s?е\.?)?\.?$/i);
    mark(/^(цена|стоимость)\b/i);
    mark(/^\+?\d[\d\s()-]{8,}$/);
    mark(/пишите|\bлс\b|личку|подробной информаци|^салим/i);
    mark(/^(срочно\s+)?сда[её]тся[.!]?$|^(срочно\s+)?прода[её]тся[.!]?$/i);
    f.description = lines.filter((x, i) => !used.has(i)).join('\n');
    return f;
  }
  root.parsePost = parsePost;
  if (typeof module !== 'undefined') module.exports = { parsePost };
})(typeof window !== 'undefined' ? window : globalThis);
