/* app.js — 화면(교사 / 관리자) */
const S = { pub: null, view: 'teacher', selM: null, cur: null, admin: null, aTab: 'meet', aEdit: null, outM: null, bt: 1, busy: false };
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const ko = a => [...a].sort((x, y) => x.localeCompare(y, 'ko'));
const ST_LABEL = { submitted: '제출 완료', temp: '작성 중', '': '미작성' };
const ST_CLS = { submitted: 'b-sub', temp: 'b-tmp', '': 'b-no' };
const M_LABEL = { ready: '준비', open: '오픈', closed: '마감' };

function toast(msg, err) { const t = $('#toast'); t.textContent = msg; t.className = err ? 'err' : ''; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(() => t.style.display = 'none', err ? 4500 : 2500); }
function openModal(html) { $('#modalBox').innerHTML = html; $('#modal').classList.add('show'); const i = $('#modalBox input'); if (i) setTimeout(() => i.focus(), 50); }
function closeModal() { $('#modal').classList.remove('show'); }
async function run(fn) { if (S.busy) return; S.busy = true; document.body.style.cursor = 'progress'; try { return await fn(); } catch (e) { console.error(e); toast(e.message || String(e), true); } finally { S.busy = false; document.body.style.cursor = ''; } }
function settings() { return S.view === 'admin' && S.admin ? S.admin.settings : (S.pub && S.pub.settings); }
function safeName(s) { return String(s).replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim(); }
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

// ---------------- 시작 ----------------
async function init() {
  document.title = CONFIG.TITLE; $('#appTitle').textContent = CONFIG.TITLE;
  if (API.DEMO) $('#demoBadge').style.display = '';
  $('#vTeacher').onclick = () => switchView('teacher');
  $('#vAdmin').onclick = () => switchView('admin');
  $('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') closeModal(); });
  window.addEventListener('beforeunload', e => { if (S.cur && S.cur.dirty) { e.preventDefault(); e.returnValue = ''; } });
  window.addEventListener('resize', () => { if (S.cur) fitPreview(); });
  await loadPublic();
}
async function loadPublic() {
  try { S.pub = await API.call('public'); } catch (e) { $('#app').innerHTML = `<div class="card"><h3>연결 오류</h3><p>${esc(e.message)}</p></div>`; return; }
  render();
}
function confirmLeave() { return !(S.cur && S.cur.dirty) || confirm('저장하지 않은 내용이 있습니다. 그래도 이동할까요?'); }
function switchView(v) {
  if (v === S.view) return;
  if (!confirmLeave()) return;
  S.cur = null; S.view = v;
  $('#vTeacher').classList.toggle('on', v === 'teacher'); $('#vAdmin').classList.toggle('on', v === 'admin');
  if (v === 'admin' && !S.admin) return adminLoginModal();
  if (v === 'teacher') loadPublic(); else render();
}
function render() { if (S.view === 'teacher') renderTeacher(); else renderAdmin(); }

