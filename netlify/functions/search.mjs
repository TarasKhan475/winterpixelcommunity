// GET /api/search?q=text[&after=cursor]   players whose current OR past name contains text, highest level first
// GET /api/search?id=userId               that player's username history
// POST /api/search?id=userId              ask the game server for this player, then save new name or level
// Netlify environment variables: TURSO_URL, TURSO_TOKEN (read AND write), NAKAMA_EMAIL, NAKAMA_PASSWORD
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
  if (!res.ok || out?.type !== 'ok') throw new Error('database error');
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
  if (result.step_errors.some(Boolean)) throw new Error('save failed');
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
  if (!res.ok) { session = null; throw new Error('game server ' + res.status); }
  return res.json();
}

async function gameProfile(id) {
  if (!session || Date.now() > session.expires) {
    const data = await game('/account/authenticate/email?create=false', 'Basic OTAyaXViZGFmOWgyZTlocXBldzBmYjlhZWIzOTo=',
      JSON.stringify({ email: process.env.NAKAMA_EMAIL, password: process.env.NAKAMA_PASSWORD,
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
  const profile = await gameProfile(id);
  const name = String(profile?.display_name || profile?.username || '').trim().slice(0, 64);
  if (!name) return { saved: false };
  let meta = profile.metadata || {};
  if (typeof meta === 'string') meta = JSON.parse(meta);

  const [player] = await query('SELECT name, level FROM players WHERE user_id = ?', [id]);
  const found = parseInt(meta.progress?.level, 10);
  const level = Number.isNaN(found) ? player?.level ?? null : found;
  if (player && player.name === name && player.level === level) return { saved: false };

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
  return { saved: true };
}

const reply = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': status === 200 ? 'public, max-age=3600' : 'no-store' },
});

export default async req => {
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
    if (q.length < 2) return reply({ players: [], next: null });
    const size = 100;
    const select = `SELECT n.id, n.name AS matched, p.name, p.level, p.user_id AS id_`;
    // 3+ characters: substring match. 2 characters are too short for the index, so exact name only.
    const rows = q.length >= 3
      ? await query(`${select} FROM search s JOIN names n ON n.id = s.rowid JOIN players p ON p.pid = s.rowid / 1000
          WHERE search MATCH ? AND s.rowid > ? ORDER BY s.rowid LIMIT ${size}`, ['"' + q.replaceAll('"', '""') + '"', after])
      : await query(`${select} FROM names n JOIN players p ON p.pid = n.id / 1000
          WHERE n.name = ? COLLATE NOCASE AND n.id > ? ORDER BY n.id LIMIT ${size}`, [q, after]);
    const seen = new Map();   // one entry per player, even if several of their names match
    for (const r of rows) {
      if (!seen.has(r.id_)) seen.set(r.id_, { id: r.id_, name: r.name, level: r.level, matched: r.matched });
    }
    const last = rows.at(-1);
    return reply({ players: [...seen.values()],
      next: rows.length === size ? Math.floor(last.id / 1000) * 1000 + 999 : null });
  } catch {
    return reply({ error: 'Search is unavailable right now.' }, 503);
  }
};
