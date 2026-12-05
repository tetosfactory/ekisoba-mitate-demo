'use strict';
const $ = id => document.getElementById(id);
const shopAudio = new ShopAudio();
const regularMemo = $('regular-memo');
const yen = value => value.toLocaleString('ja-JP') + '円';
const SAVE = 'eki-soba-mitate-stage1-v1';
// 仕込みは「挽き立て」（石臼で粉を挽く）→「打ち立て」（包丁で切る）の2段。
// 挽き立ては緑の速さで回すほど早く粉がたまる（上手なら約2.4秒、雑だと約7秒）。
const MILL_GOOD_RATE = 1 / 2.4;
const MILL_SLOW_RATE = 1 / 7;
// 打ち立ては動く印を真ん中で止めて5回切る。印は片道 CUT_SWEEP 秒で往復する。
const CUTS = 5;
const CUT_SWEEP = .9;
const CUT_PERFECT = 8;   // 真ん中から±8%以内でぴったり（巨匠の翌日は±11%）
const KNEAD_SAMPLE_SECONDS = .15;
const KNEAD_SMOOTH_SECONDS = .32;
const URGENT_SECONDS = 8;
const STOCK_NAMES = Object.fromEntries(Object.entries(REFILLS).map(([key]) => [key, MENU[key].topping]));
const SCREENS = ['title', 'prep', 'shop', 'result', 'special-result', 'gacha'];
const seats = [], bowls = [], routeBoards = [], pots = {}, ingredients = [], refillButtons = [];
let state, service, currentScreen = 'title', chosenDifficulty = 'normal', saveFailed = false;
let modalAction, resultAction, kneading, previousTime = null, lastPaint = 0;
let modalKeepsMusic = false;
let practice = false, practiceFocus = null;
let memoOrder = null;

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function button(label, action, options = {}) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = options.className || '';
  element.textContent = label;
  element.onclick = action;
  if (options.label) element.setAttribute('aria-label', options.label);
  return element;
}

function withShopRefresh(action) {
  return () => {
    action();
    refreshShop();
  };
}

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE));
    if (!data || data.version !== 1 || !['shift', 'summary', 'clear', 'prep', 'special-result', 'gacha'].includes(data.phase) ||
      !Number.isInteger(data.day) || data.day < 1 || !SHIFTS[data.shift] || !Number.isInteger(data.shift) ||
      !QUALITY[data.quality] || !Number.isInteger(data.quality) ||
      !['total', 'sales', 'served', 'missed', 'rep', 'seed'].every(key => Number.isSafeInteger(data[key]))) return null;
    const stockKeys = ['noodle', ...Object.keys(REFILLS)];
    if (data.phase !== 'prep' && !stockKeys.every(key => Number.isSafeInteger(data.stock?.[key]) && data.stock[key] >= 0)) return null;
    if (data.pots && !Object.entries(data.pots).every(([key, pot]) =>
      (Object.hasOwn(NOODLES, key) || LIMITED_ITEMS[key]?.kind === 'noodle') && pot && ['idle', 'ready', 'boiling'].includes(pot.state) &&
      Number.isFinite(pot.progress) && pot.progress >= 0 && pot.progress <= 100)) return null;
    data.difficulty = difficultyKey(data.difficulty);
    data.rep = Math.min(100, Math.max(0, data.rep));
    for (const key of ['specialVisit', 'specialResult', 'todayBonus']) {
      data[key] = Object.hasOwn(SPECIAL_EVENTS, data[key]) ? data[key] : null;
    }
    data.rakugoRegular = data.rakugoRegular === true;
    // 常連の記録がない古いセーブは、2日目以降なら3人とも常連になっている扱いにする。
    const candidates = Object.keys(GUESTS).filter(key => GUESTS[key].regular);
    data.regulars = Array.isArray(data.regulars) ? data.regulars.filter(key => candidates.includes(key)) :
      data.day > 1 ? candidates : [];
    data.gachaPull = Object.hasOwn(LIMITED_ITEMS, data.gachaPull) ? data.gachaPull : null;
    data.limited = Object.hasOwn(LIMITED_ITEMS, data.limited?.key) && Number.isSafeInteger(data.limited.left) &&
      data.limited.left >= 0 ? { key: data.limited.key, left: data.limited.left } : null;
    if (data.phase === 'special-result' && !data.specialResult) data.phase = 'summary';
    return data;
  } catch {
    return null;
  }
}

function save() {
  try {
    localStorage.setItem(SAVE, JSON.stringify(state));
    saveFailed = false;
  } catch {
    saveFailed = true;
  }
}

function showScreen(name) {
  closeRegularMemo();
  currentScreen = name;
  document.body.dataset.screen = name;
  for (const id of SCREENS) $(id).hidden = id !== name;
  window.scrollTo(0, 0);
  previousTime = null;
  syncAudio();
  if (name === 'shop') schedulePortraitFit();
}

function enterFullscreen() {
  if (document.fullscreenElement || document.webkitFullscreenElement) return;
  const root = document.documentElement;
  try {
    if (root.requestFullscreen) {
      root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    } else if (root.webkitRequestFullscreen) {
      root.webkitRequestFullscreen();
    }
  } catch {
    // Some browsers or embedded players suppress fullscreen. Gameplay can start either way.
  }
}

function syncAudio() {
  shopAudio.setActive(!document.hidden && (!modalAction || modalKeepsMusic) &&
    (currentScreen === 'prep' || currentScreen === 'shop'));
}

function drawAudioToggle() {
  $('audio-toggle').setAttribute('aria-pressed', String(shopAudio.enabled));
  $('audio-toggle').textContent = shopAudio.enabled ? '♪ 音あり' : '♪ 音なし';
}

$('audio-toggle').onclick = () => {
  shopAudio.toggle();
  drawAudioToggle();
};

function atlasFace(element, index) {
  element.style.setProperty('--fx', index % 4 * 100 / 3 + '%');
  element.style.setProperty('--fy', Math.floor(index / 4) * 100 / 3 + '%');
}

function showFace(element, person) {
  if (element.dataset.person === person) return;
  const guest = GUESTS[person];
  element.dataset.person = person;
  element.classList.toggle('original', Boolean(guest.image));
  element.classList.toggle('special-portrait', guest.specialFace !== undefined);
  element.style.backgroundImage = guest.image ? 'url("assets/customers/' + guest.image + '.png")' : '';
  if (guest.specialFace !== undefined) {
    element.style.setProperty('--fx', guest.specialFace % 3 * 50 + '%');
    element.style.setProperty('--fy', Math.floor(guest.specialFace / 3) * 100 + '%');
  } else if (!guest.image) atlasFace(element, guest.face);
}

const difficultyButtons = Object.entries(DIFFICULTIES).map(([key, item]) => {
  const element = button(item.name, () => {
    chosenDifficulty = key;
    drawDifficulty();
  });
  const hint = document.createElement('small');
  hint.textContent = { easy: '時間たっぷり', relaxed: '少しゆとり', normal: 'ほどよい速さ', hard: '発車は早め' }[key];
  element.append(hint);
  $('difficulty-options').append(element);
  return { key, element };
});

function drawDifficulty() {
  for (const { key, element } of difficultyButtons) {
    element.setAttribute('aria-pressed', String(key === chosenDifficulty));
  }
}

