#!/usr/bin/env python3
# merge_patches.py — re-runnable patch merger for murattileen
# base: data_dir/tasbeha.json (v264) + data_dir/liturgies.json (v260)
# patches: every *.json in patches_dir (auto-detected format), applied in filename order
# outputs: out_dir/tasbeha.json, out_dir/liturgies.json + merge_report.json
import json, os, re, sys, glob, unicodedata, difflib

DATA_DIR = sys.argv[1] if len(sys.argv) > 1 else '/tmp/merge_base'
PATCH_DIR = sys.argv[2] if len(sys.argv) > 2 else '/downloads/build/patches'
OUT_DIR = sys.argv[3] if len(sys.argv) > 3 else '/tmp/merge_out'

APPJS = open('/tmp/full/app/js/app.js', encoding='utf8').read()
COPT_TOK = re.search(r"var COPT_TOK = '([^']+)'", APPJS).group(1)
COPT_RE = re.compile(r'(^|[\s:+*،.(–-])(' + COPT_TOK + r')(?=[\s:.,؛).–-]|$)')

def translit_score(l):
    t = l.lstrip('*+ ')
    hits = len(COPT_RE.findall(t))
    colons = t.count(':')
    ya = t.count('ى'); ye = t.count('ي')
    s = min(hits, 3)
    if colons >= 2: s += 2
    elif colons == 1: s += 1
    if ya > ye: s += 1
    return s

def has_uni_coptic(l):
    return any('Ⲁ' <= ch <= '⳿' or 'Ϣ' <= ch <= 'ϯ' for ch in l)

def classify(l):
    if re.search(r'[A-Za-z]{3}', l) and re.match(r'^[\x20-\x7E’‘“” ]+$', l):
        return 'cs'
    return 'c' if translit_score(l) >= 2 else 'a'

JUNK_RE = re.compile(r'تقصير الرابط|الكتاب المقدس \(|القراءات اليومية|تنسيق مختلف|^الخولاجي$|^صلاة القسمة$|^مجمع القديسين$|^القداس (الباسيلي|الغريغوري|الكيرلسي)$|^قسم[هة] لل(ابن|آب|الروح)')

def norm_ar(s):
    s = s.replace('ـ', '')
    s = ''.join(ch for ch in unicodedata.normalize('NFKD', s) if unicodedata.category(ch) != 'Mn')
    s = re.sub(r'[أإآٱ]', 'ا', s)
    s = s.replace('ة', 'ه').replace('ى', 'ي').replace('ؤ', 'و').replace('ئ', 'ي')
    s = re.sub(r'[^\w\s]', ' ', s, flags=re.UNICODE)
    s = re.sub(r'\s+', ' ', s).strip()
    return s.replace('يا رب', 'يارب')

def sim(a, b):
    return difflib.SequenceMatcher(None, a, b).ratio()

def match_old(patch_ars, old_lines):
    """ordered matching -> list of (patch_row_idx, old_start, old_len)."""
    matched, out, cursor = set(), [], 0
    norms = [norm_ar(l) for l in old_lines]
    for pi, par in enumerate(patch_ars):
        pn = norm_ar(par)
        if len(pn) < 4:
            continue
        best, bi, blen = 0.0, -1, 1
        for i in range(cursor, len(old_lines)):
            if i in matched:
                continue
            for L in (1, 2, 3, 4):
                if i + L > len(old_lines):
                    break
                if any((i + k) in matched for k in range(L)):
                    break
                cand = ' '.join(norms[i:i + L])
                if not cand:
                    continue
                r = sim(pn, cand) - 0.04 * (L - 1)
                if r > best:
                    best, bi, blen = r, i, L
        thr = 0.5 if len(pn) >= 15 else 0.72
        if bi >= 0 and best >= thr:
            matched.update(range(bi, bi + blen))
            out.append((pi, bi, blen))
            cursor = bi + blen
    return out

RUBRIC_HINT = re.compile(r'يقال|تقال|يضيف|يكمل|الكاهن|الشماس|الشعب|القارئ|ثم |^ثم|رشح|يبخّر|يبخر')

