const NAKAMA_BASE = 'https://dev-nakama.winterpixel.io/v2';
const BASIC_AUTH  = 'Basic OTAyaXViZGFmOWgyZTlocXBldzBmYjlhZWIzOTo=';

const NAKAMA_EMAIL          = process.env.NAKAMA_EMAIL          || 'test6969khan@test.com';
const NAKAMA_PASSWORD       = process.env.NAKAMA_PASSWORD       || 'password';
const NAKAMA_CLIENT_VERSION = process.env.NAKAMA_CLIENT_VERSION || '9999999999';
const ARCHIVED_THROUGH      = parseInt(process.env.LEADERBOARD_ARCHIVED_THROUGH || '61', 10);

const TOP_N      = 1000;  // only the top 1000 of any board is ever stored or served
const UUID_RE    = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const BOARDS     = { trophies: 'tankkings_trophies', points: 'tankkings_points' };

const NAKAMA_HEADERS = {
  'Accept':       'application/json',
  'Content-Type': 'application/json',
  'Origin':       'https://rocketbotroyale2.winterpixel.io',
  'Referer':      'https://rocketbotroyale2.winterpixel.io/',
  'User-Agent':   'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
};

function hasDb() { return !!process.env.DATABASE_URL; }

async function dbQuery(text, params) {
  const conn = process.env.DATABASE_URL;
  if (!conn) throw new Error('DATABASE_URL is not set');
  const host = new URL(conn).hostname;
  const ctrl = new AbortController();
  const timer = setTimeout(function() { ctrl.abort(); }, 8000);
  try {
    const res = await fetch('https://' + host + '/sql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Neon-Connection-String': conn,
        'Neon-Raw-Text-Output': 'true',
        'Neon-Array-Mode': 'false',
      },
      body: JSON.stringify({ query: text, params: (params || []).map(String) }),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(function() { return {}; });
    if (!res.ok) throw new Error('Database ' + res.status + (data.message ? ': ' + data.message : ''));
    const names = (data.fields || []).map(function(f) { return f.name; });
    // Rows are objects normally; handle array rows too
    return (data.rows || []).map(function(r) {
      if (!Array.isArray(r)) return r;
      const o = {}; names.forEach(function(n, i) { o[n] = r[i]; }); return o;
    });
  } finally {
    clearTimeout(timer);
  }
}

/* ---- Nakama ---- */
let cachedToken = null;
let tokenExpiresAt = 0;

async function nakamaPost(path, auth, body) {
  const res = await fetch(NAKAMA_BASE + path, {
    method: 'POST',
    headers: Object.assign({ Authorization: auth }, NAKAMA_HEADERS),
    body: body,
  });
  if (!res.ok) throw new Error('Nakama ' + res.status + ' on ' + path);
  return res.json();
}

async function getToken() {
  if (cachedToken && Date.now() < tokenExpiresAt) return cachedToken;
  const data = await nakamaPost(
    '/account/authenticate/email?create=false',
    BASIC_AUTH,
    JSON.stringify({ email: NAKAMA_EMAIL, password: NAKAMA_PASSWORD, vars: { client_version: NAKAMA_CLIENT_VERSION } })
  );
  cachedToken = data.token;
  tokenExpiresAt = Date.now() + 50 * 60 * 1000;
  return cachedToken;
}

// RPC bodies are a JSON string encoded as JSON (Nakama quirk)
async function rpc(name, payload) {
  const token = await getToken();
  const data = await nakamaPost('/rpc/' + name, 'Bearer ' + token, JSON.stringify(JSON.stringify(payload)));
  return typeof data.payload === 'string' ? JSON.parse(data.payload) : (data.payload || data);
}

function parseMeta(m) {
  if (typeof m === 'string') { try { return JSON.parse(m) || {}; } catch (e) { return {}; } }
  return m || {};
}

function isTrue(v) { return v === true || v === 'true'; }

/* ---- Hourly cache of live boards (Neon) ----
   The first request of each hour stores that board's ranks and scores. Every live board is then
   compared with the newest snapshot from an earlier hour, and each player gets prev_rank / prev_score
   so the page can show gains, losses and rank moves. Snapshots older than 3 days are deleted. */
let cacheReady = null;
function ensureCacheTable() {
  if (!cacheReady) {
    cacheReady = dbQuery(
      `CREATE TABLE IF NOT EXISTS leaderboard_cache (
         season integer NOT NULL,
         type   text    NOT NULL,
         bucket bigint  NOT NULL,
         taken_at timestamptz NOT NULL DEFAULT now(),
         data   jsonb   NOT NULL,
         PRIMARY KEY (season, type, bucket)
       )`
    ).catch(function(e) { cacheReady = null; throw e; });
  }
  return cacheReady;
}

async function attachChanges(type, season, players) {
  if (!hasDb()) return { state: 'off' };
  try {
    await ensureCacheTable();
    const bucket = Math.floor(Date.now() / 3600000);   // hours since epoch
    const rows = await dbQuery(
      `SELECT bucket, taken_at, data FROM leaderboard_cache
        WHERE season = $1::int AND type = $2 AND bucket <= $3::bigint
        ORDER BY bucket DESC LIMIT 2`,
      [season, type, bucket]
    );
    const base = rows.find(function(r) { return Number(r.bucket) < bucket; });
    if (!rows.some(function(r) { return Number(r.bucket) === bucket; })) {
      const snap = {};
      players.forEach(function(p) { snap[p.owner_id] = [p.rank, p.score]; });
      await dbQuery(
        `INSERT INTO leaderboard_cache (season, type, bucket, data)
         VALUES ($1::int, $2, $3::bigint, $4::jsonb) ON CONFLICT DO NOTHING`,
        [season, type, bucket, JSON.stringify(snap)]
      );
      await dbQuery('DELETE FROM leaderboard_cache WHERE season = $1::int AND type = $2 AND bucket < $3::bigint', [season, type, bucket - 72]);
    }
    if (!base) return { state: 'collecting' };   // first snapshot only just saved; changes appear after the next hour starts
    const old = typeof base.data === 'string' ? JSON.parse(base.data) : base.data;
    players.forEach(function(p) {
      const o = old[p.owner_id];
      if (o) { p.prev_rank = Number(o[0]); p.prev_score = Number(o[1]); }
    });
    return { state: 'compared', baseline_at: base.taken_at };
  } catch (e) {
    console.error('[leaderboard] change cache failed:', e.message);   // changes are optional — the board still loads
    return { state: 'unavailable', error: e.message };
  }
}