function title() {
  showScreen('title');
  const saved = load();
  if (saved) chosenDifficulty = saved.difficulty;
  drawDifficulty();
  $('resume').hidden = $('save-info').hidden = !saved;
  if (!saved) return;
  const location = {
    clear: '第1ステージ クリア', summary: '営業の締め', prep: '朝の仕込み',
    'special-result': '閉店後のお知らせ', gacha: '仕入れガチャ', shift: SHIFTS[saved.shift].name + 'の営業'
  }[saved.phase];
  $('resume').textContent = saved.phase === 'clear' ? '達成記録を見る' : 'つづきから';
  $('save-info').textContent = DIFFICULTIES[saved.difficulty].name + ' ｜ ' + saved.day + '日目 ｜ ' + location;
}

function dialog(label, title, paragraphs, actionLabel, options = {}) {
  const { face = null, person, onClose, variant = '', keepMusic = false, practiceBriefing = false } = options;
  const modal = $('modal');
  if (modal.open) return;
  modalAction = onClose || (() => {});
  modalKeepsMusic = keepMusic;
  modal.dataset.variant = variant;
  $('modal-label').textContent = label;
  $('modal-title').textContent = title;
  $('modal-copy').replaceChildren(...paragraphs.map(text => {
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    return paragraph;
  }));
  const portrait = $('event-face');
  portrait.hidden = face === null && !person;
  if (person) showFace(portrait, person);
  else {
    delete portrait.dataset.person;
    portrait.classList.remove('original', 'special-portrait');
    portrait.style.backgroundImage = '';
    if (face !== null) atlasFace(portrait, face);
  }
  $('dismiss').textContent = actionLabel;
  $('skip-practice-briefing').hidden = !practiceBriefing;
  modal.showModal();
  previousTime = null;
  syncAudio();
}

$('dismiss').onclick = () => $('modal').close();
$('modal').onclose = () => {
  const done = modalAction;
  modalAction = null;
  modalKeepsMusic = false;
  previousTime = null;
  done?.();
  syncAudio();
};

$('help').onclick = () => dialog('宵待駅 一番ホーム', '遊び方', [
  '発車案内の円が空になると、その便のお客さんが退店します。席と発車案内の路線名・行き先を見比べましょう。',
  '丼を選び、「茹でる」で麺を茹でます。緑の区間で「盛る」を押すとジャスト湯切り。赤の区間で盛ると麺が硬く、捨てて茹で直しになります。だし・具・薬味を合わせ、提供先の席で「へいお待ち！」を押します。',
  '薬味は同じボタンをもう一度押すと普通に戻ります。無銭師が逃げたら、席の「お会計」を5回押しましょう。',
  '海老天とコロッケは揚げてから載せます。揚げている間や、補充・営業中のそば打ちをしている間も、発車時計は進みます。',
  '常連さんの写真の「メモ」で、いつもの注文を確認できます。読んでいる間も発車時計は進みます。',
  '評判が上がると客足が増えます。名物店になると、たまに特別なお客さんが来ます。',
  '1日の終わりに仕入れガチャを1回引けます。限定品は翌日だけ・数量限定で使え、注文に入っていると高く売れます。2つ目の具に載せられるのは限定の具だけです。',
  '累計売上' + yen(GOAL) + 'でクリア。朝・昼の終了時と閉店時に自動保存します。'
], 'わかった');

function pause() {
  if ((currentScreen === 'shop' || currentScreen === 'prep') && !$('modal').open) {
    dialog('一時停止', 'ひと休み', ['仕込み、釜、補充、発車の時計を止めています。'], '営業に戻る');
  }
}
$('pause').onclick = pause;
document.addEventListener('visibilitychange', () => {
  previousTime = null;
  if (document.hidden) {
    releaseDough();
    closeRegularMemo();
    pause();
  }
  syncAudio();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !regularMemo.open && !$('modal').open && !$('knead-popup').open && !$('work-popup').open &&
    (currentScreen === 'shop' || currentScreen === 'prep')) {
    event.preventDefault();
    pause();
  }
});

const pad = $('knead-pad');
const popup = $('knead-popup');

function resetKneading(workspace) {
  $(workspace).append($('knead-workspace'));
  kneading = {
    stage: 'mill', flour: 0, pause: 0, started: false, done: false, angle: null, rotation: 0, pointer: null,
    sampleTime: 0, sampleAngle: 0, measuredSpeed: 0, speed: 0, cutTime: 0, cuts: [], sheet: 1
  };
  $('mill-stage').hidden = false;
  $('cut-stage').hidden = true;
  $('step-mill').className = 'current';
  $('step-cut').className = '';
  setText($('knead-hint'), '石臼の取っ手を回して、そば粉を挽こう。');
  $('prep-status').textContent = '臼に触れて回すと開始';
  $('speed-marker').style.left = '0';
  $('flour-fill').style.width = '0';
  $('flour-ring').style.opacity = '0';
  $('flour-ring').style.transform = 'scale(.8)';
  $('millstone').style.transform = '';
  pad.classList.remove('is-grinding');
  $('cut-noodles').replaceChildren();
  $('cut-marks').replaceChildren(...Array.from({ length: CUTS }, () => document.createElement('i')));
  const board = $('cut-board');
  board.style.setProperty('--sheet', 1);
  delete board.dataset.cut;
  delete board.dataset.finish;
  $('knife').classList.remove('chop', 'rest');
  $('cut-marker').style.left = '0';
  $('cut-zone').style.setProperty('--zone', cutPerfect() * 2 + '%');
}

function cutPerfect() { return state?.todayBonus === 'master' ? 11 : CUT_PERFECT; }

function newPrep() {
  showScreen('prep');
  service = null;
  resetKneading('morning-workspace');
  pad.classList.toggle('practice-knead', practice);
  $('prep-title').textContent = practice ? '仕込みの練習' : '朝の仕込み';
  $('practice-knead-help').hidden = !practice;
  $('skip-practice-prep').hidden = !practice;
  $('practice-prep-actions').hidden = !practice;
  $('retry-practice-prep').hidden = true;
  $('prep-day').textContent = state.day + '日目 ｜ ' + DIFFICULTIES[state.difficulty].name;
  const bonus = SPECIAL_EVENTS[state.todayBonus];
  $('prep-bonus').hidden = !bonus;
  if (bonus) $('prep-bonus').textContent = bonus.effect.replace(/^明日/, '今日');
  const limited = !practice && state.limited && LIMITED_ITEMS[state.limited.key];
  $('prep-limited').hidden = !limited;
  if (limited) {
    $('prep-limited').dataset.rarity = limited.rarity;
    $('prep-limited').textContent = '本日の限定：' + limited.name + '（' + GACHA.rarityNames[limited.rarity] + '）残り' +
      state.limited.left + '食';
  }
  $('open-shop').textContent = practice ? '注文の練習へ →' : '朝の暖簾をかける →';
  $('open-shop').hidden = true;
}

function pointAngle(event) {
  const bounds = pad.getBoundingClientRect();
  const x = event.clientX - bounds.left - bounds.width / 2;
  const y = event.clientY - bounds.top - bounds.height / 2;
  // 中心付近だけ角度の不定を避ける。円の半径は採点に使わない。
  return Math.hypot(x, y) < bounds.width * .035 ? null : Math.atan2(y, x);
}
pad.onpointerdown = event => {
  if (!kneading || kneading.done || kneading.pointer !== null || modalAction || event.button !== 0) return;
  kneading.started = true;
  pad.classList.remove('practice-knead');
  kneading.pointer = event.pointerId;
  kneading.angle = pointAngle(event);
  pad.setPointerCapture(event.pointerId);
};
pad.onpointermove = event => {
  if (!kneading || kneading.done || event.pointerId !== kneading.pointer || modalAction) return;
  const angle = pointAngle(event);
  if (angle !== null && kneading.angle !== null) {
    const difference = angle - kneading.angle;
    const delta = Math.atan2(Math.sin(difference), Math.cos(difference));
    kneading.sampleAngle += delta;
    kneading.rotation += delta;
  }
  kneading.angle = angle;
};