// ---------------- 교사 화면 ----------------
// 1단계(시작 화면): 협의록 → 교과 → 작성자 → 비밀번호  ▶  2단계: 협의록 작성 화면
const LS = { get: k => { try { return localStorage.getItem('kyogwa-' + k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem('kyogwa-' + k, v); } catch (e) {} } };
S.entry = { group: LS.get('group'), writer: '' };
// 작성자는 협의록·교과마다 따로 기억 (이 컴퓨터에서 마지막으로 쓴 이름)
function entryWriter() { return (S.selM && S.entry.group) ? LS.get('writer|' + S.selM + '|' + S.entry.group) : ''; }
function renderTeacher() {
  if (S.cur && !S.cur.admin) return renderTeacherEditor();
  const app = $('#app'), P = S.pub;
  if (!P.settings) { app.innerHTML = `<div class="card"><h3>준비 중</h3><p>관리자가 아직 협의록을 설정하지 않았습니다.</p></div>`; return; }
  const ms = P.meetings || [];
  if (S.selM && !ms.find(m => m.id === S.selM && m.status === 'open')) S.selM = null;
  if (!S.selM) { const o = ms.filter(m => m.status === 'open'); if (o.length === 1) S.selM = o[0].id; }
  const m = ms.find(x => x.id === S.selM);
  const groups = P.settings.groups.map(g => g.name);
  if (!S.entry.writerInit) { S.entry.writerInit = true; S.entry.writer = entryWriter(); }
  if (S.entry.group && !groups.includes(S.entry.group)) S.entry.group = '';
  const g = S.entry.group, pwSet = !!(g && m && P.pwSet[m.id + '|' + g]);
  const stepCls = ok => ok ? 'step done' : 'step';
  let h = `<div class="entry">
   <div class="card"><h3>교과협의록 작성 시작</h3><div class="hint">아래 4단계를 차례로 입력하면 협의록 작성 화면으로 넘어갑니다.</div></div>
   <div class="card ${stepCls(!!m)}"><h3><span class="sn">1</span>협의록 선택</h3>`;
  h += ms.length ? `<div class="row">${ms.map(x => {
    const dis = x.status !== 'open';
    return `<button class="mcard ${x.id === S.selM ? 'sel' : ''} ${dis ? 'dis' : ''}" ${dis ? 'disabled' : ''} onclick="pickMeeting('${x.id}')">
      <span class="badge b-${x.status}">${x.status === 'open' ? '작성 가능' : '마감'}</span>
      <div class="t">${esc(x.file)}</div><div class="s">안건: ${esc(x.agenda)}<br>${esc(DOC.dateStr(x))}</div></button>`;
  }).join('')}</div>` : `<div class="empty">현재 작성할 수 있는 협의록이 없습니다.</div>`;
  h += `</div>
   <div class="card ${stepCls(!!g)}"><h3><span class="sn">2</span>교과 선택</h3><div class="row">${groups.map(name => {
     const st = m ? ((P.status[m.id + '|' + name] || {}).status || '') : null;
     return `<button class="gbtn ${name === g ? 'sel' : ''}" onclick="pickGroup('${esc(name)}')"><span class="nm">${esc(name)}</span>
       ${st !== null ? `<span class="badge ${ST_CLS[st]}">${ST_LABEL[st]}</span>` : ''}</button>`;
   }).join('')}</div></div>
   <div class="card ${stepCls(!!S.entry.writer.trim())}"><h3><span class="sn">3</span>작성자</h3>
     <div style="max-width:320px"><input id="enWriter" value="${esc(S.entry.writer)}" placeholder="작성자 이름" oninput="S.entry.writer=this.value;stepMark(this,!!this.value.trim())"></div>
     <div class="hint" style="margin-top:6px">협의록 맨 아래 비고란의 '작성자'에 자동으로 들어갑니다.</div></div>
   <div class="card step"><h3><span class="sn">4</span>${!g || !m ? '비밀번호' : pwSet ? '비밀번호 입력' : '비밀번호 설정'}</h3>`;
  if (!m) h += `<div class="hint">협의록을 먼저 선택하세요.</div>`;
  else if (!g) h += `<div class="hint">교과를 먼저 선택하세요.</div>`;
  else if (pwSet) h += `<div style="max-width:320px"><input type="password" id="enPw" placeholder="${esc(g)} 비밀번호" onkeydown="if(event.key==='Enter')startWrite()"></div>
     <div class="hint" style="margin-top:6px">이 협의록의 [${esc(g)}] 비밀번호를 입력하세요(협의록마다 비밀번호가 따로 있습니다). 제출한 뒤에도 마감 전까지 이 비밀번호로 들어와 수정할 수 있습니다. 잊었다면 관리자에게 초기화를 요청하세요.</div>`;
  else h += `<div class="g2" style="max-width:500px"><input type="password" id="enPw" placeholder="새 비밀번호 (4자리 이상)"><input type="password" id="enPw2" placeholder="비밀번호 확인" onkeydown="if(event.key==='Enter')startWrite()"></div>
     <div class="hint" style="margin-top:6px">이 협의록의 [${esc(g)}]를 처음 작성합니다. 이 협의록에만 쓰는 비밀번호를 정해 주세요(다른 협의록과 따로 설정). 다른 컴퓨터에서도 이 비밀번호로 이어서 작성하고, 제출 뒤에도 마감 전까지 수정할 수 있습니다.</div>`;
  h += `</div>
   <div class="row" style="justify-content:center;margin:6px 0 30px"><button class="btn p big" onclick="startWrite()">협의록 작성하기 ▶</button></div></div>`;
  app.innerHTML = h;
}
function stepMark(el, ok) { const c = el.closest('.step'); if (c) c.classList.toggle('done', ok); }
function pickMeeting(id) { if (S.selM === id) return; S.selM = id; S.entry.writer = entryWriter(); renderTeacher(); }
function pickGroup(name) { S.entry.group = name; S.entry.writer = entryWriter(); renderTeacher(); setTimeout(() => { const i = $('#enPw'); if (i) i.focus(); }, 30); }
function startWrite() {
  const m = (S.pub.meetings || []).find(x => x.id === S.selM && x.status === 'open');
  const g = S.entry.group, writer = (($('#enWriter') || {}).value || '').trim();
  const pwEl = $('#enPw'), pw2El = $('#enPw2'), pw = pwEl ? pwEl.value.trim() : '';
  if (!m) return toast('1. 협의록을 선택하세요.', true);
  if (!g) return toast('2. 교과를 선택하세요.', true);
  if (!writer) { $('#enWriter').focus(); return toast('3. 작성자 이름을 입력하세요.', true); }
  if (pw.length < 4) { pwEl.focus(); return toast('4. 비밀번호를 4자리 이상 입력하세요.', true); }
  if (pw2El && pw2El.value.trim() !== pw) { pw2El.focus(); return toast('비밀번호 확인이 일치하지 않습니다.', true); }
  run(async () => {
    const r = await API.call('open', { meetingId: m.id, group: g, pw });
    if (r.created) { S.pub.pwSet[m.id + '|' + g] = true; toast('이 협의록의 비밀번호가 설정되었습니다.'); }
    S.entry.writer = writer; LS.set('writer|' + m.id + '|' + g, writer); LS.set('group', g);
    const data = normalize(m, g, r.sub, S.pub.settings);
    const changedWriter = data.writer !== writer;
    data.writer = writer;
    S.cur = { meeting: m, group: g, pw, data, status: r.status, updatedAt: r.updatedAt, dirty: !!(r.sub && r.sub.writer) && changedWriter, admin: false };
    renderTeacher(); window.scrollTo(0, 0);
  });
}
function renderTeacherEditor() {
  const c = S.cur;
  $('#app').innerHTML = `<div class="card ebar"><button class="btn" onclick="backToEntry()">◀ 처음 화면</button>
    <div class="einfo"><b>${esc(c.meeting.file)}</b><span class="badge">${esc(c.group)}</span><span class="hint">작성자: <span id="ebWriter">${esc(c.data.writer)}</span></span></div></div>
    <div id="editorHost"></div>`;
  renderEditor($('#editorHost'));
}
function backToEntry() {
  if (!confirmLeave()) return;
  S.cur = null; loadPublic();
}

// ---------------- 입력 데이터 ----------------
// 세부 교과(협의록① '교과' 칸): 편제에 area가 없으면 과목명으로 추정
function areaOf(c) {
  if (c.area) return c.area;
  const n = c.name, g = c.group;
  if (/한자|한문/.test(n)) return '한문';
  if (/일본어/.test(n)) return '일본어';
  if (/중국어/.test(n)) return '중국어';
  if (/^(논술|인간과 심리|교육의 이해|생태와 환경)$/.test(n)) return '교양';
  if (g === '국어·한문') return '국어';
  if (g === '수학') return '수학';
  if (g === '외국어') return '영어';
  if (g === '사회·진로') return /한국사|세계사|역사/.test(n) ? '역사' : /윤리/.test(n) ? '도덕' : /진로/.test(n) ? '진로' : '사회';
  if (g === '과학·정보') return /정보|데이터|프로그래밍|인공지능/.test(n) ? '정보' : '과학';
  if (g === '체육·예술') return /음악/.test(n) ? '음악' : /미술/.test(n) ? '미술' : '체육';
  return '';
}
function curRows(st, g) {
  return st.curriculum.filter(x => x.use !== false && x.group === g)
    .map(x => ({ g: areaOf(x), sub: x.name, gr: String(x.g), t: [], note: '' }))
    .sort((a, b) => +a.gr - +b.gr);
}
function normalize(m, g, sub, st) {
  const d = sub ? clone(sub) : {};
  const grp = st.groups.find(x => x.name === g) || {};
  d.head = d.head || ''; d.att = d.att || []; d.writer = d.writer || '';
  if (m.type === 1) {
    d.chong = d.chong || '';
    d.rows = (d.rows || []).filter(r => r.g || r.sub || r.gr || (r.t || []).length || r.note);
    if (!d.rows.length) d.rows = curRows(st, g);
    if (!d.rows.length) d.rows = [{ g: '', sub: '', gr: '', t: [], note: '' }];
    d.rows.forEach(r => r.t = r.t || []);
    d.open = [0, 1].map(i => Object.assign({ n: '', sub: '', gr: '' }, (d.open || [])[i] || {}));
    if (grp.intern) {
      const names = (m.interns && m.interns[g]) || [];
      const old = d.intern || [];
      d.intern = names.length ? names.map(n => Object.assign({ stu: n, sub: '', t1: '', t2: '' }, old.find(r => r.stu === n) || {}, { fixed: true }))
        : (old.length ? old : [{ stu: '', sub: '', t1: '', t2: '' }]);
    }
  } else {
    d.basic = d.basic || {};
    [1, 2, 3].forEach(i => { d.basic[i] = Object.assign({ sel: [], etc: '' }, d.basic[i] || {}); });
    d.plc = d.plc || ''; d.keep = d.keep || 'keep'; d.period = d.period || ''; d.noshow = d.noshow || '';
    d.subs = d.subs || {}; d.note4 = d.note4 || '';
    // 4번 표 과목 목록: 처음에는 1학기 편제에서 불러오고, 이후에는 교사가 추가·삭제한 목록을 사용
    if (!Array.isArray(d.subList)) d.subList = st.curriculum.filter(c => c.use !== false && c.group === g).map(c => ({ g: +c.g, name: c.name, kind: c.kind || '' }));
    d.subList.forEach(x => { const k = x.g + '|' + x.name; d.subs[k] = Object.assign({ ed: '', t: [] }, d.subs[k] || {}); });
  }
  return d;
}
function getAt(path) { return path.split('.').reduce((o, k) => o == null ? o : o[k], S.cur.data); }
function setAt(path, v) { const ks = path.split('.'), last = ks.pop(); ks.reduce((o, k) => o[k], S.cur.data)[last] = v; }
function changed() { S.cur.dirty = true; schedulePreview(); const s = $('#saveState'); if (s) s.textContent = '저장하지 않은 변경 사항 있음'; }

// ---------------- 편집기 (교사·관리자 공용) ----------------
function renderEditor(host) {
  const c = S.cur, m = c.meeting;
  host.innerHTML = `<div class="split">
    <div class="card" id="formCard"></div>
    <div class="pvwrap"><div class="card">
      <div class="pvhead"><b>미리보기 (출력 모양)</b><span class="pvinfo" id="pvInfo"></span></div>
      <div class="pvscroll" id="pvScroll"><div id="pvOuter"><div class="pvpages" id="pvPages"></div></div></div>
    </div></div></div>`;
  drawForm();
  host.addEventListener('input', onFormInput);
  host.addEventListener('change', onFormChange);
  host.addEventListener('keydown', onChipKey);
  host.addEventListener('focusout', onChipBlur);
  host.addEventListener('paste', onChipPaste);
}
function chipBox(path, ph) {
  const arr = getAt(path) || [];
  return `<div class="chips" data-chip="${path}" onclick="this.querySelector('input').focus()">${arr.map((n, i) => `<span class="chip">${esc(n)}<b onclick="chipDel('${path}',${i})">×</b></span>`).join('')}<input placeholder="${ph || '이름 입력 후 Enter'}"></div>`;
}
function inp(path, ph = '', extra = '') { return `<input data-p="${path}" value="${esc(getAt(path))}" placeholder="${esc(ph)}" ${extra}>`; }
function area(path, ph = '', rows = 3) { return `<textarea data-p="${path}" rows="${rows}" placeholder="${esc(ph)}">${esc(getAt(path))}</textarea>`; }

function drawForm() {
  const c = S.cur, m = c.meeting, st = settings(), g = st.groups.find(x => x.name === c.group) || {};
  const d = c.data;
  let h = `<h3 style="margin-bottom:4px">${esc(c.group)} · ${esc(m.file)}</h3>
   <div class="hint">${c.admin ? '<b style="color:#c62828">관리자 수정 모드</b> · ' : ''}상태: <span class="badge ${ST_CLS[c.status || '']}">${ST_LABEL[c.status || '']}</span> ${c.updatedAt ? '· 마지막 저장 ' + esc(c.updatedAt) : ''} <span class="fillnote" style="margin-left:8px"><i></i>입력하는 칸</span></div>
   ${(!c.admin && c.status === 'submitted' && m.status === 'open') ? '<div class="note blue" style="margin-top:10px">이미 <b>제출한 협의록</b>입니다. 마감 전까지 내용을 고친 뒤 <b>[수정 내용 제출]</b>을 누르면 다시 반영됩니다.</div>' : ''}
   <div class="sec" style="margin-top:12px;border-top:none;padding-top:0"><h4>기본 정보</h4>
    <div class="g2"><div><label class="f">일시 (관리자 설정)</label><input value="${esc(DOC.dateStr(m))}" disabled></div>
    <div><label class="f">장소 (관리자 설정)</label><input value="${esc((m.places || {})[c.group] || '')}" disabled></div></div>
    <label class="f">안건 (관리자 설정)</label><input value="${esc(m.agenda)}" disabled>
    <div class="g2"><div><label class="f">교과부장 *</label>${inp('head', '이름')}</div><div><label class="f">작성자 * (비고란)</label>${inp('writer', '이름')}</div></div>
    <label class="f">참석자 * <span class="hint">— 이름 입력 후 Enter(쉼표로 여러 명 한 번에 가능) · 출력 시 가나다 순 자동 정렬</span></label>${chipBox('att')}
   </div>`;
  if (m.type === 1) {
    h += `<div class="sec"><h4>1. ${m.year}학년도 교과부장 및 총무</h4>
      <div class="g2"><div><label class="f">교과부장 (기본 정보와 같음)</label><input value="${esc(d.head)}" disabled id="headMirror"></div><div><label class="f">총무</label>${inp('chong', '이름')}</div></div></div>
     <div class="sec"><h4>2. ${m.year}학년도 과목별 담당 교사</h4>
      <div class="hint" style="margin-bottom:6px">1학기 편제의 과목이 자동으로 들어와 있습니다. 칸을 고치거나 행을 추가·삭제할 수 있습니다. 담당 교사는 출력 시 가나다 순으로 정렬됩니다.</div>
      <table class="ed"><colgroup><col style="width:15%"><col style="width:25%"><col style="width:11%"><col><col style="width:13%"><col style="width:34px"></colgroup>
      <tr><th>교과</th><th>과목</th><th>학년</th><th>담당 교사</th><th>비고</th><th></th></tr>
      ${d.rows.map((r, i) => `<tr><td>${inp(`rows.${i}.g`, '예: 국어')}</td><td>${inp(`rows.${i}.sub`, '', 'list="dlSub"')}</td>
        <td><select data-p="rows.${i}.gr"><option value=""></option>${[1, 2, 3].map(x => `<option ${String(r.gr) === String(x) ? 'selected' : ''}>${x}</option>`).join('')}</select></td>
        <td>${chipBox(`rows.${i}.t`, '이름')}</td><td>${inp(`rows.${i}.note`)}</td>
        <td><button class="btn s r" title="행 삭제" onclick="rowDel(${i})">✕</button></td></tr>`).join('')}
      </table><div class="row" style="margin-top:6px"><button class="btn s" onclick="rowAdd()">+ 행 추가</button><button class="btn s" onclick="loadCurRows()">편제에서 빠진 과목 다시 불러오기</button></div>
      <datalist id="dlSub">${st.curriculum.filter(x => x.group === c.group && x.use !== false).map(x => `<option value="${esc(x.name)}">`).join('')}</datalist></div>
     <div class="sec"><h4>3. ${m.year}학년도 전교사 대상 수업 공개 교사</h4>
      <table class="ed"><colgroup><col style="width:26%"><col><col><col style="width:20%"></colgroup><tr><th></th><th>이름</th><th>과목</th><th>대상 학년</th></tr>
      ${[0, 1].map(i => `<tr><th style="font-weight:400;font-size:12px">${i + 1}학기<br>(${esc(i ? m.open2 : m.open1)})</th><td>${inp(`open.${i}.n`)}</td><td>${inp(`open.${i}.sub`, '', 'list="dlSub"')}</td><td>${inp(`open.${i}.gr`, '예: 1학년')}</td></tr>`).join('')}
      </table></div>`;
    if (g.intern) {
      h += `<div class="sec"><h4>4. 교육실습생 지도 교사 <span class="cond">국어·한문 / 수학</span></h4>
       <div class="hint">실습 기간: ${esc(m.internPeriod || '')}${d.intern.some(r => r.fixed) ? ' · 실습생 이름은 관리자가 입력' : ''}</div>
       <table class="ed" style="margin-top:4px"><tr><th>실습 과목</th><th>실습생</th><th>교과지도교사</th><th>학급운영지도교사</th></tr>
       ${d.intern.map((r, i) => `<tr><td>${inp(`intern.${i}.sub`)}</td><td>${inp(`intern.${i}.stu`, '', r.fixed ? 'disabled' : '')}</td><td>${inp(`intern.${i}.t1`)}</td><td>${inp(`intern.${i}.t2`)}</td></tr>`).join('')}</table></div>`;
    }
  } else {
    let n = 1;
    if (g.basic) {
      const bt = S.bt, b = d.basic[bt], list = st.basicLists[g.basic] || [];
      const extra = b.sel.filter(x => !list.includes(x));
      h += `<div class="sec"><h4>${n++}. 학습지원대상학생 기초학력 보장 지도 방안 <span class="cond">국어·한문 / 수학 / 외국어</span></h4>
       <div class="hint">「${esc(g.basic)} 기초학력 보장 지도 방안 예시」에서 학년별로 고르세요(여러 개). 목록에 없는 내용은 아래 칸에 한 줄씩 직접 입력.</div>
       <div class="gtab" style="margin-top:6px">${[1, 2, 3].map(x => `<button class="${x === bt ? 'on' : ''}" onclick="S.bt=${x};drawForm()">${x}학년 <span class="badge">${d.basic[x].sel.length + d.basic[x].etc.split('\n').filter(s => s.trim()).length}</span></button>`).join('')}</div>
       <div class="chk">${[...list, ...extra].map(t => `<label><input type="checkbox" data-basic="${bt}" value="${esc(t)}" ${b.sel.includes(t) ? 'checked' : ''}> <span>${esc(t)}</span></label>`).join('')}</div>
       <label class="f">${bt}학년 직접 입력 (한 줄에 하나)</label>${area(`basic.${bt}.etc`, '', 2)}</div>`;
    }
    h += `<div class="sec"><h4>${n++}. [${esc(g.plc || c.group + '과')}] 학교 안 전문적 학습공동체 활동 주제 선정 *</h4>
      <div class="hint">‘평가’ 관련 직무연수 30시간 이상 이수 필수와 관련하여 ‘학생 평가 역량 강화’와 관련된 내용으로 서술 (여러 줄 가능)</div>${area('plc')}</div>
     <div class="sec"><h4>${n++}. 수행평가 관련</h4>
      <label class="f">(1) 수행평가 결과물 보관기간 협의 — 기존 규정: ${esc((st.retentionRule || '').replace(/\[\[|\]\]/g, ''))}</label>
      <div class="row"><label><input type="radio" name="keep" data-p="keep" value="keep" ${d.keep !== 'chg' ? 'checked' : ''}> 기존대로 유지</label>
      <label><input type="radio" name="keep" data-p="keep" value="chg" ${d.keep === 'chg' ? 'checked' : ''}> 변경하고자 함</label></div>
      ${d.keep === 'chg' ? `<label class="f">변경할 보관 기간 *</label>${inp('period', '예: 해당 학년도 말까지')}` : ''}
      <label class="f">(2) 수행평가 자발적 미응시자를 줄일 수 있는 방안 * (여러 줄 가능)</label>${area('noshow')}</div>
     <div class="sec"><h4>${n++}. 1학기 학년별 교과(목) 편성 및 과목별 교수학습 및 평가 운영 계획 작성자</h4>
      <div class="hint">과목은 관리자의 '1학기 편제'에서 자동으로 나옵니다. <b>평가계획 편집자</b>를 먼저 입력하고, 그 과목을 수업하는 모든 교사를 추가하세요. 출력 시 편집자가 맨 앞에 옵니다.</div>`;
    h += `<div class="row" style="margin-top:6px"><span class="hint">과목이 편제와 다르면 과목별 [삭제] 또는 학년별 [+ 과목 추가]로 고치세요.</span><span style="flex:1"></span><button class="btn s" onclick="subReload()">편제에서 빠진 과목 다시 불러오기</button></div>`;
    [1, 2, 3].forEach(gr => {
      const list = d.subList.filter(x => +x.g === gr);
      h += `<div class="grhead">${gr}학년</div>`;
      if (!list.length) h += `<div class="hint" style="margin-bottom:6px">해당 과목 없음</div>`;
      list.forEach(x => {
        const k = gr + '|' + x.name, o = d.subs[k];
        h += `<div class="subj"><div class="nm">${esc(x.name)}<small>${esc(x.kind || '')}</small><button class="btn s r subdel" title="이 과목 삭제" onclick="subDel('${esc(k)}')">삭제</button></div>
          <div class="tgrid"><div class="ted"><label class="f">평가계획 편집자 *</label><input data-sub="${esc(k)}" value="${esc(o.ed)}" placeholder="이름"></div>
          <div><label class="f">함께 수업하는 교사 (한 칸에 한 명)</label>${tCells(k)}</div></div>
          ${(!o.ed && o.t.some(Boolean)) ? '<div class="warnmsg">편집자를 입력해야 제출할 수 있습니다.</div>' : ''}</div>`;
      });
      const have = new Set(list.map(x => x.name));
      const opts = st.curriculum.filter(x => +x.g === gr && x.use !== false && !have.has(x.name));
      h += `<div class="subadd"><input id="subAdd${gr}" list="dlCur${gr}" placeholder="${gr}학년 과목명 입력 또는 선택" onkeydown="if(event.key==='Enter'){event.preventDefault();subAdd(${gr})}">
        <datalist id="dlCur${gr}">${opts.map(x => `<option value="${esc(x.name)}">${esc(x.group)}</option>`).join('')}</datalist>
        <button class="btn s" onclick="subAdd(${gr})">+ ${gr}학년 과목 추가</button></div>`;
    });
    h += `<label class="f">비고</label>${inp('note4')}</div>
     <div class="sec"><h4>${n++}. 평가계획 수립 시 유의할 공통 사항</h4><div class="hint">관리자가 정한 문구(가~아)가 그대로 출력됩니다.</div></div>`;
  }
  // 버튼
  const open = m.status === 'open';
  h += `<div class="toolbar"><span class="hint" id="saveState">${c.dirty ? '저장하지 않은 변경 사항 있음' : ''}</span><span class="sp"></span>
    <button class="btn" onclick="exportCur('hwpx')">HWPX 저장</button><button class="btn" onclick="exportCur('pdf')">인쇄·PDF</button>`;
  if (c.admin) {
    h += `<button class="btn" onclick="adminCloseEditor()">닫기</button><button class="btn p" onclick="adminSaveCur(false)">저장(상태 유지)</button><button class="btn g" onclick="adminSaveCur(true)">제출 완료로 저장</button>`;
  } else if (open) {
    h += c.status === 'submitted' ? `<button class="btn g" onclick="saveCur(true)">수정 내용 제출</button>`
      : `<button class="btn" onclick="saveCur(false)">임시저장</button><button class="btn p" onclick="saveCur(true)">제출</button>`;
  } else h += `<span class="badge b-closed">마감되어 저장할 수 없습니다</span>`;
  h += `</div>`;
  $('#formCard').innerHTML = h;
  schedulePreview(true);
}
function subDel(k) {
  const d = S.cur.data, o = d.subs[k], name = k.split('|')[1];
  if ((o.ed || o.t.some(Boolean)) && !confirm(`'${name}'을(를) 목록에서 삭제할까요? 입력한 교사 이름도 지워집니다.`)) return;
  d.subList = d.subList.filter(x => (x.g + '|' + x.name) !== k); delete d.subs[k];
  changed(); drawForm();
}
function subAdd(gr) {
  const i = $('#subAdd' + gr), name = (i.value || '').trim();
  if (!name) { i.focus(); return toast('추가할 과목명을 입력하세요.', true); }
  const d = S.cur.data, k = gr + '|' + name;
  if (d.subList.some(x => (x.g + '|' + x.name) === k)) return toast('이미 있는 과목입니다.', true);
  const c = settings().curriculum.find(x => +x.g === gr && x.name === name);
  d.subList.push({ g: gr, name, kind: c ? (c.kind || '') : '추가' });
  const order = settings().curriculum.filter(x => x.group === S.cur.group).map(x => x.g + '|' + x.name);
  d.subList.sort((a, b) => a.g - b.g || ((order.indexOf(a.g + '|' + a.name) + 1 || 999) - (order.indexOf(b.g + '|' + b.name) + 1 || 999)));
  d.subs[k] = d.subs[k] || { ed: '', t: [] };
  changed(); drawForm(); toast(`${gr}학년 '${name}'을(를) 추가했습니다.`);
  setTimeout(() => { const e = document.querySelector(`[data-sub="${CSS.escape(k)}"]`); if (e) { e.scrollIntoView({ block: 'center' }); e.focus(); } }, 50);
}
function subReload() {
  const d = S.cur.data; let n = 0;
  settings().curriculum.filter(c => c.use !== false && c.group === S.cur.group).forEach(c => {
    const k = c.g + '|' + c.name;
    if (!d.subList.some(x => (x.g + '|' + x.name) === k)) { d.subList.push({ g: +c.g, name: c.name, kind: c.kind || '' }); d.subs[k] = d.subs[k] || { ed: '', t: [] }; n++; }
  });
  const order = settings().curriculum.filter(x => x.group === S.cur.group).map(x => x.g + '|' + x.name);
  d.subList.sort((a, b) => a.g - b.g || ((order.indexOf(a.g + '|' + a.name) + 1 || 999) - (order.indexOf(b.g + '|' + b.name) + 1 || 999)));
  if (n) { changed(); drawForm(); }
  toast(n ? `${n}개 과목을 다시 불러왔습니다.` : '빠진 과목이 없습니다.');
}
function tCells(k) {
  const o = S.cur.data.subs[k], n = Math.max(4, o.t.length);
  let h = '<div class="tcells">';
  for (let i = 0; i < n; i++) h += `<input data-subt="${esc(k)}" data-i="${i}" value="${esc(o.t[i] || '')}" placeholder="교사 ${i + 1}">`;
  return h + `<button class="btn s" title="칸 추가" onclick="tCellAdd('${esc(k)}')">+ 칸</button></div>`;
}
function tCellAdd(k) {
  const o = S.cur.data.subs[k]; while (o.t.length < 4) o.t.push('');
  o.t.push(''); drawForm();
  setTimeout(() => { const ins = document.querySelectorAll(`[data-subt="${CSS.escape(k)}"]`); if (ins.length) ins[ins.length - 1].focus(); }, 30);
}
function chipBoxSub(k) {
  const arr = S.cur.data.subs[k].t;
  return `<div class="chips" data-chipsub="${esc(k)}" onclick="this.querySelector('input').focus()">${arr.map((n, i) => `<span class="chip">${esc(n)}<b onclick="chipSubDel('${esc(k)}',${i})">×</b></span>`).join('')}<input placeholder="이름 입력 후 Enter"></div>`;
}
function onFormInput(e) {
  const t = e.target;
  if (t.dataset.p && t.type !== 'radio') { setAt(t.dataset.p, t.value); if (t.dataset.p === 'head') { const mm = $('#headMirror'); if (mm) mm.value = t.value; } if (t.dataset.p === 'writer') { const w = $('#ebWriter'); if (w) w.textContent = t.value; } changed(); }
  else if (t.dataset.sub !== undefined && t.dataset.sub !== '') { S.cur.data.subs[t.dataset.sub].ed = t.value.trim(); changed(); }
  else if (t.dataset.subt) { const a = S.cur.data.subs[t.dataset.subt].t, i = +t.dataset.i; while (a.length <= i) a.push(''); a[i] = t.value.trim(); changed(); }
}
function onFormChange(e) {
  const t = e.target;
  if (t.type === 'radio' && t.dataset.p) { setAt(t.dataset.p, t.value); changed(); drawForm(); }
  else if (t.tagName === 'SELECT' && t.dataset.p) { setAt(t.dataset.p, t.value); changed(); }
  else if (t.dataset.basic) {
    const b = S.cur.data.basic[t.dataset.basic];
    if (t.checked) { if (!b.sel.includes(t.value)) b.sel.push(t.value); } else b.sel = b.sel.filter(x => x !== t.value);
    changed(); const tabs = document.querySelectorAll('.gtab .badge'); const i = +t.dataset.basic - 1;
    if (tabs[i]) tabs[i].textContent = b.sel.length + b.etc.split('\n').filter(s => s.trim()).length;
  } else if (t.dataset.sub || t.dataset.subt) { drawFormKeep(); }
}
function splitNames(v) { return v.split(/[,，、\/]+|\s{1,}/).map(s => s.trim()).filter(Boolean); }
function chipTarget(t) { const box = t.closest('.chips'); if (!box || t.tagName !== 'INPUT') return null; return box; }
function addChips(box, v) {
  const names = splitNames(v); if (!names.length) return false;
  if (box.dataset.chip) { const arr = getAt(box.dataset.chip); names.forEach(n => { if (!arr.includes(n)) arr.push(n); }); }
  else { const arr = S.cur.data.subs[box.dataset.chipsub].t; names.forEach(n => { if (!arr.includes(n)) arr.push(n); }); }
  changed(); return true;
}
function onChipKey(e) {
  const box = chipTarget(e.target); if (!box) return;
  if (e.isComposing || e.keyCode === 229) {
    if (e.key === 'Enter') { const tg = e.target; setTimeout(() => { if (tg.isConnected && addChips(box, tg.value)) { tg.value = ''; redrawChips(box); } }, 20); }
    return;
  }
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault(); if (addChips(box, e.target.value)) { e.target.value = ''; redrawChips(box); }
  } else if (e.key === 'Backspace' && !e.target.value) {
    const arr = box.dataset.chip ? getAt(box.dataset.chip) : S.cur.data.subs[box.dataset.chipsub].t;
    if (arr.length) { arr.pop(); changed(); redrawChips(box); }
  }
}
function onChipBlur(e) { const box = chipTarget(e.target); if (box && e.target.value.trim()) { if (addChips(box, e.target.value)) { e.target.value = ''; redrawChips(box, false); } } }
function onChipPaste(e) {
  const box = chipTarget(e.target); if (!box) return;
  const v = (e.clipboardData || window.clipboardData).getData('text');
  if (/[,\n]/.test(v)) { e.preventDefault(); addChips(box, v); redrawChips(box); }
}
function redrawChips(box, focus = true) {
  const html = box.dataset.chip ? chipBox(box.dataset.chip, box.querySelector('input').placeholder) : chipBoxSub(box.dataset.chipsub);
  const tmp = document.createElement('div'); tmp.innerHTML = html; const nb = tmp.firstChild; box.replaceWith(nb);
  if (focus) nb.querySelector('input').focus();
  if (nb.dataset.chipsub) drawFormKeep();
}
function drawFormKeep() { // 편집자 경고 표시만 갱신
  document.querySelectorAll('.subj').forEach(el => {
    const i = el.querySelector('[data-sub]'); if (!i) return; const o = S.cur.data.subs[i.dataset.sub];
    let w = el.querySelector('.warnmsg'); const need = !o.ed && o.t.some(Boolean);
    if (need && !w) { w = document.createElement('div'); w.className = 'warnmsg'; w.textContent = '편집자를 입력해야 제출할 수 있습니다.'; el.appendChild(w); }
    if (!need && w) w.remove();
  });
}
function chipDel(path, i) { getAt(path).splice(i, 1); changed(); const box = document.querySelector(`[data-chip="${path}"]`); if (box) redrawChips(box, false); }
function chipSubDel(k, i) { S.cur.data.subs[k].t.splice(i, 1); changed(); const box = document.querySelector(`[data-chipsub="${CSS.escape(k)}"]`); if (box) redrawChips(box, false); }
function rowAdd() { S.cur.data.rows.push({ g: '', sub: '', gr: '', t: [], note: '' }); changed(); drawForm(); }
function rowDel(i) { S.cur.data.rows.splice(i, 1); if (!S.cur.data.rows.length) S.cur.data.rows.push({ g: '', sub: '', gr: '', t: [], note: '' }); changed(); drawForm(); }
function loadCurRows() {
  const d = S.cur.data, st = settings();
  const list = st.curriculum.filter(x => x.use !== false && x.group === S.cur.group);
  d.rows = d.rows.filter(r => r.g || r.sub || r.t.length || r.note);
  let added = 0;
  list.forEach(x => { if (!d.rows.some(r => r.sub === x.name && String(r.gr) === String(x.g))) { d.rows.push({ g: areaOf(x), sub: x.name, gr: String(x.g), t: [], note: '' }); added++; } });
  d.rows.sort((a, b) => (+a.gr || 9) - (+b.gr || 9));
  if (!d.rows.length) d.rows.push({ g: '', sub: '', gr: '', t: [], note: '' });
  changed(); drawForm(); toast(`${added}개 과목을 불러왔습니다.`);
}