/* ---- Actions ---- */
async function getBoard(type, season) {
  if (hasDb() && season <= ARCHIVED_THROUGH) {
    try {
      const rows = await dbQuery(
        `SELECT owner_id, username, rank, score, num_score,
                metadata->>'has_season_pass' AS pass
           FROM leaderboards
          WHERE season = $1 AND type = $2 AND rank BETWEEN 1 AND $3::int
          ORDER BY rank ASC
          LIMIT $3::int`,
        [season, type, TOP_N]
      );
      if (rows.length) {
        return {
          source: 'archive',
          players: rows.map(r => ({
            owner_id: r.owner_id, username: r.username, rank: Number(r.rank),
            score: Number(r.score), num_score: Number(r.num_score), pass: r.pass === 'true' || r.pass === true,
          })),
        };
      }
    } catch (e) {
      console.error('[leaderboard] DB read failed:', e.message);
    }
  }

  const raw = await rpc('query_leaderboard', { leaderboard: BOARDS[type], season: season, limit: TOP_N });
  const list = Array.isArray(raw) ? raw : (raw.records || raw.values || []);
  const live = {
    source: 'live',
    players: list.slice(0, TOP_N).map(p => ({
      owner_id:  p.owner_id,
      username:  p.display_name || p.username || 'Anonymous',
      rank:      parseInt(p.rank || 0, 10),
      score:     parseInt(p.score || 0, 10),
      num_score: parseInt(p.num_score || 0, 10),
      pass:      isTrue(parseMeta(p.metadata).has_season_pass),
    })),
  };
  if (season > ARCHIVED_THROUGH) live.changes = await attachChanges(type, season, live.players);
  return live;
}

async function getHistory(id) {
  if (!hasDb()) return { archive: false, history: [] };
  try {
    const rows = await dbQuery(
      `SELECT season, type, rank, score, username
         FROM leaderboards
        WHERE owner_id = $1 AND rank BETWEEN 1 AND $2::int
        ORDER BY season ASC`,
      [id, TOP_N]
    );
    return {
      archive: true,
      history: rows.map(function(r) {
        return { season: Number(r.season), type: r.type, rank: Number(r.rank), score: Number(r.score), username: r.username };
      }),
    };
  } catch (e) {
    console.error('[leaderboard] history read failed:', e.message);
    return { archive: false, history: [] };
  }
}

async function getPlayer(id) {
  const list = await rpc('rpc_get_users_with_profile', { ids: [id] });
  const p = Array.isArray(list) ? list[0] : null;
  if (!p) return null;
  p.metadata = parseMeta(p.metadata);
  return p;
}

/* ---- Handler ---- */
function reply(status, body, maxAge) {
  const headers = { 'Content-Type': 'application/json' };
  if (status === 200 && maxAge) {
    headers['Cache-Control'] = 'public, max-age=' + Math.min(maxAge, 300);
    headers['Netlify-CDN-Cache-Control'] = 'public, s-maxage=' + maxAge + ', stale-while-revalidate=' + maxAge;
  }
  return { statusCode: status, headers: headers, body: JSON.stringify(body) };
}

exports.handler = async function(event) {
  if (event.httpMethod !== 'GET') return reply(405, { error: 'Method Not Allowed' });

  const q = event.queryStringParameters || {};
  const action = q.action || 'board';

  try {
    if (action === 'status') {
      if (!hasDb()) return reply(200, { database: 'not configured (DATABASE_URL missing) — boards are fetched live' });
      try {
        await dbQuery('SELECT 1 AS ok');
        let cache;
        try {
          await ensureCacheTable();
          cache = await dbQuery('SELECT season, type, count(*)::int AS snapshots, max(bucket) AS latest_bucket FROM leaderboard_cache GROUP BY season, type ORDER BY season DESC, type');
        } catch (e) { cache = 'error: ' + e.message; }
        return reply(200, { database: 'ok', archived_through: ARCHIVED_THROUGH, hourly_cache: cache });
      }
      catch (e) { return reply(200, { database: 'error: ' + e.message }); }
    }

    if (action === 'board') {
      const type = q.type === 'points' ? 'points' : 'trophies';
      const season = parseInt(q.season, 10);
      if (isNaN(season) || season < 0 || season > 999) return reply(400, { error: 'Invalid season' });
      const result = await getBoard(type, season);
      // Archived seasons never change; live ones refresh every couple of minutes
      return reply(200, result, result.source === 'archive' ? 86400 : 120);
    }

    if (!UUID_RE.test(q.id || '')) return reply(400, { error: 'Invalid player id' });

    if (action === 'history') return reply(200, await getHistory(q.id), 3600);

    if (action === 'player') {
      const player = await getPlayer(q.id);
      if (!player) return reply(404, { error: 'Player not found' });
      return reply(200, player, 120);
    }

    return reply(400, { error: 'Unknown action' });
  } catch (e) {
    console.error('[leaderboard]', action, e.message);
    return reply(502, { error: 'Leaderboard request failed' });
  }
};