def dedup_lines(lines, patch_ar_tokens, drop_translit):
    """drop kept lines that merely duplicate patched content."""
    out = []
    for l in lines:
        if not l.strip():
            continue
        cl = classify(l)
        if cl != 'a':
            if drop_translit:
                continue
            out.append(l)
            continue
        if RUBRIC_HINT.search(l):
            out.append(l)
            continue
        toks = [t for t in norm_ar(l).split() if t != 'يا']
        if toks and sum(1 for t in toks if t in patch_ar_tokens) / len(toks) >= 0.72:
            out.append(None)  # placeholder: duplicate Arabic
            continue
        out.append(l)
    # transliteration adjacent to a dropped duplicate is superseded too (iterate chains)
    for _ in range(4):
        res, changed = [], False
        for i, l in enumerate(out):
            if l is None:
                changed = True
                continue
            if classify(l) != 'a' and (
                    (i > 0 and out[i - 1] is None) or (i + 1 < len(out) and out[i + 1] is None)):
                out[i] = None
                changed = True
                continue
            res.append(l)
        if not changed:
            break
        out = [l if l is not None else None for l in out]
    return [l for l in out if l is not None]

report = {'tasbeha': {}, 'liturgies': []}

tasbeha = json.load(open(os.path.join(DATA_DIR, 'tasbeha.json'), encoding='utf8'))
liturgies = json.load(open(os.path.join(DATA_DIR, 'liturgies.json'), encoding='utf8'))
lit_by_id = {l['id']: l for l in liturgies}
tas_parts = tasbeha[0]['parts']

def apply_tasbeha(idx, patch_lines, src):
    patch_lines = [norm_cop(l) for l in patch_lines]
    part = tas_parts[idx]
    old = part['lines']
    if any(has_uni_coptic(l) for l in old):
        report['tasbeha'][idx] = f'SKIPPED (base already has Unicode Coptic) [{src}]'
        return
    patch_ars = patch_lines[1::2]
    matches = match_old(patch_ars, old)
    matched = set()
    for _, bi, blen in matches:
        matched.update(range(bi, bi + blen))
    ptokens = set()
    for par in patch_ars:
        ptokens.update(norm_ar(par).split())
    coverage = len(matches) / max(1, len(patch_ars))
    kept = []
    for i, l in enumerate(old):
        if i in matched or JUNK_RE.search(l) or not l.strip():
            continue
        kept.append(l)
    kept = dedup_lines(kept, ptokens, drop_translit=True)
    part['lines'] = patch_lines + kept
    report['tasbeha'][idx] = f'merged {len(patch_lines)} patch lines ({len(matches)} matched, cov {coverage:.2f}), kept {len(kept)} unmatched Arabic rows [{src}]'

def norm_cop(s):
    return s.replace('⳪̅', 'ⲟ̅ⲥ̅').replace('⳪', 'ⲟⲥ')

def render_rows(rows):
    out = []
    for r in rows:
        if 'rubric_ar' in r:
            out.append(r['rubric_ar'])
        else:
            out.append(norm_cop(r.get('cop', '')))
            out.append(r.get('ar', ''))
    return out

# hand-verified structural fixes where generic matching misplaces the block
OVERRIDES = {
    ('basil', 24): {'replace_range': (0, 21), 'post_prefix': ['أو تقال', 'أسبازيستي الكبيرة كالآتي:']},
}

def apply_liturgy(lid, pidx, item, src):
    coll = lit_by_id.get(lid)
    if coll is None:
        report['liturgies'].append(f'ERROR unknown liturgy {lid} [{src}]')
        return
    part = coll['parts'][pidx]
    old = part['lines']
    strip = item.get('strip_junk_lines_from')
    if strip is not None:
        old = old[:strip]
    rows = item['rows']
    rendered = render_rows(rows)
    if item.get('append'):
        part['lines'] = old + rendered
        report['liturgies'].append(f'{lid}[{pidx}] appended {len(rows)} rows [{src}]')
        return
    pairs = [(r.get('cop', ''), r.get('ar', '')) for r in rows if 'rubric_ar' not in r]
    ov = OVERRIDES.get((lid, pidx))
    post_prefix = []
    if ov and 'replace_range' in ov:
        a, b = ov['replace_range']
        anchor = a
        matched = set(range(a, b))
        coverage = 0.4  # keep post transliteration unless adjacency says otherwise
        post_prefix = ov.get('post_prefix', [])
        matches = [(0, a, b - a)]
    else:
        matches = match_old([ar for _, ar in pairs], old)
        if not matches:
            part['lines'] = old + rendered
            report['liturgies'].append(f'{lid}[{pidx}] NO matches; block appended at end, strip={strip} [{src}]')
            return
        matched = set()
        for _, bi, blen in matches:
            matched.update(range(bi, bi + blen))
        anchor = min(bi for _, bi, _ in matches)
        coverage = len(matches) / max(1, len(pairs))
    pre, post = [], []
    drop_run = False
    for i, l in enumerate(old):
        if i in matched:
            drop_run = True
            continue
        if JUNK_RE.search(l):
            if i < anchor:
                continue
            break
        cl = classify(l)
        if cl != 'a' and l.strip() and ((i + 1) in matched or (i - 1) in matched or (drop_run and i > anchor)):
            continue  # transliteration superseded by real Coptic
        drop_run = False
        (pre if i < anchor else post).append(l)
    ptokens = set()
    for _, ar in pairs:
        ptokens.update(norm_ar(ar).split())
    pre = dedup_lines(pre, ptokens, drop_translit=coverage >= 0.5)
    post = dedup_lines(post, ptokens, drop_translit=coverage >= 0.5)
    part['lines'] = pre + rendered + post_prefix + post
    report['liturgies'].append(f'{lid}[{pidx}] matched {len(matches)}/{len(pairs)} pairs (cov {coverage:.2f}); block at old line {anchor}; pre {len(pre)} post {len(post)} strip={strip} [{src}]')

