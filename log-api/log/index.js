// 八字系统访客日志写入接口（服务端）
//
// 浏览器 POST 排盘信息到 /api/log，本函数校验后写入 Azure Table（BaziLogs）。
// - 页面不含任何凭据。写表授权只在服务端：优先用 LOG_TABLE_SAS（仅 BaziLogs 表、仅添加，
//   绑定存储访问策略可随时吊销）；未设置时用托管身份（需授予该表的 Table Data Contributor 角色）。
// - IP 由服务端从请求头读取（不再依赖浏览器调用第三方服务）。
// - 只接受来自本站来源（Origin）的请求；字段做长度/格式校验；同一 IP 限频。
// 依赖：无（Node 内置 fetch），Azure Functions Node.js v3 编程模型（function.json）。

'use strict';

const ACCOUNT = process.env.LOG_TABLE_ACCOUNT || 'hotcanweb';
const TABLE = process.env.LOG_TABLE_NAME || 'BaziLogs';
const ALLOWED_ORIGINS = (process.env.LOG_ALLOWED_ORIGINS || 'https://www.hotcangroup.com,https://hotcangroup.com')
  .split(',').map(function (s) { return s.trim(); }).filter(Boolean);

// 同一 IP：10 分钟内最多 20 条（单实例内存计数，足以挡住简单刷写）
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 20;
const hits = new Map();

let cachedToken = null;
let cachedTokenExp = 0;

function rateLimited(ip, now) {
  const arr = (hits.get(ip) || []).filter(function (t) { return now - t < RATE_WINDOW_MS; });
  if (arr.length >= RATE_MAX) { hits.set(ip, arr); return true; }
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) { // 防止内存无限增长
    for (const [k, v] of hits) { if (!v.length || now - v[v.length - 1] >= RATE_WINDOW_MS) hits.delete(k); }
  }
  return false;
}

// x-forwarded-for 形如 "1.2.3.4:5678, 10.0.0.1" 或 "[2001:db8::1]:443"
function clientIp(headers) {
  const xff = String(headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (!xff) return '';
  if (xff.startsWith('[')) return xff.slice(1, xff.indexOf(']') > 0 ? xff.indexOf(']') : undefined);
  const colons = (xff.match(/:/g) || []).length;
  if (colons === 1) return xff.split(':')[0]; // IPv4:port
  return xff; // IPv4 或不带端口的 IPv6
}

function clean(s, max) {
  return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
}

const BIRTH_RE = /^\d{3,4}-\d{1,2}-\d{1,2} \d{1,2}:\d{1,2}$/;
const BAZI_RE = /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]( [甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]){3}$/;

function validate(body) {
  if (!body || typeof body !== 'object') return null;
  const birth = clean(body.birth, 20);
  const bazi = clean(body.bazi, 11);
  const gender = body.gender === '男' || body.gender === '女' ? body.gender : '';
  if (!BIRTH_RE.test(birth) || !BAZI_RE.test(bazi) || !gender) return null;
  return {
    Name: clean(body.name, 50),
    Birth: birth,
    Bazi: bazi,
    Gender: gender,
    Location: clean(body.location, 60)
  };
}

async function getToken() {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && now < cachedTokenExp - 300) return cachedToken;
  const url = process.env.IDENTITY_ENDPOINT + '?resource=' + encodeURIComponent('https://storage.azure.com/') + '&api-version=2019-08-01';
  const r = await fetch(url, { headers: { 'X-IDENTITY-HEADER': process.env.IDENTITY_HEADER } });
  if (!r.ok) throw new Error('managed identity token request failed: HTTP ' + r.status);
  const j = await r.json();
  cachedToken = j.access_token;
  cachedTokenExp = Number(j.expires_on) || now + 3000;
  return cachedToken;
}

async function insertEntity(entity) {
  // 两种授权方式（都只在服务端）：
  // 1) LOG_TABLE_SAS：仅限 BaziLogs 表、仅"添加"权限的 SAS，绑定表上的存储访问策略（删策略即可吊销）；
  // 2) 否则用托管身份取 Entra 令牌（需要 Owner 授予 Storage Table Data Contributor 角色）。
  const sas = (process.env.LOG_TABLE_SAS || '').replace(/^\?/, '');
  const url = 'https://' + ACCOUNT + '.table.core.windows.net/' + TABLE + (sas ? '?' + sas : '');
  const auth = sas ? {} : { 'Authorization': 'Bearer ' + (await getToken()) };
  const r = await fetch(url, {
    method: 'POST',
    headers: {
      ...auth,
      'x-ms-version': '2020-12-06',
      'x-ms-date': new Date().toUTCString(),
      'DataServiceVersion': '3.0;NetFx',
      'MaxDataServiceVersion': '3.0;NetFx',
      'Content-Type': 'application/json',
      'Accept': 'application/json;odata=nometadata',
      'Prefer': 'return-no-content'
    },
    body: JSON.stringify(entity)
  });
  if (r.status !== 204 && r.status !== 201) {
    const txt = await r.text().catch(function () { return ''; });
    throw new Error('table insert failed: HTTP ' + r.status + ' ' + txt.slice(0, 300));
  }
}

module.exports = async function (context, req) {
  const headers = req.headers || {};
  const origin = String(headers.origin || '');
  if (ALLOWED_ORIGINS.indexOf(origin) < 0) {
    context.res = { status: 403, body: '' };
    return;
  }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  else if (Buffer.isBuffer(body)) { try { body = JSON.parse(body.toString('utf8')); } catch (e) { body = null; } }
  const fields = validate(body);
  if (!fields) {
    context.res = { status: 400, body: '' };
    return;
  }

  const ip = clientIp(headers);
  const now = Date.now();
  if (rateLimited(ip || 'unknown', now)) {
    context.res = { status: 429, body: '' };
    return;
  }

  const d = new Date(now);
  const entity = Object.assign({
    PartitionKey: d.toISOString().slice(0, 10),
    RowKey: now + '_' + Math.random().toString(36).slice(2, 10),
    IP: ip,
    Source: origin.replace(/^https?:\/\//, ''),
    UA: clean(headers['user-agent'], 200)
  }, fields);

  try {
    await insertEntity(entity);
    context.res = { status: 204, body: '' };
  } catch (e) {
    context.log.error(e.message);
    context.res = { status: 502, body: '' };
  }
};

// 供本地测试使用
module.exports._internal = { validate: validate, clientIp: clientIp, rateLimited: rateLimited };
