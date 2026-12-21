/* api.js — 서버(Apps Script) 호출. config.js의 API_URL이 비어 있으면 '체험 모드'(이 브라우저에만 저장) */
const API = (() => {
  const DEMO = !CONFIG.API_URL;
  const DKEY = 'kyogwa-hyeobuirok-demo-v1';
  // 체험 모드 저장소 (localStorage)
  function demoStore() {
    let db; try { db = JSON.parse(localStorage.getItem(DKEY) || 'null'); } catch (e) { db = null; }
    db = db || { settings: null, meetings: null, subs: {}, pw: {}, log: [] };
    const save = () => { try { localStorage.setItem(DKEY, JSON.stringify(db)); } catch (e) {} };
    const fnv = s => { let h = 0x811c9dc5; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16); };
    return {
      now: () => new Date().toLocaleString('sv-SE').slice(0, 16),
      hash: fnv,
      checkAdmin: pw => pw === 'demo',   // 체험 모드 전용 관리자 암호
      getSettings: () => db.settings, setSettings: v => { db.settings = v; save(); },
      getMeetings: () => db.meetings, setMeetings: v => { db.meetings = v; save(); },
      getSubs: () => db.subs, getSub: k => db.subs[k], setSub: (k, v) => { db.subs[k] = v; save(); }, delSub: k => { delete db.subs[k]; save(); },
      getPw: g => db.pw[g], setPw: (g, h) => { db.pw[g] = h; save(); }, delPw: g => { delete db.pw[g]; save(); }, allPw: () => db.pw,
      log: row => { db.log.push(row); if (db.log.length > 1000) db.log.shift(); save(); },
      getLog: n => db.log.slice(-n).reverse(),
      lock: fn => fn()
    };
  }
  async function call(action, payload = {}) {
    if (DEMO) {
      await new Promise(r => setTimeout(r, 80));
      return JSON.parse(JSON.stringify(coreHandle({ action, ...payload }, demoStore())));
    }
    let res;
    try {
      res = await fetch(CONFIG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, ...payload }) });
    } catch (e) { throw new Error('서버에 연결하지 못했습니다. 인터넷 연결 또는 API 주소를 확인해 주세요.'); }
    let j; try { j = await res.json(); } catch (e) { throw new Error('서버 응답을 읽지 못했습니다. (Apps Script 배포 설정 확인)'); }
    if (!j.ok) throw new Error(j.error || '서버 오류');
    return j.data;
  }
  return { call, DEMO };
})();
