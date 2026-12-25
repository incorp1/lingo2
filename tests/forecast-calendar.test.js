const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync('js/stats.js', 'utf8');
const stats = source.slice(source.indexOf('function absWhen('), source.indexOf('  renderHeatmap();', source.indexOf('function renderStats('))) + '}';

for (const zone of ['Europe/Oslo', 'UTC']) {
  test(`15: прогноз и завтра по календарю — ${zone}`, t => {
    const previous = process.env.TZ;
    t.after(() => {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    });
    process.env.TZ = zone;
    for (const [month, day] of [[2, 29], [9, 25]]) {
      const at = (offset, hour) => new Date(2026, month, day + offset, hour, 30).getTime();
      for (const hour of [0, 23]) {
        class Clock extends Date {
          constructor(...args) { super(...(args.length ? args : [Clock.now()])); }
          static now() { return at(0, hour); }
        }
        const cards = [-1, 0, 1, 13, 14].flatMap(offset => [0, 23].map(h => ({state: 'review', due: at(offset, h)})));
        let bars;
        const ctx = vm.createContext({Date: Clock, DAY_MS: 86400000, activeCards: () => cards,
          statsHistory: () => ({}), todayKey: (date = new Clock()) => date.toDateString(),
          $: id => ({id}), renderHeatmap() {}, localeTag: () => 'en', t: key => key, relWhen: () => '',
          renderBars(el, data) { if (el.id === '#forecastChart') bars = data; }});
        vm.runInContext(stats, ctx);
        ctx.renderStats();
        assert.deepEqual(Array.from(bars, b => b.value), [4, 2, ...Array(11).fill(0), 2]);
        bars.forEach((bar, i) => {
          assert.equal(bar.label, new Date(at(i, 12)).getDate());
          assert.equal(bar.key, new Date(at(i, 12)).toDateString());
        });
        for (const h of [0, 23]) {
          assert.match(ctx.friendlyWhen(at(0, h)), /when.today/);
          assert.match(ctx.friendlyWhen(at(1, h)), /when.tomorrow/);
          assert.doesNotMatch(ctx.friendlyWhen(at(2, h)), /when.tomorrow/);
        }
      }
    }
  });
}
