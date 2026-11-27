/* مرتلين بالروح والذهن أيضا — v1 */
'use strict';

var DATA = {};
var BIBLE_BY_ID = {};
var MUSIC_INDEX = {};

var WDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
var GMONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

var SERVICE_AR = {
  'Vespers Psalmody': 'تسبحة عشية', 'Matins Psalmody': 'تسبحة باكر',
  'Vespers': 'عشية', 'Matins': 'باكر', 'Liturgy': 'القداس',
  'Liturgy of the Word': 'قداس الكلمة', 'Liturgy of the Faithful': 'قداس المؤمنين',
  'Liturgy of St Basil': 'القداس الباسيلي', 'Midnight Psalmody': 'تسبحة نصف الليل',
  'Praises': 'التسبحة', 'Procession': 'الزفة', 'Bridegrooms Procession': 'زفة العريس',
  'Gospel Response': 'رد الإنجيل', 'Praxis Response': 'رد البركسيس'
};

function arNum(n) { return String(n).replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }
function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

/* ---------- data loading ---------- */
function fetchJSON(url) {
  return new Promise(function (resolve, reject) {
    if (location.protocol !== 'file:') {
      fetch(url).then(function (r) { return r.json(); }).then(resolve, reject);
      return;
    }
    /* Android WebView: fetch() rejects file:// URLs; XHR works with allowFileAccessFromFileURLs */
    var x = new XMLHttpRequest();
    x.open('GET', url, true);
    x.onreadystatechange = function () {
      if (x.readyState !== 4) return;
      if (x.status === 0 || (x.status >= 200 && x.status < 300)) {
        try { resolve(JSON.parse(x.responseText)); } catch (e) { reject(e); }
      } else reject(new Error('HTTP ' + x.status));
    };
    x.send();
  });
}
function loadAll() {
  var files = ['lectionary', 'bible', 'synax', 'meta', 'agpeya', 'hymns', 'music_index', 'shorot_index', 'books_index', 'liturgies', 'tasbeha', 'pascha', 'book_tocs'];
  return Promise.all(files.map(function (f) {
    return fetchJSON('assets/data/' + f + '.json');
  })).then(function (arr) {
    files.forEach(function (f, i) { DATA[f] = arr[i]; });
    DATA.bible.books.forEach(function (b) { BIBLE_BY_ID[b.i] = b; });
    MUSIC_INDEX = DATA.music_index || {};
  });
}

