// GET /api/search?q=text[&after=cursor]   players whose current OR past name contains text, highest level first
// GET /api/search?id=userId               that player's username history
// POST /api/search?id=userId              ask the game server for this player, then save new name or level
// Netlify environment variables: TURSO_URL, TURSO_TOKEN (read AND write), NAKAMA_EMAIL, NAKAMA_PASSWORD (optional)
export const config = { path: '/api/search' };

const arg = v => v === null ? { type: 'null' }
  : typeof v === 'number' ? { type: 'integer', value: String(v) } : { type: 'text', value: v };
const stmt = (sql, args = []) => ({ sql, args: args.map(arg) });

async function turso(request) {
  const url = process.env.TURSO_URL.replace('libsql://', 'https://') + '/v2/pipeline';
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.TURSO_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests: [request, { type: 'close' }] }),
  });
  const out = (await res.json()).results?.[0];
  if (!res.ok || out?.type !== 'ok') throw new Error('database: ' + (out?.error?.message || 'HTTP ' + res.status));
  return out.response.result;
}

async function query(sql, args) {
  const { cols, rows } = await turso({ type: 'execute', stmt: stmt(sql, args) });
  return rows.map(r => Object.fromEntries(cols.map((c, i) =>
    [c.name, r[i].type === 'null' ? null : r[i].type === 'integer' ? Number(r[i].value) : r[i].value])));
}

// Run statements as one transaction: each only runs if the one before worked, otherwise everything is undone.
async function transaction(list) {
  const all = [stmt('BEGIN IMMEDIATE'), ...list, stmt('COMMIT')];
  const steps = all.map((s, i) => (i ? { condition: { type: 'ok', step: i - 1 }, stmt: s } : { stmt: s }));
  steps.push({ condition: { type: 'not', cond: { type: 'ok', step: all.length - 1 } }, stmt: stmt('ROLLBACK') });
  const result = await turso({ type: 'batch', batch: { steps } });
  const failed = result.step_errors.find(Boolean);
  if (failed) throw new Error('database write: ' + (failed.message || failed));
}

/* ---- Game server (same calls as rbr_archiver.py) ---- */
const GAME = process.env.RBR_API_BASE || 'https://dev-nakama.winterpixel.io/v2';
let session = null;   // reused while the function stays warm

async function game(path, auth, body) {
  const res = await fetch(GAME + path, {
    method: 'POST',
    headers: { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json',
      Origin: 'https://rocketbotroyale2.winterpixel.io', 'User-Agent': 'rbr-community-site/1.0' },
    body,
  });
  if (!res.ok) { session = null; throw new Error((path.includes('authenticate') ? 'game login' : 'game profile request') + ': HTTP ' + res.status); }
  return res.json();
}

async function gameProfile(id) {
  if (!session || Date.now() > session.expires) {
    const data = await game('/account/authenticate/email?create=false', 'Basic OTAyaXViZGFmOWgyZTlocXBldzBmYjlhZWIzOTo=',
      // same defaults as rbr_archiver.py, used when the variables are not set
      JSON.stringify({ email: process.env.NAKAMA_EMAIL || 'test6969khan@test.com', password: process.env.NAKAMA_PASSWORD || 'password',
        vars: { client_version: '9999999999' } }));
    session = { token: data.token, expires: Date.now() + 50 * 60 * 1000 };
  }
  const res = await game('/rpc/rpc_get_users_with_profile', 'Bearer ' + session.token,
    JSON.stringify(JSON.stringify({ ids: [id] })));
  let data = res.payload ?? res;
  if (typeof data === 'string') data = JSON.parse(data);
  const list = Array.isArray(data) ? data : data.users || data.profiles || data.records || data.values || [];
  // only accept the profile that really is this player
  return list.find(o => [o, o.user].some(x => x && Object.values(x).some(v => String(v).toLowerCase() === id)));
}

const BLOCK = 10000000;   // pid numbers per level (must match rbr_names_export.py)
const MINE = 'BETWEEN (SELECT pid FROM players WHERE user_id = ?) * 1000 AND (SELECT pid FROM players WHERE user_id = ?) * 1000 + 999';

async function record(id) {
  const missing = ['TURSO_URL', 'TURSO_TOKEN'].filter(k => !process.env[k]);
  if (missing.length) throw new Error('missing Netlify variables: ' + missing.join(', '));
  const profile = await gameProfile(id);
  const name = String(profile?.display_name || profile?.username || '').trim().slice(0, 64);
  if (!name) return { saved: false, reason: 'the game server returned no name for this id' };
  let meta = profile.metadata || {};
  if (typeof meta === 'string') meta = JSON.parse(meta);

  const [player] = await query('SELECT name, level FROM players WHERE user_id = ?', [id]);
  const found = parseInt(meta.progress?.level, 10);
  const level = Number.isNaN(found) ? player?.level ?? null : found;
  if (player && player.name === name && player.level === level) return { saved: false, reason: 'already up to date', name, level };

  const names = player ? await query(`SELECT name, first_season, last_season, first_seen, last_seen FROM names
    WHERE id ${MINE} ORDER BY id`, [id, id]) : [];
  const today = new Date().toISOString().slice(0, 10);
  const old = names.find(n => n.name.toLowerCase() === name.toLowerCase());
  const current = { ...old, name, first_seen: old?.first_seen || today, last_seen: today };
  const history = [current, ...names.filter(n => n !== old)].slice(0, 1000);

  const base = (9999 - Math.min(9999, level ?? -1)) * BLOCK;
  const list = [];
  if (player) list.push(
    stmt(`INSERT INTO search (search, rowid, name) SELECT 'delete', id, name FROM names WHERE id ${MINE}`, [id, id]),
    stmt(`DELETE FROM names WHERE id ${MINE}`, [id, id]),
    stmt('DELETE FROM players WHERE user_id = ?', [id]));
  list.push(stmt(`INSERT INTO players (pid, user_id, name, level)
    SELECT COALESCE(MAX(pid) + 1, ?), ?, ?, ? FROM players WHERE pid BETWEEN ? AND ?`,
    [base, id, name, level, base, base + BLOCK - 1]));
  history.forEach((n, i) => list.push(
    stmt(`INSERT INTO names (id, name, current, first_season, last_season, first_seen, last_seen)
      SELECT pid * 1000 + ?, ?, ?, ?, ?, ?, ? FROM players WHERE user_id = ?`,
      [i, n.name, i === 0 ? 1 : 0, n.first_season ?? null, n.last_season ?? null, n.first_seen ?? null, n.last_seen ?? null, id])));
  list.push(stmt(`INSERT INTO search (rowid, name) SELECT id, name FROM names WHERE id ${MINE}`, [id, id]));
  await transaction(list);
  return { saved: true, name, level };
}

