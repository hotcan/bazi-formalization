// 格局判定（取格 / 成败救应 / 有力 / 清浊）与特殊格局结构条件
var fs = require('fs');
eval(fs.readFileSync('../bazi-core.js', 'utf8'));
var issues = [];
function assert(cond, tag, detail) { if (!cond) issues.push({ tag: tag, detail: detail }); }
function chart(gz) { // '丁亥 庚戌 壬子 戊申'
  var p = gz.split(' ');
  return analyzeChart(mockPillars(p.map(function (x) { return TG.indexOf(x[0]); }), p.map(function (x) { return DZ.indexOf(x[1]); })), 1, 2000);
}

// ============ GA. 典型盘的判定 ============
[
  ['丁亥 庚戌 壬子 戊申', '七杀格（成·清）', '戌月本气戊透，庚印化杀'],
  ['辛亥 丙申 辛巳 甲午', '月劫格（成·清）', '辛日申月为月劫，丙官有根、甲财相随'],
  ['甲子 丁丑 庚寅 丙戌', '格局不清', '丑月己癸辛均不透'],
  ['乙卯 戊子 甲午 甲子', '正印格（败）', '日支午冲月令子'],
  ['癸卯 戊午 癸丑 乙卯', '偏财格（败中有救·浊）', '癸比夺财，戊官制劫'],
  ['壬子 癸卯 戊申 己未', '正官格（不成格）', '日主无根，身不能任'],
  ['甲子 己巳 戊辰 壬子', '建禄格', '戊禄在巳'],
  ['甲子 庚午 戊辰 壬子', '阳刃格', '戊刃在午'],
  ['壬寅 乙巳 戊子 壬子', '建禄格（成', '戊禄在巳：戊只是巳的余气，禄格以月令为根，不报格神无根']
].forEach(function (cs) {
  var p = chart(cs[0]).pattern;
  assert(p.label.indexOf(cs[1]) === 0, 'GA·' + cs[0] + ' 应为 ' + cs[1] + '（' + cs[2] + '）', { label: p.label, reasons: p.reasons });
});

// 特殊格局类别：从革格是金之专旺，不是从格
[['从革格', 'zhuan'], ['炎上格', 'zhuan'], ['从财格', 'cong'], ['从势格', 'cong'], ['从格', 'cong'], ['木火通明', 'other'], [null, null]].forEach(function (x) {
  assert(specialPatternKind(x[0]) === x[1], 'GA·specialPatternKind(' + x[0] + ') 应为 ' + x[1], specialPatternKind(x[0]));
});

// 两派对照：客户式典型盘（正印格败中有救）——印为格神（格局派喜），财为破格（格局派忌）
(function () {
  var c = chart('庚午 己卯 丙子 丁酉'), v = patternSchoolView(c.pillars, c.pattern, c.usefulGod);
  assert(v.active && v.elements[0].geju === '喜' && v.elements[3].geju === '忌', 'GA·两派对照：正印格印喜、财忌', v.elements.map(function (e) { return WX[e.wx] + e.geju; }));
  var y = patternFlowVerdict(c.pillars, c.pattern, 1, 5); // 乙巳：乙正印（相/格神）+ 巳比肩（救神，原局庚财透）
  assert(y.verdict === '喜', 'GA·乙巳年格局派为喜', y);
})();

