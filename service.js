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
  // 簡単と普通の間。発車までの時間は普通の2倍。
  relaxed: { name: 'やや簡単', wait: 5 },
  normal: { name: '普通', wait: 2.5 },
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
  tempura: { label: '海老天を仕込む', amount: 3, seconds: 2.5 },
  egg: { label: '卵を補充', amount: 3, seconds: 2 },
  tanuki: { label: '揚げ玉を補充', amount: 3, seconds: 2 },
  croquette: { label: 'コロッケを仕込む', amount: 3, seconds: 3 }
};
// 丼に載せる前に揚げる具。揚げている間は手が止まり、発車と釜の時計は進む。
const FRY_SECONDS = { tempura: 1.5, croquette: 1.5 };
// 「盛る」を押せる下限。ここからジャスト湯切りの手前までは早すぎで、麺を捨てて茹で直す。
const EARLY_DRAIN = 60;
// 提供や退店のあと、結果を席に出したままお客さんが残る秒数。
const LEAVE_SECONDS = 0.8;
const GUESTS = {
  misaki: { name: 'OLの美咲', image: '01-misaki', menu: 'egg', negi: 'nashi', regular: true, hello: '月見をひとつ、ネギ抜きで。', thanks: '朝からあったまる。行ってきます！', late: 'あっ、もう発車だ！', regularQuote: 'ここのそば、毎朝食べたいな。また来ますね！' },
  naoki: { name: '駅員の直樹', image: '02-naoki', menu: 'plain', hello: '休憩中に、かけを一杯。', thanks: 'ごちそうさま。仕事に戻ります！', late: 'そろそろ持ち場に戻ります。' },
  aoi: { name: '高校生の葵', image: '03-aoi', menu: 'tanuki', hello: 'たぬき、お願いします！', thanks: 'おいしかった！ また寄ります。', late: '乗り遅れちゃう！' },
  ryo: { name: '配達員の亮', image: '04-ryo', menu: 'tanuki', negi: 'mashi', hello: 'たぬきにネギ多めで頼みます！', thanks: 'よし、次の配達へ！', late: '次の配達が待ってる！' },
  makoto: { name: '写真家の真琴', image: '05-makoto', menu: 'tempura', noodle: 'juwari', hello: '天ぷらと十割、いい組み合わせですね。', thanks: 'この一杯、写真に撮っておけばよかった。', late: '次の撮影に向かわないと。' },
  nao: { name: '観光客の奈緒', image: '06-nao', menu: 'tempura', dashi: 'niboshi', hello: '乗り換えの前に、天ぷらそばを！', thanks: '旅先でいいお店を見つけました。', late: 'あっ、乗り換えの電車！' },
  yuto: { name: '大学生の悠斗', image: '07-yuto', menu: 'croquette', regular: true, hello: 'コロッケそば、ください！', thanks: '次の授業もがんばれそう。', late: '講義に間に合わなくなる！', regularQuote: 'ここ、通学路の定番にします！' },
  akiko: { name: '添乗員の明子', image: '08-akiko', menu: 'plain', dashi: 'kombu', hello: '皆さんは先にホームへ。私はかけを。', thanks: 'ほっとしました。ありがとう。', late: '皆さん、出発しましょう！' },
  saori: { name: '看護師の沙織', image: '09-saori', menu: 'plain', chili: 'mashi', regular: true, hello: 'かけを唐辛子増しでお願いします。', thanks: '今日の疲れがとれました。', late: '終電に乗らなきゃ。', regularQuote: '夜勤明けは、ここに寄ることにします。' },
  toru: { name: '整備士の徹', image: '10-toru', menu: 'croquette', hello: 'コロッケを一つのせてくれるかい？', thanks: '揚げたて、うまかったよ。', late: 'おっと、電車が出ちまう。' },
  tomoya: { name: '営業の智也', image: '11-tomoya', menu: 'egg', chili: 'nashi', hello: '唐辛子抜きの月見でお願いします。', thanks: 'これでゆっくり帰れます。', late: '帰りの便、これが最後か！' },
  chihiro: { name: '書店員の千尋', image: '12-chihiro', menu: 'tanuki', dashi: 'niboshi', hello: '煮干しだしのたぬき、ありますか？', thanks: '続きは電車で読もうっと。', late: 'あ、電車が来てたんだ。' },
  rabbit: { name: '月見の白兎', face: 0, menu: 'egg', noodle: 'juwari', boss: true, price: 500,
    hello: '……いつもの、かつお十割の月見だ。', thanks: '……この一杯、参った。', late: '……発車か。',
    arrivalCue: 'rabbit-arrival', perfectQuote: '……うまかったぜ。', repelQuote: '……辛っ。今日のところは引いてやる。' },
  ageha: { name: 'コロッケの揚羽', face: 1, menu: 'croquette', dashi: 'kombu', boss: true, price: 600,
    hello: 'コロッケはね、サクサクじゃないと意味がないの。', thanks: 'いい揚げ加減。私の負けよ。', late: 'あら、もう出発ね。',
    arrivalCue: 'ageha-arrival', perfectQuote: '美味しかったわよ。', repelQuote: 'か、辛いじゃない！ 覚えてなさいよ！' },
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
    specialVisit: null, specialResult: null, todayBonus: null, rakugoRegular: false, regulars: [],
    limited: null, gachaPull: null };
}

