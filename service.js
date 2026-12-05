'use strict';
const GOAL = 20000;
const REPUTATION_RANKS = [
  { min: 90, key: 'famous', name: '名物店', seats: 3, interval: .55 },
  { min: 60, key: 'queue', name: '行列店', seats: 3, interval: 2 },
  { min: 30, key: 'known', name: '評判店', seats: 2, interval: 4 },
  { min: 0, key: 'unknown', name: '無名店', seats: 1, interval: 7 }
];
const SPECIAL_EVENTS = {
  reporter: { title: '地元紙に載った！', effect: '明日は、記事を読んだお客さんが朝・昼・晩に増えます。' },
  gourmet: { title: '美食家のお墨付き！', effect: '明日は細かい注文が増え、一般のお客さんからのチップが60円増えます。' },
  master: { title: '巨匠に認められた！', effect: '明日はそばをこねる適正速度の幅が広がります。' },
  photographer: { title: 'SNSで話題に！', effect: '明日の昼は、若いお客さんや観光客が増えます。' },
  rakugo: { title: '落語家が常連になった！', effect: '明日から、そば通の落語家が昼に「いつもの」を食べに来ます。' }
};

function reputationRank(value) {
  return REPUTATION_RANKS.find(rank => value >= rank.min) || REPUTATION_RANKS.at(-1);
}
const DIFFICULTIES = {
  easy: { name: '簡単', wait: 10 },
  normal: { name: '普通', wait: 3 },
  hard: { name: '難しい', wait: 2 }
};
const ROUTES = [
  { line: '中央線', destination: '星川', first: 27, interval: 21 },
  { line: '海岸線', destination: '青凪', first: 15, interval: 18 },
  { line: '環状線', destination: '東町', first: 9, interval: 12 }
];
const DEPARTED_NOTICE = 1.4;
const SHIFTS = [
  { name: '朝', title: '通勤ラッシュ', line: '通勤電車が到着しました。' },
  { name: '昼', title: '観光列車の到着', line: '観光列車のお客さんが到着しました。' },
  { name: '晩', title: '終電前のひと仕事', line: '帰宅途中のお客さんが到着しました。' }
];
const NOODLES = { nihachi: '二八', juwari: '十割' };
const DASHI = { katsuo: 'かつお', niboshi: '煮干し', kombu: 'こんぶ' };
const LEVEL = { normal: '普通', mashi: '増し', nashi: '抜き' };
const MENU = {
  plain: { name: 'かけ', price: 350 },
  tanuki: { name: 'たぬき', topping: '揚げ玉', price: 380 },
  egg: { name: '月見', topping: '生卵', price: 400 },
  croquette: { name: 'コロッケ', topping: 'コロッケ', price: 450 },
  tempura: { name: '天ぷら', topping: '海老天', price: 500 }
};
const QUALITY = [
  { name: 'イマイチ', noodle: 7, boil: 3.8, refill: 4 },
  { name: '普通', noodle: 9, boil: 3.5, refill: 6 },
  { name: '上出来', noodle: 11, boil: 2.9, refill: 8 }
];
const REFILLS = {
  tempura: { label: '天ぷらを揚げる', amount: 3, seconds: 2.5 },
  egg: { label: '卵を補充', amount: 3, seconds: 2 },
  tanuki: { label: '揚げ玉を補充', amount: 3, seconds: 2 },
  croquette: { label: 'コロッケを揚げる', amount: 3, seconds: 3 }
};
const TOPPING_TIMES = { tanuki: .3, egg: .45, croquette: .55, tempura: .65 };
const GUESTS = {
  misaki: { name: 'OLの美咲', image: '01-misaki', menu: 'egg', negi: 'nashi', regular: true, hello: '月見をひとつ、ネギ抜きで。', thanks: '朝からあったまる。行ってきます！', late: 'あっ、もう発車だ！' },
  naoki: { name: '駅員の直樹', image: '02-naoki', menu: 'plain', hello: '休憩中に、かけを一杯。', thanks: 'ごちそうさま。仕事に戻ります！', late: 'そろそろ持ち場に戻ります。' },
  aoi: { name: '高校生の葵', image: '03-aoi', menu: 'tanuki', hello: 'たぬき、お願いします！', thanks: 'おいしかった！ また寄ります。', late: '乗り遅れちゃう！' },
  ryo: { name: '配達員の亮', image: '04-ryo', menu: 'tanuki', negi: 'mashi', hello: 'たぬきにネギ多めで頼みます！', thanks: 'よし、次の配達へ！', late: '次の配達が待ってる！' },
  makoto: { name: '写真家の真琴', image: '05-makoto', menu: 'tempura', noodle: 'juwari', hello: '天ぷらと十割、いい組み合わせですね。', thanks: 'この一杯、写真に撮っておけばよかった。', late: '次の撮影に向かわないと。' },
  nao: { name: '観光客の奈緒', image: '06-nao', menu: 'tempura', dashi: 'niboshi', hello: '乗り換えの前に、天ぷらそばを！', thanks: '旅先でいいお店を見つけました。', late: 'あっ、乗り換えの電車！' },
  yuto: { name: '大学生の悠斗', image: '07-yuto', menu: 'croquette', regular: true, hello: 'コロッケそば、ください！', thanks: '次の授業もがんばれそう。', late: '講義に間に合わなくなる！' },
  akiko: { name: '添乗員の明子', image: '08-akiko', menu: 'plain', dashi: 'kombu', hello: '皆さんは先にホームへ。私はかけを。', thanks: 'ほっとしました。ありがとう。', late: '皆さん、出発しましょう！' },
  saori: { name: '看護師の沙織', image: '09-saori', menu: 'plain', chili: 'mashi', regular: true, hello: 'かけを唐辛子増しでお願いします。', thanks: '今日の疲れがとれました。', late: '終電に乗らなきゃ。' },
  toru: { name: '整備士の徹', image: '10-toru', menu: 'croquette', hello: 'コロッケを一つのせてくれるかい？', thanks: '揚げたて、うまかったよ。', late: 'おっと、電車が出ちまう。' },
  tomoya: { name: '営業の智也', image: '11-tomoya', menu: 'egg', chili: 'nashi', hello: '唐辛子抜きの月見でお願いします。', thanks: 'これでゆっくり帰れます。', late: '帰りの便、これが最後か！' },
  chihiro: { name: '書店員の千尋', image: '12-chihiro', menu: 'tanuki', dashi: 'niboshi', hello: '煮干しだしのたぬき、ありますか？', thanks: '続きは電車で読もうっと。', late: 'あ、電車が来てたんだ。' },
  rabbit: { name: '月見の白兎', face: 0, menu: 'egg', noodle: 'juwari', boss: true, price: 500,
    hello: '……いつもの、かつお十割の月見だ。', thanks: '……この一杯、参った。', late: '……発車か。',
    arrivalCue: 'rabbit-arrival', perfectQuote: '……うまかったぜ。' },
  ageha: { name: 'コロッケの揚羽', face: 1, menu: 'croquette', dashi: 'kombu', boss: true, price: 600,
    hello: 'コロッケはね、サクサクじゃないと意味がないの。', thanks: 'いい揚げ加減。私の負けよ。', late: 'あら、もう出発ね。',
    arrivalCue: 'ageha-arrival', perfectQuote: '美味しかったわよ。' },
  reporter: { name: '旅客の佐伯', specialFace: 0, menu: 'plain', dashi: 'niboshi',
    hello: '煮干しだしのかけ、お願いします。', thanks: 'ごちそうさまです。ちょっとメモを失礼。', late: 'そろそろ乗る時間ですね。' },
  gourmet: { name: '美食家の紳士', specialFace: 1, menu: 'tempura', dashi: 'kombu', noodle: 'juwari', negi: 'nashi', chili: 'mashi',
    hello: '薬味の加減まで、注文どおりに。', thanks: '注文どおり。実にいい一杯です。', late: '今度ゆっくり寄りましょう。' },
  master: { name: 'そば店の巨匠', specialFace: 2, menu: 'plain', noodle: 'juwari',
    hello: '上出来の生地を、ジャスト湯切りで頼むよ。', thanks: '麺の仕上がり、よく分かったよ。', late: 'そろそろ行かねばな。' },
  photographer: { name: '鉄道写真家', specialFace: 3, menu: 'plain',
    hello: '次の電車を撮りたいので、かけを急ぎで！', thanks: '間に合った！ また撮りに来ます。', late: '発車だ！ カメラ持って行かなきゃ。' },
  rakugo: { name: 'そば通の落語家', specialFace: 4, menu: 'tanuki',
    hello: 'たぬきをひとつ。そばが来るまで一席どうです？', thanks: 'こりゃうまい。また寄らせてもらうよ。', late: '続きは次回ということで！' }
};