function releaseDough(event) {
  if (!kneading || kneading.pointer === null || (event && event.pointerId !== kneading.pointer)) return;
  const id = kneading.pointer;
  kneading.pointer = null;
  kneading.angle = null;
  pad.classList.remove('is-grinding');
  if (pad.hasPointerCapture(id)) pad.releasePointerCapture(id);
}
pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = releaseDough;

function prepStep(elapsed) {
  if (!kneading || elapsed <= 0) return;
  if (kneading.done) return finishStep(elapsed);
  if (kneading.stage === 'mill') millStep(elapsed);
  else if (kneading.stage === 'pause' && (kneading.pause -= elapsed) <= 0) startCutting();
  else if (kneading.stage === 'cut') cutStep(elapsed);
}

// 切り終えたあとの余韻。ゲーム内の時間で数えるので、一時停止中は進まず、次の仕込みにも持ち越さない。
function finishStep(elapsed) {
  if (kneading.restIn > 0 && (kneading.restIn -= elapsed) <= 0) $('knife').classList.add('rest');
  if (kneading.closeIn > 0 && (kneading.closeIn -= elapsed) <= 0) closeKneading(kneading.quality);
}

// 挽き立て：回す速さで粉のたまり方が変わる。
function millStep(elapsed) {
  if (!kneading.started) return;
  // Average pointer events over several frames before easing the displayed speed.
  kneading.sampleTime += elapsed;
  if (kneading.sampleTime >= KNEAD_SAMPLE_SECONDS) {
    kneading.measuredSpeed = Math.min(18, Math.abs(kneading.sampleAngle) / kneading.sampleTime);
    kneading.sampleTime = 0;
    kneading.sampleAngle = 0;
  }
  kneading.speed += (kneading.measuredSpeed - kneading.speed) * (1 - Math.exp(-elapsed / KNEAD_SMOOTH_SECONDS));
  const [low, high] = kneadingRange(state);
  const speed = kneading.speed;
  const position = speed < low ? 28 * speed / low :
    speed < high ? 28 + (speed - low) / (high - low) * 40 : 68 + Math.min(31, (speed - high) * 4);
  $('speed-marker').style.left = position + '%';
  const good = speed >= low && speed <= high;
  pad.classList.toggle('is-grinding', kneading.pointer !== null && speed > .6);
  if (speed > .6) kneading.flour = Math.min(1, kneading.flour + (good ? MILL_GOOD_RATE : MILL_SLOW_RATE) * elapsed);
  const flour = kneading.flour;
  $('millstone').style.transform = 'rotate(' + kneading.rotation + 'rad)';
  $('flour-fill').style.width = flour * 100 + '%';
  $('flour-ring').style.opacity = String(Math.min(1, flour * 1.4));
  $('flour-ring').style.transform = 'scale(' + (.8 + flour * .2) + ')';
  $('prep-status').textContent = 'そば粉 ' + Math.floor(flour * 100) + '% ｜ ' +
    (speed < low ? 'もう少し速く' : speed > high ? '少しゆっくり' : 'いい速さ！');
  if (flour < 1) return;
  kneading.stage = 'pause';
  kneading.pause = .9;
  releaseDough();
  $('prep-status').textContent = '挽き立て！ 香りのいいそば粉ができた';
  shopAudio.play('refill');
}

// 打ち立て：こね上がった生地を、印が真ん中に来た瞬間に切る。
function startCutting() {
  kneading.stage = 'cut';
  kneading.cutTime = 0;
  $('mill-stage').hidden = true;
  $('cut-stage').hidden = false;
  $('step-mill').className = 'done';
  $('step-cut').className = 'current';
  setText($('knead-hint'), '印が緑に来たらタップして切ろう！');
  $('prep-status').textContent = 'あと ' + CUTS + '回';
}

function cutMarker() {
  const phase = (kneading.cutTime / CUT_SWEEP) % 2;
  return (phase < 1 ? phase : 2 - phase) * 100;
}

function cutStep(elapsed) {
  kneading.cutTime += elapsed;
  $('cut-marker').style.left = cutMarker() + '%';
}

function cut() {
  if (!kneading || kneading.done || kneading.stage !== 'cut' || modalAction) return;
  const position = cutMarker();
  const offset = position - 50;
  const perfect = Math.abs(offset) <= cutPerfect();
  kneading.cuts.push(perfect);
  // 1回で数本ずつ切れる。ずれた分だけ太さがばらつく。
  const bundle = document.createElement('span');
  bundle.className = perfect ? 'perfect' : '';
  const width = Math.max(1.5, 4 + offset / 50 * 6);
  for (let i = 0; i < 4; i++) {
    const strand = document.createElement('i');
    strand.style.width = (perfect ? 4 : width * (.75 + Math.random() * .5)) + 'px';
    bundle.append(strand);
  }
  $('cut-noodles').append(bundle);
  kneading.sheet = 1 - kneading.cuts.length / CUTS;
  const board = $('cut-board');
  board.style.setProperty('--sheet', kneading.sheet);
  board.dataset.cut = perfect ? 'perfect' : 'miss';
  const knife = $('knife');
  knife.classList.remove('chop');
  void knife.offsetWidth;
  knife.classList.add('chop');
  const marks = $('cut-marks').children;
  marks[kneading.cuts.length - 1].className = perfect ? 'perfect' : 'miss';
  shopAudio.play(perfect ? 'perfect' : 'place');
  const left = CUTS - kneading.cuts.length;
  $('prep-status').textContent = (perfect ? 'ぴったり！' : offset < 0 ? '細すぎた…' : '太すぎた…') + (left ? '　あと ' + left + '回' : '');
  if (left) return;
  kneading.done = true;
  kneading.restIn = .25;
  const hits = kneading.cuts.filter(Boolean).length;
  const quality = hits >= 4 ? 2 : hits >= 2 ? 1 : 0;
  kneading.quality = quality;
  $('step-cut').className = 'done';
  board.dataset.finish = quality === 2 ? 'perfect' : 'complete';
  setText($('knead-hint'), quality === 2 ? '打ち立て完璧！ 太さがそろった。' : quality === 1 ? '打ち立て、まずまず。' : '太さがばらばら…');
  if (popup.open) {
    kneading.closeIn = .7;
    return;
  }
  beginDay(state, quality);
  const result = QUALITY[quality];
  $('prep-status').textContent = result.name + '！ そば ' + result.noodle + '食 ／ 茹で ' + result.boil + '秒';
  $('open-shop').hidden = false;
  if (practice) $('retry-practice-prep').hidden = false;
}
$('cut-stage').onpointerdown = event => {
  if (event.button !== 0) return;
  event.preventDefault();
  cut();
};

