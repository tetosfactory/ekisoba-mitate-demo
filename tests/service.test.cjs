'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({});
for (const name of ['kitchen.js', 'service.js', 'gacha.js', 'tutorial.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', name), 'utf8'), context);
}
const { LEAVE_SECONDS, drawGacha, GACHA, LIMITED_ITEMS, Service, PracticeService, beginDay, freshDay, nextDay, kneadingRange, reputationRank, GOAL, GUESTS, ROUTES, DIFFICULTIES, QUALITY } =
  vm.runInContext('({LEAVE_SECONDS,drawGacha,GACHA,LIMITED_ITEMS,Service,PracticeService,beginDay,freshDay,nextDay,kneadingRange,reputationRank,GOAL,GUESTS,ROUTES,DIFFICULTIES,QUALITY})', context);

function open({ quality = 1, day = 1, difficulty = 'normal', limited = null } = {}) {
  const state = freshDay(day, 0, difficulty);
  state.seed = 24;
  beginDay(state, quality);
  if (limited) state.limited = { key: limited, left: 5 };
  const service = new Service(state);
  service.queue = [];
  service.catAt = Infinity;
  service.special = null;
  return service;
}

function guest(service, person, seat = 0, route = 0, flexible = true) {
  service.addGuest({ person, route, flexible }, seat);
  return service.seats[seat];
}

function cook(service, order, { perfect = false, spicy = false } = {}) {
  if (service.card) service.dismissCard();
  service.boil(order.noodle);
  const boilTime = QUALITY[service.s.quality].boil;
  service.tick(perfect ? boilTime * .8 : boilTime + .1);
  service.drain(order.noodle);
  service.ingredient('dashi', order.dashi);
  if (order.menu !== 'plain') service.ingredient('topping', order.menu);
  if (service.refill) service.tick(service.refill.left);
  if (order.extra) service.ingredient('topping', order.extra);
  if (order.negi !== 'normal') service.ingredient('negiLevel', order.negi);
  if (order.chili !== 'normal' || spicy) service.ingredient('togarashiLevel', spicy ? 'mashi' : order.chili);
}

test('initial prep changes portions and boiling time', () => {
  const low = open({ quality: 0 }), high = open({ quality: 2 });
  assert.ok(high.s.stock.noodle > low.s.stock.noodle);
  for (const service of [low, high]) {
    service.boil('nihachi');
    service.tick(2.3);
  }
  assert.ok(high.pots.nihachi.perfect);
  assert.ok(low.pots.nihachi.progress < 70);
});

test('three route dials use each difficulty multiplier and all guests on a train leave together', () => {
  for (const [difficulty, multiplier] of [['easy', 10], ['relaxed', 5], ['normal', 2.5], ['hard', 2]]) {
    assert.equal(DIFFICULTIES[difficulty].wait, multiplier);
    const service = open({ difficulty });
    const a = guest(service, 'misaki', 0, 2);
    service.tick(2);
    const b = guest(service, 'aoi', 1, 2);
    guest(service, 'ryo', 2, 0);
    const departure = ROUTES[2].first * multiplier;
    assert.equal(a.deadline, departure);
    assert.equal(a.deadline, b.deadline);
    service.tick(departure - 2);
    // 乗り遅れた2人は結果を席に出してから立つ。
    assert.ok(service.seats[0].leaving && service.seats[1].leaving);
    assert.deepEqual([service.seats[0].result.top, service.seats[0].result.main], [ROUTES[2].destination + '行きが発車', '乗り遅れ']);
    assert.ok(service.seats[2] && !service.seats[2].leaving);
    assert.equal(service.s.missed, 2);
    assert.equal(service.departures[2].end, departure);
    service.tick(1.5);
    const next = guest(service, 'naoki', 0, 2);
    assert.ok(next.deadline > departure);
    assert.equal(next.deadline, service.departures[2].end);
  }
});