function difficultyKey(key) {
  return Object.hasOwn(DIFFICULTIES, key) ? key : 'normal';
}

function freshDay(day = 1, total = 0, difficulty = 'normal') {
  return { version: 1, phase: 'prep', difficulty, day, total, shift: 0, quality: 1, stock: {},
    sales: 0, served: 0, missed: 0, rep: 25, seed: Math.floor(Math.random() * 0x7fffffff),
    specialVisit: null, specialResult: null, todayBonus: null, rakugoRegular: false };
}

function nextDay(state) {
  const next = freshDay(state.day + 1, state.total + state.sales, state.difficulty);
  next.rep = state.rep;
  next.rakugoRegular = state.rakugoRegular || state.specialResult === 'rakugo';
  next.todayBonus = state.specialResult === 'rakugo' ? null : state.specialResult;
  return next;
}

function kneadingRange(state) {
  return state.todayBonus === 'master' ? [1.65, 8.5] : [2.2, 7.5];
}

function beginDay(state, quality) {
  state.quality = quality;
  state.stock = { noodle: QUALITY[quality].noodle, tanuki: 3, egg: 3, tempura: 2, croquette: 2 };
  state.phase = 'shift';
}

function randomFrom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function arrivals(state, rng) {
  const { shift, day, todayBonus } = state;
  const pick = names => names[Math.floor(rng() * names.length)];
  const evening = ['toru', 'tomoya', 'chihiro'];
  const firstEvening = (day - 1) % evening.length;
  const waves = [
    [['misaki', 0], ['naoki', 1], ['ryo', 0], ['aoi', 2], [pick(['ryo', 'aoi']), 1]],
    [['makoto', 0], ['nao', 2], ['yuto', 1], ['akiko', 2], [pick(['makoto', 'yuto']), 0]],
    [['saori', 0], ['rabbit', 1], [evening[firstEvening], 2], ['ageha', 1], [evening[(firstEvening + 1) % evening.length], 0]]
  ][shift];
  const times = shift === 1 ? [0, 0, 2, 14, 18] : [0, 1.5, 8, 13, 19];
  const queue = waves.map(([person, route], index) => ({
    at: times[index], person, route, flexible: rng() < .55,
    minRep: index === 4 ? 60 : 0,
    detailed: todayBonus === 'gourmet' && !GUESTS[person].boss && index < 3
  }));
  const bonusGuest = ['misaki', 'yuto', evening[firstEvening]][shift];
  if (shift === 1) queue.push({ at: 10, person: 'nao', route: 0, flexible: true, minRep: 90 });
  if (todayBonus === 'reporter' || (todayBonus === 'photographer' && shift === 1)) {
    queue.push({ at: 7, person: bonusGuest, route: 0, flexible: true });
    if (todayBonus === 'photographer') queue.push({ at: 20, person: 'nao', route: 1, flexible: true });
  }
  if (state.rakugoRegular && shift === 1) queue.push({ at: 9, person: 'rakugo', route: 0, usual: true });
  return queue.sort((a, b) => a.at - b.at);
}