function closeKneading(quality) {
  if (!popup.open) return;
  // 切り終えたあとの余韻で「やめる」を押しても、仕込んだ分は無駄にしない。
  if (quality === undefined && kneading?.done) quality = kneading.quality;
  releaseDough();
  service.finishKneading(quality);
  popup.close();
  kneading = null;
  refreshShop();
}
$('knead').onclick = () => {
  if (!service.startKneading()) return;
  resetKneading('popup-workspace');
  popup.showModal();
  refreshShop();
};
$('cancel-knead').onclick = () => closeKneading();
popup.oncancel = event => {
  event.preventDefault();
  closeKneading();
};

for (const id of ['route-board', 'popup-routes']) {
  const items = ROUTES.map((route, index) => {
    const card = document.createElement('div');
    card.className = 'route';
    card.dataset.route = index;
    card.innerHTML = '<div class="dial" role="timer"><span></span></div><div class="route-label"><small></small><b></b></div>';
    const dial = card.querySelector('.dial');
    const status = dial.firstElementChild;
    card.querySelector('small').textContent = route.line;
    card.querySelector('b').textContent = route.destination + '行き';
    $(id).append(card);
    return { card, dial, status };
  });
  routeBoards.push(items);
}

function drawRoutes() {
  service.departures.forEach((train, index) => {
    const remaining = Math.max(0, train.end - service.time);
    const percentage = remaining / (train.end - train.begin) * 100;
    const text = remaining ? Math.ceil(remaining) + '秒' : '発車';
    const route = ROUTES[index];
    for (const board of routeBoards) {
      const { card, dial, status } = board[index];
      card.classList.toggle('urgent', remaining > 0 && remaining <= URGENT_SECONDS);
      card.classList.toggle('departed', !remaining);
      dial.style.setProperty('--fill', percentage + '%');
      setText(status, text);
      const label = route.line + ' ' + route.destination + '行き ' + (remaining ? 'あと' + text : text);
      if (dial.getAttribute('aria-label') !== label) dial.setAttribute('aria-label', label);
    }
  });
}

for (let index = 0; index < 3; index++) {
  const seat = document.createElement('article');
  seat.className = 'seat empty';
  seat.innerHTML = `
    <small class="vacant"></small>
    <div class="customer" hidden>
      <div class="order"><b></b><div class="recipe-tags"></div><small class="escape-time" hidden></small></div>
      <div class="guest-summary">
        <div class="portrait"></div>
        <div class="guest-details"><b class="seat-name"></b><div class="route-tag"><span></span><i>・</i><span></span></div></div>
      </div>
      <p class="seat-quote"><span class="special-tag" hidden></span><span class="quote-text"></span></p>
    </div>`;
  seat.querySelector('.vacant').textContent = (index + 1) + '番席　空席';
  const customer = seat.querySelector('.customer');
  const portrait = seat.querySelector('.portrait');
  const memo = button('メモ', () => openRegularMemo(index), { className: 'regular-memo-button' });
  memo.hidden = true;
  memo.setAttribute('aria-haspopup', 'dialog');
  portrait.append(memo);
  const action = button('へいお待ち！', withShopRefresh(() => {
    if (service.seats[index]?.escaping) service.catchGuest(index);
    else service.serve(index);
  }), { className: 'seat-action' });
  const sellout = button('売り切れを伝える', withShopRefresh(() => service.offerPlain(index)), { className: 'sellout' });
  // 提供・退店の結果。お客さんが席を立つまで、ボタンの場所に上下2段で出す。
  const result = document.createElement('div');
  result.className = 'seat-result';
  result.hidden = true;
  result.setAttribute('role', 'status');
  result.innerHTML = '<small></small><b></b>';
  customer.append(action, sellout, result);
  $('seats').append(seat);
  seats.push({ seat, customer, action, sellout, result, resultTop: result.firstElementChild, resultMain: result.lastElementChild,
    vacant: seat.firstElementChild,
    order: seat.querySelector('.order b'), recipe: seat.querySelector('.recipe-tags'),
    escapeTime: seat.querySelector('.escape-time'), recipeKey: '',
    portrait, memo, name: seat.querySelector('.seat-name'),
    line: seat.querySelector('.route-tag span:first-child'), destination: seat.querySelector('.route-tag span:last-child'),
    quote: seat.querySelector('.quote-text'), specialTag: seat.querySelector('.special-tag') });

  const slot = document.createElement('div');
  slot.className = 'bowl-slot';
  const select = button('', withShopRefresh(() => service.chooseBowl(index)), { className: 'bowl-select' });
  select.innerHTML = '<canvas class="bowl-art" width="376" height="216" aria-hidden="true"></canvas><b>丼 ' + (index + 1) + '</b><small></small>';
  const controls = document.createElement('div');
  controls.className = 'bowl-actions';
  const spices = [];
  for (const [group, label] of [['negiLevel', 'ネギ'], ['togarashiLevel', '唐辛子']]) {
    for (const key of ['mashi', 'nashi']) {
      const shortLabel = group === 'negiLevel' ? label : '辛子';
      const spice = button(shortLabel + (key === 'mashi' ? '＋' : '抜'), withShopRefresh(() => service.adjustSpice(index, group, key)),
        { label: '丼' + (index + 1) + ' ' + label + LEVEL[key] });
      spice.classList.add(group === 'negiLevel' ? 'spice-negi' : 'spice-chili');
      const icon = document.createElement('i');
      icon.className = 'spice-icon';
      icon.setAttribute('aria-hidden', 'true');
      spice.prepend(icon);
      controls.append(spice);
      spices.push({ spice, group, key });
    }
  }
  const discard = button('破棄 −50円', withShopRefresh(() => service.discard(index)), { className: 'discard' });
  controls.append(discard);
  slot.append(select, controls);
  $('bowls').append(slot);
  bowls.push({ slot, select, canvas: select.querySelector('canvas'), text: select.querySelector('small'), spices, discard });
}

function makePot(view, name) {
  const pot = document.createElement('div');
  pot.className = 'pot';
  pot.innerHTML = '<b></b><div class="pot-progress" aria-hidden="true"><i></i></div><div class="pot-actions"></div>';
  const boil = button('茹でる', withShopRefresh(() => service.boil(view.key)));
  const drain = button('盛る', withShopRefresh(() => service.drain(view.key)));
  pot.querySelector('.pot-actions').append(boil, drain);
  $('pots').append(pot);
  Object.assign(view, { pot, boil, drain, meter: pot.querySelector('i'), name: pot.querySelector('b') });
  if (name) nameNoodlePot(view, name);
  return view;
}

function nameNoodlePot(view, name) {
  setText(view.name, name);
  view.boil.setAttribute('aria-label', name + 'を茹でる');
  view.drain.setAttribute('aria-label', name + 'を盛る');
}
for (const [key, name] of Object.entries(NOODLES)) pots[key] = makePot({ key }, name + 'そば');
// 仕入れガチャで限定そばを引いた日だけ出る、3つ目の釜。
const limitedPot = makePot({ key: null });
limitedPot.pot.classList.add('limited-pot');
limitedPot.pot.hidden = true;