const COUNT_LIMIT = 5000;   // the total shows as "…+" beyond this many matching names

const reply = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store' },   // a saved name change must show on the very next search
});

// Search results and counts are shared between visitors for a minute, so repeats never reach the database.
// Server-Timing shows the database time in the browser's network tab (Timing).
const shared = (body, started) => Response.json(body, { headers: {
  'Cache-Control': 'public, max-age=0, must-revalidate',
  'Netlify-CDN-Cache-Control': 'public, durable, max-age=60',
  'Netlify-Vary': 'query',
  'Server-Timing': 'db;dur=' + (Date.now() - started),
} });

export default async req => {
  const started = Date.now();
  const p = new URL(req.url).searchParams;
  try {
    const id = p.get('id');
    if (req.method === 'POST') {
      if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id || '')) return reply({ error: 'Bad id.' }, 400);
      return Response.json(await record(id.toLowerCase()), { headers: { 'Cache-Control': 'no-store' } });
    }
    if (id) {
      const history = await query(
        `SELECT n.name, n.current, n.first_season, n.last_season, n.first_seen, n.last_seen
         FROM players p JOIN names n ON n.id BETWEEN p.pid * 1000 AND p.pid * 1000 + 999
         WHERE p.user_id = ?`, [id.toLowerCase()]);
      return reply({ history });
    }
    const q = (p.get('q') || '').trim().slice(0, 64);
    const after = Math.max(0, parseInt(p.get('after'), 10) || 0);
    if (!q) return reply({ players: [], next: null });
    const size = 30;   // small pages load faster; "Show more" fetches the next one
    // Level filter: each level owns a block of ids, so it is just a range of the index (no extra reading).
    const level = k => { const v = parseInt(p.get(k), 10); return Number.isNaN(v) ? null : Math.max(0, Math.min(9999, v)); };
    const min = level('min'), max = level('max');
    const from = max === null ? 0 : (9999 - max) * BLOCK * 1000 - 1;            // ids must be above this
    const to = min === null ? Number.MAX_SAFE_INTEGER : (10000 - min) * BLOCK * 1000;   // and below this
    const names = p.get('names');   // 'current', 'past' or anything else for both
    const current = names === 'current' ? ' AND n.current = 1' : names === 'past' ? ' AND n.current = 0' : '';
    // 3+ characters: substring match, unless "exact" is ticked. 1-2 characters are too short for the index, so always exact.
    const long = [...q].length >= 3 && !p.get('exact');
    const match = long
      ? `FROM search s JOIN names n ON n.id = s.rowid WHERE search MATCH ? AND s.rowid > ? AND s.rowid < ?${current}`
      : `FROM names n WHERE n.name = ? COLLATE NOCASE AND n.id > ? AND n.id < ?${current}`;
    const id_ = long ? 's.rowid' : 'n.id';
    const term = long ? '"' + q.replaceAll('"', '""') + '"' : q;
    const bounds = [term, Math.max(after, from), to];

    if (p.get('count')) {
      // Counting reads every match, so stop at a limit to keep it quick and within the free plan.
      const [c] = await query(`SELECT COUNT(DISTINCT id / 1000) AS players, COUNT(*) AS names
        FROM (SELECT ${id_} AS id ${match} LIMIT ${COUNT_LIMIT})`, bounds);
      return shared({ total: c.players, more: c.names === COUNT_LIMIT }, started);
    }
    const rows = await query(`SELECT n.id, n.name AS matched, p.name, p.level, p.user_id AS id_
      ${match.replace(' WHERE ', ` JOIN players p ON p.pid = ${id_} / 1000 WHERE `)} ORDER BY ${id_} LIMIT ${size}`, bounds);
    const seen = new Map();   // one entry per player, even if several of their names match
    for (const r of rows) {
      if (!seen.has(r.id_)) seen.set(r.id_, { id: r.id_, name: r.name, level: r.level, matched: r.matched });
    }
    const last = rows.at(-1);
    return shared({ players: [...seen.values()],
      next: rows.length === size ? Math.floor(last.id / 1000) * 1000 + 999 : null }, started);
  } catch (e) {
    console.error(e);   // shows in Netlify under Logs > Functions
    // only the save request reports why, to make problems easy to find (no passwords or tokens are in these messages)
    return reply({ error: 'Search is unavailable right now.', ...(req.method === 'POST' && { why: e.message }) }, 503);
  }
};