function specialCandidate(state) {
  const rng = randomFrom(state.seed ^ 0xcaf3ea61);
  const people = Object.keys(SPECIAL_EVENTS).filter(person => person !== 'rakugo' || !state.rakugoRegular);
  return rng() < .65 ? people[Math.floor(rng() * people.length)] : null;
}

class Service {
  constructor(state) {
    this.s = state;
    this.time = 0;
    this.seats = [null, null, null];
    this.bowls = [new Bowl(), new Bowl(), new Bowl()];
    this.selected = 0;
    this.wait = DIFFICULTIES[difficultyKey(state.difficulty)].wait;
    this.departures = ROUTES.map(route => ({ begin: 0, end: route.first * this.wait }));
    const rng = randomFrom(state.seed + state.shift * 71);
    this.queue = arrivals(state, rng);
    this.special = specialCandidate(state);
    this.lastArrival = -Infinity;
    this.pots = { nihachi: new NoodlePot(), juwari: new NoodlePot() };
    for (const [key, data] of Object.entries(state.pots || {})) Object.assign(this.pots[key], data);
    this.work = null;
    this.kneading = false;
    this.events = [];
    this.audioCues = [];
    this.line = SHIFTS[state.shift].line;
    this.catAt = rng() < .34 ? 6 + rng() * 12 : Infinity;
  }