function addIngredient(parent, label, group, key) {
  const control = button(label, withShopRefresh(() => service.ingredient(group, key)), { className: 'ingredient-label' });
  control.dataset.ingredient = group;
  control.dataset.item = key;
  let count;
  if (group === 'topping') {
    count = document.createElement('small');
    count.className = 'stock-count';
    control.append(count);
  }
  $(parent).append(control);
  const entry = { control, count, group, key };
  ingredients.push(entry);
  return entry;
}
for (const [key, name] of Object.entries(DASHI)) addIngredient('dashi', name, 'dashi', key);
// 仕入れガチャの限定だし・限定の具のボタン。限定がある日だけ、どちらか1つを出す。
const limitedButtons = {
  dashi: addIngredient('dashi', '', 'dashi', null),
  topping: addIngredient('toppings', '', 'topping', null)
};
for (const entry of Object.values(limitedButtons)) {
  entry.control.onclick = withShopRefresh(() => service.ingredient(entry.group, entry.key));
  entry.control.classList.add('limited-pick');
  entry.control.hidden = true;
  entry.label = document.createElement('span');
  entry.control.prepend(entry.label);
  if (!entry.count) {
    entry.count = document.createElement('small');
    entry.count.className = 'stock-count';
    entry.control.append(entry.count);
  }
}
for (const [key, dish] of Object.entries(MENU)) {
  if (!dish.topping) continue;
  addIngredient('toppings', dish.topping, 'topping', key);
  const refill = REFILLS[key];
  const control = button(dish.topping, withShopRefresh(() => service.startRefill(key)), { label: refill.label });
  control.dataset.item = key;
  const detail = document.createElement('small');
  detail.textContent = '＋' + refill.amount + '・' + refill.seconds + '秒';
  control.append(detail);
  $('inventory').append(control);
  refillButtons.push(control);
}

function recipeBadge(kind, label) {
  const badge = document.createElement('span');
  badge.className = 'recipe-badge';
  badge.dataset.ingredient = kind;
  badge.textContent = label;
  return badge;
}

function closeRegularMemo() {
  memoOrder = null;
  if (regularMemo.open) regularMemo.close();
}
regularMemo.onclose = () => {
  if (!regularMemo.open) memoOrder = null;
};

function openRegularMemo(seat) {
  const order = service?.seats[seat];
  if (!service?.handsFree || !order?.usual || order.leaving || order.escaping || regularMemo.open) return;
  memoOrder = order;
  const route = ROUTES[order.route];
  setText($('memo-title'), GUESTS[order.person].name + 'の注文');
  setText($('memo-dish'), MENU[order.menu].name + 'そば');
  setText($('memo-noodle'), noodleName(order.noodle).replace(/そば$/, '') + 'そば');
  setText($('memo-dashi'), dashiName(order.dashi) + 'だし');
  setText($('memo-topping'), MENU[order.menu].topping || '具なし');
  setText($('memo-spices'), 'ネギ' + LEVEL[order.negi] + '・唐辛子' + LEVEL[order.chili]);
  setText($('memo-route'), route.line + '・' + route.destination + '行き');
  // このメモは時計を止めるイベントダイアログと独立して開く。
  regularMemo.showModal();
}

function drawRecipe(view, order) {
  view.recipe.hidden = order.escaping;
  view.escapeTime.hidden = !order.escaping;
  if (order.escaping) {
    setText(view.escapeTime, '逃走まで ' + Math.ceil(order.escapeEnd - service.time) + '秒');
    return;
  }
  const key = [order.noodle, order.dashi, order.menu, order.extra, order.negi, order.chili, order.usual].join('|');
  if (view.recipeKey === key) return;
  view.recipeKey = key;
  if (order.usual) {
    // 常連の「いつもの」は料理名だけ。中身は覚えておいて作る。
    const hidden = recipeBadge('usual', '？ 中身はいつもの');
    view.recipe.replaceChildren(Object.assign(document.createElement('div'), { className: 'recipe-base' }));
    view.recipe.firstChild.append(hidden);
    return;
  }
  const base = document.createElement('div');
  base.className = 'recipe-base';
  const limitedBadge = (kind, label, key) => {
    const badge = recipeBadge(service.isLimited(key) ? 'limited' : kind, label);
    if (service.isLimited(key)) badge.prepend(Object.assign(document.createElement('i'), { textContent: '限定' }));
    return badge;
  };
  base.append(limitedBadge('noodle', noodleName(order.noodle).replace(/そば$/, '') + '麺', order.noodle),
    limitedBadge('dashi', dashiName(order.dashi) + 'だし', order.dashi));
  const toppings = document.createElement('div');
  toppings.className = 'recipe-extras';
  if (order.menu !== 'plain' || !order.extra) toppings.append(recipeBadge('topping', MENU[order.menu].topping || '具なし'));
  // 限定の具（2つ目の具）は札に足さず、お客さんの台詞欄の「限定」札で知らせる。
  if (order.negi !== 'normal') toppings.append(recipeBadge('negi-' + order.negi, 'ネギ' + LEVEL[order.negi]));
  if (order.chili !== 'normal') toppings.append(recipeBadge('chili-' + order.chili, '唐辛子' + LEVEL[order.chili]));
  toppings.classList.toggle('tight', toppings.childElementCount >= 3);
  view.recipe.replaceChildren(base, toppings);
}

function drawSeats() {
  service.seats.forEach((order, index) => {
    const view = seats[index];
    view.customer.hidden = !order;
    view.vacant.hidden = !!order;
    view.seat.classList.toggle('empty', !order);
    if (!order) return;
    const guest = GUESTS[order.person];
    const urgent = order.deadline - service.time <= URGENT_SECONDS;
    view.seat.classList.toggle('escaping', order.escaping);
    view.seat.classList.toggle('urgent', !order.escaping && !order.leaving && urgent);
    view.seat.classList.toggle('leaving', Boolean(order.leaving));
    view.result.hidden = !order.leaving;
    if (order.leaving) {
      view.result.dataset.kind = order.result.kind;
      setText(view.resultTop, order.result.top || '');
      setText(view.resultMain, order.result.main);
    }
    view.seat.dataset.route = order.route;
    showFace(view.portrait, order.person);
    view.memo.hidden = !order.usual || Boolean(order.leaving) || order.escaping;
    view.memo.disabled = !service.handsFree;
    if (!view.memo.hidden) view.memo.setAttribute('aria-label', guest.name + 'の帳場メモ');
    setText(view.name, guest.name);
    setText(view.order, order.escaping ? '食い逃げ中！' : order.dishName || MENU[order.menu].name + 'そば');
    drawRecipe(view, order);
    const route = ROUTES[order.route];
    setText(view.line, route.line);
    setText(view.destination, route.destination + '行き');
    const special = order.limited && !order.escaping ? LIMITED_ITEMS[order.limited] : null;
    view.specialTag.hidden = !special;
    if (special) setText(view.specialTag, '★限定 ' + special.name + (special.kind === 'topping' ? 'のせ' : ''));
    setText(view.quote, '「' + (order.escaping ? 'ごちそうさん！' :
      order.quote || (order.usual ? 'いつもの、お願い！' : guest.hello)) + '」');
    setText(view.action, order.escaping ? 'お会計！ ' + order.clicks + '/5' : 'へいお待ち！');
    view.action.hidden = Boolean(order.leaving);
    view.action.disabled = !service.handsFree || (!order.escaping && !(service.bowl.noodle && service.bowl.dashi));
    view.sellout.hidden = order.escaping || order.leaving || !service.soldOut(order);
    view.sellout.disabled = !service.handsFree;
  });
}