// ============ GB. 结构不变量（抽样 6000 盘） ============
(function () {
  var seed = 12345, rnd = function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  var cnt = { '成': 0, '救': 0, '败': 0, '不成': 0, '不清': 0 }, sp = 0, N = 6000;
  for (var n = 0; n < N; n++) {
    var yN = Math.floor(rnd() * 60), mi = Math.floor(rnd() * 12), dN = Math.floor(rnd() * 60), h = Math.floor(rnd() * 12);
    var ty = yN % 10, tm = ((ty % 5) * 2 + 2 + mi) % 10, td = dN % 10, th = ((td % 5) * 2 + h) % 10;
    var c = analyzeChart(mockPillars([ty, tm, td, th], [yN % 12, (mi + 2) % 12, dN % 12, h]), 1, 2000);
    var p = c.pattern, ug = c.usefulGod, w0 = c.pillars.dayMasterWx;
    cnt[p.status]++;
    var good = p.status === '成' || p.status === '救';
    assert(cnt.hasOwnProperty(p.status), 'GB1·状态取值', p);
    assert(good === (p.grade === '清' || p.grade === '浊'), 'GB2·只有成格/有救才分清浊', p);
    assert(p.status !== '救' || (p.grade === '浊' && p.rescue.length > 0), 'GB3·败中有救必有救神且为浊', p);
    assert((p.status === '不清') === (p.name === null), 'GB4·格局不清不立格名', p);
    assert(!p.special || !p.reasons.some(function (r) { return /格神.*无根/.test(r); }), 'GB4b·禄刃格不报格神无根', p);
    assert(p.breaker.indexOf('') < 0, 'GB4c·破格之神不含空串', p);
    // 两派对照：集合互不重叠；格局不清无视图；冲突判定与定义一致；流年判断取值合法
    var pv = patternSchoolView(c.pillars, p, ug);
    assert(pv.active === (p.status !== '不清'), 'GB5·格局不清才无格局派视图', p.label);
    if (pv.active) {
      assert(!p.xiangSS.some(function (s) { return p.breakSS.indexOf(s) >= 0; }), 'GB5b·相神与破格之神不重叠', p);
      pv.elements.forEach(function (e) {
        assert(e.conflict === ((e.geju === '喜' && ug.weights[e.wx] < -0.05) || (e.geju === '忌' && ug.weights[e.wx] > 0.05)), 'GB5c·两派冲突判定', e);
      });
      var fv = patternFlowVerdict(c.pillars, p, n % 10, n % 12, (n + 3) % 10, (n + 5) % 12);
      assert(['喜', '忌', '平'].indexOf(fv.verdict) >= 0 && Math.abs(fv.score) <= 1.5 + 1e-9, 'GB5d·流年判断取值', fv);
    }
    var spk = specialPatternKind(ug.specialPattern);
    assert(spk !== 'cong' || (c.strength.r < 0.15 && !c.strength.hasRoot), 'GB4d·从格必极弱无根', ug.specialPattern);
    assert(spk !== 'zhuan' || c.strength.r > 0.85, 'GB4e·专旺必极强', ug.specialPattern);
    assert(!good || p.xiang.length > 0, 'GB5·成格必有相神', p);
    assert(['比肩格', '劫财格'].indexOf(p.name) < 0, 'GB6·不出现比肩格/劫财格', p);
    if (ug.specialPattern) sp++;
    var oth = [ty, tm, th].map(tgWx);
    if (ug.specialPattern && /^从[财杀儿势]?格$/.test(ug.specialPattern))
      assert(!oth.some(function (wx) { return wx === w0 || wx === (w0 + 4) % 5; }), 'GB7·从格不透印比', ug.specialPattern);
    if (ug.specialPattern && /^(曲直|炎上|稼穑|从革|润下)格$/.test(ug.specialPattern))
      assert(oth.indexOf((w0 + 3) % 5) < 0, 'GB8·专旺不透官杀', ug.specialPattern);
  }
  // "成格者少"：成格 + 败中有救 应明显少于半数；特殊格局应罕见
  var okPct = (cnt['成'] + cnt['救']) / N;
  assert(okPct > 0.15 && okPct < 0.40, 'GB9·成格比例在 15%–40%', cnt);
  assert(sp / N < 0.06, 'GB10·特殊格局 < 6%', sp / N);
  console.log('抽样分布:', JSON.stringify(cnt), '特殊格局', (sp / N * 100).toFixed(1) + '%');
})();

console.log('格局判定测试');
console.log('失败项:', issues.length);
issues.forEach(function (x) {
  console.log('  ✗', x.tag);
  console.log('    ', JSON.stringify(x.detail).slice(0, 300));
});
console.log('─'.repeat(60));
if (issues.length === 0) console.log('全部通过');
