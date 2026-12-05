// 前作の丼と茹で釜。釜は発車時計と同じ営業時間で進める。
class Bowl {
  constructor() { this.clear(); }
  clear() {
    this.dashi = this.noodle = null;
    this.isPerfectCooked = false;
    this.toppings = [];
    this.negiLevel = this.togarashiLevel = 'normal';
  }
  get empty() {
    return !this.dashi && !this.noodle && !this.toppings.length &&
      this.negiLevel === 'normal' && this.togarashiLevel === 'normal';
  }
}
class NoodlePot {
  constructor() { this.reset(); }
  reset() { this.state = 'idle'; this.progress = 0; }
  advance(seconds, duration) {
    if (this.state !== 'boiling') return;
    this.progress = Math.min(100, this.progress + 100 * seconds / duration);
    if (this.progress === 100) this.state = 'ready';
  }
  get perfect() { return this.progress >= 70 && this.progress <= 90; }
}
