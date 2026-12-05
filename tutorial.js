// Practice uses the real kitchen and train clocks with three predictable orders.
const PRACTICE_ORDERS = [
  { person: 'naoki', route: 0, seconds: 75 },
  { person: 'misaki', route: 1, seconds: 65 },
  { person: 'rabbit', route: 2, seconds: 55 }
];

class PracticeService extends Service {
  constructor(state) {
    super(state);
    this.queue = [];
    this.special = null;
    this.catAt = Infinity;
    // 練習では「常連になった！」の知らせは出さない。
    this.noRegularEvents = true;
    this.openPracticeOrder();
  }

  get finished() { return this.s.served >= PRACTICE_ORDERS.length && !this.card && !this.seats[0]; }

  openPracticeOrder(note) {
    const entry = PRACTICE_ORDERS[this.s.served];
    const number = this.s.served + 1;
    const { line, destination } = ROUTES[entry.route];
    this.departures[entry.route] = { begin: this.time, end: this.time + entry.seconds };
    this.addGuest(entry, 0);
    const order = this.seats[0];
    const guest = GUESTS[entry.person];
    if (guest.boss) this.events.pop(); // The tutorial briefing includes the arrival cue.
    const extras = [
      MENU[order.menu].topping || '具なし',
      order.negi !== 'normal' ? 'ネギ' + LEVEL[order.negi] : '',
      order.chili !== 'normal' ? '唐辛子' + LEVEL[order.chili] : ''
    ].filter(Boolean);
    const recipe = [NOODLES[order.noodle] + 'そば', DASHI[order.dashi] + 'だし', ...extras].join('・');
    this.events.push({
      person: entry.person,
      title: guest.name + 'の注文',
      kicker: '練習 ' + number + ' / ' + PRACTICE_ORDERS.length + '人目',
      practiceBriefing: true,
      sound: guest.arrivalCue,
      paragraphs: [
        ...(note ? [note] : []),
        MENU[order.menu].name + 'そばを作ります。注文札は「' + recipe + '」です。',
        'このお客さんは' + line + '・' + destination + '行きに乗ります。発車案内で同じ色の円が空になるまでに出しましょう。',
        ...(guest.boss ? [
          '茹で釜の緑の間に「盛る」を押すとジャスト湯切り。白兎は納得して代金を払います。',
          '連打を練習するなら緑を過ぎてから「盛る」を押しましょう。食い逃げが始まったら、席の「お会計！」を5回連打します。'
        ] : [])
      ]
    });
  }

  // 次の注文（またはやり直し）は、結果を見せたお客さんが席を立ってから開く。
  pay(...args) {
    super.pay(...args);
    if (this.s.served < PRACTICE_ORDERS.length) this.nextNote = '正しく提供できました。次のお客さんの注文を見ましょう。';
  }

  leave(...args) {
    super.leave(...args);
    this.retry = true;
    this.nextNote = this.line + ' 同じ注文をもう一度練習しましょう。';
  }

  tick(dt) {
    super.tick(dt);
    if (!this.nextNote || this.seats[0]) return;
    if (this.retry) {
      for (const bowl of this.bowls) bowl.clear();
      for (const pot of Object.values(this.pots)) pot.reset();
      this.selected = 0;
      this.refill = null;
      // A retry starts with enough ingredients, even after repeated mistakes.
      this.s.stock.noodle = QUALITY[this.s.quality].noodle;
      for (const key of Object.keys(REFILLS)) this.s.stock[key] = 2;
    }
    const note = this.nextNote;
    this.nextNote = '';
    this.retry = false;
    this.openPracticeOrder(note);
  }
}