test('separate bowls preserve their contents; the chosen bowl is served to the chosen seat', () => {
  const service = open();
  guest(service, 'misaki', 0);
  const target = guest(service, 'naoki', 2);
  service.ingredient('dashi', 'kombu');
  service.adjustSpice(0, 'negiLevel', 'nashi');
  service.adjustSpice(0, 'negiLevel', 'nashi');
  assert.equal(service.bowl.negiLevel, 'normal');
  service.chooseBowl(1);
  cook(service, target);
  service.serve(2);
  assert.equal(service.s.served, 1);
  // 提供したお客さんは「ごちそうさま／＋円」を出したまま少し残り、そのあと席を立つ。
  assert.deepEqual([service.seats[2].result.top, service.seats[2].result.main], ['ごちそうさま', '＋400円']);
  service.serve(2);
  assert.equal(service.s.served, 1);
  service.tick(LEAVE_SECONDS);
  assert.equal(service.seats[2], null);
  assert.ok(service.seats[0]);
  assert.equal(service.bowls[0].dashi, 'kombu');
  assert.ok(service.bowls[1].empty);
  service.discard(0);
  assert.equal(service.s.sales, 350);
});

test('sold-out guests can stay, change their orders or leave while stock can be replenished', () => {
  const service = open();
  service.s.stock.tempura = 0;
  const flexible = guest(service, 'makoto');
  guest(service, 'nao', 1, 0, false);
  assert.equal(flexible.menu, 'tempura');
  service.offerPlain(0);
  assert.equal(flexible.menu, 'plain');
  service.offerPlain(1);
  assert.equal(service.seats[1].result.top, '売り切れ');
  service.boil('juwari');
  service.startRefill('tempura');
  service.ingredient('dashi', 'kombu');
  service.tick(2);
  assert.equal(service.bowl.dashi, null);
  assert.ok(service.pots.juwari.progress > 0);
  service.tick(.51);
  assert.equal(service.s.stock.tempura, 3);
});

test('a live kneading session advances clocks, can finish after a departure, and awards stock only once', () => {
  const service = open({ difficulty: 'hard' });
  guest(service, 'misaki', 0, 2);
  service.tick(16);
  service.boil('nihachi');
  assert.equal(service.startKneading(), true);
  const stock = service.s.stock.noodle;
  assert.equal(service.startKneading(), false);
  service.tick(6);
  assert.equal(service.time, 22);
  assert.equal(service.seats[0].result.main, '乗り遅れ');
  assert.equal(service.pots.nihachi.progress, 100);
  assert.equal(service.finished, false);
  service.finishKneading(2);
  service.finishKneading(2);
  assert.equal(service.s.stock.noodle, stock + 8);
  assert.equal(service.s.quality, 1);
  assert.equal(service.finished, false);
  service.tick(LEAVE_SECONDS);
  assert.equal(service.finished, true);
  assert.equal(service.startKneading(), true);
  service.finishKneading();
  assert.equal(service.s.stock.noodle, stock + 8);
});

test('event cards wait behind active kneading then stop the route clocks', () => {
  const service = open();
  assert.equal(service.startKneading(), true);
  guest(service, 'rabbit');
  service.tick(2);
  assert.equal(service.time, 2);
  assert.equal(service.card.title, '月見の白兎');
  service.finishKneading(1);
  service.tick(50);
  assert.equal(service.time, 2);
  service.dismissCard();
  service.ingredient('topping', 'egg');
  service.catAt = 0;
  service.tick(.1);
  assert.equal(service.card.face, 13);
  assert.equal(service.bowl.toppings.length, 0);
  service.tick(50);
  assert.equal(service.time, 2.1);
});