  get bowl() { return this.bowls[this.selected]; }
  get card() { return this.events[0]; }
  get playable() { return this.s.phase === 'shift' && (!this.card || this.kneading); }
  get handsFree() { return this.playable && !this.work && !this.kneading; }
  get finished() {
    return !this.queue.some(entry => this.s.rep >= (entry.minRep || 0)) &&
      !this.seats.some(Boolean) && !this.work && !this.kneading && !this.card;
  }

  notify(line) { this.line = line; }
  dismissCard() { this.events.shift(); }

  addGuest(entry, seat) {
    const guest = GUESTS[entry.person];
    const order = { ...entry, seat, deadline: this.departures[entry.route].end,
      menu: guest.menu, dashi: guest.dashi || 'katsuo', noodle: guest.noodle || 'nihachi',
      negi: guest.negi || (entry.detailed ? 'nashi' : 'normal'),
      chili: guest.chili || (entry.detailed ? 'mashi' : 'normal'), clicks: 0, escaping: false,
      usual: Boolean(entry.usual || (guest.regular && this.s.day > 1)) };
    this.seats[seat] = order;
    this.lastArrival = this.time;
    if (entry.special) this.s.specialVisit = entry.person;
    this.notify(guest.name + '「' + (order.usual ? 'いつもの、お願い！' : guest.hello) + '」');
    if (guest.boss) {
      this.events.push({ order, face: guest.face, title: guest.name, kicker: '無銭師 来店',
        copy: guest.hello, sound: guest.arrivalCue });
    }
  }

  hasNoodles(order) {
    return this.s.stock.noodle || this.pots[order.noodle].state !== 'idle' ||
      this.bowls.some(bowl => bowl.noodle === order.noodle);
  }

  soldOut(order) {
    return !this.hasNoodles(order) || (order.menu !== 'plain' && !this.s.stock[order.menu] &&
      !this.bowls.some(bowl => bowl.toppings.includes(order.menu)));
  }

  offerPlain(seat) {
    const order = this.seats[seat];
    if (!this.handsFree || !order || order.escaping || !this.soldOut(order)) return;
    if (order.flexible && !GUESTS[order.person].boss && order.menu !== 'plain' && this.hasNoodles(order)) {
      order.menu = 'plain';
      order.usual = false;
      order.quote = 'じゃあ、かけそばを！';
      this.notify(GUESTS[order.person].name + '「' + order.quote + '」');
    } else {
      this.leave(order, '「売り切れか。また今度！」', 3);
      this.audioCues.push('error');
    }
  }

  leave(order, quote, penalty) {
    this.seats[order.seat] = null;
    this.events = this.events.filter(event => event.order !== order);
    this.s.missed++;
    this.s.rep = Math.max(0, this.s.rep - penalty);
    this.notify(GUESTS[order.person].name + quote);
  }

  chooseBowl(index) {
    if (this.handsFree) this.selected = index;
  }

  boil(key) {
    const pot = this.pots[key];
    if (!this.handsFree || pot.state !== 'idle') return;
    if (!this.s.stock.noodle) return this.notify('そばが売り切れです。「仕込む」で補充できます。');
    this.s.stock.noodle--;
    pot.state = 'boiling';
    this.audioCues.push('boil');
    this.notify(NOODLES[key] + 'を茹でています。');
  }

  drain(key) {
    if (!this.handsFree) return;
    const pot = this.pots[key];
    if (pot.progress < 70) return;
    if (this.bowl.noodle) return this.notify('この丼には麺が入っています。');
    this.bowl.noodle = key;
    this.bowl.isPerfectCooked = pot.perfect;
    pot.reset();
    this.audioCues.push(this.bowl.isPerfectCooked ? 'perfect' : 'drain');
    this.notify(this.bowl.isPerfectCooked ? 'ジャスト湯切り！' : '湯切りできました。');
  }

  ingredient(group, key) {
    if (!this.handsFree) return;
    const bowl = this.bowl;
    if (group === 'dashi') {
      if (bowl.dashi) return this.notify('だしが入っています。別の丼を選ぶか、破棄してください。');
      bowl.dashi = key;
    } else if (group === 'topping') {
      if (bowl.toppings.includes(key)) return;
      if (!this.s.stock[key]) return this.notify('具材が売り切れです。下の補充ボタンを使えます。');
      this.work = { type: 'topping', key, bowl, left: TOPPING_TIMES[key] };
      return;
    } else {
      this.work = { type: 'spice', group, key, bowl, left: .25 };
      return;
    }
    this.audioCues.push('place');
  }