for pf in sorted(glob.glob(os.path.join(PATCH_DIR, '*.json'))):
    src = os.path.basename(pf)
    d = json.load(open(pf, encoding='utf8'))
    if isinstance(d, dict) and 'parts' in d and 'patch_format' in d:
        for k, v in d['parts'].items():
            apply_tasbeha(int(k), v['lines'], src)
    elif isinstance(d, list) and d and 'id' in d[0] and 'lines' in d[0]:
        for v in d:
            apply_tasbeha(int(v['id']), v['lines'], src)
    elif isinstance(d, dict) and 'items' in d:
        for it in d['items']:
            apply_liturgy(it['liturgy_id'], it['part_index'], it, src)
    elif isinstance(d, list) and d and 'liturgy_id' in d[0]:
        for it in d:
            apply_liturgy(it['liturgy_id'], it['part_index'], it, src)
    else:
        report.setdefault('skipped_files', []).append(src)

# --- hazzat (shorot) links into scanned books: deterministic per-part links ---
SHOROT_LINKS = {
    1: ('لحن تين ثينو', 'tasbeha_j1', 24),
    4: ('لحن خين أوشوت', 'tasbeha_j1', 26),
    6: ('لحن مارين أوأونه', 'tasbeha_j1', 30),
    9: ('لحن تين أو إيه إنسوك', 'tasbeha_j1', 47),
    15: ('لحن ليبون', 'tasbeha_j1', 50),
    29: ('لحن شيريه نيه ماريا', 'tasbeha_j1', 53),
    31: ('الشيرات الأولى باللحن السنوي', 'tasbeha_j1', 19),
    54: ('لبش آدام ليوم الاثنين', 'tasbeha_j1', 74),
    63: ('لبش آدام ليوم الثلاثاء', 'tasbeha_j1', 77),
    71: ('لحن تى جاليليه آ', 'tasbeha_j1', 95),
    72: ('لبش واطس ليوم الأربعاء', 'tasbeha_j1', 79),
    81: ('لحن بى أوواى إيفؤل', 'tasbeha_j1', 98),
    83: ('لبش واطس ليوم الخميس', 'tasbeha_j1', 83),
    89: ('لحن تى بارثينوس', 'tasbeha_j1', 101),
    92: ('لبش واطس ليوم الجمعة', 'tasbeha_j1', 86),
    115: ('لحن شيريه نيه ماريا', 'tasbeha_j1', 53),
}
for _pi, (_t, _bk, _pg) in SHOROT_LINKS.items():
    tasbeha[0]['parts'][_pi]['sh'] = {'n': 'الهزات — ' + _t, 'route': '#/book/%s/%d' % (_bk, _pg)}
report['shorot_links'] = sorted(SHOROT_LINKS.keys())

os.makedirs(OUT_DIR, exist_ok=True)
json.dump(tasbeha, open(os.path.join(OUT_DIR, 'tasbeha.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
json.dump(liturgies, open(os.path.join(OUT_DIR, 'liturgies.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
json.dump(report, open(os.path.join(OUT_DIR, 'merge_report.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print(json.dumps(report, ensure_ascii=False, indent=1))
