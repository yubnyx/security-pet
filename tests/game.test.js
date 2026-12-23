// node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const Game = require('../game.js');

const D = '2026-12-11', COUNT = 6;
const blank = { type: 'blank', level: 1, answer: [2, 0] };
const order = { type: 'order', level: 2, answer: [2, 3, 0, 1] };
const hard = { type: 'log', level: 3, answer: [2] };
const fresh = () => { const s = Game.load('', D, D, COUNT); s.pet = 'ham'; return s; };

test('채점: 순서까지 같아야 정답', () => {
  assert.equal(Game.grade(blank, [2, 0]), true);
  assert.equal(Game.grade(blank, [0, 2]), false);
  assert.equal(Game.grade(blank, [2]), false);
  assert.equal(Game.grade(order, [2, 3, 0, 1]), true);
  assert.equal(Game.grade(order, [2, 3, 1, 0]), false);
  assert.equal(Game.grade(hard, 'abc'), false);
});

test('코인: 난이도 × 10, 힌트를 보면 절반', () => {
  assert.equal(Game.prize(blank, false), 10);
  assert.equal(Game.prize(order, false), 20);
  assert.equal(Game.prize(hard, true), 15);
});

test('같은 문제는 두 번 보상하지 않는다', () => {
  const s = fresh();
  assert.equal(Game.record(s, 0, 0, blank, true, false), 10);
  assert.equal(Game.record(s, 0, 0, blank, true, false), 0);
  assert.equal(s.coin, 10);
});

test('틀린 문제는 다시 풀기 목록에 들어가고, 맞히면 5코인', () => {
  const s = fresh();
  assert.equal(Game.record(s, 1, 1, order, false, false), 0);
  assert.deepEqual(s.day.wrong, [[1, 1]]);
  assert.equal(Game.review(s, false), 0);
  assert.deepEqual(s.day.wrong, [[1, 1]], '또 틀리면 뒤로 보낸다');
  assert.equal(Game.review(s, true), 5);
  assert.deepEqual(s.day.wrong, []);
  assert.equal(Game.review(s, true), 0, '목록이 비면 아무 일도 없다');
});

test('기본 문제를 전부 한 번에 맞혀야 보너스 20, 한 번만', () => {
  const s = fresh();
  for (let i = 0; i < COUNT - 1; i++) Game.record(s, i, 0, blank, true, false);
  assert.equal(Game.bonus(s, COUNT), 0, '아직 하나 남음');
  Game.record(s, COUNT - 1, 0, blank, true, false);
  assert.equal(Game.bonus(s, COUNT), 20);
  assert.equal(Game.bonus(s, COUNT), 0);
  const t = fresh();
  for (let i = 0; i < COUNT; i++) Game.record(t, i, 0, blank, i !== 2, false);
  assert.equal(Game.bonus(t, COUNT), 0, '하나라도 틀리면 없음');
});

test('상점: 돈이 모자라거나 이미 있거나 철이 아니면 못 산다', () => {
  const s = fresh();
  s.coin = 100;
  assert.equal(Game.buy(s, 'crown', 12), false, '300코인');
  assert.equal(Game.buy(s, 'santa', 7), false, '12월에만');
  assert.equal(Game.buy(s, 'santa', 12), true);
  assert.equal(s.coin, 0);
  assert.equal(s.wear.head, 'santa', '사면 바로 입는다');
  s.coin = 500;
  assert.equal(Game.buy(s, 'santa', 12), false, '이미 있음');
  assert.equal(Game.buy(s, 'nope', 12), false);
  assert.equal(Game.buy(s, '__proto__', 12), false);
});

test('입기와 벗기, 같은 자리는 하나만', () => {
  const s = fresh();
  s.coin = 1000;
  Game.buy(s, 'santa', 12); Game.buy(s, 'crown', 12);
  assert.equal(s.wear.head, 'crown');
  assert.equal(Game.toggle(s, 'crown'), true);
  assert.equal(s.wear.head, undefined);
  assert.equal(Game.toggle(s, 'white'), false, '없는 물건');
});

test('밥: 펫에 맞는 먹이만, 배부르면 못 준다', () => {
  const s = fresh();
  s.coin = 200;
  assert.equal(Game.feed(s, 'hay'), false, '햄스터 먹이가 아님');
  assert.equal(Game.feed(s, 'broc'), true);
  assert.equal(s.full, 4);
  assert.equal(Game.feed(s, 'broc'), true);
  assert.equal(s.full, 5, '5를 넘지 않는다');
  assert.equal(Game.feed(s, 'seed'), false);
  assert.equal(s.coin, 100);
});

test('저장값 검사: 조작한 값은 기본값으로 바꾼다', () => {
  const bad = JSON.stringify({
    pet: 'dragon', coin: 1e12, full: 99, own: ['crown', 'hacked', '__proto__'],
    wear: { head: 'crown', face: 'crown', wall: 'sea' }, seen: '2099-01-01',
    day: { date: D, at: 999, done: { '0-0': true, 'x': true, '9-0': true }, results: [true, 'yes'], wrong: [[5, 1]], bonus: 'true' },
  });
  const s = Game.load(bad, D, D, COUNT);
  assert.equal(s.pet, null);
  assert.equal(s.coin, 0);
  assert.equal(s.full, 1);
  assert.deepEqual(s.own, ['crown']);
  assert.deepEqual(s.wear, { head: 'crown' }, '자리가 안 맞거나 안 산 물건은 뺀다');
  assert.equal(s.seen, D, '미래 날짜는 믿지 않는다');
  assert.equal(s.day.at, 0);
  assert.deepEqual(s.day.done, { '0-0': true });
  assert.deepEqual(s.day.results, [true]);
  assert.deepEqual(s.day.wrong, [], '틀린 기록이 없는 문제는 다시 풀기에 못 넣는다');
  assert.equal(s.day.bonus, false);
  for (const t of ['', 'null', '[]', '{', '"x"', '{"coin":-5}']) assert.equal(Game.load(t, D, D, COUNT).coin, 0, t);
});

test('하루가 지나면 배가 줄고, 새 뉴스면 진행 상황을 새로 시작한다', () => {
  const s = fresh();
  s.full = 4; s.coin = 30;
  Game.record(s, 0, 0, blank, true, false);
  const saved = JSON.stringify(s);
  const same = Game.load(saved, D, D, COUNT);
  assert.equal(same.full, 4);
  assert.equal(same.day.done['0-0'], true, '같은 날은 이어서');
  const later = Game.load(saved, '2026-12-14', '2026-12-14', COUNT);
  assert.equal(later.full, 1, '3일 지나 3칸 줄어든다');
  assert.equal(later.coin, 40, '코인은 그대로');
  assert.deepEqual(later.day.done, {});
  const gone = Game.load(saved, '2027-01-30', '2027-01-30', COUNT);
  assert.equal(gone.full, 0, '0 밑으로 내려가지 않는다');
});

test('사건은 하루에 하나씩 바뀌고, 다 보면 처음부터 돈다', () => {
  const week = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
  assert.equal(new Set(week.map(d => Game.caseOf(d, 7))).size, 7);
  assert.equal(Game.caseOf('2027-01-04', 7), Game.caseOf(week[0], 7));
});