test('both named bosses retain their recipes and their checkout routes', () => {
  for (const [person, noodle, dashi, menu] of [
    ['rabbit', 'juwari', 'katsuo', 'egg'], ['ageha', 'nihachi', 'kombu', 'croquette']
  ]) {
    const service = open();
    const order = guest(service, person);
    assert.deepEqual([order.noodle, order.dashi, order.menu], [noodle, dashi, menu]);
    assert.equal(service.card.sound, person + '-arrival');
    service.dismissCard();
    service.queue = [{ person, route: 1, at: 0 }];
    service.tick(.1);
    assert.equal(service.seats.filter(Boolean).length, 1);
    cook(service, order);
    service.serve(0);
    assert.ok(order.escaping);
    for (let i = 0; i < 4; i++) service.catchGuest(0);
    assert.equal(service.s.sales, 0);
    service.catchGuest(0);
    assert.equal(service.s.sales, GUESTS[person].price + 50);
  }
  for (const mode of ['perfect', 'spicy', 'escape']) {
    const service = open();
    const order = guest(service, 'rabbit');
    cook(service, order, { perfect: mode === 'perfect', spicy: mode === 'spicy' });
    service.serve(0);
    if (mode === 'escape') {
      service.tick(10);
      assert.equal(service.s.sales, 0);
      assert.equal(service.s.missed, 1);
    } else {
      // ジャスト湯切りは代金＋200円。唐辛子撃退は代金なしで評判＋8。
      assert.equal(service.s.sales, mode === 'perfect' ? 750 : 0);
      assert.equal(service.s.rep, 25 + (mode === 'perfect' ? 4 : 8));
      assert.equal(service.s.served, 1);
    }
    assert.equal(service.card?.variant, mode === 'perfect' ? 'satisfied' : undefined);
  }
});

test('both perfect bowls get a character-specific cut-in, including the last sale of the game', () => {
  for (const [person, quote] of [['rabbit', '……うまかったぜ。'], ['ageha', '美味しかったわよ。']]) {
    const service = open();
    const order = guest(service, person);
    cook(service, order, { perfect: true });
    service.s.total = GOAL - 100;
    service.serve(0);
    assert.equal(service.s.phase, 'clear');
    assert.deepEqual([service.card.variant, service.card.face, service.card.copy],
      ['satisfied', GUESTS[person].face, '「' + quote + '」']);
    assert.equal(service.finished, false);
    service.dismissCard();
    assert.equal(service.seats[0].result.top, 'ジャスト湯切り！');
    assert.equal(service.finished, false);
    service.tick(LEAVE_SECONDS);
    assert.equal(service.finished, true);
  }
});

test('all twelve new guests can arrive, three have a usual order, and checkpoints reproduce the shift', () => {
  const seen = new Set();
  const regulars = new Set();
  for (let day = 1; day <= 3; day++) {
    for (let shift = 0; shift < 3; shift++) {
      const state = freshDay(day, 0, 'easy');
      beginDay(state, 1);
      state.shift = shift;
      if (day > 1) state.regulars = ['misaki', 'yuto', 'saori'];
      const a = new Service(state), b = new Service(JSON.parse(JSON.stringify(state)));
      assert.deepEqual(a.queue, b.queue);
      assert.equal(a.wait, 10);
      for (const entry of a.queue) {
        if (GUESTS[entry.person].boss) continue;
        seen.add(entry.person);
        a.addGuest(entry, 0);
        if (a.seats[0].usual) regulars.add(entry.person);
        if (day === 1) assert.equal(a.seats[0].usual, false);
      }
    }
  }
  assert.equal(seen.size, 12);
  assert.equal(regulars.size, 3);
  const oldSave = freshDay();
  delete oldSave.difficulty;
  assert.equal(new Service(oldSave).wait, 2.5);
});

test('reputation thresholds control the title, how often guests arrive, and how many sit down', () => {
  assert.deepEqual([0, 29, 30, 59, 60, 89, 90, 100].map(value => reputationRank(value).name),
    ['無名店', '無名店', '評判店', '評判店', '行列店', '行列店', '名物店', '名物店']);
  for (const [reputation, count] of [[25, 1], [40, 2], [70, 3], [95, 3]]) {
    const service = open();
    service.s.rep = reputation;
    service.queue = ['naoki', 'aoi', 'ryo'].map(person => ({ person, route: 0, at: 0 }));
    service.tick(0);
    assert.equal(service.seats.filter(Boolean).length, 1);
    for (let i = 0; i < 6; i++) service.tick(1);
    assert.equal(service.seats.filter(Boolean).length, count);
  }
});

