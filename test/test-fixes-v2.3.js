// v2.3 修复回归测试
//   1. 真太阳时跨午夜：日柱按真太阳时所在日
//   2. 晚子时归本日（sameDay）：日柱用当日，时柱按次日子时起
//   3. 子初换日（nextDay）：出生绝对时刻不变（节气/起运不受派别影响）
//   4. 起运月份不出现 12
//   5. 三会/三合/半三合化成：合化五行力量增加而非被削减
//   6. 流月计算可正常运行
var fs = require('fs');
var window = {};
var document = { getElementById: function () { return null; }, addEventListener: function () {} };
eval(fs.readFileSync('../bazi-core.js', 'utf8'));

var fails = [];
function assert(cond, name, info) {
  if (!cond) { fails.push(name); console.log('  ✗', name, info ? JSON.stringify(info) : ''); }
  else console.log('  ✓', name);
}
// 独立的日柱计算（不依赖系统代码）：公历 → JDN → 干支
function refJDN(y, m, d) {
  var a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
function refDayGZ(y, m, d) { var n = (refJDN(y, m, d) + 49) % 60; return TG[n % 10] + DZ[n % 12]; }
function refHourGZ(dayStemChar, d_hour) { var t = TG.indexOf(dayStemChar); return TG[(2 * (t % 5) + d_hour) % 10] + DZ[d_hour]; }
function chart(y, m, d, hh, mm, lon, mode) { return calcPillars(y, m, d, hourMinToBranch(hh, mm), lon, hh, mm, mode); }
function gz(p) { return TG[p.t] + DZ[p.d]; }

console.log('── 0. 独立日柱基准 ──');
assert(refDayGZ(1949, 10, 1) === '甲子', '1949-10-01 为甲子日（独立基准）');
assert(refDayGZ(2000, 1, 1) === '戊午', '2000-01-01 为戊午日（独立基准）');

console.log('── 1. 真太阳时跨午夜 ──');
var a = chart(2000, 6, 15, 0, 30, 100, 'sameDay'); // 真太阳时 6/14 23:09
assert(a.tsAdj.dayShift === -1 && a.tsAdj.trueHH === 23, 'A·西部 00:30 → 真太阳时前一日 23 点', { shift: a.tsAdj.dayShift, hh: a.tsAdj.trueHH });
assert(gz(a.day) === refDayGZ(2000, 6, 14), 'A·日柱按真太阳时所在日 6/14', { got: gz(a.day), want: refDayGZ(2000, 6, 14) });
assert(gz(a.hour) === refHourGZ(refDayGZ(2000, 6, 15)[0], 0), 'A·晚子时时柱按次日日干', { got: gz(a.hour) });
var b = chart(2000, 6, 14, 23, 30, 120, 'sameDay');
assert(gz(a.day) === gz(b.day) && gz(a.hour) === gz(b.hour), 'A 与 B（同为 6/14 真太阳时晚子时）四柱日时一致', { a: gz(a.day) + gz(a.hour), b: gz(b.day) + gz(b.hour) });
var c = chart(2000, 6, 14, 23, 50, 130, 'sameDay'); // 真太阳时 6/15 00:30
assert(c.tsAdj.dayShift === 1, 'C·东部 23:50 → 真太阳时次日', { shift: c.tsAdj.dayShift });
assert(gz(c.day) === refDayGZ(2000, 6, 15), 'C·日柱按真太阳时所在日 6/15', { got: gz(c.day), want: refDayGZ(2000, 6, 15) });
var d = chart(2000, 6, 15, 0, 30, 120, 'sameDay');
assert(gz(c.day) === gz(d.day) && gz(c.hour) === gz(d.hour), 'C 与 D（同为 6/15 真太阳时早子时）日时一致', { c: gz(c.day) + gz(c.hour), d: gz(d.day) + gz(d.hour) });
var e = chart(2000, 6, 14, 12, 0, 120, 'sameDay');
assert(e.tsAdj.dayShift === 0 && gz(e.day) === refDayGZ(2000, 6, 14), '正午不跨日');

console.log('── 2. 晚子时两派 ──');
var e1 = chart(2000, 6, 14, 0, 30, 120, 'sameDay');
var f1 = chart(2000, 6, 14, 23, 30, 120, 'sameDay');
assert(gz(e1.day) === gz(f1.day), 'sameDay·同日 00:30 与 23:30 日柱相同');
assert(gz(e1.hour) !== gz(f1.hour), 'sameDay·同日 00:30 与 23:30 时柱不同', { early: gz(e1.hour), late: gz(f1.hour) });
assert(gz(f1.hour) === refHourGZ(refDayGZ(2000, 6, 15)[0], 0), 'sameDay·23:30 时柱 = 次日子时', { got: gz(f1.hour) });
var n1 = chart(2000, 6, 14, 23, 30, 120, 'nextDay');
assert(gz(n1.day) === refDayGZ(2000, 6, 15) && gz(n1.hour) === gz(f1.hour), 'nextDay·日柱次日，时柱与 sameDay 相同', { day: gz(n1.day), hour: gz(n1.hour) });

console.log('── 3. 子初换日不改变出生绝对时刻 ──');
// 2024 惊蛰 = 3 月 5 日 10:23（北京时间）；3/4 23:30 出生仍在寅月
var s3 = chart(2024, 3, 4, 23, 30, 120, 'sameDay');
var n3 = chart(2024, 3, 4, 23, 30, 120, 'nextDay');
assert(Math.abs(s3.birthJD - n3.birthJD) < 1e-9, 'nextDay 与 sameDay 的 birthJD 相同');
assert(gz(n3.month) === gz(s3.month) && DZ[n3.month.d] === '寅', '惊蛰前一晚 23:30·nextDay 月柱仍为寅月', { same: gz(s3.month), next: gz(n3.month) });
// 跨年夜：12/31 23:30 年柱不受派别影响
var y1 = chart(1999, 12, 31, 23, 30, 120, 'nextDay');
assert(y1.yearForPillar === 1999, '12/31 夜子时 nextDay 年柱仍按立春定年', { got: y1.yearForPillar });

console.log('── 4. 起运月份范围 ──');
var badMonths = [];
for (var i = 0; i < 400; i++) {
  var yy = 1950 + (i % 70), mo = 1 + (i * 7) % 12, dd = 1 + (i * 11) % 28, h = (i * 5) % 24;
  var ch = calcFullChart(yy, mo, dd, hourMinToBranch(h, 0), 120, h, 0, i % 2, 'sameDay');
  var sm = ch.daYun.startMonths;
  if (!(sm >= 0 && sm <= 11)) badMonths.push(yy + '-' + mo + '-' + dd + ' ' + h + '时 → ' + sm);
}
assert(badMonths.length === 0, '400 盘起运月份均在 0–11', badMonths.slice(0, 5));

console.log('── 5. 合局化成 ──');
function wxAfter(stems, branches) {
  var p = mockPillars(stems, branches, []); p.kongWang = [];
  var V = calcWxVector(p), mc = calcMonthlyCorrection(V.slice(), p.month.d);
  var eff = applyDzEffects(mc.V, p.branches, detectDzRelations(p.branches), p.stems, []);
  return { before: mc.V, after: eff.Vmc };
}
var hui = wxAfter([6, 7, 6, 7], [2, 3, 4, 8]); // 寅卯辰三会木·卯月
assert(hui.after[0] > hui.before[0], '寅卯辰三会木局化成·木力增强', { before: hui.before[0].toFixed(2), after: hui.after[0].toFixed(2) });
var he3 = wxAfter([6, 7, 6, 7], [11, 3, 7, 8]); // 亥卯未三合木·卯月
assert(he3.after[0] > he3.before[0], '亥卯未三合木局化成·木力增强', { before: he3.before[0].toFixed(2), after: he3.after[0].toFixed(2) });
var he3n = wxAfter([6, 7, 6, 7], [11, 9, 3, 7]); // 亥卯未·酉月不化
assert(he3n.after[0] < he3n.before[0], '亥卯未三合木局不化·互绊减力', { before: he3n.before[0].toFixed(2), after: he3n.after[0].toFixed(2) });

console.log('── 5b. 1986 夏令时起始日 ──');
var dA = chart(1986, 4, 20, 12, 0, 120, 'sameDay');
assert(!dA.tsAdj.dst.isDST, '1986-04-20 不在夏令时（1986 年自 5 月 4 日起）');
var dB = chart(1986, 5, 4, 0, 30, 120, 'sameDay');
assert(!dB.tsAdj.dst.isDST, '1986-05-04 00:30 尚未切换（02:00 起）');
var dC = chart(1986, 5, 4, 3, 30, 120, 'sameDay');
assert(dC.tsAdj.dst.isDST && dC.tsAdj.dst.stdHH === 2, '1986-05-04 03:30 为夏令时 → 标准时 02:30');
var dD = chart(1987, 6, 1, 0, 30, 120, 'sameDay');
assert(dD.tsAdj.dst.isDST && dD.tsAdj.dst.stdD === 31 && gz(dD.day) === refDayGZ(1987, 5, 31), '夏令时 00:30 → 前一日 23:30，日柱按前一日', { d: gz(dD.day) });

console.log('── 4b. 大运起始年份 = 交运当年 ──');
var dyBad = [], gapBad = 0;
for (var i = 0; i < 300; i++) {
  var yy = 1940 + (i * 7) % 80, mo = 1 + (i * 5) % 12, dd = 1 + (i * 13) % 28, h = (i * 7) % 24;
  var ch = calcFullChart(yy, mo, dd, hourMinToBranch(h, 0), 120, h, 0, i % 2, 'sameDay');
  var td = calcPreciseTransitDates(ch.pillars, ch.daYun, yy);
  ch.daYun.periods.forEach(function (p, k) {
    if (parseInt(td[k].transitDate) !== p.yr0 && dyBad.length < 3) dyBad.push(yy + '-' + mo + '-' + dd + ' 第' + (k + 1) + '步 yr0=' + p.yr0 + ' 交运=' + td[k].transitDate);
    if (k > 0 && p.yr0 !== ch.daYun.periods[k - 1].yr1 + 1) gapBad++;
  });
}
assert(dyBad.length === 0, '大运 yr0 与精确交运年份一致', dyBad);
assert(gapBad === 0, '相邻大运年份首尾衔接');
var w = calcFullChart(1954, 11, 27, hourMinToBranch(12, 0), 120, 12, 0, 0, 'sameDay');
assert(w.daYun.periods[0].yr0 === 1961, '1954-11-27 女·6岁5月起运 → 首步大运 1961 年起', { yr0: w.daYun.periods[0].yr0, age: w.daYun.startAge + '岁' + w.daYun.startMonths + '月' });
var bj = calcPillars(1995, 1, 10, hourMinToBranch(10, 0), 120, 10, 0, 'sameDay');
assert(jdToDateStr(bj.birthJD + 8 / 24) === '1995年1月10日 10:00', '交运时间按北京时间显示', jdToDateStr(bj.birthJD + 8 / 24));

console.log('── 6. 流月 ──');
var cm = calcFullChart(1990, 5, 20, hourMinToBranch(10, 0), 120, 10, 0, 1, 'sameDay');
var mf = calcMonthFortune(cm.daYun.periods[2].yr0 + 1, 3, cm.pillars, cm.daYun, cm.strength, cm.usefulGod, cm.gammaVec);
assert(mf && isFinite(mf.F) && mf.delta.every(isFinite), '流月计算结果为有限数', { F: mf && mf.F });

console.log('════════════════════════════════════════');
console.log('失败项: ' + fails.length);
if (fails.length) process.exitCode = 1;
