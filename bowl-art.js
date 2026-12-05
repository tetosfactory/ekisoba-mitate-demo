// The bowl is drawn in layers so the picture follows the ingredients actually on the counter.
const BROTH_COLORS = {
  katsuo: ['#ed9c46', '#9a431b'],
  niboshi: ['#d28a4d', '#703819'],
  kombu: ['#e9bd6b', '#a2632e']
};

function ellipse(context, x, y, rx, ry, fill, rotation = 0) {
  context.beginPath();
  context.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
  context.fillStyle = fill;
  context.fill();
}

function pathShape(context, fill, outline) {
  context.beginPath();
  outline();
  context.fillStyle = fill;
  context.fill();
}

function paintNoodles(context, noodle) {
  const strands = LIMITED_ITEMS[noodle]?.colors ||
    (noodle === 'juwari' ? ['#755034', '#d6ab70', '#bb8752'] : ['#986035', '#f2d89a', '#d9af72']);
  context.lineCap = 'round';
  for (let index = 0; index < 9; index++) {
    const y = 34 + index * 3.5;
    const inset = Math.abs(index - 4) * 3.8;
    context.beginPath();
    context.moveTo(35 + inset, y + 1);
    context.bezierCurveTo(58, y - 15, 79, y + 14, 103, y - 1);
    context.bezierCurveTo(125, y - 14, 141, y + 10, 154 - inset, y - 1);
    context.lineWidth = 4;
    context.strokeStyle = strands[0];
    context.stroke();
    context.lineWidth = 2.7;
    context.strokeStyle = strands[index % 2 + 1];
    context.stroke();
  }
}

function paintTopping(context, topping, x, y, scale) {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  ellipse(context, 1, 3.5, 20, 9, '#552d25a0');
  switch (topping) {
    case 'egg':
      ellipse(context, -1, 0, 21, 11, '#f9e9bf', -.12);
      ellipse(context, 1, -2, 18, 8, '#fff9dd', -.12);
      ellipse(context, 4, -3, 10, 8, '#df7b13');
      ellipse(context, 4, -4, 9, 7, '#f6a622');
      ellipse(context, 1, -7, 3.7, 2, '#ffe181', -.35);
      break;
    case 'croquette':
      ellipse(context, 0, 1, 19, 11, '#884420', -.16);
      ellipse(context, 0, -2, 19, 10, '#bc6627', -.16);
      for (let index = 0; index < 14; index++) {
        const angle = index * 2.399;
        ellipse(context, Math.cos(angle) * (6 + index % 5 * 2.5), -2 + Math.sin(angle) * (2 + index % 4 * 1.85),
          1.9, 1.2, index % 2 ? '#ed9f3e' : '#9e4d22', angle);
      }
      break;
    case 'tempura':
      pathShape(context, '#d07639', () => {
        context.moveTo(13, -4);
        context.lineTo(26, -14);
        context.lineTo(27, -6);
        context.lineTo(34, -3);
        context.lineTo(17, 0);
        context.closePath();
      });
      ellipse(context, -5, 1, 25, 8, '#b6712e', -.27);
      for (let index = 0; index < 9; index++) {
        ellipse(context, -22 + index * 4.8, 5 - index * 1.4, 5.6, 4.9 + index % 3, index % 3 ? '#f3c15d' : '#e4a342', -.3);
      }
      ellipse(context, -11, -3, 11, 2.3, '#ffe19b', -.31);
      break;
    case 'tanuki':
      for (let index = 0; index < 11; index++) {
        const angle = index * 2.399;
        const dx = Math.cos(angle) * (3 + index * 1.5);
        const dy = Math.sin(angle) * (2 + index * .65);
        ellipse(context, dx, dy, 4, 2.8, index % 2 ? '#f6ca6b' : '#db963e', angle);
      }
      break;
    default: {
      // 仕入れガチャの限定の具は、品ごとの2色で描く。
      const [light, dark] = LIMITED_ITEMS[topping]?.colors || ['#e0c48a', '#8a6a3a'];
      ellipse(context, 0, 1, 19, 10, dark, -.15);
      ellipse(context, -1, -2, 17, 8, light, -.15);
      for (let index = 0; index < 7; index++) {
        const angle = index * 2.399;
        ellipse(context, Math.cos(angle) * 9, -2 + Math.sin(angle) * 4, 3, 2, dark, angle);
      }
    }
  }
  context.restore();
}

