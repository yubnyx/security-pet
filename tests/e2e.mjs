// 브라우저에서 실제로 눌러 보는 테스트. 필요: Chrome, `npm i -D playwright-core`
//   python3 build.py --offline && node tests/e2e.mjs
// site/를 로컬 서버로 띄워서(CSP와 서비스 워커가 실제처럼 동작) 세 화면 크기로 하루치를 끝까지 해 본다.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('../site/', import.meta.url)), SHOTS = fileURLToPath(new URL('shots/', import.meta.url));
mkdirSync(SHOTS, { recursive: true });
const server = spawn('python3', ['-m', 'http.server', '8765', '-b', '127.0.0.1', '-d', SITE], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
let failed = 0;
const expect = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) failed++; };

try {
  for (const [name, width, height, pet, dark, wrong] of [
    ['desktop', 1440, 900, 'ham', false, []],
    ['phone', 390, 844, 'gui', false, ['1-1', '2-0']],
    ['small', 360, 640, 'gek', true, ['0-0']],
  ]) {
    const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: dark ? 'dark' : 'light', hasTouch: width < 900 });
    const p = await ctx.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => m.type() === 'error' && errors.push(m.text()));   // CSP 위반도 여기로 온다
    const ev = f => p.evaluate(f), shot = k => p.screenshot({ path: `${SHOTS}${name}-${k}.png` });
    await p.goto('http://127.0.0.1:8765/');
    await p.waitForSelector('[data-pet]', { timeout: 5000 }).catch(() => { throw new Error(`${name}: 첫 화면이 안 뜸 ${errors.join(' | ')}`); });

    await p.click(`[data-pet=${pet}]`); await p.click('[data-start]');
    if (width < 900) await p.click('#dock [data-v=news]');
    const solve = async bad => {
      const z = await ev(() => { const q = quizOf(st.q); return { a: q.answer, n: q.options.length }; });
      expect(await p.isDisabled('[data-check]'), `${name}: 답을 고르기 전에는 정답 확인을 못 누른다`);
      const a = !bad ? z.a : z.a.length > 1 ? [...z.a].reverse() : [(z.a[0] + 1) % z.n];
      for (const o of a) await p.click(`[data-o="${o}"]`);
    };
    for (let i = 0; i < 3; i++) {
      await p.click('[data-quiz]');
      for (const lv of [0, 1]) {
        const bad = wrong.includes(`${i}-${lv}`);
        if (lv) await p.click('[data-hard]');
        await solve(bad); await p.click('[data-check]');
        const ok = await ev(() => st.done);
        if (ok === bad) expect(false, `${name}: ${i}-${lv} 채점이 틀림`);
        if (i === 0 && lv === 0) await shot('quiz');
      }
      await p.click('[data-next]');
    }
    const end = await ev(() => [state.coin, state.day.wrong.length, state.day.bonus]);
    expect(end[1] === wrong.length, `${name}: 틀린 문제 ${wrong.length}개가 다시 풀기에 들어감`);
    expect(end[2] === !wrong.some(w => w.endsWith('-0')), `${name}: 기본 문제를 다 맞혔을 때만 보너스`);
    await shot('end');

    // 새로고침해도 코인이 그대로이고, 같은 문제로 코인을 두 번 받을 수 없다
    await p.reload(); await p.waitForTimeout(500);
    expect(await ev(() => state.coin) === end[0], `${name}: 새로고침 뒤에도 코인 ${end[0]} 유지`);

    // 산타 모자 사기(12월에만 보인다)
    await ev(() => { state.coin = Math.max(state.coin, 300); save(); });
    if (width < 900) await p.click('#dock [data-v=shop]'); else await p.click('#dock [data-v=shop]');
    const santa = await p.$('[data-item=santa]');
    expect(!!santa === (new Date().getMonth() === 11), `${name}: 산타 모자는 12월에만 진열`);
    if (santa) {
      await santa.click(); await p.click('[data-buy]');
      expect(await ev(() => state.wear.head) === 'santa', `${name}: 산타 모자를 사면 바로 씀`);
      await p.click('[data-tab="가구"]'); await p.click('[data-item=tree]'); await p.click('[data-buy]');
      await shot('xmas');
    }
    // 조작한 저장값을 넣어도 앱이 멀쩡히 열린다
    await ev(() => localStorage.setItem('security-daily', '{"coin":"999999","pet":"<img src=x onerror=alert(1)>","wear":{"head":"__proto__"}}'));
    await p.reload(); await p.waitForTimeout(500);
    expect(await ev(() => state.coin === 0 && state.pet === null), `${name}: 조작한 저장값은 기본값으로`);
    const over = await ev(() => [document.documentElement.scrollWidth - innerWidth, panel.scrollWidth - panel.clientWidth]);
    expect(over[0] <= 0 && over[1] <= 0, `${name}: 가로 넘침 없음`);
    expect(errors.length === 0, `${name}: 콘솔 오류 없음 ${errors.join(' | ')}`);
    await ctx.close();
  }
  // 7일을 차례로 열면 사건 7개가 하나씩 나오고, 카드와 퀴즈가 모두 그려진다
  {
    const seen = new Set(), errors = [];
    for (let k = 0; k < 7; k++) {
      const ctx = await browser.newContext({ viewport: { width: 360, height: 640 } }), p = await ctx.newPage();
      p.on('pageerror', e => errors.push(e.message));
      await p.clock.setFixedTime(new Date(2027, 0, 4 + k, 9));
      await p.goto('http://127.0.0.1:8765/'); await p.click('[data-start]'); await p.click('#dock [data-v=news]');
      seen.add(await p.evaluate(() => CASE.name));
      expect(await p.evaluate(() => HEADS.length === 0), `${k + 1}일째: 낡은 소식은 숨김`);
      const over = await p.evaluate(() => CARDS.flatMap((c, i) => { state.day.at = i; st.phase = 'read'; paint(false); const o = [panel.scrollWidth - panel.clientWidth];
        c.quiz.forEach((_, lv) => { st.phase = 'quiz'; st.lv = lv; startQuiz([i, lv]); paint(false); o.push(panel.scrollWidth - panel.clientWidth); }); return o; }));
      expect(over.every(x => x <= 0), `${k + 1}일째: 가로 넘침 없음`);
      await ctx.close();
    }
    expect(seen.size === 7 && !errors.length, `일주일 동안 서로 다른 사건 7개 (${[...seen].join(', ')}) ${errors.join(' | ')}`);
  }
  // 자바스크립트를 끈 사람도 뉴스와 원문 링크는 볼 수 있다
  const ctx = await browser.newContext({ javaScriptEnabled: false }), p = await ctx.newPage();
  await p.goto('http://127.0.0.1:8765/');
  const links = await p.$$eval('#plain a', a => a.filter(x => x.textContent === '원문 보기' && x.href.startsWith('https://')).length);
  expect(links === 21, `JS 없이도 원문 보기 링크 21개 (${links})`);
  await ctx.close();
} finally {
  await browser.close(); server.kill();
}
console.log(failed ? `${failed}개 실패` : '모두 통과');
process.exit(failed ? 1 : 0);