function drawKitchen() {
  const available = service.handsFree;
  setText($('selected-bowl'), '丼 ' + (service.selected + 1) + ' を調理中');
  setText($('noodle-stock'), 'そば ' + state.stock.noodle + '食');
  $('knead').disabled = !available;
  service.bowls.forEach((bowl, index) => {
    const view = bowls[index];
    view.slot.classList.toggle('selected', index === service.selected);
    view.select.setAttribute('aria-pressed', String(index === service.selected));
    view.select.disabled = !available;
    const contents = [bowl.noodle && noodleName(bowl.noodle), bowl.dashi && dashiName(bowl.dashi),
      ...bowl.toppings.map(toppingName)].filter(Boolean);
    const foodText = (bowl.isPerfectCooked ? '★ ' : '') + (contents.join('・') || '空');
    const bowlDescription = '丼 ' + (index + 1) + '、' + foodText +
      '、ネギ' + LEVEL[bowl.negiLevel] + '、唐辛子' + LEVEL[bowl.togarashiLevel];
    if (view.select.getAttribute('aria-label') !== bowlDescription) {
      view.select.setAttribute('aria-label', bowlDescription);
      setText(view.text, foodText);
      paintBowl(view.canvas, bowl);
    }
    for (const { spice, group, key } of view.spices) {
      spice.disabled = !available;
      spice.setAttribute('aria-pressed', String(bowl[group] === key));
    }
    view.discard.disabled = !available || bowl.empty;
  });
  for (const view of [...Object.values(pots), limitedPot]) {
    const pot = view.key && service.pots[view.key];
    if (!pot) continue;
    const stock = service.isLimited(view.key) ? service.limited.left : state.stock.noodle;
    view.boil.disabled = !available || pot.state !== 'idle' || !stock;
    view.drain.disabled = !available || pot.progress < EARLY_DRAIN || Boolean(service.bowl.noodle);
    const early = pot.state === 'boiling' && pot.progress >= EARLY_DRAIN && pot.progress < 70;
    setText(view.drain, pot.perfect ? '今！ 盛る' : early ? 'まだ早い' : '盛る');
    view.pot.classList.toggle('just', pot.perfect);
    view.pot.classList.toggle('early', early);
    view.meter.style.width = pot.progress + '%';
  }
  if (service.limitedKind === 'noodle') setText($('noodle-stock'), 'そば ' + state.stock.noodle + '食・限定 ' + service.limited.left + '食');
  for (const { control, count, group, key } of ingredients) {
    if (!key) continue;
    control.disabled = !available;
    const topping = group === 'topping';
    control.setAttribute('aria-pressed', String(topping ? service.bowl.toppings.includes(key) : service.bowl[group] === key));
    if (count) {
      const remaining = service.isLimited(key) ? service.limited.left : state.stock[key];
      setText(count, '残り' + remaining);
      count.dataset.stock = remaining === 0 ? 'empty' : remaining === 1 ? 'low' : 'normal';
    }
  }
  for (const control of refillButtons) control.disabled = !available;
}

const workPopup = $('work-popup');
workPopup.oncancel = event => event.preventDefault();

function drawRefill() {
  const refill = service.refill;
  if (!refill) {
    if (workPopup.open) workPopup.close();
    return;
  }
  const frying = refill.bowl !== undefined;
  setText($('work-title'), STOCK_NAMES[refill.key] + (frying ? 'を揚げ中…' : 'を補充中…'));
  setText($('work-note'), (frying ? '揚げている' : '補充') + '間も電車は発車します。');
  setText($('work-seconds'), (Math.ceil(refill.left * 10) / 10).toFixed(1) + '秒');
  if (!workPopup.open) workPopup.showModal();
}

function configureLimited() {
  const key = service.limited?.key || null;
  const kind = service.limitedKind;
  limitedPot.key = kind === 'noodle' ? key : null;
  limitedPot.pot.hidden = kind !== 'noodle';
  $('pots').classList.toggle('has-limited', kind === 'noodle');
  if (kind === 'noodle') nameNoodlePot(limitedPot, '限定 ' + LIMITED_ITEMS[key].name);
  for (const [group, entry] of Object.entries(limitedButtons)) {
    entry.key = kind === group ? key : null;
    entry.control.hidden = kind !== group;
    entry.control.dataset.item = entry.key || '';
    if (entry.key) setText(entry.label, '限定 ' + (group === 'dashi' ? dashiName(key) : toppingName(key)));
  }
  $('dashi').classList.toggle('has-limited', kind === 'dashi');
  $('toppings').classList.toggle('has-limited', kind === 'topping');
  $('inventory').classList.toggle('has-limited', kind === 'topping');
}

function startShift() {
  service = practice ? new PracticeService(state) : new Service(state);
  configureLimited();
  showScreen('shop');
  service.tick(0);
  refreshShop();
}
$('open-shop').onclick = startShift;
$('retry-practice-prep').onclick = newPrep;
for (const id of ['skip-practice-prep', 'skip-practice-shop', 'skip-practice-briefing']) {
  $(id).onclick = startRealMorning;
}

function setPracticeFocus(control) {
  if (practiceFocus === control) return;
  practiceFocus?.classList.remove('practice-focus');
  practiceFocus = control;
  practiceFocus?.classList.add('practice-focus');
}

function nextPracticeStep(order) {
  if (order.escaping) return ['食い逃げ中！ 席の「お会計！」を5回連打。', seats[order.seat].action];
  const bowl = service.bowl;
  const pot = service.pots[order.noodle];
  const controls = pots[order.noodle];
  const ingredient = (group, key) => ingredients.find(item => item.group === group && item.key === key).control;
  if ((bowl.dashi && bowl.dashi !== order.dashi) || (bowl.noodle && bowl.noodle !== order.noodle) ||
      bowl.toppings.some(topping => topping !== order.menu)) {
    return ['注文と違う材料が入りました。「破棄」で作り直せます。', bowls[service.selected].discard];
  }
  if (!bowl.noodle && pot.state === 'idle') {
    if (!state.stock.noodle) return ['そばがなくなりました。「仕込む」で補充しましょう。', $('knead')];
    return [NOODLES[order.noodle] + 'そばの「茹でる」を押します。', controls.boil];
  }
  if (!bowl.dashi) return [DASHI[order.dashi] + 'だしを、選んだ丼に入れます。', ingredient('dashi', order.dashi)];
  if (!bowl.noodle) {
    if (pot.progress < 70) return ['釜の目盛りが緑になるまで待ちます。赤で盛ると麺が硬く、茹で直しです。', controls.pot];
    return ['「盛る」を押して麺を丼へ。緑の間ならジャスト湯切り。', controls.drain];
  }
  if (order.menu !== 'plain' && !bowl.toppings.length) {
    const topping = MENU[order.menu].topping;
    if (!state.stock[order.menu]) return [topping + 'を補充しましょう。', refillButtons.find(control => control.dataset.item === order.menu)];
    return [topping + 'を丼に載せます。', ingredient('topping', order.menu)];
  }
  for (const [group, expected, name] of [
    ['negiLevel', order.negi, 'ネギ'], ['togarashiLevel', order.chili, '唐辛子']
  ]) {
    if (bowl[group] === expected) continue;
    const key = expected === 'normal' ? bowl[group] : expected;
    const text = expected === 'normal' ? name + 'の押してあるボタンをもう一度押して、普通に戻します。' :
      name + LEVEL[expected] + 'にします。';
    const control = bowls[service.selected].spices.find(item => item.group === group && item.key === key).spice;
    return [text, control];
  }
  const route = ROUTES[order.route];
  return [route.destination + '行きが発車する前に、席の「へいお待ち！」を押します。', seats[order.seat].action];
}