test('light toppings and spice apply immediately; tempura and croquette fry first; refills lock the kitchen', () => {
  const fried = open();
  for (const key of ['tempura', 'croquette']) {
    fried.chooseBowl(key === 'tempura' ? 1 : 2);
    const before = fried.s.stock[key];
    fried.ingredient('topping', key);
    assert.equal(fried.s.stock[key], before - 1);
    assert.equal(fried.bowl.toppings.length, 0);
    assert.equal(fried.handsFree, false);
    assert.equal(fried.refill.left, 1.5);
    fried.ingredient('dashi', 'katsuo');
    assert.equal(fried.bowl.dashi, null);
    const time = fried.time;
    fried.tick(1.5);
    assert.equal(fried.time, time + 1.5);
    assert.equal(fried.bowl.toppings.join(), key);
    assert.equal(fried.handsFree, true);
  }
  const service = open();
  const stock = service.s.stock.egg;
  service.boil('nihachi');
  service.ingredient('topping', 'egg');
  assert.equal(service.s.stock.egg, stock - 1);
  assert.equal(service.bowl.toppings[0], 'egg');
  assert.equal(service.handsFree, true);
  service.adjustSpice(0, 'negiLevel', 'nashi');
  service.adjustSpice(0, 'togarashiLevel', 'mashi');
  assert.equal(service.bowl.negiLevel, 'nashi');
  assert.equal(service.bowl.togarashiLevel, 'mashi');
  assert.equal(service.time, 0);
  service.startRefill('tempura');
  service.ingredient('dashi', 'kombu');
  service.chooseBowl(1);
  assert.equal(service.refill.left, 2.5);
  assert.equal(service.bowl.dashi, null);
  assert.equal(service.selected, 0);
  service.tick(2.5);
  assert.equal(service.refill, null);
  assert.equal(service.time, 2.5);
  assert.equal(service.s.stock.tempura, 2 + 3);
});

test('draining before the green zone throws the noodles away; the green zone is a just drain', () => {
  const service = open();
  const boil = QUALITY[service.s.quality].boil;
  service.boil('nihachi');
  const stock = service.s.stock.noodle;
  service.tick(boil * .5);
  service.drain('nihachi');
  assert.equal(service.pots.nihachi.state, 'boiling');
  assert.equal(service.bowl.noodle, null);
  service.tick(boil * .15);
  service.drain('nihachi');
  assert.equal(service.bowl.noodle, null);
  assert.equal(service.pots.nihachi.state, 'idle');
  assert.equal(service.s.stock.noodle, stock);
  assert.ok(service.line.includes('早すぎ'));
  service.boil('nihachi');
  service.tick(boil * .8);
  service.drain('nihachi');
  assert.equal(service.bowl.noodle, 'nihachi');
  assert.equal(service.bowl.isPerfectCooked, true);
});

test('special guests appear only at a famous shop, once per day; the photographer arrives near departure', () => {
  const service = open();
  service.s.rep = 89;
  service.special = 'photographer';
  service.tick(14.5);
  assert.equal(service.s.specialVisit, null);
  service.s.rep = 90;
  service.tick(0);
  const order = service.seats[0];
  assert.equal(order.person, 'photographer');
  assert.equal(order.deadline - service.time, 8);
  service.tick(1);
  assert.equal(service.seats.filter(Boolean).length, 1);
  const reloaded = new Service(JSON.parse(JSON.stringify(service.s)));
  reloaded.special = 'master';
  reloaded.time = 7;
  assert.equal(reloaded.specialArrival(), null);
});