// ---------------- 미리보기 ----------------
let pvTimer;
function schedulePreview(now) { clearTimeout(pvTimer); pvTimer = setTimeout(drawPreview, now ? 0 : 300); }
function curDoc() {
  const c = S.cur; const model = DOC.buildModel(c.meeting, c.group, c.data, settings());
  return { model, lay: DOC.layout(model) };
}
function drawPreview() {
  if (!S.cur || !$('#pvPages')) return;
  const { model, lay } = curDoc();
  $('#pvPages').innerHTML = DOC.pagesHTML(model, lay, CONFIG.SCHOOL).join('');
  const info = $('#pvInfo');
  const over = lay.overflow;
  info.className = 'pvinfo' + (over ? ' bad' : '');
  info.textContent = `${lay.pages.length}쪽 / 기준 ${model.target}쪽 · 글자 크기 ${['기본', '조금 작게', '작게', '더 작게', '많이 작게', '최소'][lay.li]}`
    + (over ? ' — 내용이 기준 쪽 수를 넘습니다. 내용을 줄여 주세요.' : '');
  S.cur.lay = lay;
  fitPreview();
}
function fitPreview() {
  const sc = $('#pvScroll'), outer = $('#pvOuter'), pages = $('#pvPages'); if (!sc || !pages) return;
  const w = sc.clientWidth - 20, s = Math.min(1, w / 794);
  pages.style.transform = `scale(${s})`; pages.style.transformOrigin = 'top left'; pages.style.width = '794px';
  outer.style.height = (pages.scrollHeight * s) + 'px'; outer.style.width = (794 * s) + 'px'; outer.style.margin = '0 auto';
}