function drawPracticeGuide() {
  const order = practice ? service.seats[0] : null;
  $('message').hidden = practice;
  $('practice-guide').hidden = !practice;
  for (const [index, { card }] of routeBoards[0].entries()) {
    card.classList.toggle('practice-route', order?.route === index);
  }
  seats[0].seat.classList.toggle('practice-seat', Boolean(order));
  if (order?.leaving) {
    setText($('practice-step'), order.result.kind === 'good' ? '正しく提供できました！' : 'うまくいきませんでした。もう一度やってみましょう。');
    setPracticeFocus(null);
    return;
  }
  if (!order) {
    setPracticeFocus(null);
    return;
  }
  const [text, control] = nextPracticeStep(order);
  setText($('practice-step'), text);
  setPracticeFocus(control);
}

function startRealMorning() {
  if (!practice) return;
  if ($('modal').open) {
    modalAction = null;
    modalKeepsMusic = false;
    $('modal').close();
  }
  setPracticeFocus(null);
  practice = false;
  state = freshDay(1, 0, state.difficulty);
  newPrep();
}

// Measure the complete counter, including temporary buttons, before giving its free height to the portraits.
const shopLayout = $('shop');
const phonePortrait = matchMedia('(max-width: 519px) and (orientation: portrait)');
let portraitFitFrame = 0;

function schedulePortraitFit() {
  if (currentScreen !== 'shop' || portraitFitFrame) return;
  portraitFitFrame = requestAnimationFrame(fitGuestPortraits);
}

function fitGuestPortraits() {
  portraitFitFrame = 0;
  const viewport = window.visualViewport;
  if (currentScreen !== 'shop' || (viewport && viewport.scale > 1.01)) return;
  delete shopLayout.dataset.portraits;
  shopLayout.style.removeProperty('--portrait-fit-size');
  shopLayout.style.removeProperty('--portrait-inline-size');
  if (!phonePortrait.matches) return;

  const portrait = shopLayout.querySelector('.seat:not(.empty) .portrait');
  if (!portrait) return;
  const viewportHeight = Math.min(window.innerHeight, viewport?.height ?? window.innerHeight);
  const safeEdge = parseFloat(getComputedStyle(shopLayout.parentElement).paddingBottom);
  const pageBottom = () => shopLayout.getBoundingClientRect().bottom + window.scrollY;
  const heightLimit = viewportHeight - safeEdge - 2;
  const spare = heightLimit - pageBottom();
  if (spare < 8) return;

  const compactSize = portrait.offsetWidth;
  const scale = portrait.getBoundingClientRect().height / compactSize;
  const maximum = Math.min(portrait.parentElement.offsetWidth, 140);
  const minimum = Math.min(compactSize + 10, maximum);
  if (spare >= 24) {
    shopLayout.dataset.portraits = 'large';
    shopLayout.style.setProperty('--portrait-fit-size', minimum + 'px');
    const remaining = heightLimit - pageBottom();
    if (remaining >= 0) {
      const size = Math.min(maximum, minimum + Math.floor(remaining / scale));
      shopLayout.style.setProperty('--portrait-fit-size', size + 'px');
      return;
    }
    delete shopLayout.dataset.portraits;
    shopLayout.style.removeProperty('--portrait-fit-size');
  }
  const inlineSize = Math.min(Math.floor(maximum * .52), compactSize + Math.min(20, Math.floor(spare / scale)));
  if (inlineSize <= compactSize) return;
  shopLayout.style.setProperty('--portrait-inline-size', inlineSize + 'px');
  if (pageBottom() > heightLimit) shopLayout.style.removeProperty('--portrait-inline-size');
}

if ('ResizeObserver' in window) new ResizeObserver(schedulePortraitFit).observe(shopLayout);
window.addEventListener('resize', schedulePortraitFit);
document.addEventListener('fullscreenchange', schedulePortraitFit);
window.visualViewport?.addEventListener('resize', schedulePortraitFit);

function report(label, heading, copy, rows, actionLabel, action) {
  showScreen('result');
  resultAction = action;
  $('result-label').textContent = label;
  $('result-title').textContent = heading;
  $('result-copy').textContent = copy;
  $('report').replaceChildren(...rows.map(([key, value]) => {
    const row = document.createElement('div');
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = key;
    if (typeof value === 'string' || typeof value === 'number') detail.textContent = value;
    else detail.append(value);
    row.append(term, detail);
    return row;
  }));
  $('next').textContent = actionLabel;
  $('save-note').hidden = practice;
  $('save-note').textContent = saveFailed ? 'このブラウザでは自動保存できませんでした。' : 'ここまで自動保存しました。';
}

function finishPractice() {
  report('はじめての練習', '練習完了！', '3人のお客さんに提供できました。ここからは本番の1日目。朝の仕込みからスタートです。',
    [], '本番の朝の仕込みへ →', startRealMorning);
}

function showRank(element, reputation) {
  const rank = reputationRank(reputation);
  element.dataset.rank = rank.key;
  setText(element, rank.name);
  element.title = '評判 ' + reputation + ' / 100';
}

function rankBadge(reputation) {
  const element = document.createElement('span');
  element.className = 'shop-rank';
  showRank(element, reputation);
  return element;
}

function advanceDay() {
  state = nextDay(state);
  save();
  newPrep();
}

function specialReport() {
  const achievement = SPECIAL_EVENTS[state.specialResult];
  showScreen('special-result');
  showFace($('special-face'), state.specialResult);
  $('special-title').textContent = achievement.title;
  $('special-effect').textContent = achievement.effect;
}
$('special-next').onclick = openGacha;

function gachaItemDetail(key) {
  const item = LIMITED_ITEMS[key];
  return GACHA.kindNames[item.kind] + '・明日だけ' + GACHA.servings + '食分・1杯＋' + GACHA.bonus[item.rarity] + '円';
}

function openGacha() {
  state.phase = 'gacha';
  save();
  showScreen('gacha');
  const pulled = Boolean(state.gachaPull);
  $('gacha-box').hidden = pulled;
  $('gacha-box').disabled = false;
  $('gacha-box').classList.remove('opening');
  $('gacha-result').hidden = !pulled;
  $('gacha-next').hidden = !pulled;
  if (pulled) showGachaResult();
}

function prepareGachaIllustration(itemKey) {
  const image = $('gacha-ingredient');
  const source = 'assets/gacha/' + itemKey + '.webp';
  if (image.getAttribute('src') === source) return;
  // 絵が読めないときは枠ごと隠し、品名と説明だけを出す。
  image.parentElement.hidden = false;
  image.onerror = () => { image.parentElement.hidden = true; };
  image.src = source;
}

function showGachaResult() {
  const item = LIMITED_ITEMS[state.gachaPull];
  prepareGachaIllustration(state.gachaPull);
  $('gacha-result').dataset.rarity = item.rarity;
  $('gacha-rarity').textContent = GACHA.rarityNames[item.rarity];
  $('gacha-name').textContent = item.name;
  $('gacha-detail').textContent = gachaItemDetail(state.gachaPull);
  $('gacha-result').hidden = false;
  $('gacha-next').hidden = false;
}

$('gacha-box').onclick = () => {
  if (state.gachaPull) return;
  $('gacha-box').disabled = true;
  $('gacha-box').classList.add('opening');
  state.gachaPull = drawGacha(state.seed);
  prepareGachaIllustration(state.gachaPull);
  save();
  shopAudio.play(LIMITED_ITEMS[state.gachaPull].rarity === 'normal' ? 'refill' : 'clear');
  setTimeout(() => {
    $('gacha-box').hidden = true;
    showGachaResult();
  }, 900);
};
$('gacha-next').onclick = advanceDay;