test('all guest rewards apply the next day, only the storyteller becomes a permanent regular', () => {
  const cases = [
    ['reporter', 1, false, 'reporter'], ['gourmet', 1, false, 'gourmet'],
    ['master', 1, true, null], ['master', 2, false, null], ['master', 2, true, 'master'],
    ['photographer', 1, false, 'photographer'], ['rakugo', 1, false, 'rakugo']
  ];
  for (const [person, quality, perfect, award] of cases) {
    const service = open({ quality });
    service.addGuest({ person, route: 0, special: true }, 0);
    cook(service, service.seats[0], { perfect });
    service.serve(0);
    assert.equal(service.s.specialResult, award);
    const tomorrow = nextDay(service.s);
    assert.equal(tomorrow.rep, service.s.rep);
    assert.equal(tomorrow.todayBonus, award === 'rakugo' ? null : award);
    assert.equal(tomorrow.specialVisit, null);
    assert.equal(tomorrow.rakugoRegular, award === 'rakugo');
    assert.equal(nextDay(tomorrow).todayBonus, null);
    assert.equal(nextDay(tomorrow).rakugoRegular, award === 'rakugo');
  }
  const today = open().s;
  today.shift = 1;
  today.rep = 100;
  const count = new Service(today).queue.length;
  for (const [bonus, extra] of [['reporter', 1], ['photographer', 2]]) {
    assert.equal(new Service({ ...today, todayBonus: bonus }).queue.length, count + extra);
  }
  const tipped = open();
  tipped.s.todayBonus = 'gourmet';
  tipped.addGuest({ person: 'naoki', route: 0, detailed: true }, 0);
  assert.deepEqual([tipped.seats[0].negi, tipped.seats[0].chili], ['nashi', 'mashi']);
  cook(tipped, tipped.seats[0]);
  tipped.serve(0);
  assert.equal(tipped.s.sales, 480);
  assert.ok(kneadingRange({ todayBonus: 'master' })[0] < kneadingRange(today)[0]);
  const regular = new Service({ ...today, rakugoRegular: true });
  regular.addGuest(regular.queue.find(entry => entry.person === 'rakugo'), 0);
  assert.equal(regular.seats[0].usual, true);
});

test('the tutorial uses matching train timers and ends after three deliveries via either checkout path', () => {
  for (const perfect of [true, false]) {
    const practice = freshDay(1, 0, 'hard');
    beginDay(practice, 1);
    const service = new PracticeService(practice);
    for (const [index, person] of ['naoki', 'misaki', 'rabbit'].entries()) {
      const order = service.seats[0];
      assert.equal(order.person, person);
      assert.equal(order.deadline, service.departures[order.route].end);
      assert.ok(service.card.paragraphs.some(text => text.includes(ROUTES[order.route].destination + '行き')));
      assert.equal(service.card.practiceBriefing, true);
      const time = service.time;
      service.tick(2);
      assert.equal(service.time, time);
      if (index === 2) assert.ok(service.card.paragraphs.some(text => text.includes('「お会計！」を5回')));
      cook(service, order, { perfect });
      service.serve(0);
      if (index < 2) assert.equal(practice.served, index + 1);
      else if (perfect) {
        assert.equal(practice.served, 3);
        assert.equal(service.card.variant, 'satisfied');
        service.dismissCard();
      } else {
        assert.ok(order.escaping);
        assert.equal(practice.served, 2);
        for (let tap = 0; tap < 5; tap++) service.catchGuest(0);
        assert.equal(practice.served, 3);
      }
      service.tick(LEAVE_SECONDS);
    }
    assert.equal(service.finished, true);
  }
});

test('a missed train retries the tutorial order with a fresh deadline and no progress award', () => {
  const practice = freshDay();
  beginDay(practice, 1);
  const service = new PracticeService(practice);
  const first = service.seats[0];
  service.dismissCard();
  service.tick(first.deadline);
  assert.ok(service.seats[0].leaving);
  service.tick(LEAVE_SECONDS);
  assert.equal(practice.served, 0);
  assert.equal(service.seats[0].person, first.person);
  assert.ok(service.seats[0].deadline > service.time);
  assert.ok(service.card.paragraphs[0].includes('もう一度'));
});

