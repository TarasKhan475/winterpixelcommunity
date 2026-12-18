/* Rocket Bot Royale wiki — renders data/wiki.json plus game numbers read from the game files.
   All values are game data; nothing here talks to the game server. */
(function () {
  'use strict';

  var ICON = 'ui/wiki/icons/';
  var MAPS = 'ui/wiki/maps/';
  var PFP = 'ui/icons/pfp/';
  var D = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmt(n) { return (Number(n) || 0).toLocaleString(); }
  function pct(x) { return Math.round(x * 1000) / 10 + '%'; }
  function $(id) { return document.getElementById(id); }

  /* ── Weapons and perks (from the game's own scripts) ───────────────── */
  // dmg = share of a full, perk-free health bar taken by one direct hit.
  var WEAPONS = [
    { id: 'missile', name: 'Missile', icon: 'missile', dmg: 0.46, reload: 0, crate: false,
      notes: 'Your default shot, always in stock. Explosion radius 120.' },
    { id: 'nuke', name: 'Nuke', icon: 'nuke', dmg: 1.25, reload: 0.5, crate: true,
      notes: 'Explosion 2.5x the size of a missile\'s. A direct hit kills a tank with no Health perks.' },
    { id: 'mine', name: 'Mine', icon: 'mine', dmg: 0.75, reload: 0.25, crate: true, nofalloff: true,
      notes: 'Damage does not drop off with distance inside its 200 radius.' },
    { id: 'triple-shot', name: 'Rapidfire', icon: 'triple-shot', dmg: 0.25, pellets: 5, reload: 1.0, crate: true,
      notes: 'Fires 5 missiles in a 15° spread. Each does 0.25 and pushes half as hard as a missile.' },
    { id: 'homing', name: 'Homing', icon: 'homing', dmg: 0.46, reload: 0.5, crate: true,
      notes: 'Same damage as a missile. Locks on to tanks within 1,500 after a short arming time.' },
    { id: 'grenade', name: 'Grenade', icon: 'grenade', dmg: 0.8, reload: 0.5, crate: true,
      notes: 'Explodes after 1.25 seconds with a radius 1.2x a missile\'s.' },
    { id: 'flak', name: 'Flak', icon: 'flak', dmg: 0.25, pellets: 5, reload: 0.5, crate: true,
      notes: 'Bursts into 5 pieces in a 30° cone after 0.5 seconds. Each piece does 0.25.' },
    { id: 'drill', name: 'Drill', icon: 'drill', dmg: 0.46, reload: 0.5, crate: true, nofalloff: true,
      notes: 'Digs through terrain and drops small bombs every 100 units. Missile damage with no falloff.' },
    { id: 'laser', name: 'Laser', icon: 'laser', dmg: 0.5, reload: 1.0, crate: true, laser: true,
      notes: 'Charges for 1 second. Hits off the beam\'s centre (more than 30 out) do half damage.' },
    { id: 'whirlwind', name: 'Whirlwind', icon: 'whirlwind', dmg: 0.46, reload: 0.5, crate: true,
      notes: 'A missile-strength blast carried by a moving whirlwind (lasts 1.5 seconds).' },
    { id: 'poison', name: 'Poison', icon: 'poison', dmg: 0, reload: 0.5, crate: true, dot: true,
      notes: 'Cloud of radius 500 for 5 seconds. Deals 0.15 health a second after a short delay.' },
    { id: 'shield', name: 'Shield', icon: 'shield', dmg: 0, reload: 0.1, crate: true,
      notes: 'Bubble of radius 300 for 5 seconds that blocks shots, your team\'s too.' },
    { id: 'smoke', name: 'Smoke', icon: 'smoke', dmg: 0, reload: 0.5, crate: true,
      notes: 'Hides you in a smoke cloud for about 6.7 seconds.' },
    { id: 'jetpack', name: 'Jetpack', icon: 'jetpack', dmg: 0, reload: 0.5, crate: true,
      notes: 'Lets you fly for a moment. You can carry only one.' }
  ];
  var PERKS = [
    { id: 'health', name: 'Health', icon: 'health', text: '+0.2 max health for each one (a 20% bigger health bar).' },
    { id: 'damage', name: 'Damage', icon: 'damage', text: '+40% damage on everything you shoot, for each one.' },
    { id: 'speed', name: 'Speed', icon: 'speed', text: '+30% driving speed for each one.' },
    { id: 'ammo', name: 'Ammo', icon: 'ammo', text: 'Gives you extra missiles to start with.' },
    { id: 'vampire', name: 'Vampire', icon: 'vampire', text: 'Heals you by half of the damage you deal.' },
    { id: 'healshield', name: 'Healing Shield', icon: 'healshield', text: 'Your shield heals you about 0.045 health a second while it is up.' },
    { id: 'vacuum', name: 'Magnet', icon: 'vacuum', text: 'Pulls in coins and pickups from up to 500 away.' },
    { id: 'insight', name: 'Insight', icon: 'insight', text: 'Shows how much ammo other tanks are carrying.' }
  ];
  var MODES = [
    { id: 'solo', name: 'Battle Royale', icon: 'mode-solo', pool: 'standard', who: 'Solo, up to 50 tanks',
      text: 'Last tank standing wins. The water rises during the match and faster as tanks are knocked out.' },
    { id: 'squads', name: 'Squads', icon: 'mode-squad', pool: 'standard', who: 'Teams',
      text: 'Battle Royale in teams. Last team standing wins.' },
    { id: 'ranked_royale', name: 'Ranked Royale', icon: 'mode-ranked', pool: 'ranked', who: 'Solo',
      text: 'Battle Royale that changes your rating. Placement and kills both count, and self-destructing costs rating.' },
    { id: 'deathmatch', name: 'Squads Deathmatch', icon: 'mode-squad', pool: 'deathmatch', who: 'Teams',
      text: 'First team to the kill target wins. The target is a quarter of (average team size x enemies), rounded to 5, between 10 and 30.' },
    { id: 'teams', name: 'Red vs Blue', icon: 'mode-rvb', pool: 'standard', who: 'Two big teams', special: true,
      text: '"Engage in mass chaos." Two teams fight until one is wiped out.' },
    { id: 'minemayhem', name: 'Mine Mayhem', icon: 'mode-mine', pool: 'standard', who: 'Solo', special: true, noload: true,
      text: '"Mines mines mines." Every crate is a mine, and crates drop 2.5x as often.' },
    { id: 'license_to_kill', name: 'License to Kill', icon: 'mode-custom', pool: 'standard', who: 'Solo', special: true,
      text: '"One shot kills." Any hit is a kill.' },
    { id: 'low_gravity', name: 'Zero Gravity', icon: 'mode-custom', pool: 'lowgravity', who: 'Solo', special: true,
      text: '"Beware the storm cloud!" Low gravity, its own map list, and no crate drops.' },
    { id: 'laser_tag', name: 'Laser Tag', icon: 'mode-custom', pool: 'standard', who: 'Solo', special: true, noload: true,
      text: '"Lasers!" Every crate is a laser, crates drop 3.5x as often, and a laser hit is a kill.' },
    { id: 'speed_shot', name: 'Speed Shot', icon: 'mode-custom', pool: 'standard', who: 'Solo', special: true,
      text: '"Fast missiles." Missiles fly much faster than usual.' }
  ];
  var MODE_NAME = {};
  MODES.forEach(function (m) { MODE_NAME[m.id] = m.name; });
  var POOL_NAME = {
    standard: 'Battle Royale and most modes', ranked: 'Ranked Royale', lowgravity: 'Zero Gravity',
    deathmatch: 'Squads Deathmatch', playoff: 'Playoffs'
  };
  var PU_ICON = {
    FatBoi: 'nuke', Mine: 'mine', Shield: 'shield', Triple: 'triple-shot', Drill: 'drill', Homing: 'homing',
    FlakCannon: 'flak', Grenade: 'grenade', Whirlwind: 'whirlwind', Jetpack: 'jetpack', Poison: 'poison',
    Smoke: 'smoke', Healing: 'health', Laser: 'laser', Missile: 'missile'
  };
  var PU_NAME = {
    FatBoi: 'Nuke', Triple: 'Rapidfire', FlakCannon: 'Flak', Healing: 'Healing'
  };
  function puName(t) { return PU_NAME[t] || t; }
  var LOADOUT_NAME = {
    nuke: 'Nuke', mine: 'Mine', 'triple-shot': 'Rapidfire', shield: 'Shield', homing: 'Homing', grenade: 'Grenade',
    flak: 'Flak', drill: 'Drill', laser: 'Laser', whirlwind: 'Whirlwind', poison: 'Poison', smoke: 'Smoke',
    jetpack: 'Jetpack', health: 'Health', damage: 'Damage', speed: 'Speed', ammo: 'Ammo', vampire: 'Vampire',
    healshield: 'Healing Shield', vacuum: 'Magnet', insight: 'Insight'
  };

  /* ── Tabs ─────────────────────────────────────────────────────────── */
  var SECTIONS = ['maps', 'weapons', 'levels', 'modes', 'crates', 'season', 'mechanics'];
  var rendered = {};
  function show(name) {
    if (SECTIONS.indexOf(name) < 0) name = 'maps';
    SECTIONS.forEach(function (s) {
      var el = $('wk-' + s); if (el) el.hidden = s !== name;
      var b = document.querySelector('.wk-tab[data-s="' + s + '"]');
      if (b) b.classList.toggle('active', s === name);
    });
    if (!rendered[name] && D) { RENDER[name](); rendered[name] = true; }
  }
  window.addEventListener('hashchange', function () { show(location.hash.slice(1)); });

  /* ── Maps ─────────────────────────────────────────────────────────── */
  var mapFilter = 'all';
  function renderMaps() {
    var el = $('wk-maps');
    var counts = { all: D.maps.length, none: 0 };
    D.maps.forEach(function (m) {
      if (!m.pools.length) counts.none++;
      m.pools.forEach(function (p) { counts[p] = (counts[p] || 0) + 1; });
    });
    var pills = [['all', 'All maps'], ['standard', 'Battle Royale'], ['ranked', 'Ranked'], ['lowgravity', 'Zero Gravity'],
      ['deathmatch', 'Deathmatch'], ['playoff', 'Playoffs'], ['none', 'Not in rotation']];
    el.innerHTML =
      '<div class="wk-intro"><h2>Map atlas</h2><p>Every map in the game, drawn from its terrain data. ' +
      'The solid line is where the water starts in a full lobby and the dashed line is where it starts with few players. ' +
      'Icons show the powerups placed on the map.</p></div>' +
      '<div class="wk-pills" id="wk-map-pills">' + pills.map(function (p) {
        return '<button class="wk-pill' + (p[0] === mapFilter ? ' active' : '') + '" data-f="' + p[0] + '">' +
          esc(p[1]) + ' <span>' + (counts[p[0]] || 0) + '</span></button>';
      }).join('') + '</div><div class="wk-map-grid" id="wk-map-grid"></div>';
    $('wk-map-pills').addEventListener('click', function (e) {
      var b = e.target.closest('.wk-pill'); if (!b) return;
      mapFilter = b.getAttribute('data-f');
      [].forEach.call(this.children, function (c) { c.classList.toggle('active', c === b); });
      drawMapGrid();
    });
    drawMapGrid();
  }
  function mapImg(m, cls) {
    if (!m.w) {
      return '<div class="wk-map-missing ' + (cls || '') + '">Screenshot needed<br><small>' + esc(m.id) + '.webp</small></div>';
    }
    return '<img class="' + (cls || '') + '" loading="lazy" src="' + MAPS + esc(m.id) + '.webp" width="' + m.w + '" height="' + m.h +
      '" alt="' + esc(m.name) + ' map preview" onerror="this.outerHTML=\'<div class=&quot;wk-map-missing&quot;>Screenshot needed</div>\'">';
  }
  function drawMapGrid() {
    var list = D.maps.filter(function (m) {
      if (mapFilter === 'all') return true;
      if (mapFilter === 'none') return !m.pools.length;
      return m.pools.indexOf(mapFilter) >= 0;
    }).sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); });
    $('wk-map-grid').innerHTML = list.map(function (m) {
      var tags = m.pools.length ? m.pools.map(function (p) { return '<span class="wk-tag">' + esc(POOL_NAME[p]) + '</span>'; }).join('')
        : '<span class="wk-tag wk-tag-muted">Not in rotation</span>';
      return '<button class="wk-map-card" data-id="' + esc(m.id) + '">' + mapImg(m) +
        '<div class="wk-map-meta"><b>' + esc(m.name) + '</b><div class="wk-tags">' + tags + '</div></div></button>';
    }).join('');
    $('wk-map-grid').onclick = function (e) {
      var c = e.target.closest('.wk-map-card'); if (!c) return;
      openMap(c.getAttribute('data-id'));
    };
  }
  function openMap(id) {
    var m = D.maps.filter(function (x) { return x.id === id; })[0]; if (!m) return;
    var pu = {};
    m.powerups.forEach(function (p) { pu[p[0]] = (pu[p[0]] || 0) + 1; });
    var puHtml = Object.keys(pu).map(function (k) {
      var ic = PU_ICON[k];
      return '<span class="wk-chip">' + (ic ? '<img src="' + ICON + 'pu-' + ic + '.webp" alt="">' : '') + esc(puName(k)) + ' x' + pu[k] + '</span>';
    }).join('') || '<span class="wk-muted">No placed powerups</span>';
    var modes = m.pools.map(function (p) { return esc(POOL_NAME[p]); }).join(', ') || 'Not in any current map list';
    openModal('<h3>' + esc(m.name) + '</h3>' + mapImg(m, 'wk-map-big') +
      '<div class="wk-facts"><div><span>Played in</span><b>' + modes + '</b></div>' +
      '<div><span>Theme</span><b>' + esc(m.theme ? m.theme.replace(/\d+$/, ' $&') : '—') + '</b></div>' +
      '<div><span>Width</span><b>' + (m.width ? fmt(Math.round(m.width / 100) * 100) + ' units' : '—') + '</b></div></div>' +
      '<p class="wk-sub">Placed powerups</p><div class="wk-chips">' + puHtml + '</div>');
  }

  /* ── Weapons ──────────────────────────────────────────────────────── */
  function hitsToKill(dmg, dmgPerks, hpPerks, falloff) {
    if (!dmg) return null;
    var hit = dmg * (1 + 0.4 * dmgPerks) * falloff;
    var hp = 1 + 0.2 * hpPerks;
    return Math.ceil((hp - 1e-9) / hit);
  }
  function renderWeapons() {
    var el = $('wk-weapons');
    var costs = D.loadout.costs, unlock = D.unlock;
    function costTxt(id) {
      var c = costs[id]; if (!c || !c.length) return '—';
      var same = c.every(function (x) { return x === c[0]; });
      return same ? c[0] + ' each, up to ' + c.length : c.join(' / ');
    }
    var cards = WEAPONS.map(function (w) {
      var htk = hitsToKill(w.dmg, 0, 0, 1);
      var stat = w.dmg ? '<div><span>Damage</span><b>' + (w.pellets ? w.dmg + ' x' + w.pellets : w.dmg) + '</b></div>' +
        '<div><span>Hits to kill</span><b>' + htk + (w.pellets ? ' pieces' : '') + '</b></div>' : '';
      return '<div class="wk-card"><div class="wk-card-head"><img src="' + ICON + 'pu-' + w.icon + '.webp" alt="">' +
        '<div><b>' + esc(w.name) + '</b><small>' + (unlock[w.id] ? 'Unlocks at level ' + unlock[w.id] : (w.id === 'missile' ? 'Always available' : '')) + '</small></div></div>' +
        '<div class="wk-facts">' + stat +
        '<div><span>Reload</span><b>' + (w.reload ? w.reload + 's' : 'none') + '</b></div>' +
        '<div><span>Loadout tokens</span><b>' + costTxt(w.id) + '</b></div>' +
        '<div><span>From crates</span><b>' + (w.crate ? 'Yes' : 'No') + '</b></div></div>' +
        '<p>' + esc(w.notes) + '</p></div>';
    }).join('');
    var perks = PERKS.map(function (p) {
      return '<div class="wk-card wk-card-sm"><div class="wk-card-head"><img src="' + ICON + 'pu-' + p.icon + '.webp" alt="">' +
        '<div><b>' + esc(p.name) + '</b><small>' + (unlock[p.id] ? 'Unlocks at level ' + unlock[p.id] : '') +
        (costs[p.id] && costs[p.id].length ? ' · ' + costTxt(p.id) + ' tokens' : '') + '</small></div></div><p>' + esc(p.text) + '</p></div>';
    }).join('');
    var opts = WEAPONS.filter(function (w) { return w.dmg; }).map(function (w) {
      return '<option value="' + w.id + '">' + esc(w.name) + '</option>';
    }).join('');
    function sel(id, max) {
      var s = '<select id="' + id + '">'; for (var i = 0; i <= max; i++) s += '<option>' + i + '</option>'; return s + '</select>';
    }
    el.innerHTML =
      '<div class="wk-intro"><h2>Weapons and powerups</h2><p>Damage is shown as a share of a full health bar with no perks (1.0 = one whole bar). ' +
      'A global 0.75s cooldown applies between shots on top of each reload. You can hold 3 weapons and 3 perks, with up to 10 of each weapon.</p></div>' +
      '<div class="wk-calc"><h3>Shots-to-kill calculator</h3><div class="wk-calc-row">' +
      '<label>Weapon<select id="wk-c-w">' + opts + '</select></label>' +
      '<label>Your Damage perks' + sel('wk-c-d', 3) + '</label>' +
      '<label>Their Health perks' + sel('wk-c-h', 3) + '</label>' +
      '<label>How close<select id="wk-c-f"><option value="1">Direct hit</option><option value="0.75">Near (inside half the blast)</option><option value="0.6">Edge of the blast</option></select></label>' +
      '</div><div class="wk-calc-out" id="wk-c-out"></div></div>' +
      '<h3 class="wk-h">Weapons</h3><div class="wk-grid">' + cards + '</div>' +
      '<h3 class="wk-h">Perks</h3><div class="wk-grid">' + perks + '</div>' +
      '<h3 class="wk-h">How blast damage drops off</h3><table class="wk-table"><thead><tr><th>Distance from the blast</th><th>Damage</th></tr></thead><tbody>' +
      '<tr><td>Touching your tank (within 92)</td><td>100%</td></tr><tr><td>Inside half the blast radius</td><td>75%</td></tr>' +
      '<tr><td>Inside the blast radius</td><td>60%</td></tr><tr><td>Outside it</td><td>0%</td></tr></tbody></table>' +
      '<p class="wk-muted">Mines and drills always do full damage inside their radius. Your own shots and your team\'s do not hurt you.</p>';
    function calc() {
      var w = WEAPONS.filter(function (x) { return x.id === $('wk-c-w').value; })[0];
      var d = +$('wk-c-d').value, h = +$('wk-c-h').value, f = +$('wk-c-f').value;
      if (w.nofalloff) f = 1;
      var per = w.dmg * (1 + 0.4 * d) * f, hp = 1 + 0.2 * h, n = hitsToKill(w.dmg, d, h, f);
      var txt = '<b>' + n + (w.pellets ? ' pieces' : (n === 1 ? ' hit' : ' hits')) + '</b> to take down a full ' +
        hp.toFixed(1) + ' health bar (' + per.toFixed(3) + ' per ' + (w.pellets ? 'piece' : 'hit') + ').';
      if (w.pellets) txt += ' One full volley of ' + w.pellets + ' does ' + (per * w.pellets).toFixed(2) + '.';
      if (w.laser) txt += ' Off-centre hits do half, so double it for glancing hits.';
      if (w.nofalloff) txt += ' This weapon ignores distance inside its radius.';
      $('wk-c-out').innerHTML = txt;
    }
    ['wk-c-w', 'wk-c-d', 'wk-c-h', 'wk-c-f'].forEach(function (id) { $(id).addEventListener('change', calc); });
    calc();
  }

  /* ── Levels ───────────────────────────────────────────────────────── */
  function patch(level) { return ICON + 'patch-' + Math.min(15, 1 + Math.floor(level / 5)) + '.webp'; }
  function awardHtml(a) {
    if (a.img) return '<span class="wk-chip"><img src="' + PFP + esc(a.img) + '.png" alt="" onerror="this.remove()">' + esc(a.name) + '</span>';
    var kind = a.kind === 'trail' ? 'Trail' : a.kind === 'parachute' ? 'Parachute' : '';
    return '<span class="wk-chip">' + esc(a.name) + (kind ? ' <small>' + kind + '</small>' : '') + '</span>';
  }
  function renderLevels() {
    var el = $('wk-levels'); var L = D.levels;
    var rows = L.map(function (l, i) {
      var next = L[i + 1];
      var r = [];
      if (l.coins) r.push('<span class="wk-chip"><img src="' + ICON + 'coin.webp" alt="">' + fmt(l.coins) + '</span>');
      if (l.gems) r.push('<span class="wk-chip"><img src="' + ICON + 'gem.webp" alt="">' + fmt(l.gems) + '</span>');
      l.powerups.forEach(function (p) {
        r.push('<span class="wk-chip wk-chip-pu"><img src="' + ICON + 'pu-' + esc(p) + '.webp" alt="">' + esc(LOADOUT_NAME[p] || p) + ' unlocked</span>');
      });
      if (l.token) r.push('<span class="wk-chip">+1 loadout token</span>');
      l.awards.forEach(function (a) { r.push(awardHtml(a)); });
      return '<tr data-l="' + l.level + '"><td class="wk-lv"><img src="' + patch(l.level) + '" alt=""><b>' + l.level + '</b></td>' +
        '<td>' + fmt(l.xp) + '</td><td>' + (next ? fmt(next.xp - l.xp) : '—') + '</td><td class="wk-rw">' + (r.join('') || '<span class="wk-muted">—</span>') + '</td></tr>';
    }).join('');
    var max = L[L.length - 1];
    el.innerHTML =
      '<div class="wk-intro"><h2>Levels and XP</h2><p>All ' + L.length + ' levels, the total XP each one needs and what it gives you. ' +
      'Your level patch changes every 5 levels, and you get one more loadout token every 5 levels (' + D.loadout.base_tokens +
      ' to start). Kills give ' + D.economy.xp_per_kill + ' XP each, and goals give more.</p></div>' +
      '<div class="wk-calc"><h3>How far to a level?</h3><div class="wk-calc-row">' +
      '<label>Your total XP<input id="wk-x-now" type="number" min="0" value="0"></label>' +
      '<label>Target level<input id="wk-x-to" type="number" min="1" max="' + max.level + '" value="' + max.level + '"></label></div>' +
      '<div class="wk-calc-out" id="wk-x-out"></div></div>' +
      '<div class="wk-patches">' + Array.apply(null, Array(15)).map(function (_, i) {
        var lo = i * 5, hi = Math.min(lo + 4, max.level);
        return '<div><img src="' + ICON + 'patch-' + (i + 1) + '.webp" alt=""><small>' + (lo || 1) + (i === 14 ? '+' : '–' + hi) + '</small></div>';
      }).join('') + '</div>' +
      '<div class="wk-table-wrap"><table class="wk-table wk-levels"><thead><tr><th>Level</th><th>Total XP</th><th>XP to next</th><th>Rewards</th></tr></thead><tbody>' +
      rows + '</tbody></table></div>';
    function calc() {
      var now = Math.max(0, +$('wk-x-now').value || 0), to = Math.min(max.level, Math.max(1, +$('wk-x-to').value || 1));
      var cur = L.filter(function (l) { return l.xp <= now; }).pop() || L[0];
      var target = L[to - 1], need = target.xp - now;
      $('wk-x-out').innerHTML = 'That XP is <b>level ' + cur.level + '</b>. ' +
        (need > 0 ? 'You need <b>' + fmt(need) + ' more XP</b> for level ' + to + '.' : 'You have already reached level ' + to + '.');
    }
    $('wk-x-now').addEventListener('input', calc); $('wk-x-to').addEventListener('input', calc); calc();
  }

  /* ── Game modes and the special-mode schedule ─────────────────────── */
  function specialFor(day) {
    var s = D.special;
    if (s.override) return s.override;
    var idx = Math.floor(day / (s.rotation_days || 1)) % s.order.length;
    return s.order[idx];
  }
  function renderModes() {
    var el = $('wk-modes');
    var today = Math.floor(Date.now() / 86400000);
    var sched = [];
    for (var i = 0; i < 7; i++) {
      var d = new Date((today + i) * 86400000);
      sched.push('<div class="wk-day' + (i === 0 ? ' today' : '') + '"><small>' +
        (i === 0 ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })) +
        '</small><b>' + esc(MODE_NAME[specialFor(today + i)] || specialFor(today + i)) + '</b></div>');
    }
    var cards = MODES.map(function (m) {
      return '<div class="wk-card"><div class="wk-card-head"><img src="' + ICON + m.icon + '.webp" alt="" class="wk-mode-ic">' +
        '<div><b>' + esc(m.name) + '</b><small>' + esc(m.who) + (m.special ? ' · Special mode' : '') + '</small></div></div>' +
        '<p>' + esc(m.text) + '</p><div class="wk-facts"><div><span>Maps</span><b>' + esc(POOL_NAME[m.pool]) + ' list</b></div>' +
        '<div><span>Loadout</span><b>' + (m.noload ? 'Off' : 'On') + '</b></div></div></div>';
    }).join('');
    el.innerHTML =
      '<div class="wk-intro"><h2>Game modes</h2><p>The special-mode button swaps to the next mode at midnight UTC every ' +
      (D.special.rotation_days > 1 ? D.special.rotation_days + ' days' : 'day') + ', going through ' + D.special.order.length +
      ' modes in a fixed order. This schedule is worked out the same way the game does it.</p></div>' +
      '<div class="wk-sched">' + sched.join('') + '</div><p class="wk-muted" id="wk-next-swap"></p>' +
      '<div class="wk-grid">' + cards + '</div>' +
      '<p class="wk-muted">The game can override the rotation from its server settings, so an event can replace a day\'s mode.</p>';
    function tick() {
      var ms = 86400000 - (Date.now() % 86400000);
      var h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60;
      var n = $('wk-next-swap'); if (n) n.textContent = 'Next switch in ' + h + 'h ' + m + 'm.';
    }
    tick(); setInterval(tick, 30000);
  }

  /* ── Crates ───────────────────────────────────────────────────────── */
  function renderCrates() {
    var el = $('wk-crates'), c = D.crates, o = c.odds;
    var tot = (o.common || 0) + (o.rare || 0) + (o.legendary || 0);
    var rows = ['common', 'rare', 'legendary'].map(function (r) {
      var k = c.counts[r] || {}, n = (k.skin_set || 0) + (k.trail || 0) + (k.parachute || 0);
      var what = [k.skin_set ? k.skin_set + ' tank sets' : '', k.trail ? k.trail + ' trails' : '', k.parachute ? k.parachute + ' parachutes' : '']
        .filter(Boolean).join(', ');
      return '<tr><td class="wk-rar wk-' + r + '">' + r.charAt(0).toUpperCase() + r.slice(1) + '</td><td><b>' + pct(o[r] / tot) + '</b></td><td>' +
        n + ' items: ' + what + '</td></tr>';
    }).join('');
    el.innerHTML =
      '<div class="wk-intro"><h2>Crates</h2><p>The odds for shop crates are not in the game itself. They come from the game\'s server settings. ' +
      'The rules for crates that drop during a match are in the game.</p></div>' +
      '<div class="wk-crate-row"><div class="wk-card"><div class="wk-card-head"><img src="' + ICON + 'crate-basic.webp" alt="" class="wk-crate-ic">' +
      '<div><b>Crate</b><small>' + fmt(c.basic_cost) + ' coins</small></div></div><p>Gives one cosmetic. The rarity is rolled first, then an item of that rarity.</p></div>' +
      '<div class="wk-card"><div class="wk-card-head"><img src="' + ICON + 'crate-elite.webp" alt="" class="wk-crate-ic">' +
      '<div><b>Elite crate</b><small>' + fmt(c.elite_cost) + ' coins</small></div></div><p>Only gives items you do not own yet, so it never gives a duplicate.</p></div></div>' +
      '<h3 class="wk-h">Shop crate odds</h3><table class="wk-table"><thead><tr><th>Rarity</th><th>Chance</th><th>Pool</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="wk-muted">The weights are ' + o.common + ' : ' + o.rare + ' : ' + o.legendary + ' (common : rare : legendary). ' +
      'The settings do not say how the item inside a rarity is picked, so an even pick is the best guess. ' +
      'With an even pick, one exact legendary tank set from a regular crate is about ' + pct(o.legendary / tot / ((c.counts.legendary || {}).skin_set || 1)) + ' per crate.</p>' +
      '<h3 class="wk-h">Crates during a match</h3><ul class="wk-list">' +
      '<li>The game rolls for new crates every 5 seconds. Each roll averages one crate for every 20 tanks still alive (2.5x as many in Mine Mayhem, 3.5x in Laser Tag).</li>' +
      '<li>Which powerup you get is picked from the crate-eligible weapons you have unlocked at your level that you still have room for.</li>' +
      '<li>If all 3 weapon slots are full, you can only get more of a weapon you already hold.</li>' +
      '<li>If you are hurt, there is an extra chance the crate heals you instead (+0.5 health): 1 in (number of possible powerups + 1).</li>' +
      '<li>Mine Mayhem crates are always mines, Laser Tag crates are always lasers, and Zero Gravity has no crate drops.</li></ul>';
  }

  /* ── Season pass and goals ────────────────────────────────────────── */
  function renderSeason() {
    var el = $('wk-season'), S = D.season;
    var set = S.reward_sets[S.current % S.reward_sets.length] || {};
    function rw(r) {
      if (!r) return '';
      var out = [];
      if (r.coins) out.push('<span class="wk-chip"><img src="' + ICON + 'coin.webp" alt="">' + fmt(r.coins) + '</span>');
      if (r.gems) out.push('<span class="wk-chip"><img src="' + ICON + 'gem.webp" alt="">' + fmt(r.gems) + '</span>');
      if (r.award) {
        var key = String(r.award).replace(/^\$/, ''), a = set[key];
        out.push(a ? awardHtml(a) : '<span class="wk-chip">' + esc(key) + '</span>');
      }
      return out.join('') || '<span class="wk-muted">—</span>';
    }
    var rows = S.goals.map(function (g) {
      return '<tr><td><b>' + (g.points ? fmt(g.points) : 'Pass bought') + '</b></td><td>' + rw(g.free) + '</td><td>' + rw(g.premium) + '</td></tr>';
    }).join('');
    var start = new Date(S.start * 1000), end = new Date(S.end * 1000);
    var goals = D.player_goals.map(function (g) {
      var lv = g.min_level > 0 ? 'Level ' + g.min_level + '+' : '';
      return '<tr><td>' + esc(g.name) + '</td><td>' + fmt(g.xp) + ' XP</td><td>' + lv + '</td></tr>';
    }).join('');
    el.innerHTML =
      '<div class="wk-intro"><h2>Season pass and goals</h2><p>Season ' + S.current + ' runs from ' +
      start.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) + ' to ' +
      end.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) +
      '. Season points unlock the rewards below. The season pass costs ' + S.pass_gems + ' gems and adds the premium track.</p>' +
      '<p class="wk-muted" id="wk-season-left"></p></div>' +
      '<h3 class="wk-h">Season ' + S.current + ' rewards</h3><div class="wk-table-wrap"><table class="wk-table"><thead><tr><th>Points</th><th>Free</th><th>Season pass</th></tr></thead><tbody>' +
      rows + '</tbody></table></div>' +
      '<p class="wk-muted">The reward set repeats through a list of ' + S.reward_sets.length + ' themed sets, one per season.</p>' +
      '<h3 class="wk-h">Goals</h3><p class="wk-muted">You get a few of these at a time. Rerolling one costs ' + D.economy.goal_reroll + ' gems.</p>' +
      '<div class="wk-table-wrap"><table class="wk-table"><thead><tr><th>Goal</th><th>Reward</th><th>Needs</th></tr></thead><tbody>' + goals + '</tbody></table></div>';
    var left = Math.max(0, S.end * 1000 - Date.now());
    $('wk-season-left').textContent = left ? Math.floor(left / 86400000) + ' days left in this season (as of the last data update).' : 'This season has ended. The data will update with the next game data refresh.';
  }

  /* ── Mechanics and economy ───────────────────────────────────────── */
  function renderMechanics() {
    var el = $('wk-mechanics'), E = D.economy;
    var conv = E.gems_to_coins.map(function (c) { return '<tr><td>' + fmt(c.gems) + ' gems</td><td>' + fmt(c.coins) + ' coins</td></tr>'; }).join('');
    el.innerHTML =
      '<div class="wk-intro"><h2>Match rules and economy</h2><p>Numbers the game uses behind the scenes.</p></div>' +
      '<div class="wk-grid">' +
      card('Health', ['Every tank starts with 1.0 health.', 'Each Health perk adds 0.2.', 'A Healing crate gives back 0.5.', 'Bots have about a third of the health.']) +
      card('Rising water', ['The water rises from the start of the match.', 'It speeds up when half the tanks are gone, again at a quarter, and again at an eighth.', 'Its starting height depends on how many players are in the match.']) +
      card('Kills and credit', ['Kills in a row within 8 seconds count as a streak.', 'You get an assist for damage in the last 10 seconds before a kill.', 'If you knock someone into the water, you get the kill if they die within 5 seconds.']) +
      card('Spawning', ['The lobby lasts 60 seconds, then a 10 second countdown.', 'You cannot be hurt for 3 seconds after dropping in.']) +
      card('Loadout', ['You start with ' + D.loadout.base_tokens + ' tokens and get 1 more every ' + D.loadout.token_every + ' levels.', 'Each item you bring costs tokens; the Weapons tab lists the costs.', 'Mine Mayhem and Laser Tag ignore your loadout.']) +
      card('Coins and gems', ['New accounts start with ' + fmt(E.default_wallet.coins) + ' coins and ' + fmt(E.default_wallet.gems) + ' gems.',
        'The free coin gift gives ' + fmt(E.timed_bonus.coins) + ' coins every ' + Math.round(E.timed_bonus.timer / 60) + ' minutes.']) +
      '</div>' +
      '<h3 class="wk-h">Gems to coins</h3><table class="wk-table"><thead><tr><th>You pay</th><th>You get</th></tr></thead><tbody>' + conv + '</tbody></table>' +
      '<h3 class="wk-h">Unlocking tank colours</h3><p class="wk-muted">Each extra colour of a tank set costs more coins than the last: ' +
      E.color_costs.map(fmt).join(', ') + ' coins.</p>';
    function card(t, items) {
      return '<div class="wk-card"><b class="wk-card-title">' + esc(t) + '</b><ul class="wk-list">' +
        items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul></div>';
    }
  }

  var RENDER = { maps: renderMaps, weapons: renderWeapons, levels: renderLevels, modes: renderModes,
    crates: renderCrates, season: renderSeason, mechanics: renderMechanics };

  /* ── Modal ────────────────────────────────────────────────────────── */
  function openModal(html) {
    var m = $('wk-modal');
    m.querySelector('.wk-modal-body').innerHTML = html;
    m.hidden = false; document.body.style.overflow = 'hidden';
  }
  function closeModal() { $('wk-modal').hidden = true; document.body.style.overflow = ''; }

  document.addEventListener('DOMContentLoaded', function () {
    $('wk-modal').addEventListener('click', function (e) {
      if (e.target === this || e.target.closest('.wk-modal-close')) closeModal();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
    document.querySelector('.wk-tabs').addEventListener('click', function (e) {
      var b = e.target.closest('.wk-tab'); if (!b) return;
      location.hash = b.getAttribute('data-s');
    });
    fetch('data/wiki.json').then(function (r) {
      if (!r.ok) throw new Error(r.status); return r.json();
    }).then(function (d) {
      D = d; show(location.hash.slice(1) || 'maps');
    }).catch(function () {
      $('wk-maps').hidden = false;
      $('wk-maps').innerHTML = '<p class="wk-muted">Couldn\'t load the wiki data. Try refreshing the page.</p>';
    });
  });
})();