function dailyReport() {
  const total = state.total + state.sales;
  const clear = state.phase === 'clear';
  const rows = [['難易度', DIFFICULTIES[state.difficulty].name], ['本日の売上', yen(state.sales)],
    ['提供 / 退店', state.served + '杯 ／ ' + state.missed + '人'], ['本日の評判', state.rep + ' / 100'],
    ['店の称号', rankBadge(state.rep)], ['累計売上', yen(total)]];
  if (clear) rows.push(['達成日数', state.day + '日'],
    ['ランキング用スコア', Math.max(1, 10000 - state.day) * 100000 + Math.min(99999, total)]);
  report('営業日報 ／ ' + state.day + '日目', clear ? '第1ステージ クリア！' : '本日の暖簾をしまう',
    clear ? 'ステージ2へつづく' : '目標まで、あと' + yen(GOAL - total) + '。', rows,
    clear ? 'タイトルへ →' : state.specialResult ? '閉店後のお知らせへ →' : '仕入れガチャへ →', () => {
      if (clear) return title();
      if (state.specialResult) {
        state.phase = 'special-result';
        save();
        specialReport();
      } else openGacha();
    });
}

function boundary() {
  if (state.shift === 2) {
    state.phase = 'summary';
    save();
    dailyReport();
    return;
  }
  const ended = SHIFTS[state.shift].name;
  const next = SHIFTS[++state.shift].name;
  state.pots = Object.fromEntries(Object.entries(service.pots).map(([key, pot]) =>
    [key, { state: pot.state, progress: pot.progress }]));
  save();
  report(state.day + '日目 ／ ' + ended + 'の営業終了', next + 'の暖簾へ', '次の到着に備えましょう。',
    [['ここまでの売上', yen(state.sales)], ['残りのそば', state.stock.noodle + '食'],
      ['累計売上', yen(state.total + state.sales)]], next + 'の営業を始める →', startShift);
}

// 調理の知らせの吹き出し。at があれば、そのボタンのすぐ上に出す（同じ場所の古い吹き出しは置き換える）。
function toastAnchor(at) {
  if (!at) return null;
  const [kind, key] = at.split(':');
  const pot = pots[key] || (limitedPot.key === key ? limitedPot : null);
  if (kind === 'drain') return pot?.drain;
  if (kind === 'boil') return pot?.boil;
  if (kind === 'bowl') return bowls[key]?.discard;
  if (kind === 'seat') return seats[key]?.action;
  return $(kind);
}

function showToast({ text, sub = '', at, kind = 'info' }) {
  const anchor = toastAnchor(at);
  const place = anchor ? at : 'center';
  document.querySelector('.toast[data-place="' + place + '"]')?.remove();
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.dataset.place = place;
  toast.dataset.kind = kind;
  toast.setAttribute('aria-hidden', 'true');
  const main = document.createElement('b');
  main.textContent = text;
  toast.append(main);
  if (sub) {
    const detail = document.createElement('small');
    detail.textContent = sub;
    toast.append(detail);
  }
  if (anchor && anchor.offsetParent) {
    // ボタンの真上（はみ出すときは画面の内側）に、ページの座標で置く。
    toast.classList.add('anchored');
    document.body.append(toast);
    const box = anchor.getBoundingClientRect();
    const half = toast.offsetWidth / 2;
    const center = Math.min(Math.max(box.left + box.width / 2, half + 4), document.documentElement.clientWidth - half - 4);
    toast.style.left = center + window.scrollX + 'px';
    toast.style.top = box.top + window.scrollY - toast.offsetHeight - 10 + 'px';
    const arrow = box.left + box.width / 2 - center;
    toast.style.setProperty('--arrow', arrow + 'px');
  } else {
    $('seats').append(toast);
  }
  setTimeout(() => toast.remove(), 800);
}

function refreshShop() {
  if (currentScreen !== 'shop') return;
  for (const cue of new Set(service.audioCues.splice(0))) shopAudio.play(cue);
  for (const toast of service.toasts.splice(0)) showToast(toast);
  const card = service.card;
  if (memoOrder && (card || memoOrder.leaving || !service.seats.includes(memoOrder))) closeRegularMemo();
  if (state.phase === 'clear' && !card && !service.seats.some(order => order?.leaving)) {
    save();
    dailyReport();
    return;
  }
  setText($('day-label'), practice ? '練習 ' + Math.min(state.served + 1, PRACTICE_ORDERS.length) + ' / ' + PRACTICE_ORDERS.length + '人目' :
    state.day + '日目 ｜ ' + SHIFTS[state.shift].name + ' ｜ ' + DIFFICULTIES[state.difficulty].name);
  $('shop-rank').hidden = practice;
  showRank($('shop-rank'), state.rep);
  setText($('shift-title'), practice ? '注文と発車の練習' : SHIFTS[state.shift].title);
  $('sales-label').hidden = practice;
  $('practice-score-label').hidden = !practice;
  setText($('cash'), practice ? state.served + ' / ' + PRACTICE_ORDERS.length : yen(state.total + state.sales));
  setText($('message'), service.line);
  drawRoutes();
  drawSeats();
  drawKitchen();
  drawPracticeGuide();
  drawRefill();
  if (card && !service.kneading && !modalAction) {
    if (state.phase === 'clear') save();
    const actionLabel = card.practiceBriefing ? '調理する →' : state.phase === 'clear' ? '営業結果へ →' : '営業に戻る →';
    dialog(card.kicker, card.title, card.paragraphs || [card.copy], actionLabel, {
      face: card.face, person: card.person, variant: card.variant, keepMusic: true, practiceBriefing: card.practiceBriefing,
      onClose: () => {
        service.dismissCard();
        refreshShop();
      }
    });
    if (card.sound) shopAudio.play(card.sound);
  } else if (service.finished) {
    if (practice) finishPractice();
    else boundary();
  }
}

$('next').onclick = () => resultAction?.();
$('start').onclick = () => {
  shopAudio.unlock();
  enterFullscreen();
  practice = true;
  state = freshDay(1, 0, chosenDifficulty);
  newPrep();
};
$('resume').onclick = () => {
  shopAudio.unlock();
  practice = false;
  state = load();
  if (!state) return title();
  if (state.phase !== 'clear') enterFullscreen();
  if (state.phase === 'prep') newPrep();
  else if (state.phase === 'shift') startShift();
  else if (state.phase === 'special-result') specialReport();
  else if (state.phase === 'gacha') openGacha();
  else dailyReport();
};

function frame(now) {
  if (!document.hidden && !modalAction && (currentScreen === 'shop' || currentScreen === 'prep')) {
    const dt = previousTime === null ? 0 : (now - previousTime) / 1000;
    previousTime = now;
    if (currentScreen === 'prep') prepStep(dt);
    else {
      service.tick(dt);
      if (service.kneading) prepStep(dt);
      if (now - lastPaint >= 70 || service.card || service.finished || (workPopup.open && !service.refill)) {
        lastPaint = now;
        refreshShop();
      }
    }
  } else previousTime = null;
  requestAnimationFrame(frame);
}

atlasFace($('aya'), 14);
$('goal').textContent = yen(GOAL);
drawAudioToggle();
title();
requestAnimationFrame(frame);