/* ---------- dates ---------- */
function fmtDate(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function parseDate(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function gdateAr(d) { return WDAYS[d.getDay()] + ' ' + arNum(d.getDate()) + ' ' + GMONTHS[d.getMonth()] + ' ' + arNum(d.getFullYear()); }

/* Julian day -> Coptic (for dates outside lectionary range) */
var COPTIC_EPOCH = 1824665;
function jdFromGregorian(y, m, d) {
  var a = Math.floor((14 - m) / 12), y2 = y + 4800 - a, m2 = m + 12 * a - 3;
  return d + Math.floor((153 * m2 + 2) / 5) + 365 * y2 + Math.floor(y2 / 4) - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
}
function copticFromGregorian(y, m, d) {
  var jd = jdFromGregorian(y, m, d) - COPTIC_EPOCH;
  var year = Math.floor(jd / 1461);
  var cycle = jd % 1461;
  var yin = Math.floor(cycle / 365);
  var day = cycle % 365;
  return { year: year * 4 + yin + 1, month: Math.floor(day / 30) + 1, day: day % 30 + 1 };
}
function copticLabel(cd) {
  return arNum(cd.day) + ' ' + DATA.meta.months_ar[cd.month - 1] + ' ' + arNum(cd.year) + ' ش';
}

/* ---------- bible passage resolution ---------- */
function parseRanges(v, chLen) {
  var out = [];
  String(v).split(',').forEach(function (part) {
    part = part.trim();
    var m = part.match(/^(\d+)-(\d+|end)$/);
    if (m) out.push([+m[1], m[2] === 'end' ? chLen : +m[2]]);
    else if (/^\d+$/.test(part)) out.push([+part, +part]);
  });
  return out;
}
function resolvePassage(p) {
  var book = BIBLE_BY_ID[p.b];
  if (!book) return { label: '', verses: [] };
  var segs = [{ c: p.c, v: p.v }].concat(p.x || []);
  var verses = [];
  segs.forEach(function (s) {
    var ch = book.c[s.c - 1] || [];
    var cch = (book.cc && book.cc[s.c - 1]) || [];
    parseRanges(s.v, ch.length).forEach(function (rg) {
      for (var v = rg[0]; v <= rg[1] && v <= ch.length; v++) {
        verses.push({ ch: s.c, num: v, text: ch[v - 1], coptic: cch[v - 1] || null });
      }
    });
  });
  var label = p.dr || (book.n + ' ' + segs.map(function (s) { return arNum(s.c) + ': ' + arNum(String(s.v).replace('-end', '')); }).join('، '));
  return { label: label, verses: verses, book: book };
}

/* ---------- shorot on/off preference ---------- */
var FONT_SCALE = 1;
function applyFontScale() {
  try { FONT_SCALE = +(localStorage.getItem('fontScale') || 1); } catch (e) { FONT_SCALE = 1; }
  if (FONT_SCALE < 0 || FONT_SCALE > 3) FONT_SCALE = 1;
  document.body.classList.remove('fs-0', 'fs-2', 'fs-3');
  if (FONT_SCALE !== 1) document.body.classList.add('fs-' + FONT_SCALE);
}
function setFontScale(i) { FONT_SCALE = i; try { localStorage.setItem('fontScale', String(i)); } catch (e) {} applyFontScale(); }
function fontRow() {
  var row = el('div', 'font-row');
  row.appendChild(el('div', 'lbl', 'حجم الخط'));
  ['صغير', 'عادي', 'كبير', 'أكبر'].forEach(function (t, i) {
    var b = el('button', FONT_SCALE === i ? 'on' : '', t);
    b.addEventListener('click', function () {
      setFontScale(i);
      row.querySelectorAll('button').forEach(function (x, xi) { x.classList.toggle('on', xi === i); });
    });
    row.appendChild(b);
  });
  return row;
}
var SHOROT_ON = true;
try { SHOROT_ON = localStorage.getItem('shorotMode') !== 'off'; } catch (e) {}
function setShorotMode(on) { SHOROT_ON = on; try { localStorage.setItem('shorotMode', on ? 'on' : 'off'); } catch (e) {} }
function shorotToggleRow() {
  var bar = el('div', 'shorot-toggle');
  bar.appendChild(el('span', 'lbl', 'فتح الألحان بالهزات'));
  var sw = el('button', 'switch' + (SHOROT_ON ? ' on' : ''));
  sw.setAttribute('aria-label', 'فتح الألحان بالهزات');
  sw.appendChild(el('span', 'knob'));
  sw.addEventListener('click', function () { setShorotMode(!SHOROT_ON); render(); });
  bar.appendChild(sw);
  return bar;
}

/* ---------- routing ---------- */
var navDepth = 0;
function go(hash) { navDepth++; location.hash = hash; }
window.addEventListener('hashchange', render);
window.addEventListener('popstate', function () { navDepth = Math.max(0, navDepth - 1); });
function setBannerH() {
  var b = document.querySelector('.banner');
  if (b) document.documentElement.style.setProperty('--bannerh', b.offsetHeight + 'px');
}
window.addEventListener('resize', setBannerH);
document.addEventListener('DOMContentLoaded', function () {
  setBannerH();
  setTimeout(setBannerH, 300);
  applyFontScale();
  document.getElementById('backbtn').addEventListener('click', function () {
    if (navDepth > 1) history.back(); else go('#/');
  });
  document.getElementById('drawerbtn').addEventListener('click', openDrawer);
  document.getElementById('drawer-close').addEventListener('click', closeDrawer);
  document.getElementById('drawer-overlay').addEventListener('click', closeDrawer);
  document.getElementById('drawer-search').addEventListener('input', function () { filterDrawer(this.value); });
  loadAll().then(function () {
    document.getElementById('splash').style.display = 'none';
    render();
  }).catch(function (e) {
    document.querySelector('#splash .splash-sub').textContent = 'تعذر تحميل البيانات';
  });
});

function setTitle(t, showBack) {
  document.getElementById('backbtn').classList.toggle('show', !!showBack);
}

var HYMN_NAME_AR = {
  '6th Hour Psalm': 'مزمور الساعة السادسة', 'A Proud Name (Ouran Enshoushou)': 'اسم فخم (أوران إنشوشو)',
  'Acts Response': 'رد الإبركسيس', 'Adam Psali': 'بسالي آدم', 'Afrek Etve': 'أفرك إتفه',
  'Al El Qorban': 'آل القربان', 'Alleluia The Thought of Man': 'الليلويا فكر الإنسان',
  'Amen Amen Amen Ton Thanaton': 'آمين آمين آمين موتك', 'Apetjeek Evol': 'أبشيك إيفول',
  'As it Was (Osberein)': 'كما كان (أوسبيرين)', 'Aspasmos Adam': 'أسباسموس آدم',
  'Aspasmos Adam (1st Sunday)': 'أسباسموس آدم (الأحد الأول)', 'Aspasmos Adam (2nd Sunday)': 'أسباسموس آدم (الأحد الثاني)',
  'Aspasmos Adam (4th Sunday)': 'أسباسموس آدم (الأحد الرابع)', 'Aspasmos Watos': 'أسباسموس واطس',
  'Christ has Ascended (Khristos Analipsees)': 'المسيح صعد (خرستوس أنالبسيس)', 'Communion Hymn: Afrek Etve': 'لحن التناول: أفرك إتفه',
  'Conclusion of Pascha Service': 'ختام خدمة البصخة', 'Conclusion to the Exposition': 'ختام تفسير الآية',
  'Doxa Patri': 'المجد للآب', 'Doxology': 'ذكصولوجية', 'Doxology for St. Mary': 'مديح السيدة العذراء',
  'Doxology of Pascha': 'مديح البصخة', 'Eklenomen Tagonata': 'إكلينومين تاجوناتا',
  'End of Service Hymn': 'لحن ختام الخدمة', 'End of Service Hymn (Aketchi)': 'لحن ختام الخدمة (أكيتشي)',
  'Enthoten Ze': 'إنثوتين زي', 'Fifth Doxology': 'المديح الخامس', 'First Aspasmos Watos': 'أسباسموس واطس الأول',
  'For Truly (Ontos)': 'بالحقيقة (أونطوس)', 'Genethlion': 'جنيسليون',
  'Glorification Hymn for St. Mena': 'تمجيد القديس مينا', 'Golgotha': 'الجلجثة', 'Gospel Response': 'رد الإنجيل',
  'Greet One Another': 'سلموا بعضكم على بعض', 'Hiten': 'هيتين', 'Homily Readings (Okaty)': 'قراءات العظة (أوكاتي)',
  'Hymn for Communion': 'لحن التناول', 'Hymn for Communion (A Great Mystery)': 'لحن التناول (سر عظيم)',
  'Hymn for King Constantine': 'لحن الملك قسطنطين', 'Hymn of the Cross (Fai Etafenf)': 'لحن الصليب (فاي إتافينف)',
  'Ic Pateer (Great)': 'إك باتير (الكبير)', 'Intercessions': 'الشفاعات',
  'Introduction to Gospel Reading (Ke Ipertou)': 'مقدمة قراءة الإنجيل (كي إيبرتو)',
  'Introduction to the Exposition (Daytime Hours)': 'مقدمة تفسير الآية (ساعات النهار)',
  'Introduction to the Exposition (Nighttime Hours)': 'مقدمة تفسير الآية (ساعات الليل)',
  'Kyrios': 'كيريوس', 'Lord Have Mercy (Keriye Eleyson)': 'يا رب ارحم (كيريي إليسون)',
  'Monday Gospel Response': 'رد إنجيل الاثنين', 'My God My God (Panouti Panouti)': 'إلهي إلهي (بانوطي بانوطي)',
  'My Lord': 'يا ربي', 'My Lord (Pachoise)': 'يا ربي (باشويس)', 'Nirwmi': 'نيرومي',
  'O King of Peace': 'يا ملك السلام', 'O Mother of Light': 'يا أم النور', 'Old Testament Readings': 'قراءات العهد القديم',
  'One is the All Holy Father': 'واحد هو الآب الكلي قداسة', 'Paralex': 'البارالكس',
  'Pauline (Hebrews 1:1-2:4)': 'البولس (عبرانيين ١:١ - ٢:٤)', 'Penishti': 'بينيشتي', 'Penishti (Great)': 'بينيشتي (الكبير)',
  'Pi Ehmot Ghar': 'بي إهموت جار', 'Praxis Response': 'رد البركسيس', 'Praxis Response (2nd Sunday)': 'رد البركسيس (الأحد الثاني)',
  'Praxis Response (4th Sunday)': 'رد البركسيس (الأحد الرابع)', 'Praxis Response (Share Efnouti)': 'رد البركسيس (شاري إفنوتي)',
  'Pray for these Holy and Precious Gifts': 'اطلبوا عن هذه القرابين المقدسة الكريمة', 'Procession of Judas': 'زفة يهوذا',
  'Procession of the Lamb': 'زفة الحمل', 'Procession of the Lamb (Alleluia Fai Pe Piehoou)': 'زفة الحمل (الليلويا فاي بي بيهو)',
  'Prophecy Readings': 'قراءات النبوات', 'Psalm (Psalm 118:26,28)': 'المزمور (مز ١١٨: ٢٦، ٢٨)',
  'Psalm (Psalm 72:15)': 'المزمور (مز ٧٢: ١٥)', 'Psalm 150': 'مزمور ١٥٠', 'Psalm 150 Response': 'رد مزمور ١٥٠',
  'Psalm 44:6 - Your Throne (Pek Ethronos)': 'كرسيك يا الله (بك إثرونوس)', 'Psalm 54:21 - His Words (Avechenon)': 'كلماته (أفيشينون)',
  'Psalm Response': 'رد المزمور', 'Rejoice O Theotokos (Shere Theotoke)': 'السلام لك يا والدة الإله (شيري ثيؤطوكي)',
  'Remember Me O My Lord': 'اذكرني يا رب', 'Second Adam Aspasmos': 'أسباسموس آدم الثاني',
  'Second Aspasmos Watos': 'أسباسموس واطس الثاني', 'Sixth Doxology': 'المديح السادس',
  'Tawadros To Makario': 'ثاوذورس المكرم', 'The Acts of the Apostles (1:15-20)': 'سفر الأعمال (١: ١٥-٢٠)',
  'The Creed': 'قانون الإيمان', 'The Golden Censer (Tee Shouri)': 'المجمرة الذهبية (تي شوري)',
  'The Great High Priest (Meghalo)': 'رئيس الكهنة العظيم (ميغالو)',
  'The Hymn of the Censer (Entho te Tee Shouri)': 'لحن المجمرة (إنثو تي تي شوري)',
  'The Hymn of the Censer (Tee Shouri)': 'لحن المجمرة (تي شوري)',
  'The Pauline Epistle (Ethve Tianastasees)': 'البولس (إثفي تياناستاسيس)',
  'The Pauline Epistle (Tee Epistoly)': 'البولس (تي إبيستولي)',
  'Third Aspasmos Watos': 'أسباسموس واطس الثالث', 'Through the Intercessions': 'بشفاعات',
  'Tovhina': 'طوبهينا', 'Trisagion': 'الثلاث تقديسات', 'Trisagion (Agios)': 'الثلاث تقديسات (أجيوس)',
  'Tuesday Gospel Response': 'رد إنجيل الثلاثاء', 'Verses of Cymbals': 'أبيات الصنوج',
  'Watos Psali': 'بسالي واطس', 'We Look for the Resurrection': 'وننتظر قيامة الأموات',
  'Wednesday Gospel Response': 'رد إنجيل الأربعاء'
};
function firstLine(content) {
  var s = String(content).split(/\n/)[0].split(/[.،:]/)[0].trim();
  if (!s) return null;
  return s.length > 60 ? s.slice(0, 60) + '…' : s;
}
function arTitle(h) {
  try {
    var paras = h.tx.paragraphs, i, j, c, s;
    for (i = 0; i < paras.length; i++) {
      for (j = 0; j < paras[i].columns.length; j++) {
        c = paras[i].columns[j];
        if (c.language === 'Arabic') { s = firstLine(c.content); if (s) return s; }
      }
    }
  } catch (e) {}
  if (h.n && HYMN_NAME_AR[h.n]) return HYMN_NAME_AR[h.n];
  try {
    var paras2 = h.tx.paragraphs, i2, j2, c2, s2;
    for (i2 = 0; i2 < paras2.length; i2++) {
      for (j2 = 0; j2 < paras2[i2].columns.length; j2++) {
        c2 = paras2[i2].columns[j2];
        if (c2.language === 'Coptic') { s2 = firstLine(c2.content); if (s2) return s2; }
      }
    }
  } catch (e) {}
  return 'لحن قبطي';
}
function route() { return location.hash.replace(/^#\/?/, '').replace(/[?#].*$/, '').split('/'); }

/* ---------- slide-out navigation drawer (Coptic Reader style) ---------- */
var SECTIONS = [
  ['liturgies', 'القداسات', 'assets/img/liturgies.jpg'],
  ['pascha', 'البصخة المقدسة', 'assets/img/pascha_tile.jpg'],
  ['agpeya', 'أجبية', 'assets/img/agpeya.jpg'],
  ['tasbeha', 'الابصلمودية', 'assets/img/tasbeha.jpg'],
  ['today', 'القراءات', 'assets/img/today.jpg'],
  ['tasbeha-today', 'تسبحة اليوم', 'assets/img/tasbeha_today.jpg'],
  ['liturgy-today', 'قداس اليوم', 'assets/img/liturgy_today.jpg'],
  ['bible', 'الكتاب المقدس', 'assets/img/bible.jpg'],
  ['hymns', 'مناسبات', 'assets/img/hymns.jpg'],
  ['hymns/glorifications', 'مدائح', 'assets/img/madayeh.jpg'],
  ['synax', 'السنكسار', 'assets/img/synax.jpg'],
  ['sources', 'المصادر', 'assets/img/sources.jpg'],
  ['shorot', 'الهزات', 'assets/img/shorot.jpg']
];
function drawerMode(r) { return 'main'; }
function closeDrawer() { document.body.classList.remove('drawer-open'); }
function drawerRow(title, sub, mark, route, cur) {
  var row = el('div', 'drawer-row' + ((cur === route || cur.indexOf(route + '/') === 0) ? ' cur' : ''));
  row.dataset.k = normAr(title);
  row.appendChild(el('div', 't', esc(title)));
  if (mark) row.appendChild(el('div', 'mark', esc(mark)));
  if (sub) row.appendChild(el('div', 's', esc(sub)));
  row.addEventListener('click', function () { closeDrawer(); go(route); });
  return row;
}
var HYMN_INDEX = null;
function buildHymnIndex() {
  if (HYMN_INDEX) return HYMN_INDEX;
  var ix = [];
  (DATA.hymns || []).forEach(function (s) {
    (s.sv || []).forEach(function (sv, svi) {
      (sv.h || []).forEach(function (h, hi) {
        var title = arTitle(h);
        var A = hymnAssets(h, title);
        if (!A.text && !A.hazzat && !A.music) return;
        var marks = [];
        if (A.hazzat) marks.push('هزات');
        if (A.music) marks.push('نوتة');
        ix.push({ n: title, k: normAr(title), sub: s.n, mark: marks.join(' • '),
          route: '#/hymn/' + s.id + '/' + svi + '/' + hi });
      });
    });
  });
  ((DATA.shorot_index && DATA.shorot_index.seasons) || []).forEach(function (ss) {
    ss.hymns.forEach(function (h, i) {
      if (!h.imgs.length) return;
      ix.push({ n: h.t, k: normAr(h.t), sub: ss.name + ' — هزات', mark: 'هزات', route: '#/shorot/' + ss.id + '/' + i });
    });
  });
  HYMN_INDEX = ix;
  return ix;
}
function openDrawer() {
  var info = todayInfo(fmtDate(new Date()));
  var bn = document.getElementById('drawer-banner');
  bn.innerHTML = '';
  bn.appendChild(el('div', 's1', esc(info.feast || 'موسم الكنيسة')));
  bn.appendChild(el('div', 's2', esc(copticLabel(info.cd))));
  bn.appendChild(el('div', 's3', esc(gdateAr(info.d))));
  var list = document.getElementById('drawer-list');
  list.innerHTML = '';
  var cur = '#' + location.hash.replace(/^#/, '').replace(/[?#].*$/, '').replace(/\/$/, '');
  SECTIONS.forEach(function (s) {
    var route = '#/' + s[0];
    var row = el('div', 'drawer-row folder' + (cur.indexOf(route) === 0 ? ' cur' : ''));
    var im = el('img', 'fi'); im.src = s[2]; im.alt = ''; im.loading = 'lazy';
    row.appendChild(im);
    row.appendChild(el('div', 't', esc(s[1])));
    row.appendChild(el('div', 'chev', '‹'));
    row.addEventListener('click', function () { closeDrawer(); go(route); });
    list.appendChild(row);
  });
  var fr = document.querySelector('#drawer .font-row');
  if (fr) fr.remove();
  document.getElementById('drawer-list').parentNode.insertBefore(fontRow(), document.getElementById('drawer-list'));
  document.getElementById('drawer-search').value = '';
  document.body.classList.add('drawer-open');
}
function filterDrawer(q) {
  q = normAr(q);
  var list = document.getElementById('drawer-list');
  if (q.length < 2) {
    if (list.dataset.mode === 'search') { list.dataset.mode = ''; openDrawer(); document.getElementById('drawer-search').value = q; }
    return;
  }
  list.dataset.mode = 'search';
  list.innerHTML = '';
  var hits = 0;
  buildHymnIndex().forEach(function (e2) {
    if (hits >= 60) return;
    if (e2.k.indexOf(q) < 0) return;
    hits++;
    list.appendChild(drawerRow(e2.n, e2.sub, e2.mark, e2.route, ''));
  });
  if (!hits) list.appendChild(el('div', 'empty-note', 'لا نتائج مطابقة.'));
}


function render() {
  navDepth++;
  closeDrawer();
  var r = route();
  document.getElementById('drawerbtn').classList.toggle('show', !!drawerMode(r));
  if (/[?&]drawer=1/.test(location.hash)) setTimeout(openDrawer, 60);
  var main = document.getElementById('app');
  main.innerHTML = '';
  window.scrollTo(0, 0);
  if (!r[0]) return renderHome(main);
  if (r[0] === 'today') return renderToday(main, r[1] || fmtDate(new Date()));
  if (r[0] === 'bible' && r[2]) return renderChapter(main, +r[1], +r[2]);
  if (r[0] === 'bible' && r[1]) return renderBook(main, +r[1]);
  if (r[0] === 'bible') return renderBible(main);
  if (r[0] === 'agpeya' && r[1]) return renderAgpeyaHour(main, r[1]);
  if (r[0] === 'agpeya') return renderAgpeya(main);
  if (r[0] === 'hymns' && r[1]) return renderSeason(main, r[1]);
  if (r[0] === 'hymns') return renderHymns(main);
  if (r[0] === 'hymn') return renderHymn(main, r[1], +r[2], +r[3], r[4], +(r[5] || 0), r[6]);
  if (r[0] === 'shorot' && r[2]) return renderShorotHymn(main, r[1], +r[2], r[3]);
  if (r[0] === 'shorot' && r[1]) return renderShorotSeason(main, r[1]);
  if (r[0] === 'sources') return renderSources(main);
  if (r[0] === 'shorot') return renderShorot(main);
  if (r[0] === 'liturgies' && r[2]) return renderPrayerText(main, 'liturgies', r[1], +r[2]);
  if (r[0] === 'liturgies' && r[1]) return renderPrayerBook(main, 'liturgies', r[1]);
  if (r[0] === 'liturgies') return renderLiturgies(main);
  if (r[0] === 'tasbeha-today') return renderTasbehaToday(main, r[1] || fmtDate(new Date()));
  if (r[0] === 'liturgy-today') return renderLiturgyToday(main, r[1] || fmtDate(new Date()));
  if (r[0] === 'tasbeha' && r[1]) return renderPrayerText(main, 'tasbeha', 'annual_psalmody', +r[1]);
  if (r[0] === 'tasbeha') return renderPrayerBook(main, 'tasbeha', 'annual_psalmody');
  if (r[0] === 'pascha' && r[2] != null) return renderPaschaPage(main, +r[1], r[2]);
  if (r[0] === 'pascha' && r[1] != null) return renderPaschaDay(main, +r[1]);
  if (r[0] === 'pascha') return renderPascha(main);
  if (r[0] === 'book' && r[2]) return renderBookPage(main, r[1], +r[2], r[3]);
  if (r[0] === 'book' && r[1]) return renderBook(main, r[1]);
  if (r[0] === 'synax' && r[2]) return renderSynaxDay(main, +r[1], +r[2]);
  if (r[0] === 'synax' && r[1]) return renderSynaxMonth(main, +r[1]);
  if (r[0] === 'synax') return renderSynax(main);
  renderHome(main);
}

/* ---------- home ---------- */
function todayInfo(dateStr) {
  var d = parseDate(dateStr);
  var day = DATA.lectionary.days[dateStr];
  var cd = day ? { day: day[0][0], month: day[0][1], year: day[0][2] } : copticFromGregorian(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return { d: d, day: day, cd: cd, feast: day && day[1] ? day[1] : null };
}

function renderHome(main) {
  setTitle('', false);
  var info = todayInfo(fmtDate(new Date()));
  var sb = el('div', 'season-banner');
  var img = el('img'); img.src = 'assets/img/banner.jpg'; img.alt = '';
  sb.appendChild(img);
  var tx = el('div', 'tx');
  tx.appendChild(el('div', 's1', 'موسم الكنيسة'));
  tx.appendChild(el('div', 's2', esc(info.feast || copticLabel(info.cd))));
  tx.appendChild(el('div', 's3', esc(gdateAr(info.d) + ' — ' + copticLabel(info.cd))));
  sb.appendChild(tx);
  main.appendChild(sb);

  var panel = el('div', 'panel');
  panel.appendChild(el('div', 'panel-title', 'محتويات المكتبة'));
  var tiles = el('div', 'tiles');
  [
    ['liturgies', 'القداسات', 'assets/img/liturgies.jpg'],
    ['pascha', 'البصخة المقدسة', 'assets/img/pascha_tile.jpg'],
    ['agpeya', 'أجبية', 'assets/img/agpeya.jpg'],
    ['tasbeha', 'الابصلمودية', 'assets/img/tasbeha.jpg'],
    ['today', 'القراءات', 'assets/img/today.jpg'],
    ['tasbeha-today', 'تسبحة اليوم', 'assets/img/tasbeha_today.jpg'],
    ['liturgy-today', 'قداس اليوم', 'assets/img/liturgy_today.jpg'],
    ['bible', 'الكتاب المقدس', 'assets/img/bible.jpg'],
    ['hymns', 'مناسبات', 'assets/img/hymns.jpg'],
    ['hymns/glorifications', 'مدائح', 'assets/img/madayeh.jpg'],
    ['synax', 'السنكسار', 'assets/img/synax.jpg'],
    ['sources', 'المصادر', 'assets/img/sources.jpg'],
    ['shorot', 'الهزات', 'assets/img/shorot.jpg']
  ].forEach(function (s) {
    var t = el('div', 'tile');
    var im = el('img'); im.src = s[2]; im.alt = s[1]; im.loading = 'lazy';
    t.appendChild(im);
    t.appendChild(el('div', 'cap', s[1]));
    t.addEventListener('click', function () { go('#/' + s[0]); });
    tiles.appendChild(t);
  });
  panel.appendChild(tiles);
  panel.appendChild(el('div', 'credit-line', 'الأيقونات من ويكيميديا كومنز — ملك عام و CC BY-SA'));
  main.appendChild(panel);
}

/* ---------- today (lectionary) ---------- */
function renderToday(main, dateStr) {
  setTitle('قراءات اليوم', true);
  var info = todayInfo(dateStr);

  var nav = el('div', 'date-nav');
  var prev = el('button', null, '‹ السابق');
  var next = el('button', null, 'التالي ›');
  prev.addEventListener('click', function () { var d = parseDate(dateStr); d.setDate(d.getDate() - 1); go('#/today/' + fmtDate(d)); });
  next.addEventListener('click', function () { var d = parseDate(dateStr); d.setDate(d.getDate() + 1); go('#/today/' + fmtDate(d)); });
  var cur = el('div', 'cur');
  cur.appendChild(el('div', 'g', esc(gdateAr(info.d))));
  cur.appendChild(el('div', 'c', esc(copticLabel(info.cd))));
  if (info.feast) cur.appendChild(el('div', 'f', esc(info.feast)));
  nav.appendChild(prev); nav.appendChild(cur); nav.appendChild(next);
  main.appendChild(nav);

  if (!info.day) {
    main.appendChild(el('div', 'empty-note', 'لا تتوفر قراءات محفوظة لهذا التاريخ (القراءات متاحة من ٢٠٢٥ إلى ٢٠٣٥).'));
    return;
  }
  renderLectSections(main, info, null);
}

/* ---------- hazzat in place (كتب الهزات داخل القراءات) ---------- */
function tocRange(bid, p) {
  var items = (DATA.book_tocs || {})[bid];
  if (!items || !items.length) return null;
  var pages = items.map(function (it) { return it.p; }).sort(function (a, b) { return a - b; });
  var start = null, title = null;
  for (var i = 0; i < items.length; i++) { if (items[i].p === p && start === null) { start = p; title = items[i].t; } }
  if (start === null) return null;
  var end = null;
  for (var j = 0; j < pages.length; j++) { if (pages[j] > p) { end = pages[j] - 1; break; } }
  var bk = bookById(bid);
  if (end === null) end = bk ? bk.pages : p;
  if (end < start) end = start;
  return { start: start, end: end, title: title };
}
function bookRangeGo(bid, p) {
  var rg = tocRange(bid, p);
  return '#/book/' + bid + '/' + p + (rg ? '/' + rg.start + '-' + rg.end : '');
}
function hzRow(t, p, bid) {
  var row = el('div', 'row hz-row');
  row.appendChild(el('div', 't', esc(t)));
  row.appendChild(el('div', 's', 'هزات'));
  row.appendChild(el('div', 'chev', '‹'));
  row.addEventListener('click', function () { go(bookRangeGo(bid || 'kiahk_nativity', p)); });
  return row;
}
var KIAHK_ORD = { 1: 'الأول', 2: 'الثاني', 3: 'الثالث', 4: 'الرابع' };
function kiahkSunday(info) {
  if (!info.day || info.cd.month !== 4 || !info.day[2]) return 0;
  var m = { 'الأحد الأول': 1, 'الأحد الثاني': 2, 'الأحد الثالث': 3, 'الأحد الرابع': 4 }[info.day[2]];
  return m || 0;
}
function kiahkBeforeGospel(secT, n) {
  if (secT === 'العشية' || secT === 'باكر') return [hzRow('مرد مزمور عشية وباكر لشهر كيهك', 21)];
  if (secT === 'قداس') return [n === 2 ? hzRow('مزمور قداس الأحد الثاني من كيهك', 35) : hzRow('مرد المزمور لشهر كيهك', 36)];
  return [];
}
function kiahkAfterGospel(secT, n) {
  if (secT === 'العشية') return [hzRow('مرد إنجيل عشية الأحد ' + KIAHK_ORD[n], n <= 3 ? 22 : 23)];
  if (secT === 'باكر') return [hzRow('مرد إنجيل باكر الأحد ' + KIAHK_ORD[n], n <= 2 ? 23 : 24)];
  if (secT === 'قداس') return [hzRow('مرد إنجيل قداس الأحد ' + KIAHK_ORD[n], n <= 2 ? 38 : 39)];
  return [];
}
function kiahkPraxis(n) {
  return [hzRow('مرد الإبركسيس للأحد ' + (n === 2 ? 'الثاني' : n === 4 ? 'الرابع' : 'الأول والثالث'), { 1: 31, 2: 32, 3: 31, 4: 33 }[n]),
          hzRow('أسبازموس آدام للأحد ' + KIAHK_ORD[n], { 1: 39, 2: 41, 3: 42, 4: 46 }[n])];
}


/* ---------- هزات المواسم داخل القراءات (باقي الكتب) ---------- */
function seasonHzList(info) {
  var out = [];
  if (!info || !info.d) return out;
  var off = daysBetween(info.d, copticEasterDate(info.d.getFullYear()));
  var cd = info.cd, wd = info.d.getDay();
  var RES = 'resurrection', NAY = 'nayrouz_cross', LENT = 'lent_nineveh', TAQS = 'taqs_sanawi';
  function ctx(bid, name, o) { return { bid: bid, name: name, tasbeha: o.tasbeha || [], before: o.before || {}, after: o.after || {}, praxis: o.praxis || [], liturgy: o.liturgy || [] }; }

  if (off >= 0 && off <= 39) out.push(ctx(RES, 'عيد القيامة والخمسين المقدسة', {
    tasbeha: [[15, 'أرباع الناقوس الفرايحي'], [42, 'مقدمة الذكصولوجيات وذكصولوجيات القيامة'], [47, 'ذكصولوجية الملاك ميخائيل'], [50, 'المزمور السنجاري المختصر'], [51, 'مرد مزمور وإنجيل باكر'], [52, 'قانون ختام رفع البخور']],
    before: { 'قداس': [[78, 'مرد المزمور'], [78, 'طرح القيامة']], 'باكر': [[51, 'مرد المزمور']], 'العشية': [[51, 'مرد المزمور']] },
    after: { 'قداس': [[79, 'مرد إنجيل القداس']], 'باكر': [[51, 'مرد إنجيل باكر']], 'العشية': [[51, 'مرد إنجيل باكر']] },
    praxis: [[59, 'مرد الإبركسيس'], [79, 'الأسبازموس الآدام'], [86, 'الأسبازموس الواطس']],
    liturgy: [[75, 'آجيوس الفرايحي الكبير'], [77, 'مارو تشاسف'], [88, 'التوزيع الفرايحي'], [91, 'مزمور التوزيع السريع'], [94, 'مديح توزيع القيامة'], [97, 'قانون الختام']]
  }));

  if (cd.month === 1 && cd.day === 1) out.push(ctx(NAY, 'عيد النيروز', {
    tasbeha: [[5, 'أرباع الناقوس لعيد النيروز'], [9, 'مقدمة الذكصولوجيات'], [11, 'ذكصولوجية عيد النيروز'], [19, 'ختام الذكصولوجيات'], [20, 'طواف المزمور ومرد مزمور عشية وباكر'], [21, 'مرد إنجيل عشية وباكر'], [21, 'قانون ختام رفع البخور']],
    before: { 'قداس': [[26, 'مرد المزمور لعيد النيروز']], 'باكر': [[20, 'مرد المزمور لعيد النيروز']], 'العشية': [[20, 'مرد المزمور لعيد النيروز']] },
    after: { 'قداس': [[26, 'مرد إنجيل القداس لعيد النيروز']], 'باكر': [[21, 'مرد إنجيل باكر لعيد النيروز']], 'العشية': [[21, 'مرد إنجيل عشية لعيد النيروز']] },
    praxis: [[23, 'مرد الإبركسيس لعيد النيروز'], [27, 'الأسبازموس الآدام لعيد النيروز'], [28, 'الأسبازموس الواطس لعيد النيروز']],
    liturgy: [[24, 'آجيوس الفرايحي'], [30, 'التوزيع الفرايحي لعيد النيروز'], [33, 'مزمور التوزيع بالطريقة السريعة'], [34, 'مديح لتوزيع عيد النيروز'], [36, 'قانون الختام لعيد النيروز']]
  }));

  if (cd.month === 1 && cd.day >= 17 && cd.day <= 19) out.push(ctx(NAY, 'عيدا الصليب', {
    tasbeha: [[40, 'أرباع الناقوس لعيدي الصليب'], [45, 'مقدمة الذكصولوجيات'], [47, 'ذكصولوجية عيدي الصليب'], [57, 'ختام الذكصولوجيات'], [80, 'المزمور السنجاري لعشية'], [83, 'المزمور السنجاري لباكر'], [86, 'قانون ختام عشية وباكر']],
    before: { 'قداس': [[101, 'المزمور السنجاري'], [102, 'مرد المزمور لعيدي الصليب']], 'باكر': [[84, 'مرد المزمور لعيدي الصليب']], 'العشية': [[81, 'مرد المزمور لعيدي الصليب']] },
    after: { 'قداس': [[102, 'مرد إنجيل القداس لعيدي الصليب']], 'باكر': [[84, 'مرد إنجيل باكر عيدي الصليب']], 'العشية': [[81, 'مرد إنجيل عشية عيدي الصليب']] },
    praxis: [[95, 'مرد الإبركسيس لعيدي الصليب'], [104, 'الأسبازموس الآدام لعيدي الصليب'], [105, 'الأسبازموس الواطس قبطي لعيدي الصليب'], [107, 'الأسبازموس الواطس عربي لعيدي الصليب']],
    liturgy: [[98, 'محير عيدي الصليب'], [99, 'آجيوس الفرايحي'], [109, 'التوزيع الشعانيني'], [114, 'مديح لتوزيع عيدي الصليب'], [118, 'قانون ختام القداس']]
  }));

  if (cd.day === 29 && cd.month !== 1 && cd.month !== 2) {
    var feast29 = { 4: ['الميلاد', 131, 175], 7: ['البشارة', 130, 172], 9: ['القيامة', 133, 179] }[cd.month];
    var z = {
      tasbeha: [[123, 'أرباع الناقوس ليوم ٢٩ من الشهر القبطي'], [128, 'مقدمة الذكصولوجيات']],
      before: { 'قداس': [[159, 'مرد المزمور ليوم ٢٩ من الشهر القبطي']], 'باكر': [[145, 'مرد المزمور']], 'العشية': [[145, 'مرد المزمور']] },
      after: { 'قداس': [[160, 'مرد إنجيل القداس ليوم ٢٩ من الشهر القبطي']], 'باكر': [[146, 'مرد إنجيل باكر']], 'العشية': [[146, 'مرد إنجيل عشية']] },
      praxis: [[155, 'مرد الإبركسيس ليوم ٢٩ من الشهر القبطي'], [161, 'الأسبازموس الآدام'], [162, 'الأسبازموس الواطس']],
      liturgy: [[157, 'آجيوس الفرايحي'], [165, 'التوزيع الفرايحي'], [170, 'المزمور المائة والخمسون بالطريقة السريعة'], [187, 'قانون الختام']]
    };
    if (feast29) {
      z.tasbeha.push([feast29[1], 'ذكصولوجية عيد ' + feast29[0]]);
      z.liturgy.push([feast29[2], 'مديح توزيع عيد ' + feast29[0]]);
    }
    z.tasbeha.push([143, 'ختام الذكصولوجيات'], [145, 'مرد مزمور وإنجيل عشية وباكر'], [148, 'قانون ختام رفع البخور']);
    out.push(ctx(NAY, 'التاسع والعشرون من الشهر القبطي', z));
  }

  if (off >= -69 && off <= -66) {
    var nv = {
      tasbeha: [[26, 'لحن كيريه ليسون'], [28, 'مقدمة الذكصولوجيات'], [35, 'ذكصولوجية صوم نينوى'], [38, 'الطلبة'], [46, 'ختام صلوات باكر']],
      before: {},
      after: { 'قداس': [[63, 'مردات أناجيل القداس في صوم نينوى']], 'باكر': [[44, 'مردات أناجيل باكر صوم نينوى']] },
      praxis: [[65, 'أسبازموس آدام قبطي'], [70, 'أسبازموس واطس قبطي']],
      liturgy: [[76, 'توزيع صوم نينوى'], [85, 'لحن يونا بى إبروفيتيس'], [222, 'مديح صوم نينوى']]
    };
    if (off === -66) {
      nv.after['قداس'] = [[64, 'مرد إنجيل قداس خميس فصح نينوى']];
      nv.after['باكر'] = [[45, 'مرد إنجيل باكر خميس فصح نينوى']];
    }
    out.push(ctx(LENT, 'صوم نينوى', nv));
  }

  if (off >= -55 && off <= -8) {
    var ORD6 = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس'];
    var sunN = (wd === 0 && off >= -49 && off <= -14 && (off + 49) % 7 === 0) ? ((off + 49) / 7 + 1) : 0;
    var wknd = (wd === 0 || wd === 6);
    var L = { tasbeha: [], before: {}, after: {}, praxis: [], liturgy: [] };
    if (wknd) {
      L.tasbeha = [[94, 'أرباع الناقوس للسبوت والآحاد'], [101, 'مقدمة الذكصولوجيات'], [110, 'ذكصولوجية تى نيستيا الكبيرة'], [118, 'ذكصولوجية بى ماى رومى'], [120, 'مرد إنجيل باكر لسبوت وآحاد الصوم'], [121, 'قانون ختام باكر']];
      L.after = { 'قداس': [[138, 'مرد إنجيل القداس لسبوت وآحاد الصوم الكبير']], 'باكر': [[120, 'مرد إنجيل باكر لسبوت وآحاد الصوم']] };
      L.praxis = [[131, 'مرد الإبركسيس']];
      L.liturgy = [[140, 'توزيع سبوت وآحاد الصوم الكبير'], [142, 'لحن أونيشتى إمميستيريون قبطي'], [147, 'لحن أونيشتى إمميستيريون عربي']];
      if (sunN) L.liturgy.push([{ 1: 226, 2: 229, 3: 231, 4: 235, 5: 238, 6: 241 }[sunN], 'مديح الأحد ' + ORD6[sunN - 1] + ' من الصوم الكبير']);
    } else {
      L.tasbeha = [[26, 'لحن كيريه ليسون'], [28, 'مقدمة الذكصولوجيات'], [34, 'ذكصولوجية تى نيستيا'], [46, 'ختام صلوات باكر أيام الصوم']];
      L.after = { 'قداس': [[62, 'مرد إنجيل القداس في أيام الصوم']], 'باكر': [[43, 'مرد إنجيل باكر في أيام الصوم']] };
      L.praxis = [[65, 'أسبازموس آدام قبطي'], [70, 'أسبازموس واطس قبطي']];
      L.liturgy = [[76, 'توزيع أيام الصوم']];
      if (off === -10) {
        L.tasbeha.unshift([153, 'ترتيب رفع بخور باكر جمعة ختام الصوم']);
        L.liturgy.push([219, 'ترتيب القداس في جمعة ختام الصوم'], [244, 'مديح جمعة ختام الصوم']);
      }
    }
    out.push(ctx(LENT, 'الصوم الكبير', L));
  }

  if (cd.month === 5 && cd.day === 11) out.push(ctx('ghattas_loqan', 'عيد الغطاس المجيد', {
    tasbeha: [[6, 'أرباع الناقوس لعشية الغطاس'], [11, 'مقدمة الذكصولوجيات'], [13, 'الذكصولوجية الأولى للغطاس'], [15, 'الذكصولوجية الثانية للغطاس'], [22, 'ختام الذكصولوجيات'], [110, 'لحن السبع طرائق'], [134, 'مقدمة ذكصولوجيات باكر'], [136, 'ذكصولوجية الغطاس الأولى لباكر'], [139, 'ذكصولوجية الغطاس الثانية لباكر'], [152, 'قانون ختام عشية وباكر']],
    before: { 'قداس': [[182, 'المزمور السنجاري'], [184, 'مرد المزمور لعيد الغطاس']], 'باكر': [[148, 'المزمور السنجاري المختصر'], [149, 'مرد المزمور لعيد الغطاس']], 'العشية': [[24, 'المزمور السنجاري المختصر'], [25, 'مرد المزمور لعيد الغطاس']] },
    after: { 'قداس': [[186, 'مرد إنجيل قداس عيد الغطاس']], 'باكر': [[151, 'مرد إنجيل باكر عيد الغطاس']], 'العشية': [[27, 'مرد إنجيل عشية عيد الغطاس']] },
    praxis: [[165, 'مرد الإبركسيس لعيد الغطاس'], [166, 'مرد الإبركسيس ليوحنا المعمدان'], [187, 'أسبازموس آدام قبطي'], [188, 'أسبازموس آدام عربي'], [189, 'أسبازموس واطس قبطي'], [191, 'أسبازموس واطس عربي']],
    liturgy: [[131, 'لحن إيؤرو'], [155, 'لحن آللى القربان'], [157, 'هيتين نى الكبير + الهيتينيات'], [169, 'السنكسار'], [172, 'لحن أوران إنشوشو'], [179, 'محير عيد الغطاس'], [180, 'آجيوس الفرايحي'], [183, 'طواف الأب البطريرك أو المطران أو الأسقف'], [193, 'التوزيع الفرايحي لعيد الغطاس'], [32, 'صلاة الشكر للقان'], [37, 'أرباع الناقوس للقان'], [42, 'نبوات اللقان'], [50, 'لحن أوران إنشوشو للقان'], [58, 'الثلاث تقديسات'], [100, 'إبصالية واطس'], [102, 'صلاة شكر بعد اللقان']]
  }));

  if (off === -8) out.push(ctx('lazarus_palms', 'سبت لعازر', {
    tasbeha: [[6, 'أرباع الناقوس'], [7, 'مقدمة الذكصولوجيات'], [9, 'الذكصولوجية الأولى لسبت لعازر'], [10, 'الذكصولوجية الثانية لسبت لعازر'], [13, 'قانون ختام عشية وباكر']],
    before: {},
    after: { 'قداس': [[19, 'مرد إنجيل القداس لسبت لعازر']], 'باكر': [[12, 'مرد إنجيل باكر سبت لعازر']] },
    praxis: [[17, 'هيتين لعازر الأسقف'], [18, 'مرد الإبركسيس لسبت لعازر'], [20, 'الأسبازموس الآدام'], [21, 'الأسبازموس الواطس']],
    liturgy: [[23, 'قطع توزيع سبت لعازر (لازاروس)'], [27, 'مديح توزيع سبت لعازر'], [30, 'قانون ختام القداس']]
  }));

  if (off === -7) out.push(ctx('lazarus_palms', 'أحد الشعانين', {
    tasbeha: [[35, 'أرباع الناقوس لعشية'], [39, 'مقدمة الذكصولوجيات'], [41, 'الذكصولوجية الأولى للشعانين'], [43, 'الذكصولوجية الثانية للشعانين'], [45, 'الذكصولوجية الثالثة للشعانين'], [48, 'آمين كيريه ليسون ٣ مرات باللحن الكبير'], [49, 'إفلوجيمنوس الصغير'], [51, 'إفلوجيمنوس الكبير'], [56, 'مقدمة الطرح الشعانيني'], [58, 'طرح أحد الشعانين'], [68, 'أرباع الناقوس لباكر'], [105, 'قانون ختام عشية وباكر']],
    before: { 'قداس': [[125, 'المزمور السنجاري للإنجيل الأول'], [127, 'مرد المزمور لأحد الشعانين']], 'باكر': [[102, 'المزمور السنجاري المختصر'], [103, 'مرد المزمور لأحد الشعانين']], 'العشية': [[60, 'المزمور السنجاري المختصر'], [61, 'مرد المزمور لأحد الشعانين']] },
    after: { 'قداس': [[129, 'مرد الإنجيل الأول'], [130, 'مرد الإنجيل الثاني'], [132, 'مرد الإنجيل الثالث'], [137, 'مرد الإنجيل الرابع']], 'باكر': [[104, 'مرد إنجيل باكر الشعانين']], 'العشية': [[63, 'مرد إنجيل عشية الشعانين']] },
    praxis: [[116, 'مرد الإبركسيس لأحد الشعانين'], [138, 'الأسبازموس الآدام'], [139, 'الأسبازموس الواطس']],
    liturgy: [[110, 'لحن هيتين نى الكبير'], [119, 'إفلوجيمنوس الصغير'], [121, 'محير أينتشويس'], [123, 'أجيوس الفرايحي'], [126, 'طواف البطريرك أو المطران أو الأسقف الفرايحي'], [133, 'المزمور السنجاري للإنجيل الرابع'], [135, 'مزمور المُلخَّص'], [141, 'التوزيع الشعانيني'], [146, 'مدائح أحد الشعانين'], [153, 'ختام صلاة القداس'], [154, 'صلاة الجناز العام'], [84, 'طرح باكر الشعانين'], [86, 'مرد الطرح'], [87, 'أناجيل دورة باكر الشعانين']]
  }));

  if (off === -1) out.push(ctx('sabt_farah', 'سبت الفرح', {
    tasbeha: [[7, 'المزمور ١٥١ (أثوك بيه بى كوجى)'], [12, 'لحن مارين أوأونه (لبش الهوس الثاني)'], [19, 'الهوس الأول'], [24, 'لبش الهوس الأول'], [29, 'تسبحة وصلوات الأنبياء'], [51, 'الهوس الثالث بطريقة سبت الفرح'], [64, 'ألحان الهوس الثالث'], [69, 'أريبصالين'], [75, 'لحن تينين'], [86, 'لحن تين أويه إنسوك'], [90, 'أرباع الناقوس لباكر'], [93, 'بى أوينى إنطا إفمى'], [109, 'إبصالية واطس لسبت الفرح'], [114, 'مديح عربي على إبصالية سبت الفرح'], [117, 'ثيؤطوكية يوم السبت'], [125, 'الشيرات باللحن السنوي'], [134, 'مقدمة الذكصولوجيات'], [136, 'ذكصولوجية سبت الفرح'], [142, 'ختام الذكصولوجيات'], [143, 'ختام الثيؤطوكيات الواطس'], [146, 'نبوة إشعياء'], [147, 'عظة الأنبا أثناسيوس'], [177, 'الأبوغالمسيس: لحن البركة'], [178, 'لحن إيه ريه بى إسمو'], [180, 'سفر الرؤيا بالمردات'], [232, 'آمين كيريه ليسون ٣ مرات باللحن الكبير']],
    before: { 'قداس': [[251, 'المزمور الأول بالطريقة الحزايني'], [253, 'المزمور الثاني بالطريقة السنوي']], 'باكر': [[153, 'المزمور الأول بالطريقة الحزايني'], [155, 'المزمور الثاني بالطريقة السنوي']] },
    after: { 'قداس': [[259, 'مرد إنجيل قداس سبت الفرح']], 'باكر': [[160, 'مرد إنجيل باكر سبت الفرح']] },
    praxis: [[249, 'مرد الإبركسيس لسبت الفرح']],
    liturgy: [[159, 'طرح باكر سبت الفرح'], [234, 'نبوات الساعة التاسعة'], [236, 'مزمور الساعة التاسعة حزايني/سنوي'], [244, 'البولس قبطي حزايني/سنوي'], [246, 'البولس عربي'], [248, 'الكاثوليكون عربي'], [250, 'الإبركسيس عربي']]
  }));

  if (off === 0) out.push(ctx('khamseen', 'عيد القيامة المجيد', {
    tasbeha: [[8, 'أرباع الناقوس الفرايحي'], [15, 'لحن السبع طرائق'], [26, 'باقي ذكصولوجية باكر'], [39, 'مقدمة الذكصولوجيات'], [42, 'الذكصولوجية الأولى للقيامة'], [44, 'الذكصولوجية الثانية للقيامة'], [66, 'تين جوشت + آمين كيريه ليسون الكبير'], [72, 'قانون ختام باكر']],
    before: { 'قداس': [[117, 'المزمور السنجاري'], [119, 'مرد المزمور']], 'باكر': [[67, 'المزمور السنجاري المختصر'], [69, 'مرد المزمور']] },
    after: { 'قداس': [[123, 'مرد إنجيل قداس القيامة']], 'باكر': [[71, 'مرد إنجيل باكر القيامة']] },
    praxis: [[95, 'مرد الإبركسيس لعيد القيامة'], [124, 'أسبازموس آدام الأول'], [128, 'أسبازموس آدام الثاني'], [129, 'أسبازموس آدام الثالث'], [131, 'أسبازموس واطس']],
    liturgy: [[76, 'لحن آللى القربان'], [82, 'هيتين نى الكبير + الهيتينيات'], [86, 'البولس الفرايحي'], [100, 'كاطانى خوروس الكبير'], [103, 'أو نيم ناى'], [104, 'يا كل الصفوف السمائيين'], [108, 'تمثيل القيامة'], [110, 'خرستوس آنيستى الكبير'], [113, 'تين آناسطاسين'], [114, 'بى خرستوس آفطونف (ختام الدورة)'], [115, 'محير القيامة'], [116, 'أجيوس الفرايحي'], [122, 'طرح القيامة بلحن طرح الفعلة'], [134, 'التوزيع الفرايحي'], [139, 'مزمور التوزيع السريع'], [140, 'كاطانى خوروس الصغير'], [142, 'مديح توزيع القيامة'], [145, 'ترنيمة قام حقاً'], [146, 'قانون الختام + ترتيب مساء أحد القيامة'], [148, 'ترتيب صلوات الخمسين']]
  }));

  if (off === 7) out.push(ctx('khamseen', 'أحد توما', {
    tasbeha: [[151, 'ذكصولوجية أحد توما']],
    before: {},
    after: { 'قداس': [[156, 'مرد إنجيل قداس أحد توما']] },
    praxis: [],
    liturgy: [[150, 'ملاحظات طقسية لأحد توما'], [153, 'لحن توماس'], [157, 'مديح توزيع الأحد الأول']]
  }));

  var khamMadih = { 14: [158, 'مديح توزيع الأحد الثاني'], 21: [161, 'مديح توزيع الأحد الثالث'], 28: [164, 'مديح توزيع الأحد الرابع'], 35: [167, 'مديح توزيع الأحد الخامس'], 42: [233, 'مديح توزيع الأحد السادس'] }[off];
  if (khamMadih) out.push(ctx('khamseen', 'الخمسين المقدسة', { tasbeha: [], before: {}, after: {}, praxis: [], liturgy: [khamMadih] }));

  if (off === 39) out.push(ctx('khamseen', 'عيد الصعود المجيد', {
    tasbeha: [[175, 'أرباع الناقوس الفرايحي'], [177, 'أرباع الناقوس الفرايحي (طريقة ثانية)'], [183, 'مقدمة الذكصولوجيات'], [185, 'ذكصولوجية عيد الصعود'], [194, 'قانون ختام عشية وباكر']],
    before: { 'قداس': [[214, 'المزمور السنجاري'], [216, 'مرد المزمور']], 'باكر': [[191, 'المزمور السنجاري المختصر'], [192, 'مرد المزمور']], 'العشية': [[187, 'المزمور السنجاري المختصر'], [188, 'مرد المزمور']] },
    after: { 'قداس': [[218, 'مرد إنجيل الصعود']], 'باكر': [[194, 'مرد إنجيل باكر الصعود']], 'العشية': [[190, 'مرد إنجيل عشية الصعود']] },
    praxis: [[201, 'مرد الإبركسيس لعيد الصعود'], [219, 'أسبازموس آدام'], [220, 'أسبازموس واطس الأول'], [222, 'أسبازموس واطس الثاني'], [224, 'أسبازموس واطس الثالث']],
    liturgy: [[204, 'لحن أفريك إتفيه'], [207, 'خرستوس آنيستى الكبير'], [209, 'أبى خرستوس أثالى بسيس الكبير'], [211, 'بى خرستوس آفطونف (ختام الدورة)'], [212, 'محير الصعود'], [213, 'أجيوس الفرايحي'], [226, 'التوزيع الفرايحي'], [231, 'مزمور التوزيع السريع'], [232, 'مديح توزيع الصعود'], [236, 'قانون الختام']]
  }));

  if (off === 49) out.push(ctx('khamseen', 'عيد العنصرة', {
    tasbeha: [[240, 'أرباع الناقوس الفرايحي'], [245, 'مقدمة الذكصولوجيات'], [247, 'ذكصولوجية عيد العنصرة'], [256, 'قانون ختام عشية وباكر']],
    before: { 'قداس': [[278, 'المزمور السنجاري'], [280, 'مرد المزمور']], 'باكر': [[252, 'المزمور السنجاري المختصر'], [253, 'مرد المزمور']], 'العشية': [[249, 'المزمور السنجاري المختصر'], [250, 'مرد المزمور']] },
    after: { 'قداس': [[283, 'مرد إنجيل قداس العنصرة']], 'باكر': [[255, 'مرد إنجيل باكر العنصرة']], 'العشية': [[251, 'مرد إنجيل عشية العنصرة']] },
    praxis: [[262, 'مرد الإبركسيس لعيد العنصرة'], [265, 'مرد وقطع الساعة الثالثة بعد الإبركسيس'], [284, 'أسبازموس آدام'], [286, 'أسبازموس واطس الأول'], [289, 'أسبازموس واطس الثاني']],
    liturgy: [[269, 'لحن بى بنفما'], [276, 'محير العنصرة'], [277, 'أجيوس الفرايحي'], [282, 'طرح واطس لعيد العنصرة'], [291, 'التوزيع الفرايحي'], [296, 'مزمور التوزيع السريع'], [297, 'مديح توزيع الأحد السابع'], [299, 'ما يُقال في توزيع العنصرة وصوم الرسل (الـ ١٥٠)'], [302, 'قانون الختام']]
  }));

  if (off > 49 && (cd.month < 11 || (cd.month === 11 && cd.day < 5))) out.push(ctx('rasol', 'صوم الآباء الرسل', {
    tasbeha: [[11, 'أرباع الناقوس لصوم الرسل'], [20, 'مقدمة الذكصولوجيات'], [30, 'ذكصولوجية آبائنا الرسل'], [31, 'ذكصولوجية ثانية للرسل'], [52, 'ختام الذكصولوجيات'], [57, 'قانون ختام باكر']],
    before: {},
    after: { 'قداس': [[114, 'مرد إنجيل القداس']], 'باكر': [[56, 'مرد إنجيل عشية وباكر']], 'العشية': [[56, 'مرد إنجيل عشية وباكر']] },
    praxis: [[95, 'مرد الإبركسيس للسيدة العذراء'], [96, 'مرد الإبركسيس لصوم الرسل'], [116, 'أسبازموس آدام قبطي'], [118, 'أسبازموس آدام عربي'], [121, 'أسبازموس واطس قبطي'], [123, 'أسبازموس واطس عربي']],
    liturgy: [[62, 'لحن البركة + باراليكس'], [66, 'الليلويا فاى بيه بى'], [73, 'هيتين نى الكبير + الهيتينيات'], [78, 'لحن أونضوس'], [98, 'لحن نى رومى'], [106, 'لحن إنتوتين ذيه'], [112, 'لحن آجيوس'], [125, 'التوزيع السنوي'], [130, 'لحن آسومين'], [133, 'مديح صوم الرسل'], [136, 'مديح ثاني لصوم الرسل'], [139, 'قانون الختام']]
  }));

  if (cd.month === 11 && cd.day === 5) out.push(ctx('rasol', 'عيد الآباء الرسل (٥ أبيب)', {
    tasbeha: [[145, 'ذكصولوجية القديسين بطرس وبولس'], [148, 'مرد إنجيل عشية وباكر']],
    before: {},
    after: { 'قداس': [[224, 'مرد إنجيل قداس عيد الرسل']], 'باكر': [[148, 'مرد إنجيل عشية وباكر']], 'العشية': [[148, 'مرد إنجيل عشية وباكر']] },
    praxis: [[221, 'هيتينية عيد الرسل'], [222, 'مرد الإبركسيس لعيد الرسل'], [223, 'مرد إبركسيس آخر لعيد الرسل'], [227, 'أسبازموس آدام'], [228, 'أسبازموس واطس']],
    liturgy: [[151, 'صلاة الشكر للقان'], [156, 'أرباع الناقوس للقان'], [163, 'نبوات اللقان'], [216, 'إبصالية لقان الرسل'], [219, 'صلاة شكر بعد اللقان'], [231, 'مديح عيد الرسل'], [234, 'مديح آدام لبطرس الرسول'], [237, 'مديح آدام لبولس الرسول']]
  }));

  if (!out.length && !kiahkSunday(info)) out.push(ctx(TAQS, 'الطقس السنوي', {
    tasbeha: [[17, 'مردات صلاة الشكر'], [18, 'أرباع الناقوس السنوية'], [26, 'مقدمة الذكصولوجيات'], [54, 'ختام الذكصولوجيات'], [59, 'مرد مزمور وإنجيل عشية وباكر'], [60, 'قانون الختام وأكتشى إت خاريس']],
    before: { 'قداس': [[146, 'المزمور قبطي']], 'باكر': [[59, 'مرد المزمور']], 'العشية': [[59, 'مرد المزمور']] },
    after: { 'قداس': [[156, 'مرد إنجيل القداس']], 'باكر': [[59, 'مرد إنجيل عشية وباكر']], 'العشية': [[59, 'مرد إنجيل عشية وباكر']] },
    praxis: [[112, 'مرد الإبركسيس'], [163, 'الأسبازموس الآدام قبطي'], [170, 'الأسبازموس الواطس قبطي']],
    liturgy: [[213, 'التوزيع السنوي'], [218, 'لحن إك إسماروؤت'], [248, 'قانون الختام وأكتشى إت خاريس']]
  }));

  return out;
}

function renderLectSections(main, info, onlyT, openFirst) {
  var plan = DATA.lectionary.plans[info.day[3]];
  var hz = kiahkSunday(info);
  var szs = seasonHzList(info);
  var first = openFirst !== false;
  plan.forEach(function (sec, si) {
    if (onlyT && sec.t !== onlyT) return;
    var box = el('div', 'lect-section' + (first ? ' open' : ''));
    first = false;
    var head = el('div', 'head', esc(sec.t) + '<span class="chev">▾</span>');
    head.addEventListener('click', function () { box.classList.toggle('open'); });
    box.appendChild(head);
    var body = el('div', 'body');
    (sec.ss || []).forEach(function (ss) {
      if (ss.t && sec.ss.length > 1) body.appendChild(el('div', 'sub-title', esc(ss.t)));
      (ss.r || []).forEach(function (r) {
        var isGospelPsalmSet = (hz || szs.length) && r.y === 2 && (ss.t === 'المزمور والإنجيل' || sec.ss.length === 1);
        if (hz && isGospelPsalmSet) kiahkBeforeGospel(sec.t, hz).forEach(function (x) { body.appendChild(x); });
        if (isGospelPsalmSet) szs.forEach(function (sz) { (sz.before[sec.t] || []).forEach(function (r) { body.appendChild(hzRow(r[1], r[0], sz.bid)); }); });
        body.appendChild(renderReading(r));
        if (hz && isGospelPsalmSet) kiahkAfterGospel(sec.t, hz).forEach(function (x) { body.appendChild(x); });
        if (isGospelPsalmSet) szs.forEach(function (sz) { (sz.after[sec.t] || []).forEach(function (r) { body.appendChild(hzRow(r[1], r[0], sz.bid)); }); });
      });
      if (hz && sec.t === 'قداس' && ss.t === 'الابركسيس') kiahkPraxis(hz).forEach(function (x) { body.appendChild(x); });
      if (sec.t === 'قداس' && ss.t === 'الابركسيس') szs.forEach(function (sz) { sz.praxis.forEach(function (r) { body.appendChild(hzRow(r[1], r[0], sz.bid)); }); });
      collectSynaxRefs(ss).forEach(function (ref) {
        body.appendChild(renderSynaxStories(ref.m, ref.d));
      });
    });
    box.appendChild(body);
    main.appendChild(box);
  });
}

function collectSynaxRefs(o, out) {
  out = out || [];
  if (o && typeof o === 'object') {
    if (o.sm != null && o.sd != null) out.push({ m: o.sm, d: o.sd });
    Object.keys(o).forEach(function (k) { if (k !== 'sm' && k !== 'sd') collectSynaxRefs(o[k], out); });
  }
  return out;
}

function renderReading(r) {
  var meta = DATA.meta.read[String(r.y)] || {};
  var div = el('div', 'reading');
  div.appendChild(el('span', 'rtype', esc(meta.t || '')));
  var intro = r.i != null ? r.i : meta.i;
  if (intro) div.appendChild(el('div', 'intro', esc(intro)));
  (r.pp || []).forEach(function (p) {
    var res = resolvePassage(p);
    div.appendChild(el('div', 'ref', esc(res.label)));
    var txt = el('div', 'text');
    var html = '', lastCh = null;
    res.verses.forEach(function (v) {
      if (v.ch !== lastCh && lastCh !== null) html += ' <span class="vnum">[ص ' + arNum(v.ch) + ']</span> ';
      lastCh = v.ch;
      var ar = '<span class="vnum">' + arNum(v.num) + '</span> ' + esc(v.text);
      if (v.coptic) html += '<div class="tx-cols both"><div class="tx-col arabic">' + ar + '</div><div class="tx-col coptic">' + esc(v.coptic) + '</div></div>';
      else html += ar + ' ';
    });
    txt.innerHTML = html;
    div.appendChild(txt);
  });
  var conc = r.c != null ? r.c : meta.c;
  if (conc) div.appendChild(el('div', 'conc', esc(conc)));
  return div;
}

function renderSynaxStories(m, d) {
  var wrap = el('div');
  var stories = (DATA.synax[String(m)] || {})[String(d)] || [];
  if (!stories.length) return wrap;
  wrap.appendChild(el('div', 'sub-title', 'السنكسار — ' + arNum(d) + ' ' + DATA.meta.months_ar[m - 1]));
  stories.forEach(function (s) {
    var st = el('div', 'synax-story');
    st.appendChild(el('div', 'st', esc(s.t)));
    st.appendChild(el('div', 'sh', s.h));
    wrap.appendChild(st);
  });
  return wrap;
}

/* ---------- bible ---------- */
function renderBible(main) {
  setTitle('الكتاب المقدس', true);
  var groups = [['العهد القديم', 1, 39], ['العهد الجديد', 40, 66], ['الأسفار القانونية الثانية', 67, 73]];
  groups.forEach(function (g) {
    main.appendChild(el('h2', 'group', g[0]));
    DATA.bible.books.forEach(function (b) {
      if (b.i < g[1] || b.i > g[2]) return;
      var row = el('div', 'row');
      row.appendChild(el('div', 't', esc(b.n)));
      row.appendChild(el('div', 's', arNum(b.c.length) + ' أصحاح'));
      row.appendChild(el('div', 'chev', '‹'));
      row.addEventListener('click', function () { go('#/bible/' + b.i); });
      main.appendChild(row);
    });
  });
}
function renderBook(main, id) {
  var b = BIBLE_BY_ID[id];
  setTitle(b.n, true);
  main.appendChild(el('h2', 'group', 'سفر ' + b.n + ' — اختر الأصحاح'));
  var grid = el('div', 'ch-grid');
  for (var i = 1; i <= b.c.length; i++) {
    (function (n) {
      var c = el('div', 'ch-cell', arNum(n));
      c.addEventListener('click', function () { go('#/bible/' + id + '/' + n); });
      grid.appendChild(c);
    })(i);
  }
  main.appendChild(grid);
}
function renderChapter(main, id, ch) {
  var b = BIBLE_BY_ID[id];
  setTitle(b.n, true);
  var head = el('div', 'chapter-head');
  var prev = el('button', null, '‹');
  var next = el('button', null, '›');
  prev.addEventListener('click', function () { if (ch > 1) go('#/bible/' + id + '/' + (ch - 1)); });
  next.addEventListener('click', function () { if (ch < b.c.length) go('#/bible/' + id + '/' + (ch + 1)); });
  head.appendChild(prev);
  head.appendChild(el('div', 't', esc(b.n) + ' — أصحاح ' + arNum(ch)));
  head.appendChild(next);
  main.appendChild(head);
  var body = el('div', 'chapter-body');
  var html = '';
  var cch = (b.cc && b.cc[ch - 1]) || [];
  (b.c[ch - 1] || []).forEach(function (v, i) {
    var ar = '<span class="vnum">' + arNum(i + 1) + '</span> ' + esc(v);
    if (cch[i]) html += '<div class="tx-cols both"><div class="tx-col arabic">' + ar + '</div><div class="tx-col coptic">' + esc(cch[i]) + '</div></div>';
    else html += ar + ' ';
  });
  body.innerHTML = html;
  main.appendChild(body);
}

/* ---------- agpeya ---------- */
function renderAgpeya(main) {
  setTitle('الأجبية', true);
  main.appendChild(el('h2', 'group', 'صلوات السواعي'));
  DATA.agpeya.order.forEach(function (hid) {
    var h = DATA.agpeya.hours[hid];
    var row = el('div', 'row agb-hour-card');
    row.appendChild(el('div', 't', esc(h.name) + ' <span class="tm">' + esc(h.traditionalTime || '') + '</span>'));
    row.appendChild(el('div', 'chev', '‹'));
    row.addEventListener('click', function () { go('#/agpeya/' + hid); });
    main.appendChild(row);
  });
}
function renderAgpeyaHour(main, hid) {
  var h = DATA.agpeya.hours[hid];
  setTitle(h.name, true);
  if (h.introduction) {
    var s0 = el('div', 'agb-sec');
    s0.appendChild(el('div', 'sc', '<p>' + esc(h.introduction) + '</p>'));
    main.appendChild(s0);
  }
  h.sections.forEach(function (sec) {
    var d = el('div', 'agb-sec');
    if (sec.title) d.appendChild(el('div', 'st', esc(sec.title)));
    var body = '';
    if (sec.verses) sec.verses.forEach(function (v) {
      var ar = '<span class="vnum">' + arNum(v.num) + '</span> ' + esc(v.text);
      if (v.coptic) body += '<div class="tx-cols both"><div class="tx-col arabic">' + ar + '</div><div class="tx-col coptic">' + esc(v.coptic) + '</div></div>';
      else body += '<p>' + ar + '</p>';
    });
    if (sec.content) sec.content.forEach(function (c) { body += '<p>' + esc(c) + '</p>'; });
    if (body) d.appendChild(el('div', 'sc', body));
    main.appendChild(d);
  });
}

/* ---------- hymns ---------- */
function renderHymns(main) {
  setTitle('الألحان', true);
  main.appendChild(el('h2', 'group', 'ألحان الكنيسة مرتبة حسب المناسبات'));
  var seasons = DATA.hymns.slice().sort(function (a, b) { return a.o - b.o; });
  seasons.forEach(function (s) {
    var n = 0;
    (s.sv || []).forEach(function (sv) { n += (sv.h || []).length; });
    var row = el('div', 'row');
    row.appendChild(el('div', 't', esc(s.n)));
    row.appendChild(el('div', 's', arNum(n) + ' لحن'));
    row.appendChild(el('div', 'chev', '‹'));
    row.addEventListener('click', function () { go('#/hymns/' + s.id); });
    main.appendChild(row);
  });
}

/* ---------- تسبحة اليوم (day-aware midnight praise) ---------- */
function copticEasterDate(gy) {
  // Julian computus for Orthodox/Coptic Easter, +13 days to Gregorian (valid 1900-2099)
  var a = gy % 4, b = gy % 7, c = gy % 19;
  var d = (19 * c + 15) % 30;
  var e = (2 * a + 4 * b - d + 34) % 7;
  var jm = Math.floor((d + e + 114) / 31);
  var jd = ((d + e + 114) % 31) + 1;
  return new Date(gy, jm - 1, jd + 13);
}
function daysBetween(a, b) {
  return Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())) / 86400000);
}
function partRange(a, b) { var out = []; for (var i = a; i <= b; i++) out.push(i); return out; }

function tasbehaPlan(dateStr) {
  var d = parseDate(dateStr);
  var wd = d.getDay();
  var adam = wd <= 2; // الأحد والاثنين والثلاثاء آدام، وما عداها واطس
  var cd = copticFromGregorian(d.getFullYear(), d.getMonth() + 1, d.getDate());
  var off = daysBetween(d, copticEasterDate(d.getFullYear()));
  var info = todayInfo(dateStr);

  // ترتيب التسبحة اليومية على نمط الإبصلمودية (مثال كيرلس): كل يوم بمحتواه
  var secs = [];
  secs.push({ t: 'صلاة نصف الليل كاملة', parts: [{ n: 'صلاة نصف الليل كاملة (الخدمات الثلاث)', s: 'الأجبية', go: '#/agpeya/midnight' }] });
  secs.push({ t: 'مقدمة التسبحة (ذوكصاصي — تين ثينو)', parts: [0, 1] });
  secs.push({ t: 'الهوس الأول', parts: [3, 4] });
  // طقس المجمع المقدس: في غير تسبحة الأحد يقال بعد الهوس الأول ولبشه الإنجيل والقطع 7-9 من ثيؤطوكية الأحد
  if (wd !== 0) secs.push({ t: 'الإنجيل والقطع ٧-٩ من ثيؤطوكية الأحد (شيري ني ماريا، سيموتي، شاشف إنسوف، أفموتي إيروو — تقال يوميا عدا الأحد)', parts: [28, 29, 30, 31, 32] });
  secs.push({ t: 'الهوس الثاني', parts: [5, 6] });
  secs.push({ t: 'الهوس الثالث', parts: [7] });
  secs.push({ t: 'إبصالية الثلاثة فتية (أريبصالين)', parts: [8] });
  secs.push({ t: 'لحن تين ناف (تينين)', parts: [2] });
  secs.push({ t: 'لحن تين أويه إنسوك', parts: [9] });
  secs.push({ t: 'مجمع القديسين', parts: [10] });

  // كل الذكصولوجيات من كل المصادر في موضعها يوميا (قاعدة كيرلس)، مع تمييز قديس اليوم وموسم اليوم
  var doxoToday = {}, doxoSeason = {};
  var syn = (DATA.synax && DATA.synax[String(cd.month)] && DATA.synax[String(cd.month)][String(cd.day)]) || [];
  var synTitles = syn.map(function (x) { return x.t || ''; }).join(' ');
  var SKEYS = {
    152: ['ميخائيل'], 153: ['غبريال', 'جبريل'], 155: ['المعمدان', 'الصابغ'],
    158: ['مار مرقس', 'مارمرقس', 'مرقس الرسول', 'مرقس الإنجيلي', 'القديس مرقس'], 159: ['بطرس وبولس', 'بطرس و بولس', 'بطرس الرسول', 'بولس الرسول'], 160: ['إسطفانوس', 'اسطفانوس', 'استفانوس'],
    161: ['جرجس', 'جورج', 'جيرجس'], 162: ['مرقوريوس', 'فيلوباتير', 'سيفين'], 163: ['مينا'], 164: ['مينا'], 165: ['موسى الأسود', 'موسى الاسود'],
    166: ['دميانة', 'دميانه'], 167: ['دميانة', 'دميانه'], 168: ['بربارة', 'يوليانة'], 169: ['مارينا'],
    170: ['أنطونيوس', 'انطونيوس'], 171: ['الأنبا بولا', 'الانبا بولا', 'بولا الأول'], 172: ['مقار'], 173: ['شنودة'],
    174: ['بيشوى', 'بيشوي'], 175: ['باخوميوس'], 176: ['صموئيل المعترف'], 177: ['كاما'], 178: ['رويس']
  };
  Object.keys(SKEYS).forEach(function (k) {
    var hit = SKEYS[k].some(function (w) { return synTitles.indexOf(w) !== -1; });
    if (hit) doxoToday[k] = true;
  });
  function seasonFlag(arr, cond) { if (cond) arr.forEach(function (i) { doxoSeason[i] = true; }); }
  seasonFlag([179], cd.month === 1 && cd.day === 1);
  seasonFlag([180], (cd.month === 1 && cd.day === 17) || (cd.month === 8 && cd.day === 10));
  seasonFlag([182, 183, 184, 185, 186, 187], cd.month === 4);
  seasonFlag([188, 189, 190], cd.month === 4 && cd.day >= 26);
  seasonFlag([191], cd.month === 5 && cd.day === 6);
  seasonFlag([192, 193], cd.month === 5 && cd.day === 11);
  seasonFlag([194], cd.month === 5 && cd.day === 13);
  seasonFlag([195], cd.month === 6 && cd.day === 8);
  seasonFlag([196], off >= -69 && off <= -63);
  seasonFlag([197, 198, 199, 200, 201, 202, 203], off >= -55 && off <= -8);
  seasonFlag([204], cd.month === 7 && cd.day === 29);
  seasonFlag([205], off === -8);
  seasonFlag([206, 207, 208], off === -7);
  seasonFlag([209], off === -1);
  seasonFlag([210], off === 0);
  seasonFlag([211], off === 7);
  seasonFlag([212], off >= 1 && off <= 49);
  seasonFlag([213], off >= 39 && off <= 49);
  seasonFlag([214], off === 49);
  seasonFlag([215], cd.month === 10 && cd.day === 1);
  seasonFlag([216], cd.month === 12 && cd.day === 13);

  secs.push({ t: 'ذكصولوجيات التسبحة (تقال بعد المجمع)', parts: [150, 149, 151, 154, 152, 153, 155, 156, 157, 159, 158, 160] });
  secs.push({ t: 'ذكصولوجيات القديسين (ومنها قديس اليوم)', parts: partRange(161, 178) });
  secs.push({ t: 'ذكصولوجيات المواسم والأعياد (ومنها موسم اليوم)', parts: partRange(179, 216) });
  secs.push({ t: 'في حضور البابا وختام الذكصولوجيات (شوبي أنثو)', parts: [146, 147, 217] });

  secs.push({ t: 'الهوس الرابع', parts: [11] });

  var psali = { 0: [12, 13, 14], 1: [44], 2: [55], 3: [64], 4: [73], 5: [84], 6: [93] }[wd];
  secs.push({ t: 'إبصالية اليوم (' + (adam ? 'آدام' : 'واطس') + ')', parts: psali });

  var seasonal = [];
  if (cd.month === 1 && cd.day <= 17) seasonal.push(218); // النيروز إلى عيد الصليب
  if (off >= -55 && off <= -8) seasonal.push(220);        // الصوم المقدس
  if (off >= 0 && off <= 49) seasonal.push(221);          // القيامة والخمسين
  if (off >= 39 && off <= 49) seasonal.push(223);         // الصعود إلى العنصرة
  if (seasonal.length) secs.push({ t: 'إبصالية الموسم', parts: seasonal });

  if (adam) secs.push({ t: 'مقدمة الثيؤطوكية (لحن ليبون إنشان)', parts: [15, { n: 'مقدمة الطرح الآدام بالهزات', s: 'هزات', go: bookRangeGo('tasbeha_j1', 71) }] });
  else secs.push({ t: 'مقدمة الثيؤطوكية الواطس (إيشوب إن شان)', parts: [{ n: 'مقدمة الطرح الواطس — المقدمة السنوي للطرح والدفنار في الأيام', s: 'هزات', go: bookRangeGo('tasbeha_j1', 73) }] });

  var theo = { 0: partRange(16, 41), 1: partRange(45, 53), 2: partRange(56, 62), 3: partRange(65, 71), 4: partRange(74, 82), 5: partRange(85, 91), 6: partRange(94, 102) }[wd];
  secs.push({ t: 'ثيؤطوكية اليوم (' + WDAYS[wd] + ')', parts: theo });

  var lobsh = { 1: [54], 2: [63], 3: [72], 4: [83], 5: [92], 6: [103, 104] }[wd];
  if (lobsh) {
    var lp = lobsh.slice();
    var lj = { 1: 74, 2: 77, 3: 79, 4: 83, 5: 86 }[wd];
    if (lj) lp.push({ n: 'لبش الثيؤطوكية بالهزات', s: 'هزات', go: bookRangeGo('tasbeha_j1', lj) });
    secs.push({ t: 'لبش الثيؤطوكية', parts: lp });
  }

  // قاعدة كيرلس: ثيؤطوكية الأحد كاملة (ومنها سيموتي) تعرض كل يوم، لأن أجزاءها تقال يوميا
  if (wd !== 0) secs.push({ t: 'ثيؤطوكية الأحد كاملة (تُقال أجزاؤها يوميا ومنها سيموتي)', parts: partRange(16, 41) });

  // الدفنار في موضعه: بعد الثيؤطوكية ولبشها
  var difIdx = (cd.month - 1) * 30 + cd.day - 1;
  var dbook = prayerBookFind('liturgies', 'difnar');
  if (dbook && dbook.parts[difIdx]) {
    secs.push({ t: 'الدفنار', parts: [{ n: 'دفنار اليوم (' + dbook.parts[difIdx].n + ')', s: '', go: '#/liturgies/difnar/' + difIdx }] });
  }

  secs.push({ t: 'ختام التسبحة (' + (adam ? 'آدام: مراحمك يا إلهي' : 'الواطس: يا ربنا يسوع المسيح') + ')', parts: adam ? [42] : [105] });
  secs.push({ t: 'قانون الإيمان', parts: [{ n: 'قانون الإيمان المقدس الأرثوذكسي (في صلاة نصف الليل بالأجبية)', s: 'الأجبية', go: '#/agpeya/midnight' }] });
  secs.push({ t: 'طلبة الختام (إفنوتي ناي نان)', parts: [43] });
  secs.push({ t: 'قدوس — أبانا الذي — تحليل نصف الليل — ارحمنا يا الله ثم ارحمنا', parts: [{ n: 'ختام صلاة نصف الليل: قدوس قدوس قدوس، أبانا الذي في السموات، التحليل، ارحمنا يا الله ثم ارحمنا', s: 'الأجبية', go: '#/agpeya/midnight' }] });
  secs.push({ t: 'صلاة باكر كاملة', parts: [{ n: 'صلاة باكر كاملة من أول فلنشكر (الأجبية)', s: 'الأجبية', go: '#/agpeya/prime' }] });
  secs.push({ t: 'ذكصولوجيات باكر الآدام (تقال يوميا في باكر)', parts: partRange(106, 113) });
  secs.push({ t: 'الختام (لحن مراحمك يا إلهي)', parts: [42] });

  var arba3 = [114, 115, 116, 117, 118, 119, 120, 121];
  var feastArba3 = null;
  if (cd.month === 4 && cd.day === 29) feastArba3 = [128];              // الميلاد
  else if (cd.month === 4 && cd.day >= 26) feastArba3 = [127];          // برمون الميلاد
  else if (cd.month === 5 && cd.day === 6) feastArba3 = [129];          // الختان
  else if (cd.month === 5 && cd.day === 10) feastArba3 = [130];         // برمون الغطاس
  else if (cd.month === 5 && cd.day === 11) feastArba3 = [131];         // الغطاس
  else if (cd.month === 5 && cd.day === 13) feastArba3 = [133, 134];    // قانا الجليل ودميانة
  else if (cd.month === 6 && cd.day === 8) feastArba3 = [135];          // دخول الهيكل
  else if (cd.month === 7 && cd.day === 29) feastArba3 = [137];         // البشارة
  else if ((cd.month === 1 && cd.day === 17) || (cd.month === 8 && cd.day === 10)) feastArba3 = [125]; // الصليب
  else if (cd.month === 10 && cd.day === 1) feastArba3 = [144];         // دخول أرض مصر
  else if (cd.month === 12 && cd.day === 13) feastArba3 = [145];        // التجلي
  else if (off === -8) feastArba3 = [138];                              // سبت لعازر
  else if (off === -7) feastArba3 = [139];                              // الشعانين
  else if (off === -3) feastArba3 = [140];                              // خميس العهد
  else if (off === 0) feastArba3 = [141];                               // القيامة
  else if (off === 39) feastArba3 = [142];                              // الصعود
  else if (off === 49) feastArba3 = [143];                              // العنصرة
  if (!feastArba3) {
    if (cd.month === 1 && cd.day <= 16) feastArba3 = [124];             // النيروز إلى 16 توت
    else if (cd.month === 4) feastArba3 = [122, 126];                   // كيهك
    else if (off >= -55 && off <= -9) feastArba3 = [136];               // الصوم المقدس
    else if (off >= 1 && off <= 49) feastArba3 = [123];                 // الخمسين
  }
  if (feastArba3) arba3 = arba3.concat(feastArba3);
  arba3.push(148);
  secs.push({ t: 'أرباع الناقوس', parts: arba3 });

  return { secs: secs, adam: adam, info: info, kiahk: cd.month === 4, doxoToday: doxoToday, doxoSeason: doxoSeason };
}

function renderTasbehaToday(main, dateStr) {
  setTitle('تسبحة اليوم', true);
  var b = prayerBookFind('tasbeha', 'annual_psalmody');
  if (!b) { main.appendChild(el('div', 'empty-note', 'غير موجود')); return; }
  // قاعدة كيرلس (مطابقة للقطمارس): تسبحة مساء يوم ما هي تسبحة اليوم التالي كاملة
  // (الإبصالية واللحن آدام/واطس والثيؤطوكية ولبشها وكل ترتيب اليوم)
  var dEvening = parseDate(dateStr);
  var dTas = new Date(dEvening.getTime()); dTas.setDate(dTas.getDate() + 1);
  var plan = tasbehaPlan(fmtDate(dTas));
  var info = plan.info;

  var nav = el('div', 'date-nav');
  var prev = el('button', null, '‹ السابق');
  var next = el('button', null, 'التالي ›');
  prev.addEventListener('click', function () { var d = parseDate(dateStr); d.setDate(d.getDate() - 1); go('#/tasbeha-today/' + fmtDate(d)); });
  next.addEventListener('click', function () { var d = parseDate(dateStr); d.setDate(d.getDate() + 1); go('#/tasbeha-today/' + fmtDate(d)); });
  var cur = el('div', 'cur');
  cur.appendChild(el('div', 'g', esc('تسبحة يوم ' + WDAYS[dTas.getDay()] + ' — ' + gdateAr(info.d))));
  cur.appendChild(el('div', 'c', esc(copticLabel(info.cd))));
  if (info.feast) cur.appendChild(el('div', 'f', esc(info.feast)));
  nav.appendChild(prev); nav.appendChild(cur); nav.appendChild(next);
  main.appendChild(nav);

  main.appendChild(el('div', 'mode-banner', 'تُقال مساء ' + WDAYS[dEvening.getDay()] + ' باللحن ' + (plan.adam ? 'آدام' : 'واطس')));

  if (plan.kiahk) {
    var krow = el('div', 'row');
    krow.appendChild(el('div', 't', 'طرائق كيهك والتسبحة الكيهكية'));
    krow.appendChild(el('div', 's', ''));
    krow.appendChild(el('div', 'chev', '‹'));
    krow.addEventListener('click', function () { go('#/hymns/kiahk'); });
    main.appendChild(krow);
    main.appendChild(hzRow('أرباع الناقوس لشهر كيهك', 6));
    main.appendChild(hzRow('مقدمة الذكصولوجيات والذكصولوجيات الست لشهر كيهك', 7));
    main.appendChild(hzRow('مارو تشاسف', 36));
    main.appendChild(hzRow('الهيتينيات لشهر كيهك', 27));
  }

  seasonHzList(info).forEach(function (sz) {
    if (!sz.tasbeha.length) return;
    main.appendChild(el('h2', 'group', 'هزات الموسم: ' + sz.name));
    sz.tasbeha.forEach(function (r) { main.appendChild(hzRow(r[1], r[0], sz.bid)); });
  });

  main.appendChild(el('h2', 'group', 'هزات التسبحة اليومية (كتاب ألحان التسبحة بالهزات)'));
  [[24, 'لحن تين ثينو'], [26, 'لحن خين أوشوت'], [30, 'لحن مارين أوأونه'], [36, 'لحن إسمو إيه ابشويس'], [38, 'لحن هوس إيروف'], [40, 'لحن آرى هوو تشاسف'], [42, 'لحن تينين'], [47, 'لحن تين أويه إنسوك'], [50, 'لحن ليبون'], [53, 'لحن شيريه نيه ماريا'], [56, 'لحن سيموتى'], [71, 'مقدمة الطرح الآدام'], [73, 'مقدمة الطرح الواطس']].forEach(function (r) { main.appendChild(hzRow(r[1], r[0], 'tasbeha_j1')); });

  if (plan.kiahk) {
    main.appendChild(el('h2', 'group', 'توزيع كيهك بالهزات'));
    main.appendChild(hzRow('توزيع شهر كيهك في الأيام', 58));
    var kk = kiahkSunday(info);
    if (kk) {
      main.appendChild(hzRow('توزيع شهر كيهك في الآحاد', 63));
      main.appendChild(hzRow('مديح لتوزيع الأحد ' + KIAHK_ORD[kk], { 1: 65, 2: 74, 3: 77, 4: 82 }[kk]));
    }
  }

  plan.secs.forEach(function (sec) {
    main.appendChild(el('h2', 'group', esc(sec.t)));
    sec.parts.forEach(function (pi) {
      if (typeof pi === 'object') {
        var lrow = el('div', 'row');
        lrow.appendChild(el('div', 't', esc(pi.n)));
        lrow.appendChild(el('div', 's', esc(pi.s || '')));
        lrow.appendChild(el('div', 'chev', '‹'));
        lrow.addEventListener('click', function () { go(pi.go); });
        main.appendChild(lrow);
        return;
      }
      var p = b.parts[pi];
      if (!p) return;
      var row = el('div', 'row');
      var shf = (p && p.sh) || findShorot(p.n);
      var nm = p.n;
      if (plan.doxoToday && plan.doxoToday[pi]) nm += ' — (قديس اليوم)';
      else if (plan.doxoSeason && plan.doxoSeason[pi]) nm += ' — (موسم اليوم)';
      row.appendChild(el('div', 't', esc(nm)));
      row.appendChild(el('div', 's', shf ? 'هزات' : ''));
      row.appendChild(el('div', 'chev', '‹'));
      row.addEventListener('click', function () { go('#/tasbeha/' + pi); });
      main.appendChild(row);
    });
  });
}


/* ---------- قداس اليوم (day-aware liturgy) ---------- */
function qasamForDate(cd, off) {
  var kb = prayerBookFind('liturgies', 'kisam');
  var n = kb ? kb.parts.length : 0;
  function ok(arr) { return arr.filter(function (i) { return i < n; }); }
  if (cd.month === 1 && cd.day === 1) return ok([1]);                    // النيروز
  if (cd.month === 4 && cd.day === 29) return ok([3, 21]);               // الميلاد
  if (cd.month === 5 && cd.day === 11) return ok([4, 22]);               // الغطاس
  if (cd.month === 5 && cd.day === 6) return ok([29]);                   // الختان
  if (cd.month === 5 && cd.day === 13) return ok([38]);                  // قانا الجليل
  if (cd.month === 6 && cd.day === 8) return ok([13, 21]);               // دخول الهيكل (عيد سيدي)
  if (cd.month === 7 && cd.day === 29) return ok([30]);                  // البشارة
  if (cd.month === 10 && cd.day === 1) return ok([44]);                  // دخول أرض مصر
  if (cd.month === 11 && cd.day === 5) return ok([32]);                  // عيد الرسل (٥ أبيب)
  if (cd.month === 12 && cd.day === 13) return ok([39]);                 // التجلي
  if (off === 0) return ok([10, 11]);                                    // القيامة
  if (off === -7) return ok([7, 31]);                                    // الشعانين
  if (off === -3) return ok([8, 9]);                                     // خميس العهد وليلة أبو غالامسيس
  if (off === 39) return ok([13]);                                       // الصعود (عيد سيدي)
  if (off === 49) return ok([13, 21]);                                   // العنصرة (عيد سيدي)
  if (off >= -55 && off <= -8) return ok([5, 6]);                        // الصوم المقدس
  if (off >= 1 && off <= 49) return ok([11]);                            // الخمسين
  if (cd.month === 12 && cd.day <= 16) return ok([33]);                  // صوم العذراء وعيدها
  if (off > 49 && (cd.month === 10 || (cd.month === 11 && cd.day < 5))) return ok([12, 23]); // صوم الرسل (حتى ٤ أبيب)
  if ((cd.month === 3 && cd.day >= 16) || cd.month === 4) return ok([3]);// صوم الميلاد
  if (cd.day === 29) return ok([34, 45]);                                // كل 29 قبطي
  return ok([0, 14, 15]);                                                // سنوي
}

function renderLiturgyToday(main, dateStr) {
  setTitle('قداس اليوم', true);
  var d = parseDate(dateStr);
  var cd = copticFromGregorian(d.getFullYear(), d.getMonth() + 1, d.getDate());
  var off = daysBetween(d, copticEasterDate(d.getFullYear()));
  var info = todayInfo(dateStr);

  var nav = el('div', 'date-nav');
  var prev = el('button', null, '‹ السابق');
  var next = el('button', null, 'التالي ›');
  prev.addEventListener('click', function () { var dd = parseDate(dateStr); dd.setDate(dd.getDate() - 1); go('#/liturgy-today/' + fmtDate(dd)); });
  next.addEventListener('click', function () { var dd = parseDate(dateStr); dd.setDate(dd.getDate() + 1); go('#/liturgy-today/' + fmtDate(dd)); });
  var cur = el('div', 'cur');
  cur.appendChild(el('div', 'g', esc(gdateAr(info.d))));
  cur.appendChild(el('div', 'c', esc(copticLabel(info.cd))));
  if (info.feast) cur.appendChild(el('div', 'f', esc(info.feast)));
  nav.appendChild(prev); nav.appendChild(cur); nav.appendChild(next);
  main.appendChild(nav);

  function addSection(title, bookId, idxs) {
    var b = prayerBookFind('liturgies', bookId);
    if (!b) return;
    main.appendChild(el('h2', 'group', esc(title)));
    idxs.forEach(function (pi) {
      var p = b.parts[pi];
      if (!p) return;
      var row = el('div', 'row');
      var shf = (p && p.sh) || findShorot(p.n);
      row.appendChild(el('div', 't', esc(p.n)));
      row.appendChild(el('div', 's', shf ? 'هزات' : ''));
      row.appendChild(el('div', 'chev', '‹'));
      row.addEventListener('click', function () { go('#/liturgies/' + bookId + '/' + pi); });
      main.appendChild(row);
    });
  }

  var incense = [0, 1, 2, 3, 4, 5, 6, 7, 8, 14];
  if (off >= -55 && off <= -8) incense.push(15); // طلبة الصوم الكبير
  incense = incense.concat([16, 17, 18]);
  addSection('رفع بخور باكر', 'incense', incense);
  addSection('الأواشي', 'incense', [19, 20, 21, 22, 23, 24, 25]);
  addSection('تقديم الحمل وقداس الكلمة', 'basil', partRange(0, 10));
  addSection('الأسفار والقراءات', 'basil', [11, 12, 14, 16, 18]);

  if (info.day) {
    main.appendChild(el('h2', 'group', 'قراءات قداس هذا اليوم'));
    renderLectSections(main, info, 'قداس', false);
  } else {
    main.appendChild(el('div', 'empty-note', 'قراءات هذا التاريخ غير محفوظة (القراءات متاحة من ٢٠٢٥ إلى ٢٠٣٥).'));
  }

  seasonHzList(info).forEach(function (sz) {
    if (!sz.liturgy.length) return;
    main.appendChild(el('h2', 'group', 'هزات قداس الموسم: ' + sz.name));
    sz.liturgy.forEach(function (r) { main.appendChild(hzRow(r[1], r[0], sz.bid)); });
  });

  addSection('صلاة الصلح', 'basil', partRange(19, 25));
  addSection('القداس الإلهي', 'basil', partRange(26, 45));
  addSection('مجمع القديسين', 'basil', partRange(46, 53));
  addSection('قسمة المناسبة', 'kisam', qasamForDate(cd, off));
  addSection('القسمة والتناول والختام', 'basil', partRange(54, 67));
}

/* ---------- liturgies & tasbeha (prayer texts) ---------- */
function renderLiturgies(main) {
  setTitle('القداسات والصلوات الطقسية', true);
  main.appendChild(el('h2', 'group', 'نصوص القداسات والصلوات الطقسية'));
  (DATA.liturgies || []).forEach(function (b) {
    var row = el('div', 'row');
    row.appendChild(el('div', 't', esc(b.n)));
    row.appendChild(el('div', 's', arNum(b.parts.length) + ' جزء'));
    row.appendChild(el('div', 'chev', '‹'));
    row.addEventListener('click', function () { go('#/liturgies/' + b.id); });
    main.appendChild(row);
  });
  main.appendChild(el('div', 'credit-line', 'نصوص الخولاجي ومردات الشماس والدفنار: موقع الأنبا تكلا هياموت'));
}
function prayerBookFind(coll, id) {
  var arr = DATA[coll] || [];
  for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
  return null;
}
function renderPrayerBook(main, coll, id) {
  var b = prayerBookFind(coll, id);
  if (!b) { main.appendChild(el('div', 'empty-note', 'غير موجود')); return; }
  setTitle(b.n, true);
  main.appendChild(el('h2', 'group', esc(b.n)));
  b.parts.forEach(function (p, pi) {
    var row = el('div', 'row');
    var shf = (p && p.sh) || findShorot(p.n);
    row.appendChild(el('div', 't', esc(p.n)));
    row.appendChild(el('div', 's', shf ? 'هزات' : ''));
    row.appendChild(el('div', 'chev', '‹'));
    row.addEventListener('click', function () {
      go(coll === 'tasbeha' ? '#/tasbeha/' + pi : '#/liturgies/' + id + '/' + pi);
    });
    main.appendChild(row);
  });
}
var ROLE_RE = /^(الكاهن|الشماس|الشعب|الأسقف|القارئ|الكاهن والشعب|الشماس والشعب|الشعب والكاهن)\s*:?$/;

/* --- عمودان عربي | قبطي (مثل القطمارس) لصفحات النصوص --- */
var NAV_JUNK_RE = /تقصير الرابط|الكتاب المقدس \(\+|القراءات اليومية/;
var HEAD_RE = /^(القطعة|الجزء|تنسيق مختلف|المرة|المرد|يُقال باللحن|يقال باللحن)/;
var AR_STOP_RE = /(من|في|فى|على|إلى|الى|عن|أن|ان|الذي|التي|يا رب|لأن|لان|كل|هذا|هذه)\s/;
var COPT_TOK = 'تى|نى|بى|كى|جى|سو|إيه|أوه|أوو|نان|امبى|إمبى|انتى|إنتى|نيم|إيفول|إيبى|إيبه|افنوتي|إفنوتى|ابشويس|إبشويس|بشويس|ثيؤطوكوس|ثيوتوكوس|إخرستوس|أخرستوس|ذياثيكى|ذيائيكى|إسكينى|إثؤاب|إثؤواب|هيومى|يوطا|نيشتى|إيريس|ميثنوتى|إمبارثينيك|كيريي|كيريه|ليسون|إليسون|أنجيلوس|انجيليكون|اسوماتوس|ابنفما|آرى|إثرين|إسخيتو|إنخيتى|إنخيتس|أوميت|ميسيتيس|إثناهتى|إفلاؤس|إتشيسى|شاشني|شاسنى|بارثينوس|إيبورانيون|تاغما|مارتيروس|مارم|إيؤل|أورو|فيفي|إتفيتف|ساجى|إمموف|إمموؤ|أوش|كاطا|فاى|أفئى|إفئى|أفجوكف|إكليرونوموس|إهرى|إثميت|فيؤيى|إثمايوف|إسماروؤت|إزماروؤت|ذيكيؤس|إيتوموتى|خين|إهرى|إيجون|إمموك|إمموف|تيرف|تيرو|نيفين|إنجى|ني|بيك|بيف|تيك|نيوتى|يوت|آغاثوس|إبنيفما|إبشيرى|إفيوت|إبروس|إفكى|إستاثيتى|إيرينى|باسى|طوفه|إيجين|نينوتى|اسنيو|لاؤس|إيهوؤو|هوبوس|إنتيف|تيهو|سوتير|بينسوتير|ناى|نوفى|جوت|إفتو|ابريسفيتيروس|ريفتيؤمس|فابتيستيس|ابروزروموس|ابسيبى|ثيؤريموس|ابؤورو|ميركوريوس|فيلوباتير|إكلاديوس|سيؤذوروس|اسخيرون|بيفران|أواى|كاتا|باشويس';
var COPT_RE = new RegExp('(^|[\\s:+*،.(–-])(' + COPT_TOK + ')(?=[\\s:.,؛).–-]|$)', 'g');
function prayerLineScore(l) {
  var t = l.replace(/^[*+\s]+/, '');
  var hits = (t.match(COPT_RE) || []).length;
  var colons = (t.match(/:/g) || []).length;
  var ya = (t.match(/ى/g) || []).length, ye = (t.match(/ي/g) || []).length;
  var s = Math.min(hits, 3);
  if (colons >= 2) s += 2; else if (colons === 1) s += 1;
  if (ya > ye) s += 1;
  return s;
}
var CS_LINE_RE = /^[\x20-\x7E\u2018\u2019\u201C\u201D\u00A0]+$/;
var MAPCOPT = {'Ⲁ':'a','ⲁ':'a','Ⲃ':'b','ⲃ':'b','Ⲅ':'G','ⲅ':'g','Ⲇ':'D','ⲇ':'d','Ⲉ':'E','ⲉ':'e','Ⲋ':'C','ⲋ':'c','Ⲍ':'Z','ⲍ':'z','Ⲏ':'Y','ⲏ':'y','Ⲑ':'0','ⲑ':'0','Ⲓ':'I','ⲓ':'i','Ⲕ':'K','ⲕ':'k','Ⲗ':'L','ⲗ':'l','Ⲙ':'M','ⲙ':'m','Ⲛ':'N','ⲛ':'n','Ⲝ':'X','ⲝ':'x','Ⲟ':'O','ⲟ':'o','Ⲡ':'P','ⲡ':'p','Ⲣ':'R','ⲣ':'r','Ⲥ':'S','ⲥ':'s','Ⲧ':'T','ⲧ':'t','Ⲩ':'U','ⲩ':'u','Ⲫ':'F','ⲫ':'f','Ⲭ':'{','ⲭ':'{','Ⲯ':'Q','ⲯ':'q','Ⲱ':'W','ⲱ':'w','Ϣ':'}','ϣ':'}','Ϥ':'v','ϥ':'v','Ϧ':'>','ϧ':'>','Ϩ':'H','ϩ':'h','Ϫ':'J','ϫ':'j','Ϭ':'6','ϭ':'6','Ϯ':'=','ϯ':'=','Ⳁ':'%','ⳁ':'%','Ⲹ':'2','ⲹ':'2','⳪':'oc','Ⳬ':'oc'};
var UNI_COPT_RE = /[\u2C80-\u2CFF\u03E2-\u03EF]/;
function isCSFontLine(l) { return /[A-Za-z]{3}/.test(l) && CS_LINE_RE.test(l); }
function classifyPrayerLine(l) { return isCSFontLine(l) ? 'cs' : (prayerLineScore(l) >= 2 ? 'c' : 'a'); }
function smoothClasses(cls, scores) {
  for (var i = 1; i < cls.length - 1; i++) {
    if (scores[i] === 0 && cls[i - 1] === cls[i + 1] && cls[i] !== cls[i - 1] && cls[i - 1] !== 'cs' && cls[i] !== 'cs') cls[i] = cls[i - 1];
  }
  return cls;
}
function isTitleEcho(line, name) {
  var a = normAr(line), b = normAr(name || '');
  if (a.length < 8 || b.length < 8) return false;
  return b.indexOf(a) !== -1 || (a.length >= 12 && a.indexOf(b) === 0);
}
function renderPrayerLines2Col(box, p) {
  var lines = (p.lines || []).slice();
  for (var cut = 0; cut < lines.length; cut++) { if (NAV_JUNK_RE.test(lines[cut])) { lines = lines.slice(0, cut); break; } }
  var hasUniCopt = lines.some(function (l) { return UNI_COPT_RE.test(l); });
  var wasUni = lines.map(function (l) { return !!l && UNI_COPT_RE.test(l); });
  lines = lines.map(function (l) {
    if (!l) return l;
    var uni = UNI_COPT_RE.test(l);
    if (uni) {
      var noColon = l.indexOf(':') === -1;
      l = l.replace(/[\u0300-\u036F\uFE20-\uFE2F]/g, '');
      l = l.replace(/\u2C3E/g, ' ');
      if (noColon) l = l.replace(/\u00B7/g, ':');
      var out = '', i, ch, code;
      for (i = 0; i < l.length; i++) {
        ch = l[i]; code = ch.charCodeAt(0);
        if ((code >= 0x2C80 && code <= 0x2CFF) || (code >= 0x03E2 && code <= 0x03EF)) out += MAPCOPT[ch] || '?';
        else out += ch;
      }
      l = out;
    }
    return l;
  });
  var kinds = [], clsArr = [], scores = [];
  for (var q = 0; q < lines.length; q++) {
    var lt = lines[q].trim();
    var kind = !lt ? 'blank' : (q <= 1 && isTitleEcho(lines[q], p.n)) ? 'head' : ROLE_RE.test(lt) ? 'role' : HEAD_RE.test(lt) ? 'note' : 'text';
    kinds.push(kind);
    var cs = kind === 'text' && (wasUni[q] || isCSFontLine(lines[q]) || UNI_COPT_RE.test(lines[q]));
    var sc = kind === 'text' && !cs ? prayerLineScore(lines[q]) : -1;
    scores.push(sc);
    clsArr.push(kind === 'text' ? (cs ? 'cs' : (sc >= 2 ? 'c' : 'a')) : '');
  }
  smoothClasses(clsArr, scores);
  /* سطر مترجم صوتيًا (فيه نقطتان رأسيتان) بين سطر قبطي وسطر عربي هو غالبًا قبطي معرب، فيلحق بالقبطي حتى يوازيه العربي في نفس الصف */
  for (var q2 = 1; q2 < lines.length - 1; q2++) {
    if (kinds[q2] !== 'text' || clsArr[q2] !== 'a' || scores[q2] < 1) continue;
    if (clsArr[q2 - 1] === 'c' && clsArr[q2 + 1] === 'a' && !AR_STOP_RE.test(lines[q2] + ' ')) clsArr[q2] = 'c';
  }
  var items = [], i = 0;
  while (i < lines.length) {
    var kd = kinds[i];
    if (kd === 'blank') { i++; continue; }
    if (kd === 'head') { items.push({ k: 'head', lines: [lines[i]] }); i++; continue; }
    if (kd === 'role') { items.push({ k: 'role', lines: [lines[i]] }); i++; continue; }
    if (kd === 'note') { items.push({ k: 'note', lines: [lines[i]] }); i++; continue; }
    var cl = clsArr[i];
    var run = [lines[i]]; i++;
    while (i < lines.length && kinds[i] === 'text' && clsArr[i] === cl) { run.push(lines[i]); i++; }
    items.push({ k: 'run', cls: cl, lines: run });
  }
  var hasC = items.some(function (it) { return it.k === 'run' && (it.cls === 'c' || it.cls === 'cs'); });
  if (!hasC) {
    items.forEach(function (it) {
      if (it.k === 'role') box.appendChild(el('div', 'prayer-role', esc(it.lines[0])));
      else it.lines.forEach(function (l) { box.appendChild(el('div', 'prayer-line', esc(l))); });
    });
    return;
  }
  function cell(clsName, runLines) {
    var d = el('div', 'tx-col ' + clsName);
    if (runLines) d.innerHTML = runLines.map(function (l) { return esc(l); }).join('<br>');
    return d;
  }
  function row(aRun, cRun, cCls) {
    var copCls = cCls === 'cs' ? 'coptic' : 'coptic-ar';
    if (aRun && cRun) {
      var cols = el('div', 'tx-cols both');
      cols.appendChild(cell('arabic', aRun));
      cols.appendChild(cell(copCls, cRun));
      box.appendChild(cols);
      return;
    }
    var single = el('div', 'tx-cols single');
    single.appendChild(aRun ? cell('arabic', aRun) : cell(copCls, cRun));
    box.appendChild(single);
  }
  var j = 0;
  while (j < items.length) {
    var it = items[j];
    if (it.k === 'role') { box.appendChild(el('div', 'prayer-role', esc(it.lines[0]))); j++; continue; }
    if (it.k === 'head' || it.k === 'note') { box.appendChild(el('div', 'pascha-note', esc(it.lines[0]))); j++; continue; }
    var nx = items[j + 1];
    var isCop = function (cl) { return cl === 'c' || cl === 'cs'; };
    if (isCop(it.cls) && nx && nx.k === 'run' && nx.cls === 'a') { row(nx.lines, it.lines, it.cls); j += 2; continue; }
    if (it.cls === 'a' && nx && nx.k === 'run' && isCop(nx.cls)) { row(it.lines, nx.lines, nx.cls); j += 2; continue; }
    if (isCop(it.cls)) row(null, it.lines, it.cls); else row(it.lines, null);
    j++;
  }
}

function renderPrayerText(main, coll, id, pi) {
  var b = prayerBookFind(coll, id);
  if (!b || !b.parts[pi]) { main.appendChild(el('div', 'empty-note', 'غير موجود')); return; }
  var p = b.parts[pi];
  setTitle(p.n, true);
  main.appendChild(el('h2', 'group', esc(b.n)));
  var base = coll === 'tasbeha' ? '#/tasbeha/' : '#/liturgies/' + id + '/';
  var nav = el('div', 'reader-bar');
  var prev = el('button', 'rb-btn', '‹ السابق');
  var next = el('button', 'rb-btn', 'التالي ›');
  var sel = el('select', 'rb-select');
  b.parts.forEach(function (pp, idx) {
    var o = el('option', null, esc(pp.n)); o.value = String(idx);
    if (idx === pi) o.selected = true;
    sel.appendChild(o);
  });
  sel.addEventListener('change', function () { go(base + sel.value); });
  prev.addEventListener('click', function () { if (pi > 0) go(base + (pi - 1)); });
  next.addEventListener('click', function () { if (pi < b.parts.length - 1) go(base + (pi + 1)); });
  nav.appendChild(prev); nav.appendChild(sel); nav.appendChild(next);
  main.appendChild(nav);
  var shf = (p && p.sh) || findShorot(p.n);
  if (shf) {
    var shb = el('button', 'shorot-open', 'الهزات — ' + esc(shf.n));
    shb.addEventListener('click', function () { go(shf.route); });
    main.appendChild(shb);
  }
  var box = el('div', 'prayer-text');
  renderPrayerLines2Col(box, p);
  main.appendChild(box);
}

function findSeason(id) {
  for (var i = 0; i < DATA.hymns.length; i++) if (DATA.hymns[i].id === id) return DATA.hymns[i];
  return null;
}
function renderSeason(main, sid) {
  var s = findSeason(sid);
  setTitle(s.n, true);
  main.appendChild(shorotToggleRow());
  (s.sv || []).slice().sort(function (a, b) { return a.o - b.o; }).forEach(function (sv, svi) {
    var realIdx = s.sv.indexOf(sv);
    main.appendChild(el('h2', 'group', esc(SERVICE_AR[sv.n] || sv.n)));
    (sv.h || []).slice().sort(function (a, b) { return a.o - b.o; }).forEach(function (h) {
      var hi = sv.h.indexOf(h);
      var title = arTitle(h);
      var A = hymnAssets(h, title);
      if (!A.text && !A.hazzat && !A.music) return;
      var row = el('div', 'row');
      var marks = [];
      var shRoute = null;
      if (A.scan) { marks.push('هزات'); shRoute = A.scan.route; }
      if (A.music) marks.push('نوتة');
      row.appendChild(el('div', 't', esc(title)));
      row.appendChild(el('div', 's', marks.join(' • ')));
      row.appendChild(el('div', 'chev', '‹'));
      row.addEventListener('click', function () { go((SHOROT_ON && shRoute) ? shRoute : ('#/hymn/' + sid + '/' + realIdx + '/' + hi)); });
      main.appendChild(row);
    });
  });
}
function hymnHasArCopText(h) {
  try {
    return h.tx.paragraphs.some(function (p) {
      return (p.columns || []).some(function (c) { return c.language === 'Arabic' || c.language === 'Coptic'; });
    });
  } catch (e) { return false; }
}
function hymnAssets(h, title) {
  var text = hymnHasArCopText(h);
  var scan = title ? findShorot(title) : null;
  var music = (h.mu || []).some(function (v) { return (MUSIC_INDEX[v.k] || 0) > 0; });
  return { text: text, vhz: false, scan: scan, hazzat: !!scan, music: music };
}
function hymnHasContent(h) {
  var t = arTitle(h);
  var a = hymnAssets(h, t);
  return a.text || a.hazzat || a.music;
}
function renderHymnTextParas(main, h) {
  h.tx.paragraphs.forEach(function (p) {
    var para = el('div', 'tx-para');
    var cop = (p.columns || []).filter(function (c) { return c.language === 'Coptic'; })[0];
    var arb = (p.columns || []).filter(function (c) { return c.language === 'Arabic'; })[0];
    /* لا يعرض التطبيق أي نص بلغة أخرى: فقرات بلا عمود عربي أو قبطي تُتخطى */
    if (!arb && !cop) return;
    var cols = el('div', 'tx-cols' + (arb && cop ? ' both' : ' single'));
    if (arb) { var a = el('div', 'tx-col arabic', esc(arb.content)); cols.appendChild(a); }
    if (cop) { var c = el('div', 'tx-col coptic', esc(cop.content)); cols.appendChild(c); }
    para.appendChild(cols);
    main.appendChild(para);
  });
}
function renderHymn(main, sid, svi, hi, tab, vari, vlang) {
  var s = findSeason(sid);
  var sv = s.sv[svi];
  var h = sv.h[hi];
  var title = arTitle(h);
  var A = hymnAssets(h, title);
  var avail = [];
  if (A.text) avail.push(['text', 'النص']);
  if (A.hazzat) avail.push(['hazzat', 'الهزات']);
  if (A.music) avail.push(['music', 'النوتة']);
  if (!avail.length) { main.appendChild(el('div', 'empty-note', 'لا يوجد محتوى محفوظ لهذا اللحن.')); return; }
  if (!tab || !avail.some(function (t) { return t[0] === tab; })) tab = avail[0][0];
  setTitle('', true);
  main.appendChild(el('h2', 'group', esc(title)));

  if (avail.length > 1) {
    var tabs = el('div', 'hymn-tabs');
    avail.forEach(function (t) {
      var b = el('button', tab === t[0] ? 'on' : '', t[1]);
      b.addEventListener('click', function () { go('#/hymn/' + sid + '/' + svi + '/' + hi + '/' + t[0]); });
      tabs.appendChild(b);
    });
    main.appendChild(tabs);
  }

  if (tab === 'text') {
    renderHymnTextParas(main, h);
    /* تنبيه صريح بالاسم عند غياب أحد اللغتين عن اللحن كله */
    var hasAr = false, hasCo = false;
    (h.tx.paragraphs || []).forEach(function (p) {
      (p.columns || []).forEach(function (c) {
        var t = (c.content || '').trim();
        if (!t) return;
        if (c.language === 'Arabic') hasAr = true;
        if (c.language === 'Coptic') hasCo = true;
      });
    });
    if (!hasCo && hasAr) main.appendChild(el('div', 'empty-note', esc('لحن «' + title + '» متاح بالعربية فقط؛ لم نجد له نصًا قبطيًا موثقًا في مصادرنا.')));
    if (!hasAr && hasCo) main.appendChild(el('div', 'empty-note', esc('لحن «' + title + '» متاح بالقبطية فقط؛ لم نجد له نصًا عربيًا موثقًا في مصادرنا.')));
  } else if (tab === 'hazzat') {
    if (A.scan && A.scan.type === 'img') {
      var ss = null;
      (DATA.shorot_index.seasons || []).forEach(function (x) {
        x.hymns.forEach(function (hh, i) { if (A.scan.route === '#/shorot/' + x.id + '/' + i) ss = hh; });
      });
      (ss ? ss.imgs : []).forEach(function (f) {
        var img = el('img', 'shorot-page');
        img.src = 'assets/shorot/' + f;
        img.loading = 'lazy';
        main.appendChild(img);
      });
      if (ss) main.appendChild(el('div', 'credit-line', SHOROT_CREDIT));
      /* النص العربي والقبطي بجانب صور الهزات في كل لحن */
      if (hymnHasArCopText(h)) {
        main.appendChild(el('h2', 'group', 'النص بالعربية والقبطية'));
        renderHymnTextParas(main, h);
      }
    }
  } else {
    main.appendChild(el('div', 'credit-line', A.hazzat ? 'نوتة موسيقية غربية — مرجع ثانوي، والشرط الأسهل في تبويب الهزات' : 'نوتة موسيقية غربية — لم نجد لهذا اللحن هزات شرط بعد'));
    var musVars = (h.mu || []).filter(function (v) { return (MUSIC_INDEX[v.k] || 0) > 0; });
    renderVariations(main, musVars, vari, function (v) {
      var wrap = el('div');
      var pages = MUSIC_INDEX[v.k] || 0;
      for (var i = 1; i <= pages; i++) {
        var img = el('img', 'music-page');
        img.src = 'assets/music/' + v.k + '-' + i + '.png';
        img.loading = 'lazy';
        wrap.appendChild(img);
      }
      return wrap;
    }, sid, svi, hi, 'music');
  }
}
function renderVariations(main, vars, vari, make, sid, svi, hi, tab) {
  vari = vari || 0;
  if (vars.length > 1) {
    var pills = el('div', 'var-pills');
    vars.forEach(function (v, i) {
      var b = el('button', i === vari ? 'on' : '', esc(v.n || ('صيغة ' + arNum(i + 1))));
      b.addEventListener('click', function () { go('#/hymn/' + sid + '/' + svi + '/' + hi + '/' + tab + '/' + i); });
      pills.appendChild(b);
    });
    main.appendChild(pills);
  }
  main.appendChild(make(vars[Math.min(vari, vars.length - 1)]));
}

/* ---------- shorot (الألحان بالهزات) ---------- */
var SHOROT_CREDIT = 'مصادر الهزات: سلسلة كتب الألحان بالهزات للإيبودياكون أسامة لطفي - كنيسة السيدة العذراء مريم والأنبا شنودة، أرض البركة، مدينة السلام، القاهرة؛ وبالاستعانة بصفحات الهزات المنشورة مجانا من مدرسة شمامسة مار أفرام - العذراء بالدقي؛ ودفتر «النوتة الكبيرة» (مسح ضوئي أرسله المستخدم)؛ وبقية كتب الموسوعة (الغطاس واللقان، سبت لعازر والشعانين، سبت الفرح، الخمسين المقدسة، التسبحة، صوم وأعياد الرسل) من المسح المنشور مجانا على صفحة بيهانس لمصمم أغلفة السلسلة أمجد سعد الله بروابط جوجل درايف.';
var SHOROT_LIB = null;
function buildShorotLib() {
  if (SHOROT_LIB) return SHOROT_LIB;
  var lib = [];
  ((DATA.shorot_index && DATA.shorot_index.seasons) || []).forEach(function (ss) {
    ss.hymns.forEach(function (h, i) {
      lib.push({ n: h.t, key: normAr(h.t), type: 'img', route: '#/shorot/' + ss.id + '/' + i, pages: h.imgs.length, season: ss.name });
      (h.aliases || []).forEach(function (al) {
        lib.push({ n: al, key: normAr(al), type: 'img', route: '#/shorot/' + ss.id + '/' + i, pages: h.imgs.length, season: ss.name });
      });
    });
  });
  SHOROT_LIB = lib;
  return lib;
}
function shorotScore(k, ek) {
  if (!k || !ek) return 0;
  if (ek === k) return 100;
  var lo = Math.min(k.length, ek.length);
  if (lo >= 12 && (k.indexOf(ek) >= 0 || ek.indexOf(k) >= 0)) return 80 + lo;
  var ta = k.split(' '), tb = ek.split(' '), hit = 0;
  tb.forEach(function (w) { if (w.length > 2 && ta.indexOf(w) >= 0) hit++; });
  var cov = hit / Math.max(1, Math.min(ta.length, tb.length));
  return (hit >= 2 && cov >= 0.6) ? 50 + hit : 0;
}
function findShorot(title) {
  var k = normAr(title);
  if (!k) return null;
  var best = null, bestScore = 0;
  buildShorotLib().forEach(function (e) {
    var sc = shorotScore(k, e.key);
    if (e.key2) sc = Math.max(sc, shorotScore(k, e.key2));
    if (sc > bestScore) { bestScore = sc; best = e; }
  });
  return best;
}


function renderSources(main) {
  setTitle('المصادر', true);
  var bi = DATA.books_index;
  var tocs = DATA.book_tocs || {};
  if (bi && bi.books && bi.books.length) {
    main.appendChild(el('h2', 'group', 'المصادر — كتب الألحان بالهزات للإيبودياكون أسامة لطفي'));
    bi.books.forEach(function (b) {
      var items = tocs[b.id];
      var row = el('div', 'row book-row');
      var th = el('img', 'book-thumb');
      th.src = b.dir + '/p-001.webp'; th.alt = ''; th.loading = 'lazy';
      row.appendChild(th);
      var mid = el('div', 'book-mid');
      mid.appendChild(el('div', 't', esc(b.title)));
      mid.appendChild(el('div', 's', esc(b.author) + ' — ' + arNum(b.pages) + ' صفحة'));
      row.appendChild(mid);
      row.appendChild(el('div', 'chev', '‹'));
      row.addEventListener('click', function () { go('#/book/' + b.id); });
      main.appendChild(row);
      if (items && items.length) {
        var lastG = null;
        items.forEach(function (it) {
          if (it.g !== lastG) { lastG = it.g; main.appendChild(el('div', 'shorot-sub', esc(it.g))); }
          var r2 = el('div', 'row');
          r2.appendChild(el('div', 't', esc(it.t)));
          r2.appendChild(el('div', 's', 'هزات'));
          r2.appendChild(el('div', 'chev', '‹'));
          r2.addEventListener('click', function () { go(bookRangeGo(b.id, it.p)); });
          main.appendChild(r2);
        });
      }
    });
    main.appendChild(el('div', 'credit-line', 'كتب الهزات كاملة بفضل الله: إعداد الإيبودياكون أسامة لطفي — نسخ مجانية متاحة للشمامسة'));
  }
}
function renderShorot(main) {
  setTitle('الألحان بالهزات', true);
  main.appendChild(el('h2', 'group', 'مكتبة الألحان بالهزات'));
  var lib = buildShorotLib();
  if (!lib.length) { main.appendChild(el('div', 'empty-note', 'جارِ التحميل...')); return; }
  var seen = {};
  var lastSeason = null;
  var extras = [];
  lib.forEach(function (e) {
    if (e.type !== 'img') { extras.push(e); return; }
    if (seen[e.key]) return;
    seen[e.key] = 1;
    if (e.season !== lastSeason) { lastSeason = e.season; main.appendChild(el('div', 'shorot-sub', esc(e.season))); }
    var row = el('div', 'row');
    row.appendChild(el('div', 't', esc(e.n)));
    row.appendChild(el('div', 's', arNum(e.pages) + ' صفحة هزات'));
    row.appendChild(el('div', 'chev', '‹'));
    row.addEventListener('click', function () { go(e.route); });
    main.appendChild(row);
  });
  var extraSeen = 0;
  extras.forEach(function (e) {
    if (seen[e.key]) return;
    /* skip if a page-image shorot already matches this hymn title */
    for (var k in seen) { if (shorotScore(e.key, k) >= 80) return; }
    seen[e.key] = 1;
    if (!extraSeen) { main.appendChild(el('div', 'shorot-sub', 'بالهزات العمودية (خط الهزات)')); extraSeen = 1; }
    var row = el('div', 'row');
    row.appendChild(el('div', 't', esc(e.n)));
    row.appendChild(el('div', 's', esc(e.season)));
    row.appendChild(el('div', 'chev', '‹'));
    row.addEventListener('click', function () { go(e.route); });
    main.appendChild(row);
  });
  main.appendChild(el('div', 'credit-line', SHOROT_CREDIT));
}
function renderShorotSeason(main, sid) {
  setTitle('', true);
  var s = DATA.shorot_index.seasons.filter(function (x) { return x.id === sid; })[0];
  if (!s) { main.appendChild(el('div', 'empty-note', 'غير موجود')); return; }
  main.appendChild(el('h2', 'group', esc(s.name)));
  s.hymns.forEach(function (h, i) {
    var row = el('div', 'row');
    row.appendChild(el('div', 't', esc(h.t)));
    row.appendChild(el('div', 's', h.imgs.length ? arNum(h.imgs.length) + ' صفحة' : ''));
    row.appendChild(el('div', 'chev', '‹'));
    row.addEventListener('click', function () { go('#/shorot/' + sid + '/' + i); });
    main.appendChild(row);
  });
}
function renderShorotHymn(main, sid, hi) {
  setTitle('', true);
  var s = DATA.shorot_index.seasons.filter(function (x) { return x.id === sid; })[0];
  var h = s && s.hymns[hi];
  if (!h) { main.appendChild(el('div', 'empty-note', 'غير موجود')); return; }
  main.appendChild(el('h2', 'group', esc(h.t)));
  if (!h.imgs.length) { main.appendChild(el('div', 'empty-note', 'لا توجد صفحات هزات محفوظة لهذا اللحن بعد.')); return; }
  h.imgs.forEach(function (f) {
    var img = el('img', 'shorot-page');
    img.src = 'assets/shorot/' + f;
    img.loading = 'lazy';
    main.appendChild(img);
  });
  main.appendChild(el('div', 'credit-line', SHOROT_CREDIT));
}

/* ---------- كتب الهزات ---------- */
function normAr(s) {
  return String(s)
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[^ء-غف-ي٠-٩0-9 ]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function bookById(id) {
  var bs = (DATA.books_index && DATA.books_index.books) || [];
  return bs.filter(function (b) { return b.id === id; })[0];
}
function renderBook(main, bid) {
  setTitle('', true);
  var b = bookById(bid);
  if (!b) { main.appendChild(el('div', 'empty-note', 'غير موجود')); return; }
  main.appendChild(el('h2', 'group', esc(b.title)));
  main.appendChild(el('div', 'credit-line', esc(b.author) + ' — ' + esc(b.credit)));
  var box = el('input', 'book-search');
  box.type = 'search'; box.placeholder = 'ابحث داخل الكتاب عن لحن أو كلمة...';
  main.appendChild(box);
  var results = el('div', 'book-results');
  main.appendChild(results);
  function showPages(pages) {
    results.innerHTML = '';
    if (!pages.length) { results.appendChild(el('div', 'empty-note', 'لا نتائج.')); return; }
    var grid = el('div', 'book-grid');
    pages.forEach(function (p) {
      var cell = el('div', 'book-cell');
      var img = el('img');
      img.src = b.dir + '/p-' + String(p).padStart(3, '0') + '.webp';
      img.loading = 'lazy'; img.alt = 'صفحة ' + arNum(p);
      img.onerror = function () { img.style.display = 'none'; cell.appendChild(el('div', 'empty-note', 'تعذر تحميل الصفحة')); };
      cell.appendChild(img);
      cell.appendChild(el('div', 'pgnum', arNum(p)));
      cell.addEventListener('click', function () { go('#/book/' + bid + '/' + p); });
      grid.appendChild(cell);
    });
    results.appendChild(grid);
  }
  showPages(Array.from({ length: b.pages }, function (_, i) { return i + 1; }));
  var t;
  box.addEventListener('input', function () {
    clearTimeout(t);
    t = setTimeout(function () {
      var q = normAr(box.value);
      if (q.length < 2) {
        showPages(Array.from({ length: b.pages }, function (_, i) { return i + 1; }));
        return;
      }
      var hits = [];
      b.text.forEach(function (pt, i) { if (pt && pt.indexOf(q) !== -1) hits.push(i + 1); });
      showPages(hits);
    }, 250);
  });
}
function renderBookPage(main, bid, pg, rangeStr) {
  setTitle('', true);
  var b = bookById(bid);
  if (!b) { main.appendChild(el('div', 'empty-note', 'غير موجود')); return; }
  var lo = 1, hi = b.pages, rngTitle = null;
  if (rangeStr) {
    var mm = /^(\d+)-(\d+)$/.exec(rangeStr);
    if (mm) {
      lo = Math.max(1, +mm[1]); hi = Math.min(b.pages, +mm[2]);
      var items = (DATA.book_tocs || {})[bid] || [];
      for (var ti = 0; ti < items.length; ti++) { if (items[ti].p === lo) { rngTitle = items[ti].t; break; } }
    }
  }
  if (pg < lo || pg > hi) pg = lo;
  var suffix = rangeStr ? '/' + lo + '-' + hi : '';
  main.appendChild(el('h2', 'group', esc(rngTitle || b.title) + ' — صفحة ' + arNum(pg) + (rangeStr ? ' من ' + arNum(lo) + '–' + arNum(hi) : '')));
  var nav = el('div', 'page-nav');
  var prev = el('button', 'navbtn', '‹ السابق');
  var next = el('button', 'navbtn', 'التالي ›');
  var back = el('button', 'navbtn', 'فهرس الكتاب');
  prev.disabled = pg <= lo; next.disabled = pg >= hi;
  prev.addEventListener('click', function () { if (pg > lo) go('#/book/' + bid + '/' + (pg - 1) + suffix); });
  next.addEventListener('click', function () { if (pg < hi) go('#/book/' + bid + '/' + (pg + 1) + suffix); });
  back.addEventListener('click', function () { go('#/book/' + bid); });
  nav.appendChild(prev); nav.appendChild(back); nav.appendChild(next);
  main.appendChild(nav);
  var img = el('img', 'shorot-page');
  img.src = b.dir + '/p-' + String(pg).padStart(3, '0') + '.webp';
  img.onerror = function () { img.style.display = 'none'; main.appendChild(el('div', 'empty-note', 'تعذر تحميل الصفحة')); };
  main.appendChild(img);
  main.appendChild(el('div', 'credit-line', esc(b.credit)));
  main.appendChild(nav.cloneNode(true));
  var nav2 = main.lastChild;
  nav2.childNodes[0].addEventListener('click', function () { if (pg > lo) go('#/book/' + bid + '/' + (pg - 1) + suffix); });
  nav2.childNodes[1].addEventListener('click', function () { go('#/book/' + bid); });
  nav2.childNodes[2].addEventListener('click', function () { if (pg < hi) go('#/book/' + bid + '/' + (pg + 1) + suffix); });
}

/* ---------- البصخة المقدسة ---------- */
function renderPascha(main) {
  setTitle('البصخة المقدسة', true);
  main.appendChild(el('h2', 'group', 'أسبوع الآلام وعيد القيامة — ساعة بساعة'));
  (DATA.pascha.days || []).forEach(function (d, di) {
    var row = el('div', 'row');
    row.appendChild(el('div', 't', esc(d.n)));
    row.appendChild(el('div', 's', arNum(d.pages.length) + ' صلاة وقراءة'));
    row.appendChild(el('div', 'chev', '‹'));
    row.addEventListener('click', function () { go('#/pascha/' + di); });
    main.appendChild(row);
  });
  main.appendChild(el('div', 'credit-line', 'نصوص البصخة من كتاب «دلال أسبوع الآلام» — موقع الأنبا تكلا هياموت'));
}
function renderPaschaDay(main, di) {
  var d = (DATA.pascha.days || [])[di];
  if (!d) { main.appendChild(el('div', 'empty-note', 'غير موجود')); return; }
  setTitle(d.n, true);
  main.appendChild(el('h2', 'group', esc(d.n)));
  d.pages.forEach(function (pn) {
    var p = DATA.pascha.pages[pn];
    if (!p) return;
    var row = el('div', 'row');
    row.appendChild(el('div', 't', esc(p.t)));
    row.appendChild(el('div', 'chev', '‹'));
    row.addEventListener('click', function () { go('#/pascha/' + di + '/' + pn); });
    main.appendChild(row);
  });
}
function renderPaschaPage(main, di, pn) {
  var d = (DATA.pascha.days || [])[di];
  var p = DATA.pascha.pages[pn];
  if (!p) { main.appendChild(el('div', 'empty-note', 'غير موجود')); return; }
  setTitle(p.t, true);
  main.appendChild(el('h2', 'group', esc(p.t)));
  var nav = el('div', 'date-nav');
  var idx = d ? d.pages.indexOf(pn) : -1;
  var prev = el('button', null, '‹ السابق');
  var next = el('button', null, 'التالي ›');
  prev.addEventListener('click', function () { if (idx > 0) go('#/pascha/' + di + '/' + d.pages[idx - 1]); });
  next.addEventListener('click', function () { if (idx >= 0 && idx < d.pages.length - 1) go('#/pascha/' + di + '/' + d.pages[idx + 1]); });
  nav.appendChild(prev); nav.appendChild(el('div', 'cur', esc(d ? d.n : ''))); nav.appendChild(next);
  main.appendChild(nav);
  var box = el('div', 'prayer-text');
  p.b.forEach(function (b) {
    if (b.img) { var im = el('img', 'shorot-page'); im.src = b.img; im.loading = 'lazy'; im.alt = ''; box.appendChild(im); return; }
    if (b.r) { box.appendChild(el('div', 'prayer-role', esc(b.r))); return; }
    if (b.h) { box.appendChild(el('div', 'pascha-head', esc(b.h))); return; }
    if (b.n) { box.appendChild(el('div', 'pascha-note', esc(b.n))); return; }
    var cop = b.c, arb = b.a;
    var cols = el('div', 'tx-cols' + (arb && cop ? ' both' : ' single'));
    if (arb) cols.appendChild(el('div', 'tx-col arabic', esc(arb).replace(/\n/g, '<br>')));
    if (cop) cols.appendChild(el('div', 'tx-col coptic', esc(cop).replace(/\n/g, '<br>')));
    box.appendChild(cols);
  });
  main.appendChild(box);
}

/* ---------- synaxarium ---------- */
function renderSynax(main) {
  setTitle('السنكسار', true);
  main.appendChild(el('h2', 'group', 'اختر الشهر القبطي'));
  var grid = el('div', 'month-grid');
  DATA.meta.months_ar.forEach(function (m, i) {
    var c = el('div', 'month-cell', m);
    c.addEventListener('click', function () { go('#/synax/' + (i + 1)); });
    grid.appendChild(c);
  });
  main.appendChild(grid);
}
function renderSynaxMonth(main, m) {
  setTitle(DATA.meta.months_ar[m - 1], true);
  var days = Object.keys(DATA.synax[String(m)] || {}).map(Number).sort(function (a, b) { return a - b; });
  var grid = el('div', 'ch-grid');
  days.forEach(function (d) {
    var c = el('div', 'ch-cell', arNum(d));
    c.addEventListener('click', function () { go('#/synax/' + m + '/' + d); });
    grid.appendChild(c);
  });
  main.appendChild(grid);
}
function renderSynaxDay(main, m, d) {
  setTitle(arNum(d) + ' ' + DATA.meta.months_ar[m - 1], true);
  var stories = (DATA.synax[String(m)] || {})[String(d)] || [];
  if (!stories.length) { main.appendChild(el('div', 'empty-note', 'لا توجد سير محفوظة لهذا اليوم.')); return; }
  stories.forEach(function (s) {
    var st = el('div', 'synax-story');
    st.appendChild(el('div', 'st', esc(s.t)));
    st.appendChild(el('div', 'sh', s.h));
    main.appendChild(st);
  });
}

/* ---------- v2.8.0: fullscreen page viewer ---------- */
var PVZ = [1, 1.5, 2, 3];
function pvEls() {
  var v = document.getElementById('page-viewer');
  return { v: v, body: v.querySelector('.pv-body'), img: v.querySelector('.pv-body img'),
    cap: v.querySelector('.pv-cap'), prev: v.querySelector('.pv-prev'), next: v.querySelector('.pv-next') };
}
function pvSetZoom(P, z) {
  P.img.style.width = Math.round(P.body.clientWidth * z) + 'px';
}
function openPageViewer(src, cap, bookCtx) {
  var P = pvEls();
  var zi = 0;
  P.img.src = src;
  P.img.style.width = '100%';
  P.cap.textContent = cap || '';
  function navEnabled() { return !!bookCtx; }
  P.prev.style.display = navEnabled() ? '' : 'none';
  P.next.style.display = navEnabled() ? '' : 'none';
  P.prev.disabled = bookCtx ? bookCtx.pg <= bookCtx.lo : true;
  P.next.disabled = bookCtx ? bookCtx.pg >= bookCtx.hi : true;
  P.prev.onclick = function () { if (bookCtx && bookCtx.pg > bookCtx.lo) { closePageViewer(); go('#/book/' + bookCtx.bid + '/' + (bookCtx.pg - 1) + bookCtx.suffix); } };
  P.next.onclick = function () { if (bookCtx && bookCtx.pg < bookCtx.hi) { closePageViewer(); go('#/book/' + bookCtx.bid + '/' + (bookCtx.pg + 1) + bookCtx.suffix); } };
  P.v.querySelector('.pv-close').onclick = closePageViewer;
  P.v.querySelector('.pv-zin').onclick = function () { zi = Math.min(zi + 1, PVZ.length - 1); pvSetZoom(P, PVZ[zi]); };
  P.v.querySelector('.pv-zout').onclick = function () { zi = Math.max(zi - 1, 0); pvSetZoom(P, PVZ[zi]); };
  var lastTap = 0;
  P.img.onclick = function () {
    var now = Date.now();
    if (now - lastTap < 320) { zi = zi === 0 ? 2 : 0; pvSetZoom(P, PVZ[zi]); }
    lastTap = now;
  };
  P.v.classList.add('open');
}
function closePageViewer() { pvEls().v.classList.remove('open'); }
window.addEventListener('hashchange', closePageViewer);
document.addEventListener('DOMContentLoaded', function () {
  document.getElementById('app').addEventListener('click', function (ev) {
    var t = ev.target;
    if (!t || t.tagName !== 'IMG') return;
    if (!(t.classList.contains('shorot-page') || t.classList.contains('music-page'))) return;
    var r = route();
    var ctx = null;
    if (r[0] === 'book' && r[2]) {
      var b = bookById(r[1]);
      if (b) {
        var lo = 1, hi = b.pages, suffix = '';
        if (r[3]) { var mm = /^(\d+)-(\d+)$/.exec(r[3]); if (mm) { lo = Math.max(1, +mm[1]); hi = Math.min(b.pages, +mm[2]); suffix = '/' + r[3]; } }
        ctx = { bid: r[1], pg: +r[2], lo: lo, hi: hi, suffix: suffix };
      }
    }
    openPageViewer(t.src, t.alt || '', ctx);
  });
});
