'use strict';
// 仕入れガチャ。確率・食数・単価の上乗せ・客の出方は、この GACHA の表だけで調整できる。
const GACHA = {
  // 排出率（比率で抽選するので、合計は100でなくてもよい）
  rates: { normal: 70, rare: 25, super: 5 },
  // 翌日に使える数量
  servings: 5,
  // 限定品を使った注文に上乗せする単価
  bonus: { normal: 50, rare: 150, super: 300 },
  // 限定品を使った提供で上がる評判（普通の提供は+4）
  reputation: 6,
  // 限定狙いの客になる来店枠（[時間帯, その時間帯の何番目の枠]）。0=朝、1=昼、2=晩
  seekers: [[0, 2], [1, 1]],
  // それ以外の一般客が、限定を足して注文する確率
  addOnRate: .18,
  // 限定がある日に、美食家と巨匠が限定入りの注文に変える確率
  specialRate: .5,
  rarityNames: { normal: 'ノーマル', rare: 'レア', super: 'スーパーレア' },
  kindNames: { dashi: '出汁', topping: '具', noodle: 'そば' }
};

// colors：丼の絵の色（だし＝上下2色、そば＝麺3色、具＝2色）。dish：具の限定狙いの客が頼む料理名。
const LIMITED_ITEMS = {
  shiitake: { name: 'しいたけだし', kind: 'dashi', rarity: 'normal', colors: ['#b98048', '#5c3517'] },
  ago: { name: 'あごだし', kind: 'dashi', rarity: 'normal', colors: ['#f0c27a', '#9c6a2c'] },
  sansai: { name: '山菜', kind: 'topping', rarity: 'normal', colors: ['#7ea24a', '#3f5e1c'], dish: '山菜そば' },
  tororo: { name: 'とろろ', kind: 'topping', rarity: 'normal', colors: ['#fbf7ea', '#cfc6a6'], dish: 'とろろそば' },
  nameko: { name: 'なめこ', kind: 'topping', rarity: 'normal', colors: ['#d8902f', '#8a4f12'], dish: 'なめこそば' },
  natto: { name: '納豆', kind: 'topping', rarity: 'normal', colors: ['#c0904a', '#6e4718'], dish: '納豆そば' },
  mochi: { name: 'もち', kind: 'topping', rarity: 'normal', colors: ['#fffdf6', '#d9d1bb'], dish: '力そば' },
  inaka: { name: '田舎そば', kind: 'noodle', rarity: 'normal', colors: ['#5e4330', '#a07c58', '#8a6847'] },
  cha: { name: '茶そば', kind: 'noodle', rarity: 'normal', colors: ['#5f7a3a', '#a8c27a', '#8daa5c'] },
  kamo: { name: '鴨だし', kind: 'dashi', rarity: 'rare', colors: ['#c8813e', '#6e3412'] },
  shijimi: { name: 'しじみだし', kind: 'dashi', rarity: 'rare', colors: ['#e6c98e', '#a88552'] },
  maitake: { name: '舞茸天', kind: 'topping', rarity: 'rare', colors: ['#e8a94a', '#8a5a22'], dish: '舞茸天そば' },
  kakiage: { name: '特大かき揚げ', kind: 'topping', rarity: 'rare', colors: ['#efb54f', '#b4702a'], dish: 'かき揚げそば' },
  anago: { name: '穴子天', kind: 'topping', rarity: 'rare', colors: ['#e5a647', '#7a4a20'], dish: '穴子天そば' },
  gyuniku: { name: '牛肉', kind: 'topping', rarity: 'rare', colors: ['#a3503d', '#5a2418'], dish: '肉そば' },
  curry: { name: 'カレールー', kind: 'topping', rarity: 'rare', colors: ['#d79a2b', '#8f5a12'], dish: 'カレーそば' },
  arabiki: { name: '粗挽き十割', kind: 'noodle', rarity: 'rare', colors: ['#5a4232', '#93765a', '#7c614a'] },
  hegi: { name: 'へぎそば', kind: 'noodle', rarity: 'rare', colors: ['#6f7f4a', '#b9c48e', '#9cab70'] },
  matsutakeDashi: { name: '松茸だし', kind: 'dashi', rarity: 'super', colors: ['#f3d398', '#b8863e'] },
  kurumaebi: { name: '大車海老天', kind: 'topping', rarity: 'super', colors: ['#f1813c', '#c24b1c'], dish: '大海老天そば' },
  kamoRoast: { name: '鴨ロース', kind: 'topping', rarity: 'super', colors: ['#c0605a', '#6d2a26'], dish: '鴨ロースそば' },
  matsutakeTen: { name: '松茸天', kind: 'topping', rarity: 'super', colors: ['#f2c766', '#9a6a2c'], dish: '松茸天そば' },
  sarashina: { name: '更科そば', kind: 'noodle', rarity: 'super', colors: ['#c9bfa6', '#fbf7ea', '#ece5d2'] }
};

// その日の乱数の種から引くので、引き直し（再読み込み）で結果は変わらない。
function drawGacha(seed) {
  const rng = randomFrom(seed ^ 0x6ac4a);
  const rarities = Object.entries(GACHA.rates);
  let roll = rng() * rarities.reduce((sum, [, rate]) => sum + rate, 0);
  const [rarity] = rarities.find(([, rate]) => (roll -= rate) < 0) || rarities.at(-1);
  const pool = Object.keys(LIMITED_ITEMS).filter(key => LIMITED_ITEMS[key].rarity === rarity);
  return pool[Math.floor(rng() * pool.length)];
}

// 通常の材料と限定品の両方に使える表示名。
function noodleName(key) { return NOODLES[key] || LIMITED_ITEMS[key]?.name || ''; }
function dashiName(key) { return DASHI[key] || LIMITED_ITEMS[key]?.name.replace(/だし$/, '') || ''; }
function toppingName(key) { return MENU[key]?.topping || LIMITED_ITEMS[key]?.name || ''; }
