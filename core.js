/* core.js — 서버 처리 로직 (Apps Script Code.gs와 같은 코드. 웹앱에서는 '체험 모드'에서만 사용) */
function coreHandle(req, st) {
  const a = req.action;
  const now = st.now();
  const key = (m, g) => m + '|' + g;
  const need = (c, msg) => { if (!c) throw new Error(msg); };
  const admin = () => need(st.checkAdmin(String(req.adminPw || '')), '관리자 암호가 올바르지 않습니다.');
  const meetingOf = id => (st.getMeetings() || []).find(m => m.id === id);
  const statusMap = () => {
    const out = {}; const subs = st.getSubs();
    Object.keys(subs).forEach(k => { out[k] = { status: subs[k].status, updatedAt: subs[k].updatedAt }; });
    return out;
  };
  // 비밀번호는 '협의록ID|교과' 단위로 따로 저장
  const pwSet = () => { const o = {}; Object.keys(st.allPw()).forEach(k => { if (k.indexOf('|') > 0) o[k] = true; }); return o; };
  const checkPw = (k, pw) => {
    const h = st.getPw(k);
    need(h, '비밀번호가 설정되지 않았습니다. 처음 화면에서 다시 시작해 주세요.');
    need(h === st.hash(k + '|' + pw), '비밀번호가 올바르지 않습니다.');
  };
  const delPwWhere = fn => Object.keys(st.allPw()).forEach(k => { if (fn(k)) st.delPw(k); });

  switch (a) {
    case 'public': {
      const ms = (st.getMeetings() || []).filter(m => m.status !== 'ready');
      return { settings: st.getSettings(), meetings: ms, status: statusMap(), pwSet: pwSet(), serverTime: now };
    }
    case 'open': {
      const m = meetingOf(req.meetingId);
      need(m && m.status !== 'ready', '열려 있지 않은 협의록입니다.');
      const g = String(req.group || ''), pw = String(req.pw || '');
      let created = false;
      const pk = key(m.id, g);
      if (!st.getPw(pk)) {
        need(m.status === 'open', '마감된 협의록입니다.');
        need(pw.length >= 4, '비밀번호는 4자리 이상으로 정해 주세요.');
        st.lock(() => { if (!st.getPw(pk)) { st.setPw(pk, st.hash(pk + '|' + pw)); created = true; st.log([now, m.id, g, '비밀번호 설정', '교사']); } });
      }
      checkPw(pk, pw);
      // 처음 들어오면 '작성 중'으로 표시
      if (m.status === 'open' && !st.getSub(key(m.id, g))) {
        st.lock(() => { if (!st.getSub(key(m.id, g))) { st.setSub(key(m.id, g), { meetingId: m.id, group: g, status: 'temp', updatedAt: now, by: '교사', data: {} }); st.log([now, m.id, g, '작성 시작', '교사']); } });
      }
      const s = st.getSub(key(m.id, g));
      return { created, sub: s ? s.data : null, status: s ? s.status : '', updatedAt: s ? s.updatedAt : '' };
    }
    case 'save': {
      const m = meetingOf(req.meetingId);
      need(m, '협의록을 찾을 수 없습니다.');
      need(m.status === 'open', '마감되었거나 열려 있지 않은 협의록입니다. 저장할 수 없습니다.');
      const g = String(req.group || '');
      checkPw(key(m.id, g), String(req.pw || ''));
      const status = req.submit ? 'submitted' : 'temp';
      st.lock(() => {
        st.setSub(key(m.id, g), { meetingId: m.id, group: g, status, updatedAt: now, by: '교사', data: req.data || {} });
        st.log([now, m.id, g, req.submit ? '제출' : '임시저장', '교사']);
      });
      return { status, updatedAt: now };
    }
    case 'adminLogin': {
      admin();
      return { settings: st.getSettings(), meetings: st.getMeetings() || [], subs: st.getSubs(), pwSet: pwSet(), log: st.getLog(400) };
    }
    case 'adminSaveSettings': {
      admin(); need(req.settings && req.settings.groups, '설정값이 올바르지 않습니다.');
      st.lock(() => { st.setSettings(req.settings); st.log([now, '', '', '설정 저장', '관리자']); });
      return { ok: true };
    }
    case 'adminSaveMeetings': {
      admin(); need(Array.isArray(req.meetings), '협의록 목록이 올바르지 않습니다.');
      st.lock(() => { st.setMeetings(req.meetings); st.log([now, '', '', '협의록 목록 저장', '관리자']); });
      return { ok: true };
    }
    case 'adminSaveSub': {
      admin();
      const g = String(req.group || ''), mid = String(req.meetingId || '');
      st.lock(() => {
        st.setSub(key(mid, g), { meetingId: mid, group: g, status: req.status || 'temp', updatedAt: now, by: '관리자', data: req.data || {} });
        st.log([now, mid, g, '관리자 수정', '관리자']);
      });
      return { updatedAt: now };
    }
    case 'adminSetStatus': {
      admin();
      const k = key(req.meetingId, req.group), s = st.getSub(k);
      need(s, '입력 내용이 없습니다.');
      need(req.status === 'temp' || req.status === 'submitted', '상태 값이 올바르지 않습니다.');
      st.lock(() => {
        st.setSub(k, { meetingId: s.meetingId, group: s.group, status: req.status, updatedAt: now, by: '관리자', data: s.data || {} });
        st.log([now, req.meetingId, req.group, req.status === 'temp' ? '제출 해제(작성 중)' : '제출 처리', '관리자']);
      });
      return { updatedAt: now };
    }
    case 'adminResetMeeting': {
      admin();
      const mid = String(req.meetingId || ''), clear = req.mode === 'clear';
      st.lock(() => {
        const subs = st.getSubs();
        Object.keys(subs).filter(k => subs[k].meetingId === mid).forEach(k => {
          const s = subs[k];
          if (clear) st.delSub(k);
          else if (s.status === 'submitted') st.setSub(k, { meetingId: s.meetingId, group: s.group, status: 'temp', updatedAt: now, by: '관리자', data: s.data || {} });
        });
        if (clear) delPwWhere(k => k.split('|')[0] === mid);
        st.log([now, mid, '(전체)', clear ? '협의록 전체 초기화(미작성·비밀번호)' : '제출 전체 해제(작성 중)', '관리자']);
      });
      return { ok: true };
    }
    case 'adminDeleteSub': {
      admin();
      st.lock(() => { st.delSub(key(req.meetingId, req.group)); st.log([now, req.meetingId, req.group, '초기화(미작성)', '관리자']); });
      return { ok: true };
    }
    case 'adminResetPw': {
      admin();
      st.lock(() => { st.delPw(key(req.meetingId, req.group)); st.log([now, req.meetingId, req.group, '비밀번호 초기화', '관리자']); });
      return { ok: true };
    }
    case 'adminResetGroup': {
      admin();
      st.lock(() => {
        delPwWhere(k => k === req.group || k.split('|')[1] === req.group);
        const subs = st.getSubs();
        Object.keys(subs).forEach(k => { if (subs[k].group === req.group) st.delSub(k); });
        st.log([now, '', req.group, '전체 초기화(비밀번호·입력 내용)', '관리자']);
      });
      return { ok: true };
    }
  }
  throw new Error('알 수 없는 요청: ' + a);
}