test('representative normal play reaches the target in 3–5 days', () => {
  for (const seed of [12, 325, 7200]) {
    let state = freshDay();
    let total = 0;
    while (state.day <= 6) {
      state.seed = seed + state.day;
      beginDay(state, 1);
      for (state.shift = 0; state.shift < 3 && state.phase !== 'clear'; state.shift++) {
        const service = new Service(state);
        let steps = 0, target = null, prepStarted = 0;
        while (!service.finished && state.phase !== 'clear' && steps++ < 2400) {
          service.tick(.1);
          if (service.kneading && service.time - prepStarted >= 6) service.finishKneading(1);
          if (service.card && !service.kneading) service.dismissCard();
          if (!service.handsFree || steps % 8) continue;
          const active = service.seats.filter(order => order && !order.leaving).sort((a, b) => a.deadline - b.deadline);
          const escaping = active.find(order => order.escaping);
          if (escaping) {
            service.catchGuest(escaping.seat);
            continue;
          }
          if (!active.includes(target)) target = active[0];
          if (!target) continue;
          const bowl = service.bowl, pot = service.pots[target.noodle];
          if (!bowl.empty && bowl.dashi && (bowl.dashi !== target.dashi ||
            (bowl.toppings.length && !bowl.toppings.includes(target.menu)))) service.discard(service.selected);
          else if (!bowl.noodle && pot.state === 'idle') {
            if (state.stock.noodle) service.boil(target.noodle);
            else if (service.startKneading()) prepStarted = service.time;
          } else if (!bowl.dashi) service.ingredient('dashi', target.dashi);
          else if (target.menu !== 'plain' && !bowl.toppings.length) {
            if (state.stock[target.menu]) service.ingredient('topping', target.menu);
            else service.startRefill(target.menu);
          } else if (bowl.negiLevel !== target.negi) service.ingredient('negiLevel', target.negi);
          else if (bowl.togarashiLevel !== target.chili) service.ingredient('togarashiLevel', target.chili);
          else if (!bowl.noodle && pot.progress >= 70) service.drain(target.noodle);
          else if (bowl.noodle) service.serve(target.seat);
        }
        assert.ok(steps < 2400);
      }
      total = state.total + state.sales;
      if (total >= GOAL) break;
      state = nextDay(state);
    }
    assert.ok(state.day >= 3 && state.day <= 5, 'seed ' + seed + ' took ' + state.day + ' days, sales ' + total);
    console.log('seed ' + seed + ': ' + state.day + ' days / ' + total + ' yen');
  }
});

test('the stock gacha draws by the configured rates, repeats for the same day and lasts one day', () => {
  const counts = { normal: 0, rare: 0, super: 0 };
  for (let seed = 1; seed <= 20000; seed++) counts[LIMITED_ITEMS[drawGacha(seed)].rarity]++;
  assert.ok(Math.abs(counts.normal / 20000 - .70) < .02, JSON.stringify(counts));
  assert.ok(Math.abs(counts.rare / 20000 - .25) < .02, JSON.stringify(counts));
  assert.ok(Math.abs(counts.super / 20000 - .05) < .01, JSON.stringify(counts));
  assert.equal(drawGacha(42), drawGacha(42));
  const today = freshDay();
  today.gachaPull = drawGacha(today.seed);
  const tomorrow = nextDay(today);
  assert.equal(tomorrow.limited.key, today.gachaPull);
  assert.equal(tomorrow.limited.left, GACHA.servings);
  assert.equal(tomorrow.gachaPull, null);
  assert.equal(nextDay(tomorrow).limited, null);
});

test('a limited topping becomes a seeker dish or a second topping, pays its bonus and +6 reputation', () => {
  const service = open({ limited: 'sansai' });
  const seeker = guest(service, 'naoki', 0, 0);
  assert.equal(seeker.menu, 'plain');
  seeker.limited = null;
  service.seats[0] = null;
  service.addGuest({ person: 'naoki', route: 0, flexible: true, limited: 'seek' }, 0);
  const order = service.seats[0];
  assert.equal(order.dishName, '山菜そば');
  assert.equal(order.extra, 'sansai');
  cook(service, order);
  service.serve(0);
  assert.equal(service.s.sales, 350 + 50 + 50);
  assert.equal(service.s.rep, 25 + 6);
  assert.equal(service.limited.left, 4);

  service.addGuest({ person: 'misaki', route: 0, flexible: true, limited: 'add' }, 1);
  const addOn = service.seats[1];
  assert.equal(addOn.menu, 'egg');
  assert.equal(addOn.extra, 'sansai');
  service.chooseBowl(1);
  service.ingredient('topping', 'egg');
  service.ingredient('topping', 'tanuki');
  assert.equal(service.bowl.toppings.join(), 'egg');
  assert.ok(service.line.includes('具は1つまで'));
  service.ingredient('topping', 'sansai');
  assert.equal(service.bowl.toppings.join(), 'egg,sansai');
  assert.equal(service.limited.left, 3);
});