function nextDay(state) {
  const next = freshDay(state.day + 1, state.total + state.sales, state.difficulty);
  next.rep = state.rep;
  next.rakugoRegular = state.rakugoRegular || state.specialResult === 'rakugo';
  next.regulars = [...(state.regulars || [])];
  next.todayBonus = state.specialResult === 'rakugo' ? null : state.specialResult;
  // 仕入れガチャの限定品は翌日1日だけ使え、余っても持ち越さない。
  next.limited = state.gachaPull ? { key: state.gachaPull, left: GACHA.servings } : null;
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
  if (state.limited) {
    // 仕入れガチャの限定品。通常の乱数とは別の種を使い、来店の並びは変えない。
    const limitedRng = randomFrom(state.seed ^ (0x11e7ed + shift * 977));
    queue.forEach((entry, index) => {
      if (GUESTS[entry.person].boss || entry.usual) return;
      const seeker = GACHA.seekers.some(([seekShift, seekIndex]) => seekShift === shift && seekIndex === index);
      if (seeker) entry.limited = 'seek';
      else if (limitedRng() < GACHA.addOnRate) entry.limited = 'add';
    });
  }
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
    // 仕入れガチャの限定品（この日だけ）。state.limited と同じものを指すので、残り数はそのまま保存される。
    this.limited = state.limited && LIMITED_ITEMS[state.limited.key] ? state.limited : null;
    if (this.limitedKind === 'noodle') this.pots[this.limited.key] = new NoodlePot();
    for (const [key, data] of Object.entries(state.pots || {})) if (this.pots[key]) Object.assign(this.pots[key], data);
    this.refill = null;
    this.kneading = false;
    this.events = [];
    this.audioCues = [];
    this.toasts = [];
    this.line = SHIFTS[state.shift].line;
    this.catAt = rng() < .34 ? 6 + rng() * 12 : Infinity;
  }

  get bowl() { return this.bowls[this.selected]; }
  get limitedKind() { return this.limited ? LIMITED_ITEMS[this.limited.key].kind : null; }
  isLimited(key) { return Boolean(this.limited) && key === this.limited.key; }

  // 限定品が、在庫・釜・丼のどこかにまだあるか。
  limitedReady(key) {
    return this.limited.left > 0 || (this.pots[key] && this.pots[key].state !== 'idle') ||
      this.bowls.some(bowl => bowl.noodle === key || bowl.dashi === key || bowl.toppings.includes(key));
  }

  applyLimited(order, seeker) {
    const key = this.limited.key;
    const item = LIMITED_ITEMS[key];
    order.limited = key;
    order.baseNoodle = order.noodle;
    order.baseDashi = order.dashi;
    order.baseMenu = order.menu;
    if (item.kind === 'dashi') order.dashi = key;
    else if (item.kind === 'noodle') order.noodle = key;
    else {
      if (seeker) {
        order.menu = 'plain';
        order.dishName = item.dish || item.name + 'そば';
      }
      order.extra = key;
    }
    order.usual = false;
    if (!order.special) {
      order.quote = seeker ? '限定の' + item.name + 'があるって聞いて！' :
        item.kind === 'topping' ? item.name + 'も載せてください！' : '今日は' + item.name + 'でお願いします！';
    }
  }
  get card() { return this.events[0]; }
  get playable() { return this.s.phase === 'shift' && (!this.card || this.kneading); }
  get handsFree() { return this.playable && !this.refill && !this.kneading; }
  get finished() {
    return !this.queue.some(entry => this.s.rep >= (entry.minRep || 0)) &&
      !this.seats.some(Boolean) && !this.refill && !this.kneading && !this.card;
  }

  // line は読み上げ用の全文。toast は短く出す吹き出しで、at に出す場所（'drain:juwari' など、押したボタンの名前）を入れる。
  notify(line, toast) {
    this.line = line;
    if (toast) this.toasts.push(toast);
  }
  dismissCard() { this.events.shift(); }

  addGuest(entry, seat) {
    const guest = GUESTS[entry.person];
    const order = { ...entry, seat, deadline: this.departures[entry.route].end,
      menu: guest.menu, dashi: guest.dashi || 'katsuo', noodle: guest.noodle || 'nihachi',
      negi: guest.negi || (entry.detailed ? 'nashi' : 'normal'),
      chili: guest.chili || (entry.detailed ? 'mashi' : 'normal'), clicks: 0, escaping: false,
      usual: Boolean(entry.usual || (guest.regular && this.isRegular(entry.person))) };
    // entry.limited は来店枠の印（'seek' / 'add'）。注文の limited には、実際に使う限定品の名前だけを入れる。
    order.limited = null;
    const specialPick = entry.special && ['gourmet', 'master'].includes(entry.person) &&
      randomFrom(this.s.seed ^ 0x5bec1a1)() < GACHA.specialRate;
    if (this.limited?.left > 0 && !guest.boss && (entry.limited || specialPick)) {
      this.applyLimited(order, entry.limited === 'seek');
    }
    this.seats[seat] = order;
    this.lastArrival = this.time;
    if (entry.special) this.s.specialVisit = entry.person;
    this.notify(guest.name + '「' + (order.usual ? 'いつもの、お願い！' : guest.hello) + '」');
    if (guest.boss) {
      this.events.push({ order, face: guest.face, title: guest.name, kicker: '無銭師 来店',
        copy: guest.hello, sound: guest.arrivalCue });
    }
  }

  // 常連候補（美咲・悠斗・沙織）は、一度正しく出すと「常連になった！」の知らせが出て、次の来店から「いつもの」になる。
  isRegular(person) { return (this.s.regulars || []).includes(person); }

  welcomeRegular(order) {
    const guest = GUESTS[order.person];
    if (!guest.regular || order.usual || this.isRegular(order.person) || this.noRegularEvents) return;
    this.s.regulars = [...(this.s.regulars || []), order.person];
    const noodle = order.baseNoodle || order.noodle, dashi = order.baseDashi || order.dashi, menu = order.baseMenu || order.menu;
    const recipe = [noodleName(noodle).replace(/そば$/, '') + '麺', dashiName(dashi) + 'だし', MENU[menu].topping || '具なし',
      order.negi !== 'normal' ? 'ネギ' + LEVEL[order.negi] : '', order.chili !== 'normal' ? '唐辛子' + LEVEL[order.chili] : '']
      .filter(Boolean).join('・');
    this.events.push({ person: order.person, kicker: '常連さん誕生', title: guest.name + 'が常連になった！', variant: 'regular',
      paragraphs: ['「' + guest.regularQuote + '」',
        '次の来店からは「いつもの、お願い！」と注文します。注文札には中身が出ません。',
        'いつもの＝' + MENU[menu].name + 'そば（' + recipe + '）。覚えておこう！'] });
  }

  hasNoodles(order) {
    if (this.isLimited(order.noodle)) return this.limitedReady(order.noodle);
    return this.s.stock.noodle || this.pots[order.noodle].state !== 'idle' ||
      this.bowls.some(bowl => bowl.noodle === order.noodle);
  }

  soldOut(order) {
    if (order.limited && !this.limitedReady(order.limited)) return true;
    return !this.hasNoodles(order) || (order.menu !== 'plain' && !this.s.stock[order.menu] &&
      !this.bowls.some(bowl => bowl.toppings.includes(order.menu)) &&
      !(this.refill?.bowl !== undefined && this.refill.key === order.menu));
  }

  offerPlain(seat) {
    const order = this.seats[seat];
    if (!this.handsFree || !order || order.escaping || order.leaving || !this.soldOut(order)) return;
    if (order.limited && !this.limitedReady(order.limited) && order.flexible) {
      // 限定が切れたら、限定を抜いたいつもの注文に戻す。
      Object.assign(order, { noodle: order.baseNoodle, dashi: order.baseDashi, menu: order.baseMenu,
        extra: null, limited: null, dishName: null, quote: 'じゃあ、限定なしで！' });
      this.notify(GUESTS[order.person].name + '「' + order.quote + '」');
      return;
    }
    if (order.flexible && !GUESTS[order.person].boss && order.menu !== 'plain' && this.hasNoodles(order)) {
      order.menu = 'plain';
      order.usual = false;
      order.quote = 'じゃあ、かけそばを！';
      this.notify(GUESTS[order.person].name + '「' + order.quote + '」');
    } else {
      this.leave(order, '「売り切れか。また今度！」', 3, { top: '売り切れ', main: 'また今度！' });
      this.audioCues.push('error');
    }
  }

  // お客さんは結果（上の小さい行と下の大きい行）を席に出したまま、LEAVE_SECONDS だけ残ってから席を立つ。
  depart(order, result) {
    order.leaving = true;
    order.escaping = false;
    order.leaveAt = this.time + LEAVE_SECONDS;
    order.result = result;
  }

  leave(order, quote, penalty, result) {
    this.depart(order, { kind: 'bad', ...result });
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
    if (!this.handsFree || !pot || pot.state !== 'idle') return;
    if (this.isLimited(key)) {
      if (!this.limited.left) return this.notify('限定のそばが売り切れです。', { at: 'boil:' + key, text: '限定が売り切れ', kind: 'bad' });
      this.limited.left--;
      pot.state = 'boiling';
      this.audioCues.push('boil');
      return this.notify(noodleName(key) + 'を茹でています。');
    }
    if (!this.s.stock.noodle) {
      return this.notify('そばが売り切れです。「仕込む」で補充できます。', { at: 'boil:' + key, text: 'そばが売り切れ', sub: '「仕込む」で補充', kind: 'bad' });
    }
    this.s.stock.noodle--;
    pot.state = 'boiling';
    this.audioCues.push('boil');
    this.notify(noodleName(key) + 'を茹でています。');
  }

  drain(key) {
    if (!this.handsFree) return;
    const pot = this.pots[key];
    if (pot.progress < EARLY_DRAIN) return;
    if (this.bowl.noodle) return this.notify('この丼には麺が入っています。', { at: 'drain:' + key, text: '麺が入っています', kind: 'bad' });
    if (pot.progress < 70) {
      pot.reset();
      this.audioCues.push('error');
      return this.notify('早すぎ！ 麺が硬いので捨てました。' + noodleName(key) + 'を茹で直しましょう。',
        { at: 'drain:' + key, text: '早すぎ！', sub: '麺を捨てました', kind: 'bad' });
    }
    this.bowl.noodle = key;
    this.bowl.isPerfectCooked = pot.perfect;
    pot.reset();
    this.audioCues.push(this.bowl.isPerfectCooked ? 'perfect' : 'drain');
    if (this.bowl.isPerfectCooked) this.notify('ジャスト湯切り！', { at: 'drain:' + key, text: 'ジャスト！', sub: '湯切り成功', kind: 'just' });
    else this.notify('湯切りできました。');
  }

  ingredient(group, key) {
    if (!this.handsFree) return;
    const bowl = this.bowl;
    if (group === 'dashi') {
      if (bowl.dashi) {
        return this.notify('だしが入っています。別の丼を選ぶか、破棄してください。', { at: 'dashi', text: 'だしが入っています', kind: 'bad' });
      }
      if (this.isLimited(key)) {
        if (!this.limited.left) return this.notify('限定のだしが売り切れです。', { at: 'dashi', text: '限定が売り切れ', kind: 'bad' });
        this.limited.left--;
      }
      bowl.dashi = key;
    } else if (group === 'topping') {
      if (bowl.toppings.includes(key)) return;
      const limited = this.isLimited(key);
      if (bowl.toppings.length >= 2 || (bowl.toppings.length === 1 && !limited && !this.isLimited(bowl.toppings[0]))) {
        return this.notify('具は1つまでです。2つ目に載せられるのは、本日の限定の具だけです。',
          { at: 'toppings', text: '具は1つまで', sub: '2つ目は限定の具だけ', kind: 'bad' });
      }
      if (limited) {
        if (!this.limited.left) return this.notify('限定の具が売り切れです。', { at: 'toppings', text: '限定が売り切れ', kind: 'bad' });
        this.limited.left--;
        bowl.toppings.push(key);
        this.audioCues.push('place');
        return;
      }
      if (!this.s.stock[key]) {
        return this.notify('具材が売り切れです。下の補充ボタンを使えます。', { at: 'toppings', text: MENU[key].topping + 'が売り切れ', sub: '補充しましょう', kind: 'bad' });
      }
      this.s.stock[key]--;
      if (FRY_SECONDS[key]) {
        this.refill = { key, left: FRY_SECONDS[key], bowl: this.selected };
        this.audioCues.push('boil');
        return this.notify(MENU[key].topping + 'を揚げています。揚げている間も、発車の時計は進みます。');
      }
      bowl.toppings.push(key);
    } else {
      bowl[group] = bowl[group] === key ? 'normal' : key;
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
    this.notify('丼を破棄しました（−50円）。', { at: 'bowl:' + index, text: '破棄 −50円', kind: 'bad' });
  }

  startRefill(key) {
    if (!this.handsFree || !Object.hasOwn(REFILLS, key)) return;
    this.refill = { key, left: REFILLS[key].seconds };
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
    this.notify(result.name + '！ そばを' + result.refill + '食仕込みました。',
      { text: result.name + '！', sub: 'そば＋' + result.refill + '食', kind: 'good' });
  }

  pay(order, price, reason, quote = GUESTS[order.person].thanks, reputation = 4, shortReason = '') {
    this.s.sales += price;
    this.s.served++;
    this.s.rep = Math.min(100, this.s.rep + reputation);
    this.depart(order, { kind: 'good', top: shortReason, main: price ? '＋' + price + '円' : '評判＋' + reputation });
    this.notify(GUESTS[order.person].name + '「' + quote + '」 ' + reason + (price ? ' ＋' + price + '円' : ''));
    if (this.s.total + this.s.sales >= GOAL) this.s.phase = 'clear';
    this.audioCues.push(this.s.phase === 'clear' ? 'clear' : 'success');
  }

  serve(seat) {
    const order = this.seats[seat];
    if (!this.handsFree || !order || order.escaping || order.leaving) return;
    const bowl = this.bowl;
    if (!bowl.dashi || !bowl.noodle) return this.notify('選んだ丼に、だしと麺を入れましょう。', { at: 'seat:' + seat, text: 'だしと麺を入れましょう', kind: 'bad' });
    const guest = GUESTS[order.person];
    const limitedBonus = order.limited ? GACHA.bonus[LIMITED_ITEMS[order.limited].rarity] : 0;
    const price = guest.price || MENU[order.menu].price + (order.noodle === 'juwari' ? 50 : 0) +
      (order.chili === 'mashi' ? 20 : 0) + limitedBonus;
    const expected = [...(order.menu === 'plain' ? [] : [order.menu]), ...(order.extra ? [order.extra] : [])];
    const correctTopping = bowl.toppings.length === expected.length && expected.every(key => bowl.toppings.includes(key));
    const spicy = guest.boss && bowl.togarashiLevel === 'mashi';
    if (bowl.noodle !== order.noodle || bowl.dashi !== order.dashi || !correctTopping ||
        (!spicy && (bowl.negiLevel !== order.negi || bowl.togarashiLevel !== order.chili))) {
      bowl.clear();
      this.s.sales = Math.max(-this.s.total, this.s.sales - price);
      this.leave(order, '「注文と違うよ！」 作り間違い −' + price + '円', 8, { top: '注文と違う！', main: '−' + price + '円' });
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
      return this.notify(guest.name + 'が食い逃げ！ 「お会計」を5回押そう。',
        { at: 'seat:' + order.seat, text: '食い逃げ！', sub: '「お会計」を5回', kind: 'bad' });
    }
    if (spicy) {
      // 唐辛子で撃退すると代金は入らないが、評判は通常の倍上がる。
      return this.pay(order, 0, '唐辛子で撃退！ 評判＋8', guest.repelQuote, 8, '唐辛子で撃退！');
    }
    const extra = perfect ? (guest.boss ? 200 : 150) : 0;
    const satisfied = guest.boss && perfect && !spicy;
    if (satisfied) {
      this.events.push({ face: guest.face, title: guest.name, kicker: 'ジャスト湯切り', variant: 'satisfied',
        copy: '「' + guest.perfectQuote + '」' });
    }
    if (order.special && (order.person !== 'master' || (perfect && this.s.quality === 2))) {
      this.s.specialResult = order.person;
    }
    const tip = this.s.todayBonus === 'gourmet' && !guest.boss ? 60 : 0;
    const limitedName = order.limited ? LIMITED_ITEMS[order.limited].name : '';
    this.welcomeRegular(order);
    this.pay(order, price + bonus + extra + tip,
      '発車前 ＋50円' + (extra ? '・絶妙の湯切り' : '') +
        (tip ? '・チップ＋60円' : '') + (limitedName ? '・限定の' + limitedName : ''),
      satisfied ? guest.perfectQuote : guest.thanks, order.limited ? GACHA.reputation : 4,
      perfect ? 'ジャスト湯切り！' : limitedName ? '限定の' + limitedName + '！' : tip ? 'チップ＋60円' : 'ごちそうさま');
  }

  catchGuest(seat) {
    const order = this.seats[seat];
    if (!this.handsFree || !order?.escaping) return;
    if (++order.clicks >= 5) this.pay(order, GUESTS[order.person].price + 50, 'お会計を回収', undefined, 4, 'お会計を回収');
    else this.audioCues.push('place');
  }

  steal() {
    let index = this.bowls.findIndex(bowl => bowl.toppings.length);
    let item;
    if (index !== -1) item = toppingName(this.bowls[index].toppings.pop());
    else {
      index = this.bowls.findIndex(bowl => bowl.noodle);
      if (index === -1) return;
      const bowl = this.bowls[index];
      item = noodleName(bowl.noodle).replace(/そば$/, '') + 'そば';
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

  // 結果を見せ終えたお客さんを席から下ろす。
  clearLeaving() {
    for (const order of this.seats) {
      if (order?.leaving && this.time >= order.leaveAt) this.seats[order.seat] = null;
    }
  }

  tick(dt) {
    if (!this.playable) {
      // 目標達成の直後も、最後のお客さんの結果は出し終えてから営業結果へ進む。
      if (this.s.phase === 'clear' && !this.card) {
        this.time += dt;
        this.clearLeaving();
      }
      return;
    }
    const before = this.time;
    this.time += dt;
    if (this.departures.some(train => before < train.end && train.end <= this.time)) this.audioCues.push('departure');
    for (const pot of Object.values(this.pots)) pot.advance(dt, QUALITY[this.s.quality].boil);
    if (this.refill && (this.refill.left -= dt) <= 0) {
      const { key, bowl } = this.refill;
      this.refill = null;
      this.audioCues.push('refill');
      if (bowl !== undefined) {
        this.bowls[bowl].toppings.push(key);
        this.notify(MENU[key].topping + 'が揚がり、丼' + (bowl + 1) + 'に載せました。');
      } else {
        this.s.stock[key] += REFILLS[key].amount;
        this.notify(REFILLS[key].label + '作業が完了しました。');
      }
    }
    const boarding = [];
    for (const order of this.seats) {
      if (!order || order.leaving) continue;
      if (order.escaping && this.time >= order.escapeEnd) {
        this.leave(order, 'に逃げられた！', 30, { top: '食い逃げ', main: '逃げられた！' });
        this.audioCues.push('error');
      }
      else if (!order.escaping && this.time >= order.deadline) {
        this.leave(order, '「' + GUESTS[order.person].late + '」 ' +
          ROUTES[order.route].destination + '行きが発車。', 10, { top: ROUTES[order.route].destination + '行きが発車', main: '乗り遅れ' });
        boarding.push(order);
      }
    }
    if (boarding.length > 1) {
      const destinations = [...new Set(boarding.map(order => ROUTES[order.route].destination + '行き'))];
      this.notify(destinations.join('・') + 'が発車。' + boarding.length + '人が退店しました。');
    }
    this.clearLeaving();
    this.advanceDepartures();
    this.admitGuests();
    if (this.playable && this.time >= this.catAt) this.steal();
  }
}