  adjustSpice(bowl, group, key) {
    if (!this.handsFree) return;
    this.chooseBowl(bowl);
    this.ingredient(group, key);
  }

  discard(index) {
    if (!this.handsFree || this.bowls[index].empty) return;
    this.chooseBowl(index);
    this.bowl.clear();
    this.s.sales = Math.max(-this.s.total, this.s.sales - 50);
    this.audioCues.push('error');
    this.notify('丼を破棄しました（−50円）。');
  }

  startRefill(key) {
    if (!this.handsFree || !Object.hasOwn(REFILLS, key)) return;
    this.work = { type: 'refill', key, left: REFILLS[key].seconds };
    this.notify(REFILLS[key].label + '間も、発車の時計は進みます。');
  }

  startKneading() {
    if (!this.handsFree) return false;
    this.kneading = true;
    return true;
  }

  finishKneading(quality) {
    if (!this.kneading) return;
    this.kneading = false;
    const result = QUALITY[quality];
    if (!result) return;
    this.s.stock.noodle += result.refill;
    this.audioCues.push('refill');
    this.notify(result.name + '！ そばを' + result.refill + '食仕込みました。');
  }

  finishWork() {
    const { type, key, group, bowl } = this.work;
    this.work = null;
    if (type === 'refill') {
      this.s.stock[key] += REFILLS[key].amount;
      this.audioCues.push('refill');
      this.notify(REFILLS[key].label + '作業が完了しました。');
      return;
    }
    if (type === 'topping') {
      this.s.stock[key]--;
      bowl.toppings.push(key);
    } else bowl[group] = bowl[group] === key ? 'normal' : key;
    this.audioCues.push('place');
  }

  pay(order, price, reason, quote = GUESTS[order.person].thanks) {
    this.s.sales += price;
    this.s.served++;
    this.s.rep = Math.min(100, this.s.rep + 4);
    this.seats[order.seat] = null;
    this.notify(GUESTS[order.person].name + '「' + quote + '」 ' + reason + ' ＋' + price + '円');
    if (this.s.total + this.s.sales >= GOAL) this.s.phase = 'clear';
    this.audioCues.push(this.s.phase === 'clear' ? 'clear' : 'success');
  }

  serve(seat) {
    const order = this.seats[seat];
    if (!this.handsFree || !order || order.escaping) return;
    const bowl = this.bowl;
    if (!bowl.dashi || !bowl.noodle) return this.notify('選んだ丼に、だしと麺を入れましょう。');
    const guest = GUESTS[order.person];
    const price = guest.price || MENU[order.menu].price + (order.noodle === 'juwari' ? 50 : 0) + (order.chili === 'mashi' ? 20 : 0);
    const correctTopping = order.menu === 'plain' ? !bowl.toppings.length :
      bowl.toppings.length === 1 && bowl.toppings[0] === order.menu;
    const spicy = guest.boss && bowl.togarashiLevel === 'mashi';
    if (bowl.noodle !== order.noodle || bowl.dashi !== order.dashi || !correctTopping ||
        (!spicy && (bowl.negiLevel !== order.negi || bowl.togarashiLevel !== order.chili))) {
      bowl.clear();
      this.s.sales = Math.max(-this.s.total, this.s.sales - price);
      this.leave(order, '「注文と違うよ！」 作り間違い −' + price + '円', 8);
      this.audioCues.push('error');
      return;
    }
    const perfect = bowl.isPerfectCooked;
    bowl.clear();
    const bonus = 50;
    if (guest.boss && !spicy && !perfect) {
      order.escaping = true;
      order.escapeEnd = this.time + 10;
      this.audioCues.push('alert');
      return this.notify(guest.name + 'が食い逃げ！ 「お会計」を5回押そう。');
    }
    const extra = spicy ? 300 : perfect ? (guest.boss ? 200 : 150) : 0;
    const satisfied = guest.boss && perfect && !spicy;
    if (satisfied) {
      this.events.push({ face: guest.face, title: guest.name, kicker: 'ジャスト湯切り', variant: 'satisfied',
        copy: '「' + guest.perfectQuote + '」' });
    }
    if (order.special && (order.person !== 'master' || (perfect && this.s.quality === 2))) {
      this.s.specialResult = order.person;
    }
    const tip = this.s.todayBonus === 'gourmet' && !guest.boss ? 60 : 0;
    this.pay(order, price + bonus + extra + tip,
      '発車前 ＋50円' + (extra ? '・' + (spicy ? '唐辛子撃退' : '絶妙の湯切り') : '') +
        (tip ? '・チップ＋60円' : ''),
      satisfied ? guest.perfectQuote : guest.thanks);
  }