// ---------------- 검사 · 저장 ----------------
function validate(c) {
  const d = c.data, m = c.meeting, st = settings(), g = st.groups.find(x => x.name === c.group) || {};
  const err = [];
  if (!d.head.trim()) err.push('교과부장');
  if (!d.writer.trim()) err.push('작성자');
  if (!d.att.length) err.push('참석자');
  if (m.type === 1) {
    if (!d.rows.some(r => r.sub && r.t.length)) err.push('2. 과목별 담당 교사(과목과 교사 1개 이상)');
  } else {
    if (g.basic && [1, 2, 3].some(i => !d.basic[i].sel.length && !d.basic[i].etc.trim())) err.push('기초학력 보장 지도 방안(1~3학년 모두)');
    if (!d.plc.trim()) err.push('전문적 학습공동체 활동 주제');
    if (d.keep === 'chg' && !d.period.trim()) err.push('변경할 수행평가 결과물 보관 기간');
    if (!d.noshow.trim()) err.push('수행평가 자발적 미응시자 감소 방안');
    const miss = d.subList.map(x => x.g + '|' + x.name).filter(k => !d.subs[k].ed);
    if (miss.length) err.push('평가계획 편집자: ' + miss.map(k => k.split('|')[1]).join(', '));
  }
  return err;
}
function cleanData(d) { const o = clone(d); if (o.intern) o.intern.forEach(r => delete r.fixed); return o; }
function saveCur(submit) {
  const c = S.cur;
  if (submit) {
    const err = validate(c);
    if (err.length) return alert('다음 항목을 입력해 주세요.\n\n- ' + err.join('\n- '));
    const lay = c.lay || curDoc().lay;
    if (lay.overflow && !confirm(`현재 ${lay.pages.length}쪽으로 기준(${c.meeting.type === 1 ? 1 : 2}쪽)을 넘습니다.\n그래도 제출할까요? (내용을 줄이면 기준 쪽 수에 맞춰집니다)`)) return;
  }
  run(async () => {
    const r = await API.call('save', { meetingId: c.meeting.id, group: c.group, pw: c.pw, data: cleanData(c.data), submit });
    c.status = r.status; c.updatedAt = r.updatedAt; c.dirty = false;
    S.pub.status[c.meeting.id + '|' + c.group] = { status: r.status, updatedAt: r.updatedAt };
    toast(submit ? '제출되었습니다. 마감 전까지 다시 수정할 수 있습니다.' : '임시저장되었습니다.');
    drawForm();
  });
}

