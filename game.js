// 게임 규칙: 코인, 채점, 상점, 밥, 저장값 검사.
// 화면(DOM)을 전혀 건드리지 않아서 node 테스트에서 그대로 불러 쓴다 (tests/game.test.js).
const Game = (() => {
  const PETS = ['ham', 'gui', 'gek'];
  const MAX_FULL = 5;
  const BONUS = 20;      // 기본 문제를 전부 한 번에 맞히면
  const REVIEW = 5;      // 틀린 문제를 다시 풀어 맞히면
  const MAX_COIN = 1e6;

  // 가격과 자리. 그림은 app.js의 ART에 같은 이름으로 있다.
  const ITEMS = {
    sprout:  { name: '새싹 핀',      type: '옷',     slot: 'head',  price: 40 },
    beanie:  { name: '털모자',       type: '옷',     slot: 'head',  price: 80 },
    white:   { name: '화이트햇',     type: '옷',     slot: 'head',  price: 150 },
    crown:   { name: '왕관',         type: '옷',     slot: 'head',  price: 300 },
    santa:   { name: '산타 모자',    type: '옷',     slot: 'head',  price: 100, month: 12 },
    rudolph: { name: '루돌프 머리띠', type: '옷',    slot: 'head',  price: 100, month: 12 },
    glass:   { name: '동그란 안경',  type: '옷',     slot: 'face',  price: 80 },
    sun:     { name: '선글라스',     type: '옷',     slot: 'face',  price: 120 },
    bow:     { name: '나비넥타이',   type: '옷',     slot: 'neck',  price: 60 },
    scarf:   { name: '목도리',       type: '옷',     slot: 'neck',  price: 100 },
    badge:   { name: '보안팀 사원증', type: '옷',    slot: 'neck',  price: 120 },
    check:   { name: '체크무늬',     type: '배경지', slot: 'wall',  price: 80 },
    sea:     { name: '바닷가',       type: '배경지', slot: 'wall',  price: 120 },
    night:   { name: '별밤',         type: '배경지', slot: 'wall',  price: 120 },
    snow:    { name: '눈 오는 날',   type: '배경지', slot: 'wall',  price: 120, month: 12 },
    server:  { name: '서버실',       type: '배경지', slot: 'wall',  price: 180 },
    code:    { name: '해커 코드',    type: '배경지', slot: 'wall',  price: 200 },
    rug:     { name: '동그란 러그',  type: '가구',   slot: 'rug',   price: 100 },
    light:   { name: '전구 줄',      type: '가구',   slot: 'light', price: 100 },
    ball:    { name: '비치볼',       type: '가구',   slot: 'ball',  price: 60 },
    tree:    { name: '크리스마스 트리', type: '가구', slot: 'tree', price: 150, month: 12 },
    rack:    { name: '미니 서버',    type: '가구',   slot: 'rack',  price: 200 },
  };
  const FOODS = {
    seed: { name: '해바라기씨', price: 20, fill: 1 }, broc: { name: '브로콜리', price: 50, fill: 3 },
    hay:  { name: '건초 한 줌', price: 20, fill: 1 }, pap:  { name: '파프리카', price: 50, fill: 3 },
    worm: { name: '밀웜',       price: 20, fill: 1 }, cric: { name: '귀뚜라미', price: 50, fill: 3 },
  };
  const PET_FOODS = { ham: ['seed', 'broc'], gui: ['hay', 'pap'], gek: ['worm', 'cric'] };

  const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const int = (v, min, max, dflt) => (Number.isInteger(v) && v >= min && v <= max ? v : dflt);
  const isDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

  // 날짜마다 사건 하나. n개를 다 보면 처음부터 다시 돈다
  const caseOf = (date, n) => daysBetween('2026-01-01', date) % n;

  const newDay = date => ({ date, at: 0, done: {}, results: [], wrong: [], bonus: false });
  const newState = today => ({ v: 1, pet: null, coin: 0, full: 1, own: [], wear: {}, seen: today, day: null });

  // 오늘 진행 상황. count = 오늘 문제가 붙은 카드 수
  function loadDay(d, date, count) {
    if (!d || typeof d !== 'object' || d.date !== date) return newDay(date);
    const day = newDay(date);
    day.at = int(d.at, 0, count, 0);
    if (d.done && typeof d.done === 'object')
      for (const [k, ok] of Object.entries(d.done)) {
        const m = /^(\d+)-([01])$/.exec(k);
        if (m && +m[1] < count && typeof ok === 'boolean') day.done[k] = ok;
      }
    if (Array.isArray(d.results)) day.results = d.results.slice(0, count).filter(x => typeof x === 'boolean');
    if (Array.isArray(d.wrong))
      day.wrong = d.wrong.filter(w => Array.isArray(w) && day.done[`${w[0]}-${w[1]}`] === false).map(w => [w[0], w[1]]);
    day.bonus = d.bonus === true;
    return day;
  }

  // 저장된 문자열은 사용자가 고칠 수 있으니 믿지 않는다. 틀린 값은 기본값으로 바꾼다.
  function load(text, today, contentDate, count) {
    let raw = null;
    try { raw = JSON.parse(text); } catch { /* 처음 열었거나 깨진 값 */ }
    const s = newState(today);
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      if (PETS.includes(raw.pet)) s.pet = raw.pet;
      s.coin = int(raw.coin, 0, MAX_COIN, 0);
      s.full = int(raw.full, 0, MAX_FULL, 1);
      if (Array.isArray(raw.own)) s.own = [...new Set(raw.own.filter(id => has(ITEMS, id)))];
      if (raw.wear && typeof raw.wear === 'object')
        for (const [slot, id] of Object.entries(raw.wear))
          if (has(ITEMS, id) && ITEMS[id].slot === slot && s.own.includes(id)) s.wear[slot] = id;
      if (isDate(raw.seen) && raw.seen <= today) s.seen = raw.seen;
      s.day = raw.day;
    }
    return rollover(s, today, contentDate, count);
  }

  // 하루가 지나면 배가 한 칸씩 준다(죽지는 않는다). 날짜가 바뀌면 오늘 진행 상황을 새로 시작한다.
  function rollover(s, today, contentDate, count) {
    const gap = daysBetween(s.seen, today);
    if (gap > 0) { s.full = Math.max(0, s.full - gap); s.seen = today; }
    s.day = loadDay(s.day, contentDate, count);
    return s;
  }

  const grade = (q, ans) => Array.isArray(ans) && ans.length === q.answer.length && q.answer.every((v, k) => v === ans[k]);
  const prize = (q, hint) => q.level * (hint ? 5 : 10);

  // 처음 푼 결과만 코인을 준다. 같은 문제를 새로고침해서 다시 풀어도 두 번 받지 못한다.
  function record(s, i, lv, q, ok, hint) {
    const key = `${i}-${lv}`;
    if (has(s.day.done, key)) return 0;
    s.day.done[key] = ok;
    if (lv === 0) s.day.results[i] = ok;
    if (!ok) { s.day.wrong.push([i, lv]); return 0; }
    const got = prize(q, hint);
    s.coin = Math.min(MAX_COIN, s.coin + got);
    return got;
  }

  // 틀린 문제 다시 풀기: 맞히면 목록에서 빼고 5코인, 또 틀리면 맨 뒤로 보낸다.
  function review(s, ok) {
    const w = s.day.wrong.shift();
    if (!w) return 0;
    if (!ok) { s.day.wrong.push(w); return 0; }
    s.coin = Math.min(MAX_COIN, s.coin + REVIEW);
    return REVIEW;
  }

  function bonus(s, count) {
    const r = s.day.results;
    if (s.day.bonus || r.length !== count || !r.every(x => x === true)) return 0;
    s.day.bonus = true;
    s.coin = Math.min(MAX_COIN, s.coin + BONUS);
    return BONUS;
  }

  const onSale = (id, month) => has(ITEMS, id) && (!ITEMS[id].month || ITEMS[id].month === month);

  function buy(s, id, month) {
    if (!onSale(id, month) || s.own.includes(id) || s.coin < ITEMS[id].price) return false;
    s.coin -= ITEMS[id].price;
    s.own.push(id);
    s.wear[ITEMS[id].slot] = id;
    return true;
  }

  function toggle(s, id) {
    if (!s.own.includes(id)) return false;
    const slot = ITEMS[id].slot;
    if (s.wear[slot] === id) delete s.wear[slot]; else s.wear[slot] = id;
    return true;
  }

  function feed(s, id) {
    const f = FOODS[id];
    if (!s.pet || !PET_FOODS[s.pet].includes(id) || s.full >= MAX_FULL || s.coin < f.price) return false;
    s.coin -= f.price;
    s.full = Math.min(MAX_FULL, s.full + f.fill);
    return true;
  }

  return { PETS, ITEMS, FOODS, PET_FOODS, MAX_FULL, BONUS, REVIEW, daysBetween, caseOf, newState, load, rollover, grade, prize, record, review, bonus, onSale, buy, toggle, feed };
})();
if (typeof module !== 'undefined') module.exports = Game;