test('a limited noodle gets its own pot and a limited broth can sell out back to the usual order', () => {
  const noodle = open({ limited: 'sarashina' });
  assert.ok(noodle.pots.sarashina);
  noodle.addGuest({ person: 'naoki', route: 0, flexible: true, limited: 'seek' }, 0);
  const order = noodle.seats[0];
  assert.equal(order.noodle, 'sarashina');
  cook(noodle, order);
  assert.equal(noodle.limited.left, 4);
  noodle.serve(0);
  assert.equal(noodle.s.sales, 350 + 300 + 50);

  const broth = open({ limited: 'kamo' });
  broth.addGuest({ person: 'akiko', route: 0, flexible: true, limited: 'add' }, 0);
  const soup = broth.seats[0];
  assert.equal(soup.dashi, 'kamo');
  broth.limited.left = 0;
  assert.equal(broth.soldOut(soup), true);
  broth.offerPlain(0);
  assert.equal(soup.dashi, 'kombu');
  assert.equal(soup.limited, null);
  assert.equal(broth.soldOut(soup), false);
  assert.equal(open().pots.sarashina, undefined);
});

test('limited days mark two seekers, never bosses, and the gourmet or master may ask for the limited item', () => {
  const state = freshDay(2);
  beginDay(state, 1);
  state.limited = { key: 'sansai', left: 5 };
  const marks = [0, 1, 2].map(shift => {
    state.shift = shift;
    return new Service(state).queue;
  });
  assert.equal(marks.flat().filter(entry => entry.limited === 'seek').length, 2);
  assert.ok(marks.flat().every(entry => !(GUESTS[entry.person].boss && entry.limited)));
  vm.runInContext('GACHA.specialRate = 1', context);
  const service = open({ limited: 'sansai' });
  service.addGuest({ person: 'gourmet', route: 0, special: true }, 0);
  assert.equal(service.seats[0].extra, 'sansai');
  vm.runInContext('GACHA.specialRate = .5', context);
});

test('reaching the goal with other guests still seated lets the served guest leave, then the stage is cleared', () => {
  const service = open();
  const served = guest(service, 'naoki', 0);
  guest(service, 'misaki', 1);
  cook(service, served);
  service.s.total = GOAL - 100;
  service.serve(0);
  assert.equal(service.s.phase, 'clear');
  assert.ok(service.seats[0].leaving);
  service.tick(LEAVE_SECONDS);
  // 画面はこの状態（席を立つ途中の客がいない）で「第1ステージ クリア」へ進む。
  assert.equal(service.seats[0], null);
  assert.ok(!service.seats.some(order => order?.leaving));
  assert.ok(service.seats[1]);
});

test('a regular says "the usual" only after being served once and announced as a regular', () => {
  const service = open();
  const first = guest(service, 'misaki');
  assert.equal(first.usual, false);
  cook(service, first);
  service.serve(0);
  assert.equal(service.card.kicker, '常連さん誕生');
  assert.ok(service.card.paragraphs.at(-1).includes('月見そば（二八麺・かつおだし・生卵・ネギ抜き）'));
  assert.equal(service.s.regulars.join(), 'misaki');
  service.dismissCard();
  service.tick(LEAVE_SECONDS);
  // 同じ日のうちは announce されない別の客も、普通の注文のまま。
  assert.equal(guest(service, 'yuto', 1).usual, false);
  // 翌日、美咲は「いつもの」。まだ出していない悠斗は普通の注文。
  const next = nextDay(service.s);
  beginDay(next, 1);
  const tomorrow = new Service(next);
  tomorrow.addGuest({ person: 'misaki', route: 0 }, 0);
  tomorrow.addGuest({ person: 'yuto', route: 1 }, 1);
  assert.equal(tomorrow.seats[0].usual, true);
  assert.equal(tomorrow.seats[1].usual, false);
  // 2回目以降の提供では知らせは出ない。
  cook(tomorrow, tomorrow.seats[0]);
  tomorrow.serve(0);
  assert.notEqual(tomorrow.card?.kicker, '常連さん誕生');
  // 練習では知らせを出さない。
  const practice = freshDay();
  beginDay(practice, 1);
  const tutorial = new PracticeService(practice);
  assert.equal(tutorial.noRegularEvents, true);
});