// ---------------- 출력 ----------------
async function exportCur(kind) {
  const { model, lay } = curDoc();
  const name = safeName(`${S.cur.meeting.file}_${S.cur.group}`);
  if (kind === 'hwpx') await run(async () => download(await DOC.hwpxBlob([{ model, lay }], CONFIG.SCHOOL), name + '.hwpx'));
  else printPages(DOC.pagesHTML(model, lay, CONFIG.SCHOOL), name);
}
function printPages(pages, title) {
  $('#printRoot').innerHTML = pages.join('');
  const old = document.title; document.title = title;
  setTimeout(() => { window.print(); document.title = old; }, 150);
}

// ---------------- 관리자 ----------------
function adminLoginModal() {
  openModal(`<h3>관리자 모드</h3><p class="hint">관리자 암호를 입력하세요.</p>
   <input type="password" id="admPw" onkeydown="if(event.key==='Enter')adminLogin()">
   <div class="mbar"><button class="btn" onclick="closeModal();switchView('teacher')">취소</button><button class="btn p" onclick="adminLogin()">확인</button></div>`);
}
function adminLogin() {
  const pw = $('#admPw').value.trim();
  run(async () => {
    let r = await API.call('adminLogin', { adminPw: pw });
    if (!r.settings) {
      await API.call('adminSaveSettings', { adminPw: pw, settings: DEFAULT_SETTINGS });
      if (!r.meetings || !r.meetings.length) await API.call('adminSaveMeetings', { adminPw: pw, meetings: DEFAULT_MEETINGS });
      r = await API.call('adminLogin', { adminPw: pw });
      toast('처음 실행: 기본 설정과 협의록 2개를 등록했습니다.');
    }
    S.admin = Object.assign(r, { pw }); closeModal(); S.view = 'admin';
    $('#vTeacher').classList.remove('on'); $('#vAdmin').classList.add('on');
    renderAdmin();
  });
}
async function adminReload() { const r = await API.call('adminLogin', { adminPw: S.admin.pw }); Object.assign(S.admin, r); }
function aCall(action, payload = {}) { return API.call(action, Object.assign({ adminPw: S.admin.pw }, payload)); }

function renderAdmin() {
  if (!S.admin) return adminLoginModal();
  const tabs = [['meet', '협의록 관리'], ['status', '제출 현황'], ['cur', '1학기 편제'], ['basic', '기초학력 지도 방안 목록'], ['groups', '교과·공통 문구'], ['out', '출력'], ['log', '이력']];
  let h = `<div class="atabs">${tabs.map(([k, n]) => `<button class="${S.aTab === k ? 'on' : ''}" onclick="aTab('${k}')">${n}</button>`).join('')}
    <span style="flex:1"></span><button class="btn s" onclick="run(async()=>{await adminReload();renderAdmin();toast('새로 고쳤습니다.')})">새로 고침</button></div><div id="aBody"></div>`;
  $('#app').innerHTML = h;
  ({ meet: aMeet, status: aStatus, cur: aCur, basic: aBasic, groups: aGroups, out: aOut, log: aLog })[S.aTab]();
}
function aTab(k) { if (S.cur && S.cur.admin && !confirmLeave()) return; S.cur = null; S.aTab = k; renderAdmin(); }
const groupsA = () => S.admin.settings.groups.map(g => g.name);

