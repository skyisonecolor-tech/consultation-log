/* doc.js — 협의록 문서 모델 · 쪽 나눔 · HTML(미리보기/PDF) · HWPX 출력
   단위: HWPUNIT (1/7200 inch). 화면 px = HWPUNIT / 75 (96dpi 기준) */
const DOC = (() => {
  const PAGE = { W: 59528, H: 84188, mL: 5952, mR: 5952, mT: 4535, mB: 3401, mH: 2551, mF: 2551 };
  const BODY_W = 47624, BODY_H = 71150;     // 본문 영역
  const TABLE_H = BODY_H - 1800;            // 쪽마다 그리는 바깥 표 높이
  const SAFETY = 2600;                      // 한글/브라우저 글꼴 차이 여유
  const OUT_COLS = [6870, 19400, 9355, 11775];
  const OUT_W = OUT_COLS.reduce((a, b) => a + b, 0); // 47400
  const CM = { l: 850, r: 850, t: 567, b: 567 };     // '내용' 칸 안쪽 여백
  const NEST_W = 38800;                              // 내용 칸 안의 표 너비
  const IN_W = OUT_W - OUT_COLS[0] - CM.l - CM.r;    // 38830
  const CELL = { l: 510, r: 510, t: 141, b: 141 };
  const px = h => (h / 75).toFixed(2) + 'px';

  // 글자 크기 단계 (가독성 우선 → 쪽 수가 넘치면 한 단계씩 줄임)
  const LEVELS = [
    { body: 1050, tbl: 1000, head: 1100, label: 1200, title: 2000, lsp: 160, tlsp: 140, gap: 900, rowH: 1900, hdrH: 2800, titleH: 3600 },
    { body: 1000, tbl: 950,  head: 1050, label: 1150, title: 1900, lsp: 155, tlsp: 135, gap: 700, rowH: 1750, hdrH: 2600, titleH: 3300 },
    { body: 950,  tbl: 900,  head: 1000, label: 1100, title: 1800, lsp: 150, tlsp: 130, gap: 550, rowH: 1600, hdrH: 2400, titleH: 3100 },
    { body: 900,  tbl: 850,  head: 950,  label: 1050, title: 1700, lsp: 140, tlsp: 125, gap: 420, rowH: 1450, hdrH: 2200, titleH: 2900 },
    { body: 850,  tbl: 800,  head: 900,  label: 1000, title: 1600, lsp: 130, tlsp: 120, gap: 320, rowH: 1300, hdrH: 2000, titleH: 2700 },
    { body: 800,  tbl: 750,  head: 850,  label: 950,  title: 1500, lsp: 120, tlsp: 115, gap: 240, rowH: 1200, hdrH: 1850, titleH: 2500 }
  ];

  // ---------- 블록 ----------
  // P: 문단  {k:'p', runs:[{t,b,u}], size, align(L/C/R/J), lsp, left, hangEm, before, after}
  // T: 표    {k:'t', cols:[w], rows:[{h, cells:[{b:[blocks], head, cs, al, va, pad}]}], before, after}
  const P = (runs, o = {}) => ({ k: 'p', runs: typeof runs === 'string' ? [{ t: runs }] : runs, ...o });
  const T = (cols, rows, o = {}) => ({ k: 't', cols, rows, ...o });
  const lines = s => String(s ?? '').replace(/\r/g, '').split('\n');
  const ko = a => [...a].filter(Boolean).sort((x, y) => x.localeCompare(y, 'ko'));
  const rv = (L, v) => (typeof v === 'string' ? L[v] : (v || 0));
  const WD = '일월화수목금토';

  function dateStr(m) {
    if (!m.date) return '';
    const [y, mo, d] = m.date.split('-').map(Number);
    const w = WD[new Date(y, mo - 1, d).getDay()];
    return `${y}년  ${mo}월  ${d}일  ${w}요일 ( ${m.t1 || ''} ~ ${m.t2 || ''} )`;
  }

  // 밑줄 표기 [[ ]] → runs
  function richRuns(s) {
    const out = []; const re = /\[\[(.*?)\]\]/g; let i = 0, m;
    while ((m = re.exec(s))) { if (m.index > i) out.push({ t: s.slice(i, m.index) }); out.push({ t: m[1], u: true }); i = re.lastIndex; }
    if (i < s.length) out.push({ t: s.slice(i) });
    return out.length ? out : [{ t: '' }];
  }

  // ---------- 협의록 내용 모델 ----------
  const H = t => P([{ t, b: true }], { size: 'head', align: 'L', after: 260 });
  const hc = t => ({ head: true, b: [P([{ t, b: false }], { align: 'C' })] });          // 회색 머리칸
  const vc = (t, al = 'C') => ({ b: lines(t).map(x => P(x, { align: al })) });           // 값 칸

  function buildModel(meeting, group, data, settings) {
    const g = (settings.groups || []).find(x => x.name === group) || { name: group };
    const d = data || {};
    const Y = meeting.year || (meeting.date ? meeting.date.slice(0, 4) : '');
    const items = [];
    if (meeting.type === 1) {
      items.push([H(`1. ${Y}학년도 교과부장 및 총무`),
        T([9700, 9700, 9700, 9700], [{ h: 'rowH', cells: [hc('교과부장'), vc(d.head), hc('총무'), vc(d.chong)] }])]);

      const rows = (d.rows || []).filter(r => r.g || r.sub || r.gr || (r.t || []).length || r.note);
      const body = (rows.length ? rows : [{}, {}, {}]).map(r => ({
        h: 'rowH', cells: [vc(r.g), vc(r.sub), vc(r.gr ? r.gr : ''), vc(ko(r.t || []).join(', ')), vc(r.note)]
      }));
      items.push([H(`2. ${Y}학년도 과목별 담당 교사`),
        T([5400, 9600, 3700, 15600, 4500], [{ h: 'rowH', cells: [hc('교과'), hc('과목'), hc('학년'), hc('담당 교사'), hc('비고')] }, ...body])]);

      const op = d.open || [{}, {}];
      const lab = (s, t) => ({ head: true, b: [P([{ t: s }, { t: `(${t})` }], { align: 'C' })] });
      items.push([H(`3. ${Y}학년도 전교사 대상 수업 공개 교사`),
        T([12400, 8800, 9800, 7800], [
          { h: 'rowH', cells: [hc(''), hc('이름'), hc('과목'), hc('대상 학년')] },
          { h: 'rowH', cells: [lab('1학기', meeting.open1 || ''), vc(op[0]?.n), vc(op[0]?.sub), vc(op[0]?.gr)] },
          { h: 'rowH', cells: [lab('2학기', meeting.open2 || ''), vc(op[1]?.n), vc(op[1]?.sub), vc(op[1]?.gr)] }
        ])]);

      if (g.intern) {
        const ir = (d.intern && d.intern.length) ? d.intern : [{}];
        items.push([H(`4. 교육실습생 지도 교사 (실습 기간: ${meeting.internPeriod || ''})`),
          T([7600, 11000, 10100, 10100], [
            { h: 'rowH', cells: [hc('실습 과목'), hc('실습생'), hc('교과지도교사'), hc('학급운영지도교사')] },
            ...ir.map(r => ({ h: 'rowH', cells: [vc(r.sub), vc(r.stu), vc(r.t1), vc(r.t2)] }))
          ])]);
      }
    } else {
      let n = 1;
      if (g.basic) {
        const bl = settings.basicLists?.[g.basic] || [];
        const rows = [1, 2, 3].map(gr => {
          const b = d.basic?.[gr] || {};
          const ls = [...(b.sel || []).filter(x => x).sort((x, y) => idx(bl, x) - idx(bl, y))];
          lines(b.etc).map(x => x.trim()).filter(Boolean).forEach(x => ls.push(x.replace(/^[-·•]\s*/, '')));
          return { h: 'rowH', cells: [hc(`${gr}학년`), { al: 'L', b: ls.length ? ls.map(x => P('- ' + x, { align: 'J', hangEm: 1 })) : [P('', { align: 'L' })] }] };
        });
        items.push([H(`${n++}. 학습지원대상학생(기초학력 진단검사 결과) 기초학력 보장 지도 방안`), T([5000, 33800], rows)]);
      }

      items.push([H(`${n++}. [${g.plc || group + '과'}] 학교 안 전문적 학습공동체 활동 주제 선정`),
        ...bullets(d.plc, 300)]);

      const keep = d.keep !== 'chg';
      items.push([H(`${n++}. 수행평가 관련`),
        P('(1) 수행평가 결과물 보관기간 협의(해당란에 ✔ 표시)', { align: 'L', left: 300 }),
        P('- 기존 학업성적관리 규정', { align: 'L', left: 600, after: 120 }),
        T([NEST_W], [{ h: 'rowH', cells: [{ al: 'J', b: [P(richRuns(settings.retentionRule || ''), { align: 'J' })] }] }]),
        P('↓', { align: 'C', size: 'tbl' }),
        T([NEST_W / 2, NEST_W / 2], [
          { h: 'rowH', cells: [hc('기존대로 유지'), hc('변경하고자 함')] },
          { h: 'rowH', cells: [vc(keep ? '✔' : ''), vc(keep ? '' : '✔')] }
        ]),
        P([{ t: '- (변경하고자 한다면) 수행평가 결과물 보관 기간 : ' }, { t: (!keep && d.period) ? ` ${d.period} ` : '                    ', u: true }], { align: 'L', left: 300, before: 120, after: 260 }),
        P('(2) 수행평가 자발적 미응시자(평가 당일 의도적으로 결시 후 평가에 대한 정보 입수 후 차후에 추가로 평가에 응시하여 고득점 취득)를 줄일 수 있는 방안', { align: 'J', left: 300, hangEm: 1.6 }),
        ...bullets(d.noshow, 600)
      ]);

      const cur = (settings.curriculum || []).filter(c => c.use !== false && c.group === group);
      const gradeCell = gr => {
        const list = Array.isArray(d.subList) ? d.subList.filter(c => +c.g === gr) : cur.filter(c => +c.g === gr);
        if (!list.length) return { b: [P('', { align: 'C' })] };
        const bs = [];
        list.forEach((c, i) => {
          const o = d.subs?.[gr + '|' + c.name] || {};
          const names = [o.ed, ...ko((o.t || []).filter(x => x !== o.ed))].filter(Boolean);
          if (i) bs.push(P('', { align: 'C' }));
          bs.push(P(c.name, { align: 'C' }));
          if (names.length) bs.push(P(`(${names.join(', ')})`, { align: 'C' }));
        });
        return { b: bs };
      };
      items.push([H(`${n++}. 1학기 학년별 교과(목) 편성 및 과목별 교수학습 및 평가 운영 계획 작성자`),
        T([4000, 10300, 10300, 10300, 3900], [
          { h: 'rowH', cells: [hc('구분'), hc('1학년'), hc('2학년'), hc('3학년'), hc('비고')] },
          { h: 'rowH', cells: [hc('1학기'), gradeCell(1), gradeCell(2), gradeCell(3), vc(d.note4)] }
        ])]);

      items.push([H(`${n++}. 평가계획 수립 시 유의할 공통 사항`),
        ...(settings.common || []).map(s => /^\s*-/.test(s)
          ? P(s.trim(), { align: 'J', left: 'sub', hangEm: 1 })
          : P(s.trim(), { align: 'J', left: 200, hangEm: 2 }))]);
    }
    return {
      type: meeting.type, group,
      title: `( ${group} )과 협의록`,
      date: dateStr(meeting), place: (meeting.places || {})[group] || '', agenda: meeting.agenda || '',
      head: d.head || '', att: ko(d.att || []).join(', '), writer: d.writer || '',
      items, target: meeting.type === 1 ? 1 : 2
    };
  }
  function idx(a, x) { const i = a.indexOf(x); return i < 0 ? 999 : i; }
  function bullets(text, left) {
    const ls = lines(text).map(x => x.trim()).filter(Boolean);
    if (!ls.length) return [P('- ', { align: 'L', left })];
    return ls.map(x => P('- ' + x.replace(/^[-·•]\s*/, ''), { align: 'J', left, hangEm: 1 }));
  }

  // ---------- 바깥 표(쪽 틀) ----------
  const lab = t => ({ b: [P(t, { size: 'label', align: 'C', lsp: 'tlsp' })] });
  const hv = (t, al = 'C', cs = 1) => ({ cs, al, b: [P(t, { size: 'body', align: al, lsp: 'tlsp' })] });
  function headerRows(m) {
    return [
      { h: 'titleH', cells: [{ cs: 4, b: [P([{ t: m.title, b: true }], { size: 'title', align: 'C', lsp: 'tlsp' })] }] },
      { h: 'hdrH', cells: [lab('일  시'), hv(m.date, 'C', 3)] },
      { h: 'hdrH', cells: [lab('장  소'), hv(m.place), hv('교과부장'), hv(m.head)] },
      { h: 'hdrH', cells: [lab('안  건'), hv(m.agenda, 'C', 3)] },
      { h: 'hdrH', cells: [lab('참석자'), { cs: 3, pad: { l: 850, r: 850, t: 141, b: 141 }, b: [P(m.att, { size: 'body', align: 'L', lsp: 'tlsp' })] }] }
    ];
  }
  function bigoRow(m) {
    return { h: 'hdrH', cells: [lab('비  고'), { cs: 3, pad: { l: 850, r: 850, t: 300, b: 300 }, b: [
      P('위 협의 내용은 공람을 거쳐 ‘이의(이상) 없음’을 확인하였습니다.', { size: 'body', align: 'L' }),
      P(`작성자 : ${m.writer}`, { size: 'body', align: 'R' })] }] };
  }
  function contentRow(blocks, h) {
    return { h, cells: [lab('내  용'), { cs: 3, va: 'TOP', al: 'J', pad: CM, b: blocks }] };
  }
  function pageBlocks(m, page, L) {
    const out = [];
    page.items.forEach((ii, j) => {
      m.items[ii].forEach((b, k) => out.push(k === 0 && j > 0 ? { ...b, before: 'gap' } : b));
    });
    return out;
  }

  // ---------- HTML ----------
  const AL = { L: 'left', C: 'center', R: 'right', J: 'justify' };
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function leftOf(p, L) { return p.left === 'sub' ? 2 * L.body + 200 : (p.left || 0); }
  function pHTML(p, L, d) {
    const sz = L[p.size || d.size], lsp = L[p.lsp || d.lsp];
    const hang = p.hangEm ? Math.round(p.hangEm * sz) : 0, left = leftOf(p, L);
    const st = [`font-size:${sz / 100}pt`, `line-height:${lsp / 100}`, `text-align:${AL[p.align || d.align]}`];
    if (left || hang) st.push(`padding-left:${px(left + hang)}`);
    if (hang) st.push(`text-indent:-${px(hang)}`);
    if (p.before) st.push(`padding-top:${px(rv(L, p.before))}`);
    if (p.after) st.push(`padding-bottom:${px(rv(L, p.after))}`);
    const txt = p.runs.map(r => {
      const t = esc(r.t).replace(/ {2,}/g, s => s.replace(/ /g, '&nbsp;'));
      return (r.b || r.u) ? `<span style="${r.b ? 'font-weight:700;' : ''}${r.u ? 'text-decoration:underline;' : ''}">${t}</span>` : t;
    }).join('');
    return `<div class="hp" style="${st.join(';')}">${txt || '&nbsp;'}</div>`;
  }
  function tHTML(t, L, rowH) {
    const w = t.cols.reduce((a, b) => a + b, 0);
    let h = `<div class="htw" style="${t.before ? 'padding-top:' + px(rv(L, t.before)) + ';' : ''}${t.after ? 'padding-bottom:' + px(rv(L, t.after)) : ''}"><table class="ht" style="width:${px(w)}"><colgroup>${t.cols.map(c => `<col style="width:${px(c)}">`).join('')}</colgroup>`;
    t.rows.forEach((r, ri) => {
      const hh = rowH ? rowH[ri] : rv(L, r.h);
      h += `<tr style="height:${px(hh)}">`;
      r.cells.forEach(c => {
        const pd = c.pad || CELL;
        h += `<td${c.cs > 1 ? ` colspan="${c.cs}"` : ''} class="${c.head ? 'hd' : ''}" style="vertical-align:${(c.va || 'CENTER') === 'TOP' ? 'top' : 'middle'};padding:${px(pd.t)} ${px(pd.r)} ${px(pd.b)} ${px(pd.l)}">`;
        h += blocksHTML(c.b, L, { size: 'tbl', lsp: 'tlsp', align: c.al || 'C' });
        h += '</td>';
      });
      h += '</tr>';
    });
    return h + '</table></div>';
  }
  function blocksHTML(bs, L, d) {
    return (bs || []).map(b => b.k === 'p' ? pHTML(b, L, d) : tHTML(b, L)).join('');
  }

  // ---------- 측정 · 쪽 나눔 ----------
  let box;
  function mbox() {
    if (!box) { box = document.createElement('div'); box.className = 'doc'; box.style.cssText = 'position:absolute;left:-30000px;top:0;visibility:hidden;'; document.body.appendChild(box); }
    return box;
  }
  function measureH(html, wHU) {
    const b = mbox(); b.innerHTML = `<div style="width:${px(wHU)}">${html}</div>`;
    return Math.ceil(b.firstChild.getBoundingClientRect().height * 75);
  }
  function measureRows(rows, L) {
    const b = mbox(); b.innerHTML = tHTML(T(OUT_COLS, rows), L);
    return [...b.querySelectorAll('tr')].map(tr => Math.ceil(tr.getBoundingClientRect().height * 75) + 60);
  }
  function measure(m, L) {
    const hdr = measureRows(headerRows(m), L);
    const bigo = measureRows([bigoRow(m)], L)[0];
    const items = m.items.map(bs => measureH(blocksHTML(bs, L, { size: 'body', lsp: 'lsp', align: 'J' }), IN_W));
    return { hdr, hdrSum: hdr.reduce((a, b) => a + b, 0), bigo, items };
  }
  function paginate(m, L, ms) {
    const capBase = TABLE_H - SAFETY - CM.t - CM.b;
    const pages = [];
    let cur = { items: [], used: 0 }; pages.push(cur);
    let overflow = false;
    ms.items.forEach((h, i) => {
      const cap = capBase - (pages.length === 1 ? ms.hdrSum : 0);
      const need = h + (cur.items.length ? L.gap : 0);
      if (cur.items.length && cur.used + need > cap) { cur = { items: [], used: 0 }; pages.push(cur); }
      const cap2 = capBase - (pages.length === 1 ? ms.hdrSum : 0);
      const need2 = h + (cur.items.length ? L.gap : 0);
      if (need2 > cap2) overflow = true;
      cur.items.push(i); cur.used += need2;
    });
    // 마지막 쪽에 비고 칸이 들어가는지 확인
    let guard = 0;
    while (guard++ < 10) {
      const last = pages[pages.length - 1];
      const cap = capBase - (pages.length === 1 ? ms.hdrSum : 0);
      if (last.used + ms.bigo <= cap) break;
      if (last.items.length <= 1) { overflow = true; break; }
      const mv = last.items.pop();
      last.used = last.items.reduce((s, ii, j) => s + ms.items[ii] + (j ? L.gap : 0), 0);
      pages.push({ items: [mv], used: ms.items[mv] });
    }
    return { pages, overflow };
  }
  // 목표 쪽 수(①=1, ②=2) 안에 들어오는 가장 큰 글자 단계 선택
  function layout(m) {
    let best = null;
    for (let li = 0; li < LEVELS.length; li++) {
      const L = LEVELS[li], ms = measure(m, L), pg = paginate(m, L, ms);
      const r = { L, li, ms, pages: pg.pages, overflow: pg.overflow || pg.pages.length > m.target };
      if (!r.overflow) return r;
      if (!best || pg.pages.length < best.pages.length || (pg.pages.length === best.pages.length && pg.overflow <= best.overflowRaw)) { best = r; best.overflowRaw = pg.overflow; }
    }
    return best;
  }
  // 쪽별 바깥 표 사양(행 높이 확정)
  function pageTables(m, lay) {
    const { L, ms, pages } = lay;
    return pages.map((pg, pi) => {
      const first = pi === 0, last = pi === pages.length - 1;
      const rows = [], hs = [];
      if (first) headerRows(m).forEach((r, i) => { rows.push(r); hs.push(Math.max(ms.hdr[i], rv(L, r.h))); });
      const used = hs.reduce((a, b) => a + b, 0) + (last ? ms.bigo : 0);
      rows.push(contentRow(pageBlocks(m, pg, L), 0)); hs.push(Math.max(2000, TABLE_H - used));
      if (last) { rows.push(bigoRow(m)); hs.push(ms.bigo); }
      return { rows, hs };
    });
  }

  // 쪽 HTML (A4 실제 크기)
  function pagesHTML(m, lay, school, startNo = 1) {
    return pageTables(m, lay).map((pt, i) => `
      <div class="page"><div class="pbody" style="left:${px(PAGE.mL)};top:${px(PAGE.mT + PAGE.mH)};width:${px(BODY_W)}">
        <div style="display:flex;justify-content:center">${tHTML(T(OUT_COLS, pt.rows), lay.L, pt.hs)}</div></div>
        <div class="pfoot" style="left:${px(PAGE.mL)};top:${px(PAGE.mT + PAGE.mH + BODY_H)};width:${px(BODY_W)};height:${px(PAGE.mF)}">
          <span class="pno">- ${startNo + i} -</span><span class="psch"><img src="${HWPX_TPL.logo}" alt="">${esc(school)}</span></div>
      </div>`);
  }

  // ---------- HWPX ----------
  const xe = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function newCtx() { return { cp: new Map(), pp: new Map(), cpX: [], ppX: [], cpN: 26, ppN: 22, tid: 1900000000, z: 0 }; }
  function cpId(ctx, h, b, u) {
    const k = `${h}|${b ? 1 : 0}|${u ? 1 : 0}`;
    if (ctx.cp.has(k)) return ctx.cp.get(k);
    const id = ctx.cpN++; ctx.cp.set(k, id);
    const all = v => `hangul="${v}" latin="${v}" hanja="${v}" japanese="${v}" other="${v}" symbol="${v}" user="${v}"`;
    ctx.cpX.push(`<hh:charPr id="${id}" height="${h}" textColor="#000000" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="2"><hh:fontRef ${all(4)}/><hh:ratio ${all(100)}/><hh:spacing ${all(0)}/><hh:relSz ${all(100)}/><hh:offset ${all(0)}/>${b ? '<hh:bold/>' : ''}<hh:underline type="${u ? 'BOTTOM' : 'NONE'}" shape="SOLID" color="#000000"/><hh:strikeout shape="NONE" color="#000000"/><hh:outline type="NONE"/><hh:shadow type="NONE" color="#B2B2B2" offsetX="10" offsetY="10"/></hh:charPr>`);
    return id;
  }
  function ppId(ctx, o) {
    const al = { L: 'LEFT', C: 'CENTER', R: 'RIGHT', J: 'JUSTIFY' }[o.align] || 'LEFT';
    const k = [al, o.lsp, o.left, o.hang, o.before, o.after].join('|');
    if (ctx.pp.has(k)) return ctx.pp.get(k);
    const id = ctx.ppN++; ctx.pp.set(k, id);
    const mg = `<hh:margin><hc:intent value="${-o.hang}" unit="HWPUNIT"/><hc:left value="${o.left}" unit="HWPUNIT"/><hc:right value="0" unit="HWPUNIT"/><hc:prev value="${o.before}" unit="HWPUNIT"/><hc:next value="${o.after}" unit="HWPUNIT"/></hh:margin><hh:lineSpacing type="PERCENT" value="${o.lsp}" unit="HWPUNIT"/>`;
    ctx.ppX.push(`<hh:paraPr id="${id}" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="0" suppressLineNumbers="0" checked="0"><hh:align horizontal="${al}" vertical="BASELINE"/><hh:heading type="NONE" idRef="0" level="0"/><hh:breakSetting breakLatinWord="KEEP_WORD" breakNonLatinWord="KEEP_WORD" widowOrphan="0" keepWithNext="0" keepLines="0" pageBreakBefore="0" lineWrap="BREAK"/><hh:autoSpacing eAsianEng="0" eAsianNum="0"/><hp:switch><hp:case hp:required-namespace="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar">${mg}</hp:case><hp:default>${mg}</hp:default></hp:switch><hh:border borderFillIDRef="1" offsetLeft="0" offsetRight="0" offsetTop="0" offsetBottom="0" connect="0" ignoreMargin="0"/></hh:paraPr>`);
    return id;
  }
  const PH = (pp, pb = 0, id = '2147483648') => `<hp:p id="${id}" paraPrIDRef="${pp}" styleIDRef="0" pageBreak="${pb}" columnBreak="0" merged="0">`;
  function pXML(p, L, d, ctx) {
    const sz = L[p.size || d.size];
    const pp = ppId(ctx, { align: p.align || d.align, lsp: L[p.lsp || d.lsp], left: leftOf(p, L), hang: p.hangEm ? Math.round(p.hangEm * sz) : 0, before: rv(L, p.before), after: rv(L, p.after) });
    const runs = p.runs.filter(r => r.t !== '');
    const body = runs.length ? runs.map(r => `<hp:run charPrIDRef="${cpId(ctx, sz, r.b, r.u)}"><hp:t>${xe(r.t)}</hp:t></hp:run>`).join('')
      : `<hp:run charPrIDRef="${cpId(ctx, sz)}"/>`;
    return PH(pp) + body + '</hp:p>';
  }
  function tblXML(t, L, ctx, rowH) {
    const W = t.cols.reduce((a, b) => a + b, 0);
    const hs = t.rows.map((r, i) => rowH ? rowH[i] : rv(L, r.h));
    const H = hs.reduce((a, b) => a + b, 0);
    let x = `<hp:tbl id="${ctx.tid++}" zOrder="${ctx.z++}" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="${t.rows.length}" colCnt="${t.cols.length}" cellSpacing="0" borderFillIDRef="3" noAdjust="0"><hp:sz width="${W}" widthRelTo="ABSOLUTE" height="${H}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="${CELL.l}" right="${CELL.r}" top="${CELL.t}" bottom="${CELL.b}"/>`;
    t.rows.forEach((r, ri) => {
      x += '<hp:tr>'; let col = 0;
      r.cells.forEach(c => {
        const cs = c.cs || 1, w = t.cols.slice(col, col + cs).reduce((a, b) => a + b, 0), pd = c.pad || CELL;
        const d = { size: 'tbl', lsp: 'tlsp', align: c.al || 'C' };
        const inner = (c.b && c.b.length ? c.b : [P('')]).map(b => b.k === 'p' ? pXML(b, L, d, ctx) : nestXML(b, L, d, ctx)).join('');
        x += `<hp:tc name="" header="0" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${c.head ? 6 : 3}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="${c.va || 'CENTER'}" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${inner}</hp:subList><hp:cellAddr colAddr="${col}" rowAddr="${ri}"/><hp:cellSpan colSpan="${cs}" rowSpan="1"/><hp:cellSz width="${w}" height="${hs[ri]}"/><hp:cellMargin left="${pd.l}" right="${pd.r}" top="${pd.t}" bottom="${pd.b}"/></hp:tc>`;
        col += cs;
      });
      x += '</hp:tr>';
    });
    return x + '</hp:tbl>';
  }
  function nestXML(t, L, d, ctx) {
    const pp = ppId(ctx, { align: 'L', lsp: 100, left: 0, hang: 0, before: rv(L, t.before), after: rv(L, t.after) });
    return PH(pp) + `<hp:run charPrIDRef="${cpId(ctx, L.tbl)}">${tblXML(t, L, ctx)}<hp:t/></hp:run></hp:p>`;
  }
  function sectionXML(m, lay, ctx, school) {
    const pts = pageTables(m, lay);
    const ppC = ppId(ctx, { align: 'C', lsp: 100, left: 0, hang: 0, before: 0, after: 0 });
    const cp0 = cpId(ctx, 1000);
    let x = '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>' + HWPX_TPL.secOpen;
    pts.forEach((pt, i) => {
      const tbl = tblXML(T(OUT_COLS, pt.rows), lay.L, ctx, pt.hs);
      if (i === 0) {
        x += PH(ppC, 0, '0') + `<hp:run charPrIDRef="${cp0}">${HWPX_TPL.secPr}${HWPX_TPL.colPr}</hp:run>`
          + `<hp:run charPrIDRef="${cp0}"><hp:ctrl><hp:pageNum pos="BOTTOM_CENTER" formatType="DIGIT" sideChar="-"/></hp:ctrl>${HWPX_TPL.footer.replace('{{SCHOOL}}', xe(school))}${tbl}<hp:t/></hp:run></hp:p>`;
      } else {
        x += PH(ppC, 1) + `<hp:run charPrIDRef="${cp0}">${tbl}<hp:t/></hp:run></hp:p>`;
      }
    });
    return x + '</hs:sec>';
  }

  // docs: [{model, lay}] → 각 교과가 하나의 구역(쪽 번호 1부터)
  async function hwpxBlob(docs, school) {
    const zip = await JSZip.loadAsync(HWPX_TPL.zip, { base64: true });
    const ctx = newCtx();
    docs.forEach((d, i) => zip.file(`Contents/section${i}.xml`, sectionXML(d.model, d.lay, ctx, school)));
    let header = await zip.file('Contents/header.xml').async('string');
    header = header.replace(/<hh:charProperties itemCnt="(\d+)">/, (s, n) => `<hh:charProperties itemCnt="${+n + ctx.cpX.length}">`)
      .replace('</hh:charProperties>', ctx.cpX.join('') + '</hh:charProperties>')
      .replace(/<hh:paraProperties itemCnt="(\d+)">/, (s, n) => `<hh:paraProperties itemCnt="${+n + ctx.ppX.length}">`)
      .replace('</hh:paraProperties>', ctx.ppX.join('') + '</hh:paraProperties>')
      .replace(/<hh:beginNum [^>]*\/>/, s => s.replace(/page="\d+"/, 'page="1"'));
    zip.file('Contents/header.xml', header);
    let hpf = await zip.file('Contents/content.hpf').async('string');
    const items = docs.map((d, i) => `<opf:item id="section${i}" href="Contents/section${i}.xml" media-type="application/xml"/>`).join('');
    const spine = docs.map((d, i) => `<opf:itemref idref="section${i}" linear="yes"/>`).join('');
    hpf = hpf.replace(/<opf:item id="section0"[^>]*\/>/, items).replace(/<opf:itemref idref="section0"[^>]*\/>/, spine)
      .replace(/<opf:title\/>/, `<opf:title>${xe(docs[0]?.model.title || '')}</opf:title>`);
    zip.file('Contents/content.hpf', hpf);
    let rdf = await zip.file('META-INF/container.rdf').async('string');
    const secRdf = i => `<rdf:Description rdf:about=""><ns0:hasPart xmlns:ns0="http://www.hancom.co.kr/hwpml/2016/meta/pkg#" rdf:resource="Contents/section${i}.xml"/></rdf:Description><rdf:Description rdf:about="Contents/section${i}.xml"><rdf:type rdf:resource="http://www.hancom.co.kr/hwpml/2016/meta/pkg#SectionFile"/></rdf:Description>`;
    rdf = rdf.replace(/<rdf:Description rdf:about=""><ns0:hasPart[^>]*rdf:resource="Contents\/section0.xml"\/><\/rdf:Description><rdf:Description rdf:about="Contents\/section0.xml">.*?<\/rdf:Description>/, docs.map((d, i) => secRdf(i)).join(''));
    zip.file('META-INF/container.rdf', rdf);
    zip.file('Preview/PrvText.txt', docs.map(d => d.model.title).join('\n'));
    zip.file('mimetype', 'application/hwp+zip', { compression: 'STORE' });
    return zip.generateAsync({ type: 'blob', mimeType: 'application/hwp+zip', compression: 'DEFLATE' });
  }

  return { buildModel, layout, pagesHTML, hwpxBlob, dateStr, LEVELS, _sectionXML: sectionXML, _newCtx: newCtx };
})();