  catchGuest(seat) {
    const order = this.seats[seat];
    if (!this.handsFree || !order?.escaping) return;
    if (++order.clicks >= 5) this.pay(order, GUESTS[order.person].price + 50, 'お会計を回収');
    else this.audioCues.push('place');
  }

  steal() {
    let index = this.bowls.findIndex(bowl => bowl.toppings.length);
    let item;
    if (index !== -1) item = MENU[this.bowls[index].toppings.pop()].topping;
    else {
      index = this.bowls.findIndex(bowl => bowl.noodle);
      if (index === -1) return;
      const bowl = this.bowls[index];
      item = NOODLES[bowl.noodle] + 'そば';
      bowl.noodle = null;
      bowl.isPerfectCooked = false;
    }
    this.catAt = Infinity;
    const copy = '丼' + (index + 1) + 'から' + item + 'をひとつ横取り！';
    this.events.push({ face: 13, kicker: 'ホームの珍客', title: '横取り猫の小鉄', copy });
    this.notify(copy);
  }

  advanceDepartures() {
    this.departures.forEach((train, index) => {
      if (this.time < train.end + DEPARTED_NOTICE) return;
      const cycle = ROUTES[index].interval * this.wait + DEPARTED_NOTICE;
      const elapsedCycles = 1 + Math.floor((this.time - train.end - DEPARTED_NOTICE) / cycle);
      train.begin = train.end + DEPARTED_NOTICE + (elapsedCycles - 1) * cycle;
      train.end += elapsedCycles * cycle;
    });
  }

  specialArrival() {
    if (!this.special || this.s.specialVisit || this.s.rep < 90 || this.time < 5) return null;
    const remaining = this.departures.map(train => train.end - this.time);
    const route = this.special === 'photographer' ?
      remaining.findIndex(left => left >= 5.5 && left <= 10) : remaining.indexOf(Math.max(...remaining));
    if (route < 0 || remaining[route] <= 0) return null;
    return { person: this.special, route, special: true };
  }

  admitGuests() {
    const rank = reputationRank(this.s.rep);
    if (!this.playable || this.time - this.lastArrival < rank.interval || this.seats.filter(Boolean).length >= rank.seats) return;
    const seat = this.seats.indexOf(null);
    const special = this.specialArrival();
    if (special) {
      this.addGuest(special, seat);
      return;
    }
    const index = this.queue.findIndex(entry => entry.at <= this.time && this.s.rep >= (entry.minRep || 0) &&
      this.time < this.departures[entry.route].end && !this.seats.some(order => order?.person === entry.person));
    if (index !== -1) this.addGuest(this.queue.splice(index, 1)[0], seat);
  }

  tick(dt) {
    if (!this.playable) return;
    if (this.work && this.work.type !== 'refill') {
      const spent = Math.min(dt, this.work.left);
      this.work.left -= spent;
      if (!this.work.left) this.finishWork();
      dt -= spent;
      if (dt === 0) return;
    }
    const before = this.time;
    this.time += dt;
    if (this.departures.some(train => before < train.end && train.end <= this.time)) this.audioCues.push('departure');
    for (const pot of Object.values(this.pots)) pot.advance(dt, QUALITY[this.s.quality].boil);
    if (this.work?.type === 'refill' && (this.work.left -= dt) <= 0) this.finishWork();
    const boarding = [];
    for (const order of this.seats) {
      if (!order) continue;
      if (order.escaping && this.time >= order.escapeEnd) {
        this.leave(order, 'に逃げられた！', 30);
        this.audioCues.push('error');
      }
      else if (!order.escaping && this.time >= order.deadline) {
        this.leave(order, '「' + GUESTS[order.person].late + '」 ' +
          ROUTES[order.route].destination + '行きが発車。', 10);
        boarding.push(order);
      }
    }
    if (boarding.length > 1) {
      const destinations = [...new Set(boarding.map(order => ROUTES[order.route].destination + '行き'))];
      this.notify(destinations.join('・') + 'が発車。' + boarding.length + '人が退店しました。');
    }
    this.advanceDepartures();
    this.admitGuests();
    if (this.playable && this.time >= this.catAt) this.steal();
  }
}