// --- 협의록 관리 ---
function aMeet() {
  const ms = S.admin.meetings;
  let h = `<div class="card"><h3>협의록 목록</h3>
   <table class="ed"><colgroup><col style="width:120px"><col><col style="width:22%"><col style="width:200px"><col style="width:170px"><col style="width:80px"><col style="width:170px"></colgroup>
   <tr><th>양식</th><th>파일 제목</th><th>안건</th><th>일시</th><th>상태</th><th>제출</th><th></th></tr>
   ${ms.map(m => {
     const c = stCount(m);
     return `<tr><td>${m.type === 1 ? '① 교과협의회 조직' : '② 새학년·평가계획'}</td><td>${esc(m.file)}</td><td>${esc(m.agenda)}</td><td>${esc(DOC.dateStr(m))}</td>
     <td><span class="tog">${['ready', 'open', 'closed'].map(s => `<span class="${m.status === s ? 'on' : ''}" onclick="setMStatus('${m.id}','${s}')">${M_LABEL[s]}</span>`).join('')}</span></td>
     <td style="text-align:center;font-size:12px">${c.submitted}/${groupsA().length}<div class="hint">작성 중 ${c.temp}</div></td>
     <td><button class="btn s" onclick="editMeeting('${m.id}')">편집</button> <button class="btn s" onclick="dupMeeting('${m.id}')">복제</button> <button class="btn s r" onclick="delMeeting('${m.id}')">삭제</button></td></tr>`;
   }).join('') || '<tr><td colspan="7" class="empty">협의록이 없습니다.</td></tr>'}</table>
   <div class="row" style="margin-top:10px"><button class="btn p" onclick="newMeeting(1)">+ ① 교과협의회 조직형 만들기</button><button class="btn p" onclick="newMeeting(2)">+ ② 새학년 준비·평가계획형 만들기</button></div>
   <div class="hint" style="margin-top:8px">준비: 교사에게 보이지 않음 · 오픈: 작성 가능 · 마감: 목록에 보이지만 작성 불가</div></div>
   <div id="mEdit"></div>`;
  $('#aBody').innerHTML = h;
  if (S.aEdit) drawMeetingEdit();
}
function setMStatus(id, s) {
  run(async () => { const ms = clone(S.admin.meetings); ms.find(m => m.id === id).status = s; await aCall('adminSaveMeetings', { meetings: ms }); S.admin.meetings = ms; toast(`'${M_LABEL[s]}'(으)로 바꿨습니다.`); aMeet(); });
}
function newMeeting(type) {
  const base = clone(DEFAULT_MEETINGS.find(m => m.type === type));
  base.id = 'M' + Date.now(); base.status = 'ready'; base.file = ''; base.agenda = '';
  S.aEdit = base; S.aEditNew = true; aMeet();
}
function editMeeting(id) { S.aEdit = clone(S.admin.meetings.find(m => m.id === id)); S.aEditNew = false; aMeet(); }
function dupMeeting(id) { const m = clone(S.admin.meetings.find(x => x.id === id)); m.id = 'M' + Date.now(); m.status = 'ready'; m.file += ' (복사본)'; S.aEdit = m; S.aEditNew = true; aMeet(); }
function delMeeting(id) {
  const m = S.admin.meetings.find(x => x.id === id);
  if (!confirm(`'${m.file}' 협의록을 삭제할까요?\n(이미 제출된 내용은 시트에 남지만 화면에서 볼 수 없게 됩니다)`)) return;
  run(async () => { const ms = S.admin.meetings.filter(x => x.id !== id); await aCall('adminSaveMeetings', { meetings: ms }); S.admin.meetings = ms; S.aEdit = null; aMeet(); toast('삭제했습니다.'); });
}
function drawMeetingEdit() {
  const m = S.aEdit, gs = S.admin.settings.groups;
  m.places = m.places || {}; m.interns = m.interns || {};
  let h = `<div class="card"><h3>${S.aEditNew ? '새 협의록' : '협의록 편집'} — ${m.type === 1 ? '① 교과협의회 조직형' : '② 새학년 준비·평가계획형'}</h3>
   <div class="g2"><div><label class="f">파일 제목 (다운로드 파일 이름) *</label><input id="me_file" value="${esc(m.file)}" placeholder="예: (2027학년도 교과협의회 조직)"></div>
   <div><label class="f">안건 *</label><input id="me_agenda" value="${esc(m.agenda)}"></div></div>
   <div class="row" style="align-items:flex-end">
    <div style="width:110px"><label class="f">학년도</label><input id="me_year" type="number" value="${esc(m.year)}"></div>
    <div style="width:170px"><label class="f">날짜 (요일 자동)</label><input id="me_date" type="date" value="${esc(m.date)}"></div>
    <div style="width:120px"><label class="f">시작</label><input id="me_t1" type="time" value="${esc(m.t1)}"></div>
    <div style="width:120px"><label class="f">종료</label><input id="me_t2" type="time" value="${esc(m.t2)}"></div>
    <div style="width:140px"><label class="f">상태</label><select id="me_status">${['ready', 'open', 'closed'].map(s => `<option value="${s}" ${m.status === s ? 'selected' : ''}>${M_LABEL[s]}</option>`).join('')}</select></div></div>
   <label class="f">교과별 장소</label>
   <table class="ed"><tr>${gs.map(g => `<th>${esc(g.name)}</th>`).join('')}</tr><tr>${gs.map(g => `<td><input data-place="${esc(g.name)}" value="${esc(m.places[g.name] || '')}"></td>`).join('')}</tr></table>`;
  if (m.type === 1) {
    h += `<div class="g3"><div><label class="f">1학기 수업 공개일 표기</label><input id="me_open1" value="${esc(m.open1 || '')}"></div>
     <div><label class="f">2학기 수업 공개일 표기</label><input id="me_open2" value="${esc(m.open2 || '')}"></div>
     <div><label class="f">교육실습 기간</label><input id="me_ip" value="${esc(m.internPeriod || '')}"></div></div>
     <label class="f">교과별 교육실습생 (교육실습 항목이 있는 교과만 · 쉼표로 구분)</label>
     <table class="ed"><tr>${gs.filter(g => g.intern).map(g => `<th>${esc(g.name)}</th>`).join('')}</tr>
     <tr>${gs.filter(g => g.intern).map(g => `<td><input data-intern="${esc(g.name)}" value="${esc((m.interns[g.name] || []).join(', '))}"></td>`).join('')}</tr></table>`;
  } else {
    h += `<div class="note blue" style="margin-top:10px">② 유형의 항목 문구(공통 사항 가~아, 기존 규정)는 '교과·공통 문구' 탭, 과목은 '1학기 편제' 탭, 기초학력 문장은 '기초학력 지도 방안 목록' 탭에서 고칩니다.</div>`;
  }
  h += `<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" onclick="S.aEdit=null;aMeet()">닫기</button><button class="btn p" onclick="saveMeetingEdit()">저장</button></div></div>`;
  $('#mEdit').innerHTML = h;
  $('#mEdit').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function saveMeetingEdit() {
  const m = S.aEdit, v = id => ($('#' + id) || {}).value;
  m.file = v('me_file').trim(); m.agenda = v('me_agenda').trim(); m.year = +v('me_year') || m.year;
  m.date = v('me_date'); m.t1 = v('me_t1'); m.t2 = v('me_t2'); m.status = v('me_status');
  if (!m.file || !m.agenda || !m.date) return toast('파일 제목·안건·날짜를 입력하세요.', true);
  document.querySelectorAll('[data-place]').forEach(i => m.places[i.dataset.place] = i.value.trim());
  if (m.type === 1) {
    m.open1 = v('me_open1'); m.open2 = v('me_open2'); m.internPeriod = v('me_ip');
    document.querySelectorAll('[data-intern]').forEach(i => m.interns[i.dataset.intern] = i.value.split(/[,，]/).map(s => s.trim()).filter(Boolean));
  }
  run(async () => {
    const ms = clone(S.admin.meetings); const i = ms.findIndex(x => x.id === m.id);
    if (i >= 0) ms[i] = m; else ms.push(m);
    await aCall('adminSaveMeetings', { meetings: ms }); S.admin.meetings = ms; S.aEdit = null; aMeet(); toast('저장했습니다.');
  });
}

// --- 제출 현황 ---
function stCount(m) {
  const c = { submitted: 0, temp: 0, '': 0 };
  groupsA().forEach(g => { const s = S.admin.subs[m.id + '|' + g]; c[s ? s.status : '']++; });
  return c;
}
function aStatus() {
  const ms = S.admin.meetings, gs = groupsA();
  let h = `<div class="card"><h3>제출 현황</h3>
   <div class="row" style="margin-bottom:8px;gap:14px"><span><span class="badge b-no">미작성</span> <span class="hint">아직 들어오지 않음</span></span>
    <span><span class="badge b-tmp">작성 중</span> <span class="hint">작성 화면에 들어왔거나 임시저장</span></span>
    <span><span class="badge b-sub">제출 완료</span> <span class="hint">제출함</span></span></div>
   <div style="overflow-x:auto"><table class="ed" style="min-width:1000px"><colgroup><col style="width:23%"></colgroup>
   <tr><th>협의록</th>${gs.map(g => `<th>${esc(g)}</th>`).join('')}</tr>
   ${ms.map(m => { const c = stCount(m); return `<tr><td><span class="badge b-${m.status}">${M_LABEL[m.status]}</span> ${esc(m.file)}
      <div class="hint" style="margin:4px 0">미작성 ${c['']} · 작성 중 ${c.temp} · 제출 완료 ${c.submitted}</div>
      <div class="row" style="gap:4px"><button class="btn s" onclick="adminResetMeeting('${m.id}','unsubmit')" ${c.submitted ? '' : 'disabled'}>제출 전체 해제</button>
      <button class="btn s r" onclick="adminResetMeeting('${m.id}','clear')" ${c.submitted + c.temp ? '' : 'disabled'}>전체 초기화</button></div></td>
     ${gs.map(g => {
       const s = S.admin.subs[m.id + '|' + g]; const st = s ? s.status : '';
       let btns = `<button class="btn s" onclick="adminOpenSub('${m.id}','${esc(g)}')">${s ? '보기·수정' : '대신 작성'}</button>`;
       if (st === 'submitted') btns += `<button class="btn s" title="내용은 그대로 두고 '작성 중'으로 되돌립니다" onclick="adminSetStatus('${m.id}','${esc(g)}','temp')">제출 해제</button>`;
       if (st === 'temp' && s.data && Object.keys(s.data).length) btns += `<button class="btn s g" title="현재 내용으로 '제출 완료' 처리" onclick="adminSetStatus('${m.id}','${esc(g)}','submitted')">제출 처리</button>`;
       if (s) btns += `<button class="btn s r" title="입력 내용을 지우고 '미작성'으로 되돌립니다" onclick="adminDelSub('${m.id}','${esc(g)}')">초기화</button>`;
       const pw = S.admin.pwSet[m.id + '|' + g];
       return `<td style="text-align:center"><span class="badge ${ST_CLS[st]}">${ST_LABEL[st]}</span>${s ? `<div class="hint">${esc(s.updatedAt)}${s.by === '관리자' ? ' (관리자)' : ''}</div>` : ''}
         <div class="row" style="gap:3px;justify-content:center;margin-top:4px">${btns}</div>
         <div class="hint" style="margin-top:4px">${pw ? `🔒 비밀번호 설정됨 <button class="btn s" onclick="adminResetPw('${m.id}','${esc(g)}')">비밀번호 초기화</button>` : '비밀번호 미설정'}</div></td>`;
     }).join('')}</tr>`; }).join('')}</table></div>
   <div class="hint" style="margin-top:6px">제출 해제: 내용은 그대로, '작성 중'으로 되돌려 교사가 다시 제출하게 합니다. · 초기화: 입력 내용을 지우고 '미작성'으로 되돌립니다(되돌릴 수 없음).</div></div>
   <div class="card"><h3>교과 전체 초기화</h3><div class="row">${gs.map(g => `<button class="btn s r" onclick="adminResetGroup('${esc(g)}')">${esc(g)}</button>`).join('')}</div>
   <div class="hint" style="margin-top:6px">비밀번호 초기화(위 표): 입력 내용은 그대로 두고, 그 협의록의 해당 교과가 다음에 들어올 때 새 비밀번호를 정합니다. · 교과 전체 초기화: 그 교과의 모든 협의록 입력 내용과 비밀번호를 지웁니다.</div></div>
   <div id="aEditorHost"></div>`;
  $('#aBody').innerHTML = h;
  if (S.cur && S.cur.admin) { renderEditor($('#aEditorHost')); }
}
function adminSetStatus(mid, g, status) {
  const msg = status === 'temp' ? `[${g}] 제출을 해제하고 '작성 중'으로 되돌릴까요? (내용은 그대로)` : `[${g}] 현재 내용으로 '제출 완료' 처리할까요?`;
  if (!confirm(msg)) return;
  run(async () => {
    const r = await aCall('adminSetStatus', { meetingId: mid, group: g, status });
    Object.assign(S.admin.subs[mid + '|' + g], { status, updatedAt: r.updatedAt, by: '관리자' });
    if (S.cur && S.cur.admin && S.cur.group === g && S.cur.meeting.id === mid) S.cur.status = status;
    aStatus(); toast(status === 'temp' ? "'작성 중'으로 되돌렸습니다." : "'제출 완료'로 처리했습니다.");
  });
}
function adminResetMeeting(mid, mode) {
  const m = S.admin.meetings.find(x => x.id === mid);
  const msg = mode === 'unsubmit' ? `'${m.file}'의 모든 교과 제출을 해제하고 '작성 중'으로 되돌릴까요? (내용은 그대로)`
    : `'${m.file}'의 모든 교과 입력 내용과 비밀번호를 지우고 '미작성'으로 되돌릴까요?\n되돌릴 수 없습니다.`;
  if (!confirm(msg)) return;
  if (mode === 'clear' && prompt("확인을 위해 '초기화'라고 입력하세요.") !== '초기화') return toast('취소했습니다.');
  run(async () => {
    await aCall('adminResetMeeting', { meetingId: mid, mode });
    await adminReload();
    if (S.cur && S.cur.admin && S.cur.meeting.id === mid) S.cur = null;
    aStatus(); toast(mode === 'unsubmit' ? '제출을 모두 해제했습니다.' : '협의록을 모두 초기화했습니다.');
  });
}
function adminOpenSub(mid, g) {
  if (!confirmLeave()) return;
  const m = S.admin.meetings.find(x => x.id === mid), s = S.admin.subs[mid + '|' + g];
  S.cur = { meeting: m, group: g, data: normalize(m, g, s ? s.data : null, S.admin.settings), status: s ? s.status : '', updatedAt: s ? s.updatedAt : '', dirty: false, admin: true };
  aStatus(); setTimeout(() => $('#aEditorHost').scrollIntoView({ behavior: 'smooth' }), 50);
}
function adminCloseEditor() { if (!confirmLeave()) return; S.cur = null; aStatus(); }
function adminSaveCur(submit) {
  const c = S.cur, status = submit ? 'submitted' : (c.status || 'temp');
  run(async () => {
    const r = await aCall('adminSaveSub', { meetingId: c.meeting.id, group: c.group, data: cleanData(c.data), status });
    S.admin.subs[c.meeting.id + '|' + c.group] = { meetingId: c.meeting.id, group: c.group, status, updatedAt: r.updatedAt, by: '관리자', data: cleanData(c.data) };
    c.status = status; c.updatedAt = r.updatedAt; c.dirty = false; toast('저장했습니다.'); aStatus();
  });
}
function adminDelSub(mid, g) {
  if (!confirm(`[${g}] 입력 내용을 지우고 '미작성'으로 되돌릴까요? 되돌릴 수 없습니다.`)) return;
  run(async () => { await aCall('adminDeleteSub', { meetingId: mid, group: g }); delete S.admin.subs[mid + '|' + g]; if (S.cur && S.cur.group === g && S.cur.meeting.id === mid) S.cur = null; aStatus(); toast('삭제했습니다.'); });
}
function adminResetPw(mid, g) {
  const m = S.admin.meetings.find(x => x.id === mid);
  if (!confirm(`'${m.file}' [${g}] 비밀번호를 초기화할까요? (입력 내용은 그대로)`)) return;
  run(async () => { await aCall('adminResetPw', { meetingId: mid, group: g }); delete S.admin.pwSet[mid + '|' + g]; aStatus(); toast('비밀번호를 초기화했습니다.'); });
}
function adminResetGroup(g) {
  if (!confirm(`[${g}] 비밀번호와 모든 협의록 입력 내용을 지울까요? 되돌릴 수 없습니다.`)) return;
  run(async () => { await aCall('adminResetGroup', { group: g }); await adminReload(); S.cur = null; aStatus(); toast('전체 초기화했습니다.'); });
}

// --- 1학기 편제 ---
function aCur() {
  const cur = S.admin.settings.curriculum, gs = groupsA();
  S.curF = S.curF || { g: '', grp: '' };
  const rows = cur.map((c, i) => ({ c, i })).filter(({ c }) => (!S.curF.g || +c.g === +S.curF.g) && (!S.curF.grp || c.group === S.curF.grp));
  let h = `<div class="card"><h3>1학기 편제 (교과별 평가계획 작성자 표에 쓰이는 과목)</h3>
   <div class="note">학년별 1학기 개설 과목입니다. '사용'을 끄면 협의록②에 나오지 않습니다. 소속 교과를 바꾸면 해당 교과 협의록에 표시됩니다.</div>
   <div class="row" style="margin-bottom:8px"><select style="width:auto" onchange="S.curF.g=this.value;aCur()"><option value="">전체 학년</option>${[1, 2, 3].map(x => `<option value="${x}" ${+S.curF.g === x ? 'selected' : ''}>${x}학년</option>`).join('')}</select>
   <select style="width:auto" onchange="S.curF.grp=this.value;aCur()"><option value="">전체 교과</option>${gs.map(g => `<option ${S.curF.grp === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
   <button class="btn s" onclick="curAdd()">+ 과목 추가</button><span style="flex:1"></span><button class="btn p" onclick="saveSettings('1학기 편제')">저장</button></div>
   <table class="ed"><colgroup><col style="width:80px"><col><col style="width:150px"><col style="width:130px"><col style="width:170px"><col style="width:60px"><col style="width:60px"></colgroup>
   <tr><th>학년</th><th>과목명</th><th>소속 교과</th><th>세부 교과(협의록①)</th><th>구분(메모)</th><th>사용</th><th></th></tr>
   ${rows.map(({ c, i }) => `<tr style="${c.use === false ? 'opacity:.5' : ''}"><td><select onchange="curSet(${i},'g',+this.value)">${[1, 2, 3].map(x => `<option ${+c.g === x ? 'selected' : ''}>${x}</option>`).join('')}</select></td>
     <td><input value="${esc(c.name)}" onchange="curSet(${i},'name',this.value.trim())"></td>
     <td><select onchange="curSet(${i},'group',this.value)">${gs.map(g => `<option ${g === c.group ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></td>
     <td><input value="${esc(areaOf(c))}" onchange="curSet(${i},'area',this.value.trim())"></td>
     <td><input value="${esc(c.kind || '')}" onchange="curSet(${i},'kind',this.value)"></td>
     <td style="text-align:center"><input type="checkbox" ${c.use !== false ? 'checked' : ''} onchange="curSet(${i},'use',this.checked);aCur()"></td>
     <td><button class="btn s r" onclick="curDel(${i})">삭제</button></td></tr>`).join('')}</table></div>`;
  $('#aBody').innerHTML = h;
}
function curSet(i, k, v) { S.admin.settings.curriculum[i][k] = v; S.setDirty = true; }
function curAdd() { S.admin.settings.curriculum.push({ g: +S.curF.g || 1, name: '새 과목', group: S.curF.grp || groupsA()[0], kind: '', use: true }); aCur(); }
function curDel(i) { if (!confirm('이 과목을 삭제할까요?')) return; S.admin.settings.curriculum.splice(i, 1); aCur(); }
function saveSettings(what) {
  run(async () => {
    const st = S.admin.settings;
    st.curriculum.sort((a, b) => a.g - b.g || groupsA().indexOf(a.group) - groupsA().indexOf(b.group));
    await aCall('adminSaveSettings', { settings: st }); toast(`${what} 저장 완료`); renderAdmin();
  });
}

// --- 기초학력 목록 ---
function aBasic() {
  const bl = S.admin.settings.basicLists;
  let h = `<div class="card"><h3>기초학력 보장 지도 방안 예시 목록</h3>
   <div class="note">한 줄에 문장 하나씩 입력합니다. 어떤 교과가 어떤 목록을 쓰는지는 '교과·공통 문구' 탭에서 정합니다.</div>
   <div class="g3">${Object.keys(bl).map(k => `<div><div class="row" style="justify-content:space-between"><b>${esc(k)}</b><span class="hint">${bl[k].length}개</span></div>
     <textarea data-bl="${esc(k)}" rows="22" style="font-size:13px">${esc(bl[k].join('\n'))}</textarea></div>`).join('')}</div>
   <div class="row" style="margin-top:10px"><button class="btn" onclick="blAdd()">+ 목록 추가</button><span style="flex:1"></span><button class="btn p" onclick="blSave()">저장</button></div></div>`;
  $('#aBody').innerHTML = h;
}
function blCollect() { document.querySelectorAll('[data-bl]').forEach(t => S.admin.settings.basicLists[t.dataset.bl] = t.value.split('\n').map(s => s.trim().replace(/^[-·•]\s*/, '')).filter(Boolean)); }
function blAdd() { const n = prompt('새 목록 이름 (예: 한문)'); if (!n) return; blCollect(); S.admin.settings.basicLists[n.trim()] = []; aBasic(); }
function blSave() { blCollect(); saveSettings('기초학력 목록'); }

// --- 교과 · 공통 문구 ---
function aGroups() {
  const st = S.admin.settings, keys = Object.keys(st.basicLists);
  let h = `<div class="card"><h3>교과 관리</h3>
   <div class="note">교과 이름을 바꾸면 이미 입력된 내용·비밀번호와 연결이 끊어집니다. 학기 시작 전에만 바꾸세요.</div>
   <table class="ed"><colgroup><col style="width:80px"><col><col style="width:150px"><col style="width:190px"><col style="width:170px"><col style="width:60px"></colgroup>
   <tr><th>순서</th><th>교과명</th><th>교육실습생 항목(①)</th><th>기초학력 항목(②) 목록</th><th>전학공 항목 표기</th><th></th></tr>
   ${st.groups.map((g, i) => `<tr><td style="text-align:center"><button class="btn s" onclick="grpMove(${i},-1)">▲</button><button class="btn s" onclick="grpMove(${i},1)">▼</button></td>
     <td><input value="${esc(g.name)}" onchange="grpSet(${i},'name',this.value.trim())"></td>
     <td style="text-align:center"><input type="checkbox" ${g.intern ? 'checked' : ''} onchange="grpSet(${i},'intern',this.checked)"></td>
     <td><select onchange="grpSet(${i},'basic',this.value||null)"><option value="">없음</option>${keys.map(k => `<option ${g.basic === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></td>
     <td><input value="${esc(g.plc || '')}" onchange="grpSet(${i},'plc',this.value.trim())"></td>
     <td><button class="btn s r" onclick="grpDel(${i})">삭제</button></td></tr>`).join('')}</table>
   <button class="btn s" style="margin-top:6px" onclick="grpAdd()">+ 교과 추가</button></div>
   <div class="card"><h3>협의록② 공통 문구</h3>
   <label class="f">5. 평가계획 수립 시 유의할 공통 사항 (한 줄 = 한 문단, '-'로 시작하면 하위 항목)</label>
   <textarea id="commonTxt" rows="12">${esc(st.common.join('\n'))}</textarea>
   <label class="f">3-(1) 기존 학업성적관리 규정 ([[ ]] 안은 밑줄)</label><input id="ruleTxt" value="${esc(st.retentionRule || '')}">
   <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn p" onclick="grpSave()">저장</button></div></div>`;
  $('#aBody').innerHTML = h;
}
function grpCollectText() { const c = $('#commonTxt'); if (c) S.admin.settings.common = c.value.split('\n').map(s => s.trim()).filter(Boolean); const r = $('#ruleTxt'); if (r) S.admin.settings.retentionRule = r.value; }
function grpSet(i, k, v) { S.admin.settings.groups[i][k] = v; }
function grpMove(i, d) { grpCollectText(); const a = S.admin.settings.groups, j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; aGroups(); }
function grpAdd() { grpCollectText(); S.admin.settings.groups.push({ name: '새 교과', intern: false, basic: null, plc: '새 교과과' }); aGroups(); }
function grpDel(i) { if (!confirm('이 교과를 삭제할까요?')) return; grpCollectText(); S.admin.settings.groups.splice(i, 1); aGroups(); }
function grpSave() { grpCollectText(); saveSettings('교과·공통 문구'); }

// --- 출력 ---
function aOut() {
  const ms = S.admin.meetings; if (!ms.length) { $('#aBody').innerHTML = '<div class="card empty">협의록이 없습니다.</div>'; return; }
  if (!S.outM || !ms.find(m => m.id === S.outM)) S.outM = ms[0].id;
  S.outOpt = S.outOpt || { temp: false, blank: false };
  const m = ms.find(x => x.id === S.outM), gs = groupsA();
  let h = `<div class="card"><h3>출력</h3><label class="f">협의록</label>
   <select style="max-width:620px" onchange="S.outM=this.value;aOut()">${ms.map(x => `<option value="${x.id}" ${x.id === S.outM ? 'selected' : ''}>${esc(x.file)} [${M_LABEL[x.status]}]</option>`).join('')}</select>
   <div class="sec"><h4>교과별</h4><table class="ed"><colgroup><col><col style="width:240px"><col style="width:130px"><col style="width:100px"><col style="width:120px"></colgroup>
   <tr><th>교과</th><th>상태</th><th>쪽 수</th><th>HWPX</th><th>PDF</th></tr>
   ${gs.map(g => { const s = S.admin.subs[m.id + '|' + g]; const st = s ? s.status : '';
     return `<tr><td>${esc(g)}</td><td><span class="badge ${ST_CLS[st]}">${ST_LABEL[st]}</span> ${s ? `<span class="hint">${esc(s.updatedAt)}</span>` : ''}</td>
     <td class="hint" id="pc_${esc(g)}">-</td><td><button class="btn s" onclick="outOne('${esc(g)}','hwpx')">HWPX</button></td><td><button class="btn s" onclick="outOne('${esc(g)}','pdf')">인쇄·PDF</button></td></tr>`; }).join('')}</table></div>
   <div class="sec"><h4>통합 (교과 순서대로 · 교과마다 새 쪽, 쪽 번호 1부터)</h4>
    <div class="row"><span class="hint">포함:</span> <label><input type="checkbox" checked disabled> 제출 완료</label>
     <label><input type="checkbox" ${S.outOpt.temp ? 'checked' : ''} onchange="S.outOpt.temp=this.checked"> 작성 중</label>
     <label><input type="checkbox" ${S.outOpt.blank ? 'checked' : ''} onchange="S.outOpt.blank=this.checked"> 미작성 교과는 빈 양식으로</label></div>
    <div class="row" style="margin-top:10px"><button class="btn p" onclick="outAll('hwpx')">통합 HWPX</button><button class="btn p" onclick="outAll('pdf')">통합 인쇄·PDF</button><button class="btn" onclick="outZip()">교과별 HWPX 한꺼번에(ZIP)</button></div>
    <div class="hint" style="margin-top:8px">PDF: 인쇄 창에서 '대상'을 'PDF로 저장'으로 고르고, 용지 A4 · 여백 없음 · 배율 100%로 저장하세요.</div></div></div>`;
  $('#aBody').innerHTML = h;
  setTimeout(() => gs.forEach(g => { const el = document.getElementById('pc_' + g); if (!el) return; const d = docFor(m, g); el.textContent = `${d.lay.pages.length}쪽` + (d.lay.overflow ? ' ⚠ 기준 초과' : ''); if (d.lay.overflow) el.style.color = '#c62828'; }), 30);
}
function docFor(m, g) {
  const s = S.admin.subs[m.id + '|' + g];
  const data = normalize(m, g, s ? s.data : null, S.admin.settings);
  const model = DOC.buildModel(m, g, data, S.admin.settings);
  return { model, lay: DOC.layout(model) };
}
function outList(m) {
  return groupsA().filter(g => { const s = S.admin.subs[m.id + '|' + g]; const st = s ? s.status : '';
    return st === 'submitted' || (st === 'temp' && S.outOpt.temp) || (!st && S.outOpt.blank); });
}
function outOne(g, kind) {
  const m = S.admin.meetings.find(x => x.id === S.outM), d = docFor(m, g), name = safeName(`${m.file}_${g}`);
  if (kind === 'hwpx') run(async () => download(await DOC.hwpxBlob([d], CONFIG.SCHOOL), name + '.hwpx'));
  else printPages(DOC.pagesHTML(d.model, d.lay, CONFIG.SCHOOL), name);
}
function outAll(kind) {
  const m = S.admin.meetings.find(x => x.id === S.outM), list = outList(m);
  if (!list.length) return toast('출력할 교과가 없습니다. 포함 옵션을 확인하세요.', true);
  const docs = list.map(g => docFor(m, g)), name = safeName(`${m.file}_통합`);
  if (kind === 'hwpx') run(async () => download(await DOC.hwpxBlob(docs, CONFIG.SCHOOL), name + '.hwpx'));
  else printPages(docs.flatMap(d => DOC.pagesHTML(d.model, d.lay, CONFIG.SCHOOL)), name);
}
function outZip() {
  const m = S.admin.meetings.find(x => x.id === S.outM), list = outList(m);
  if (!list.length) return toast('출력할 교과가 없습니다.', true);
  run(async () => {
    const z = new JSZip();
    for (const g of list) z.file(safeName(`${m.file}_${g}`) + '.hwpx', await DOC.hwpxBlob([docFor(m, g)], CONFIG.SCHOOL));
    download(await z.generateAsync({ type: 'blob' }), safeName(`${m.file}_교과별`) + '.zip');
  });
}

// --- 이력 ---
function aLog() {
  const lg = S.admin.log || [], name = id => (S.admin.meetings.find(m => m.id === id) || {}).file || id;
  $('#aBody').innerHTML = `<div class="card"><h3>수정 이력 (최근 400건)</h3><table class="ed"><colgroup><col style="width:150px"><col><col style="width:120px"><col style="width:190px"><col style="width:80px"></colgroup>
   <tr><th>시각</th><th>협의록</th><th>교과</th><th>내용</th><th>구분</th></tr>
   ${lg.map(r => `<tr><td class="mono">${esc(r[0])}</td><td>${esc(r[1] ? name(r[1]) : '')}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td><td>${esc(r[4])}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">기록이 없습니다.</td></tr>'}</table></div>`;
}

init();