function paintSpices(context, bowl) {
  const negi = [[71, 42], [78, 35], [66, 31], [62, 41], [75, 48], [84, 43]];
  const chili = [[118, 49], [127, 45], [113, 55], [122, 54], [128, 51], [109, 48], [130, 55]];
  const count = (level, ordinary, extra) => level === 'nashi' ? 0 : level === 'mashi' ? extra : ordinary;
  for (const [x, y] of negi.slice(0, count(bowl.negiLevel, 3, 6))) {
    ellipse(context, x, y, 4, 2.2, '#27663a', -.37);
    ellipse(context, x + .4, y - .3, 2.9, 1.5, '#a1c965', -.37);
    ellipse(context, x, y, 1.3, .6, '#426b36', -.37);
  }
  for (const [x, y] of chili.slice(0, count(bowl.togarashiLevel, 3, 7))) {
    ellipse(context, x, y, 2, 1.1, '#ad3329', -.45);
    ellipse(context, x, y - .4, .8, .5, '#ef754b');
  }
}

function paintBowl(canvas, bowl) {
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.save();
  context.scale(canvas.width / 188, canvas.height / 108);
  ellipse(context, 94, 96, 69, 7, '#30385a29');
  ellipse(context, 94, 89, 31, 7, '#283e64');

  const ceramic = context.createLinearGradient(22, 62, 168, 85);
  ceramic.addColorStop(0, '#4a6491');
  ceramic.addColorStop(.46, '#839fc2');
  ceramic.addColorStop(.72, '#5879a6');
  ceramic.addColorStop(1, '#30466c');
  pathShape(context, ceramic, () => {
    context.moveTo(9, 44);
    context.bezierCurveTo(15, 77, 50, 93, 84, 94);
    context.lineTo(104, 94);
    context.bezierCurveTo(140, 93, 173, 75, 179, 44);
    context.closePath();
  });
  context.beginPath();
  context.moveTo(31, 72);
  context.bezierCurveTo(66, 95, 122, 96, 156, 72);
  context.strokeStyle = '#dae6e7b7';
  context.lineWidth = 3;
  context.stroke();

  ellipse(context, 94, 43, 85, 34, '#263c62');
  ellipse(context, 94, 42, 81, 32, '#f4efda');
  ellipse(context, 94, 43, 73, 26.5, '#778fab');
  const base = context.createLinearGradient(0, 18, 0, 70);
  const colors = BROTH_COLORS[bowl.dashi] || LIMITED_ITEMS[bowl.dashi]?.colors || ['#bdccda', '#ecf0e9'];
  base.addColorStop(0, colors[0]);
  base.addColorStop(1, colors[1]);
  ellipse(context, 94, 43, 69, 24, base);

  context.save();
  context.beginPath();
  context.ellipse(94, 43, 68, 23.8, 0, 0, Math.PI * 2);
  context.clip();
  if (bowl.noodle) paintNoodles(context, bowl.noodle);
  const positions = bowl.toppings.length === 1 ? [[105, 39]] :
    [[127, 37], [103, 31], [83, 52], [121, 51]];
  bowl.toppings.forEach((topping, index) => {
    paintTopping(context, topping, ...positions[index], bowl.toppings.length === 1 ? .97 : .62);
  });
  if (bowl.dashi || bowl.noodle || bowl.toppings.length) paintSpices(context, bowl);
  context.restore();

  context.beginPath();
  context.ellipse(94, 42, 78, 29, 0, Math.PI * .95, Math.PI * 1.86);
  context.strokeStyle = '#fffaf2b0';
  context.lineWidth = 2;
  context.stroke();
  context.restore();
}
