/* Rocket Bot Royale wiki — article pages in the style of a Fandom wiki.
   Renders data/wiki.json plus game numbers read from the game files.
   Pages are addressed by hash: wiki.html#/Beach_1, wiki.html#/Category:Maps.
   Nothing here talks to the game server. */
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
  function slug(t) { return String(t).replace(/ /g, '_'); }
  function link(title, text) {
    return '<a href="#/' + esc(slug(title)) + '"' + (PAGES[slug(title)] ? '' : ' class="fw-new"') + '>' + esc(text || title) + '</a>';
  }
  function ord(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

  /* ── Game data that isn't in wiki.json (read from the game's scripts) ── */
  // dmg = share of a full, perk-free health bar taken by one direct hit.
  var WEAPONS = [
    { id: 'missile', name: 'Missile', icon: 'missile', dmg: 0.46, reload: 0, crate: false, pu: 'Missile',
      notes: 'Your default shot, always in stock. Explosion radius 120.' },
    { id: 'nuke', name: 'Nuke', icon: 'nuke', dmg: 1.25, reload: 0.5, crate: true, pu: 'FatBoi',
      notes: 'Explosion 2.5x the size of a missile\'s. A direct hit kills a tank with no Health perks.' },
    { id: 'mine', name: 'Mine', icon: 'mine', dmg: 0.75, reload: 0.25, crate: true, nofalloff: true, pu: 'Mine',
      notes: 'Damage does not drop off with distance inside its 200 radius.' },
    { id: 'triple-shot', name: 'Rapidfire', icon: 'triple-shot', dmg: 0.25, pellets: 5, reload: 1.0, crate: true, pu: 'Triple',
      notes: 'Fires 5 missiles in a 15° spread. Each does 0.25 and pushes half as hard as a missile.' },
    { id: 'homing', name: 'Homing', icon: 'homing', dmg: 0.46, reload: 0.5, crate: true, pu: 'Homing',
      notes: 'Same damage as a missile. Locks on to tanks within 1,500 after a short arming time.' },
    { id: 'grenade', name: 'Grenade', icon: 'grenade', dmg: 0.8, reload: 0.5, crate: true, pu: 'Grenade',
      notes: 'Explodes after 1.25 seconds with a radius 1.2x a missile\'s.' },
    { id: 'flak', name: 'Flak', icon: 'flak', dmg: 0.25, pellets: 5, reload: 0.5, crate: true, pu: 'FlakCannon',
      notes: 'Bursts into 5 pieces in a 30° cone after 0.5 seconds. Each piece does 0.25.' },
    { id: 'drill', name: 'Drill', icon: 'drill', dmg: 0.46, reload: 0.5, crate: true, nofalloff: true, pu: 'Drill',
      notes: 'Digs through terrain and drops small bombs every 100 units. Missile damage with no falloff.' },
    { id: 'laser', name: 'Laser', icon: 'laser', dmg: 0.5, reload: 1.0, crate: true, laser: true, pu: 'Laser',
      notes: 'Charges for 1 second. Hits off the beam\'s centre (more than 30 out) do half damage.' },
    { id: 'whirlwind', name: 'Whirlwind', icon: 'whirlwind', dmg: 0.46, reload: 0.5, crate: true, pu: 'Whirlwind',
      notes: 'A missile-strength blast carried by a moving whirlwind (lasts 1.5 seconds).' },
    { id: 'poison', name: 'Poison', icon: 'poison', dmg: 0, reload: 0.5, crate: true, dot: true, pu: 'Poison',
      notes: 'Cloud of radius 500 for 5 seconds. Deals 0.15 health a second after a short delay.' },
    { id: 'shield', name: 'Shield', icon: 'shield', dmg: 0, reload: 0.1, crate: true, pu: 'Shield',
      notes: 'Bubble of radius 300 for 5 seconds that blocks shots, your team\'s too.' },
    { id: 'smoke', name: 'Smoke', icon: 'smoke', dmg: 0, reload: 0.5, crate: true, pu: 'Smoke',
      notes: 'Hides you in a smoke cloud for about 6.7 seconds.' },
    { id: 'jetpack', name: 'Jetpack', icon: 'jetpack', dmg: 0, reload: 0.5, crate: true, pu: 'Jetpack',
      notes: 'Lets you fly for a moment. You can carry only one.' }
  ];
  var PERKS = [
    { id: 'health', name: 'Health', icon: 'health', text: '+0.2 max health for each one (a 20% bigger health bar). You can bring up to 2.' },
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
  var POOLS = [
    ['standard', 'Battle Royale maps', 'Battle Royale and most modes'],
    ['ranked', 'Ranked Royale maps', 'Ranked Royale'],
    ['lowgravity', 'Zero Gravity maps', 'Zero Gravity'],
    ['deathmatch', 'Deathmatch maps', 'Squads Deathmatch'],
    ['playoff', 'Playoff maps', 'Playoffs']
  ];
  var POOL_CAT = {}, POOL_NAME = {};
  POOLS.forEach(function (p) { POOL_CAT[p[0]] = p[1]; POOL_NAME[p[0]] = p[2]; });
  var PU_ICON = {
    FatBoi: 'nuke', Mine: 'mine', Shield: 'shield', Triple: 'triple-shot', Drill: 'drill', Homing: 'homing',
    FlakCannon: 'flak', Grenade: 'grenade', Whirlwind: 'whirlwind', Jetpack: 'jetpack', Poison: 'poison',
    Smoke: 'smoke', Healing: 'health', Laser: 'laser', Missile: 'missile'
  };
  var PU_NAME = { FatBoi: 'Nuke', Triple: 'Rapidfire', FlakCannon: 'Flak', Healing: 'Healing crate' };
  function puName(t) { return PU_NAME[t] || t; }
  var LOADOUT_NAME = {};
  WEAPONS.concat(PERKS).forEach(function (w) { LOADOUT_NAME[w.id] = w.name; });

  function icon(name, cls) { return '<img class="' + (cls || 'fw-ic') + '" src="' + ICON + name + '.webp" alt="" loading="lazy">'; }
  function mapsSorted(list) { return list.slice().sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); }); }
  function mapsIn(pool) { return mapsSorted(D.maps.filter(function (m) { return pool === 'none' ? !m.pools.length : m.pools.indexOf(pool) >= 0; })); }
  function themeName(t) { return t ? t.replace(/_/g, ' ').replace(/\d+$/, ' $&').replace(/\b\w/g, function (c) { return c.toUpperCase(); }) : 'Unknown'; }
  function hitsToKill(dmg, hpPerks, falloff) {
    if (!dmg) return null;
    return Math.ceil((1 + 0.2 * hpPerks - 1e-9) / (dmg * falloff));
  }
  function costTxt(id) {
    var c = D.loadout.costs[id]; if (!c || !c.length) return null;
    var same = c.every(function (x) { return x === c[0]; });
    return same ? c[0] + ' tokens each, up to ' + c.length : c.join(' / ') + ' tokens';
  }
  function specialFor(day) {
    var s = D.special;
    if (s.override) return s.override;
    return s.order[Math.floor(day / (s.rotation_days || 1)) % s.order.length];
  }
  function todayUTC() { return Math.floor(Date.now() / 86400000); }
  function dayLabel(day) {
    return new Date(day * 86400000).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  /* ── Article building blocks ──────────────────────────────────────── */
  // An article is { title, cats, infobox, lead, sections:[{h, html, sub}], navbox }.
  function infobox(o) {
    var h = '<aside class="fw-infobox"><h2 class="fw-ib-title">' + esc(o.title) + '</h2>';
    if (o.image) h += '<figure class="fw-ib-image">' + o.image + (o.caption ? '<figcaption>' + o.caption + '</figcaption>' : '') + '</figure>';
    (o.groups || []).forEach(function (g) {
      if (g.h) h += '<h3 class="fw-ib-group">' + esc(g.h) + '</h3>';
      g.rows.forEach(function (r) {
        if (r[1] == null || r[1] === '') return;
        h += '<div class="fw-ib-row"><div class="fw-ib-label">' + esc(r[0]) + '</div><div class="fw-ib-value">' + r[1] + '</div></div>';
      });
    });
    return h + '</aside>';
  }
  function navbox(title, groups) {
    return '<table class="fw-navbox"><tr><th colspan="2" class="fw-nb-title">' + title + '</th></tr>' +
      groups.map(function (g) {
        return '<tr><th class="fw-nb-group">' + esc(g[0]) + '</th><td class="fw-nb-list">' + g[1].join('<span class="fw-dot"> • </span>') + '</td></tr>';
      }).join('') + '</table>';
  }
  function article(a) {
    var hs = (a.sections || []).filter(function (s) { return s.h; });
    var toc = '';
    if (hs.length >= 3) {
      var n = 0, sub = 0;
      toc = '<div class="fw-toc" id="fw-toc"><div class="fw-toc-head"><b>Contents</b> <button type="button" class="fw-toc-toggle">hide</button></div><ol>' +
        hs.map(function (s, i) {
          if (s.sub) { sub++; return '<li class="fw-toc-sub"><a href="#" data-to="fw-s' + i + '"><span class="fw-toc-n">' + n + '.' + sub + '</span> ' + esc(s.h) + '</a></li>'; }
          n++; sub = 0;
          return '<li><a href="#" data-to="fw-s' + i + '"><span class="fw-toc-n">' + n + '</span> ' + esc(s.h) + '</a></li>';
        }).join('') + '</ol></div>';
    }
    var body = (a.infobox ? infobox(a.infobox) : '') + (a.lead ? '<p class="fw-lead">' + a.lead + '</p>' : '') + toc;
    var i = 0;
    (a.sections || []).forEach(function (s) {
      if (s.h) body += (s.sub ? '<h3' : '<h2') + ' class="fw-h" id="fw-s' + (i++) + '">' + esc(s.h) + (s.sub ? '</h3>' : '</h2>');
      body += s.html;
    });
    if (a.navbox) body += '<div class="fw-clear"></div>' + a.navbox;
    var cats = (a.cats || []).map(function (c) { return link('Category:' + c, c); }).join('<span class="fw-dot"> • </span>');
    return {
      title: a.title, kicker: a.kicker || (a.cats && a.cats.length ? 'in: ' + (a.cats || []).map(function (c) { return link('Category:' + c, c); }).join(', ') : ''),
      html: body + (cats ? '<div class="fw-cats"><b>Categories</b>: ' + cats + '</div>' : '')
    };
  }
  function table(head, rows, cls) {
    return '<div class="fw-table-wrap"><table class="fw-wikitable ' + (cls || '') + '"><thead><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function ul(items) { return '<ul>' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>'; }
  function mapImg(m, cls) {
    if (!m.w) return '<div class="fw-noimg ' + (cls || '') + '">Screenshot needed</div>';
    return '<img class="' + (cls || '') + '" loading="lazy" src="' + MAPS + esc(m.id) + '.webp" width="' + m.w + '" height="' + m.h +
      '" alt="' + esc(m.name) + ' map preview" onerror="this.outerHTML=\'<div class=&quot;fw-noimg&quot;>Screenshot needed</div>\'">';
  }
  function gallery(maps) {
    return '<div class="fw-gallery">' + maps.map(function (m) {
      return '<a class="fw-thumb" href="#/' + esc(slug(m.name)) + '">' + mapImg(m) + '<span>' + esc(m.name) + '</span></a>';
    }).join('') + '</div>';
  }
  function awardHtml(a) {
    var kind = a.kind === 'trail' ? ' (trail)' : a.kind === 'parachute' ? ' (parachute)' : '';
    return '<span class="fw-item">' + (a.img ? '<img src="' + PFP + esc(a.img) + '.png" alt="" onerror="this.remove()">' : '') + esc(a.name) + kind + '</span>';
  }
  function coins(n) { return '<span class="fw-item">' + icon('coin') + fmt(n) + '</span>'; }
  function gems(n) { return '<span class="fw-item">' + icon('gem') + fmt(n) + '</span>'; }

  /* ── Navboxes ─────────────────────────────────────────────────────── */
  function navMaps() {
    var g = POOLS.map(function (p) { return [p[2], mapsIn(p[0]).map(function (m) { return link(m.name); })]; });
    g.push(['Not in rotation', mapsIn('none').map(function (m) { return link(m.name); })]);
    return navbox(link('Category:Maps', 'Maps'), g.filter(function (x) { return x[1].length; }));
  }
  function navWeapons() {
    return navbox(link('Category:Weapons', 'Weapons and perks'), [
      ['Weapons', WEAPONS.filter(function (w) { return w.dmg; }).map(function (w) { return link(w.name); })],
      ['Utility', WEAPONS.filter(function (w) { return !w.dmg; }).map(function (w) { return link(w.name); })],
      ['Perks', PERKS.map(function (p) { return link('Perks', p.name); })],
      ['Tools', [link('Shots-to-kill calculator'), link('Match rules', 'Blast damage')]]
    ]);
  }
  function navModes() {
    return navbox(link('Category:Game modes', 'Game modes'), [
      ['Regular', MODES.filter(function (m) { return !m.special; }).map(function (m) { return link(m.name); })],
      ['Special', MODES.filter(function (m) { return m.special; }).map(function (m) { return link(m.name); }).concat([link('Special modes', 'Schedule')])]
    ]);
  }
  function navGame() {
    return navbox('Rocket Bot Royale', [
      ['Progression', [link('Levels and XP'), link('Season pass'), link('Goals')]],
      ['Shop', [link('Crates'), link('Economy')]],
      ['Gameplay', [link('Category:Maps', 'Maps'), link('Category:Weapons', 'Weapons'), link('Category:Game modes', 'Game modes'), link('Match rules')]]
    ]);
  }

  /* ── Page registry ───────────────────────────────────────────────── */
  var PAGES = {};   // slug -> { title, cats, build() }
  function add(title, cats, build) { PAGES[slug(title)] = { title: title, cats: cats || [], build: build }; }

  function registerPages() {
    add('Main Page', [], pageMain);
    add('Special:AllPages', [], pageAll);
    add('Special:Search', [], pageSearch);

    add('Category:Maps', [], pageMapsCat);
    POOLS.forEach(function (p) { add('Category:' + p[1], ['Maps'], function () { return pagePoolCat(p); }); });
    add('Category:Unused maps', ['Maps'], function () { return pagePoolCat(['none', 'Unused maps', 'Not in any map list']); });
    D.maps.forEach(function (m) { add(m.name, ['Maps'], function () { return pageMap(m); }); });

    add('Category:Weapons', [], pageWeaponsCat);
    WEAPONS.forEach(function (w) { add(w.name, ['Weapons'], function () { return pageWeapon(w); }); });
    add('Perks', ['Weapons'], pagePerks);
    add('Shots-to-kill calculator', ['Weapons', 'Tools'], pageCalc);

    add('Category:Game modes', [], pageModesCat);
    MODES.forEach(function (m) { add(m.name, ['Game modes'], function () { return pageMode(m); }); });
    add('Special modes', ['Game modes'], pageSpecial);

    add('Levels and XP', ['Progression'], pageLevels);
    add('Season pass', ['Progression'], pageSeason);
    add('Goals', ['Progression'], pageGoals);
    add('Crates', ['Shop'], pageCrates);
    add('Economy', ['Shop'], pageEconomy);
    add('Match rules', ['Gameplay'], pageRules);
    add('Category:Progression', [], function () { return pageListCat('Progression', 'Pages about levelling up and seasons.'); });
    add('Category:Shop', [], function () { return pageListCat('Shop', 'Pages about coins, gems and crates.'); });
    add('Category:Gameplay', [], function () { return pageListCat('Gameplay', 'Pages about how matches work.'); });
    add('Category:Tools', [], function () { return pageListCat('Tools', 'Calculators on this wiki.'); });
  }

  /* ── Main page ────────────────────────────────────────────────────── */
  function pageMain() {
    var today = todayUTC(), sp = specialFor(today);
    var feat = mapsIn('standard'); feat = feat[today % feat.length];
    var portals = [
      ['Category:Maps', 'Maps', 'mode-solo', D.maps.length + ' maps with previews'],
      ['Category:Weapons', 'Weapons', 'pu-nuke', WEAPONS.length + ' weapons and ' + PERKS.length + ' perks'],
      ['Category:Game modes', 'Game modes', 'mode-rvb', MODES.length + ' modes'],
      ['Levels and XP', 'Levels', 'patch-8', D.levels.length + ' levels and rewards'],
      ['Season pass', 'Season pass', 'trophy', 'Season ' + D.season.current + ' rewards'],
      ['Crates', 'Crates', 'crate-basic', 'Shop and match crates'],
      ['Economy', 'Economy', 'coin', 'Coins, gems and costs'],
      ['Match rules', 'Match rules', 'pu-health', 'Health, water and damage']
    ];
    var html =
      '<div class="fw-welcome"><h2>Welcome to the Rocket Bot Royale Wiki</h2><p>A wiki about <b>Rocket Bot Royale</b>, the tank battle royale by Winterpixel. ' +
      'Every number here comes from the game files and the game\'s public settings. There are ' + Object.keys(PAGES).length + ' pages so far.</p></div>' +
      '<div class="fw-portals">' + portals.map(function (p) {
        return '<a class="fw-portal" href="#/' + esc(slug(p[0])) + '">' + icon(p[2], 'fw-portal-ic') + '<b>' + esc(p[1]) + '</b><small>' + esc(p[3]) + '</small></a>';
      }).join('') + '</div>' +
      '<div class="fw-mp-cols"><section class="fw-mp-box"><h2 class="fw-h">Featured map</h2>' +
      '<a href="#/' + esc(slug(feat.name)) + '">' + mapImg(feat, 'fw-mp-img') + '</a><p><b>' + link(feat.name) + '</b> is a ' + esc(themeName(feat.theme).toLowerCase()) +
      ' map in the ' + esc(feat.pools.map(function (p) { return POOL_NAME[p]; }).join(', ')) + ' map lists. ' + link(feat.name, 'Read more…') + '</p></section>' +
      '<section class="fw-mp-box"><h2 class="fw-h">Today\'s special mode</h2><p><b>' + link(MODE_NAME[sp] || sp) + '</b> is on until midnight UTC. ' +
      'Tomorrow it is ' + link(MODE_NAME[specialFor(today + 1)] || specialFor(today + 1)) + '.</p><p>' + link('Special modes', 'See the full schedule') + '</p>' +
      '<h2 class="fw-h">Current season</h2><p>Season ' + D.season.current + ' ends ' +
      new Date(D.season.end * 1000).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) + '. ' + link('Season pass', 'See this season\'s rewards') + '.</p></section></div>' +
      navGame();
    return { title: 'Rocket Bot Royale Wiki', kicker: '', html: html };
  }

  function pageAll() {
    var t = Object.keys(PAGES).map(function (k) { return PAGES[k].title; }).filter(function (t) { return t.indexOf('Special:') !== 0; })
      .sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); });
    return { title: 'All pages', kicker: 'Special page', html: '<ul class="fw-cols">' + t.map(function (x) { return '<li>' + link(x) + '</li>'; }).join('') + '</ul>' };
  }
  function search(q) {
    q = q.trim().toLowerCase(); if (!q) return [];
    return Object.keys(PAGES).map(function (k) { return PAGES[k].title; }).filter(function (t) {
      return t.indexOf('Special:') !== 0 && t.toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) {
      var ia = a.toLowerCase().indexOf(q), ib = b.toLowerCase().indexOf(q);
      return ia - ib || a.length - b.length || a.localeCompare(b);
    });
  }
  var lastQuery = '';
  function pageSearch() {
    var r = search(lastQuery);
    return { title: 'Search results', kicker: 'Special page',
      html: '<p>' + (lastQuery ? r.length + ' pages match "<b>' + esc(lastQuery) + '</b>".' : 'Type in the search box to find a page.') + '</p>' +
        (r.length ? '<ul>' + r.map(function (t) { return '<li>' + link(t) + '</li>'; }).join('') + '</ul>' : '') };
  }
  function pageListCat(cat, intro) {
    var t = Object.keys(PAGES).filter(function (k) { return PAGES[k].cats.indexOf(cat) >= 0; }).map(function (k) { return PAGES[k].title; });
    return { title: 'Category:' + cat, kicker: 'Category page',
      html: '<p>' + esc(intro) + '</p><h2 class="fw-h">Pages in category "' + esc(cat) + '"</h2><ul class="fw-cols">' +
        t.map(function (x) { return '<li>' + link(x) + '</li>'; }).join('') + '</ul>' };
  }

  /* ── Maps ─────────────────────────────────────────────────────────── */
  function pageMapsCat() {
    var secs = POOLS.map(function (p) {
      var l = mapsIn(p[0]);
      return { h: p[1] + ' (' + l.length + ')', html: '<p class="fw-more">' + link('Category:' + p[1], 'Open category') + '</p>' + gallery(l) };
    });
    secs.push({ h: 'Not in any map list (' + mapsIn('none').length + ')', html: '<p>These maps are in the game files but no mode picks them right now.</p>' + gallery(mapsIn('none')) });
    var a = article({
      title: 'Category:Maps', kicker: 'Category page',
      lead: 'This category lists every map in Rocket Bot Royale, ' + D.maps.length + ' in all. Each preview is drawn from the map\'s terrain data in the game files. ' +
        'A map can be in more than one map list, so some appear in several sections below.',
      sections: [{ h: 'Subcategories', html: ul(POOLS.map(function (p) { return link('Category:' + p[1], p[1]) + ' (' + mapsIn(p[0]).length + ')'; })
        .concat([link('Category:Unused maps', 'Unused maps') + ' (' + mapsIn('none').length + ')'])) }].concat(secs),
      navbox: navMaps()
    });
    return a;
  }
  function pagePoolCat(p) {
    var l = mapsIn(p[0]);
    var mode = MODES.filter(function (m) { return m.pool === p[0]; })[0];
    var lead = p[0] === 'none' ? 'Maps that are in the game files but not in any current map list.' :
      'Maps that the game picks from for ' + esc(p[2]) + (mode ? ' (see ' + link(mode.name) + ')' : '') + '. There are ' + l.length + '.';
    return article({ title: 'Category:' + p[1], kicker: 'in: ' + link('Category:Maps', 'Maps'), lead: lead,
      sections: [{ h: 'Pages in category "' + p[1] + '"', html: gallery(l) }], navbox: navMaps() });
  }
  function pageMap(m) {
    var pu = {};
    m.powerups.forEach(function (p) { pu[p[0]] = (pu[p[0]] || 0) + 1; });
    var puKeys = Object.keys(pu).sort(function (a, b) { return pu[b] - pu[a]; });
    var ranked = D.maps.filter(function (x) { return x.width; }).sort(function (a, b) { return b.width - a.width; });
    var rank = ranked.indexOf(m) + 1;
    var poolLinks = m.pools.map(function (p) { return link('Category:' + POOL_CAT[p], POOL_NAME[p]); });
    var cats = ['Maps'].concat(m.pools.map(function (p) { return POOL_CAT[p]; }));
    if (!m.pools.length) cats.push('Unused maps');
    var sameTheme = mapsSorted(D.maps.filter(function (x) { return x !== m && x.theme === m.theme; }));
    var lead = '<b>' + esc(m.name) + '</b> is a map in Rocket Bot Royale with the ' + esc(themeName(m.theme).toLowerCase()) + ' theme. ' +
      (m.pools.length ? 'It is in the map list for ' + poolLinks.join(', ') + '.' : 'It is in the game files, but no mode picks it right now.');
    var secs = [
      { h: 'Overview', html: '<p>' + (m.width ? esc(m.name) + ' is about ' + fmt(Math.round(m.width / 100) * 100) + ' units wide, the ' + ord(rank) +
        ' widest of the ' + ranked.length + ' maps. ' : '') +
        (puKeys.length ? 'It has ' + m.powerups.length + ' powerups placed on it from the start.' : 'No powerups are placed on it, so every powerup comes from crates.') + '</p>' },
      { h: 'Layout', html: '<figure class="fw-figure">' + '<a href="' + MAPS + esc(m.id) + '.webp" class="fw-lightbox">' + mapImg(m, 'fw-fig-img') + '</a>' +
        '<figcaption>The terrain of ' + esc(m.name) + '. The solid line is where the water starts in a full lobby; the dashed line is where it starts with few players. Icons mark placed powerups.</figcaption></figure>' }
    ];
    if (puKeys.length) {
      secs.push({ h: 'Placed powerups', html: table(['Powerup', 'Count'], puKeys.map(function (k) {
        var w = WEAPONS.filter(function (x) { return x.pu === k; })[0];
        return [(PU_ICON[k] ? icon('pu-' + PU_ICON[k]) : '') + ' ' + (w ? link(w.name) : esc(puName(k))), String(pu[k])];
      })) });
    }
    secs.push({ h: 'Map lists', html: m.pools.length ? ul(m.pools.map(function (p) {
      var md = MODES.filter(function (x) { return x.pool === p; }).map(function (x) { return link(x.name); });
      return link('Category:' + POOL_CAT[p], POOL_CAT[p]) + (md.length ? ': used by ' + md.join(', ') : '');
    })) : '<p>None. The map may come back in a later update or in custom games.</p>' });
    if (sameTheme.length) secs.push({ h: 'See also', html: '<p>Other ' + esc(themeName(m.theme).toLowerCase()) + ' maps:</p>' + ul(sameTheme.map(function (x) { return link(x.name); })) });
    return article({
      title: m.name, cats: cats, lead: lead,
      infobox: { title: m.name, image: '<a href="' + MAPS + esc(m.id) + '.webp" class="fw-lightbox">' + mapImg(m) + '</a>', caption: 'Drawn from the game files',
        groups: [{ h: 'General', rows: [['Theme', esc(themeName(m.theme))], ['Width', m.width ? fmt(Math.round(m.width / 100) * 100) + ' units' : '']] },
          { h: 'Gameplay', rows: [['Map lists', poolLinks.join('<br>') || 'None'], ['Placed powerups', String(m.powerups.length)]] }] },
      sections: secs, navbox: navMaps()
    });
  }

  /* ── Weapons ──────────────────────────────────────────────────────── */
  function pageWeaponsCat() {
    var rows = WEAPONS.map(function (w) {
      return [icon('pu-' + w.icon) + ' ' + link(w.name), w.dmg ? (w.pellets ? w.dmg + ' x' + w.pellets : String(w.dmg)) : '—',
        w.dmg ? String(hitsToKill(w.dmg, 0, 1)) + (w.pellets ? ' pieces' : '') : '—', w.reload ? w.reload + 's' : 'none',
        D.unlock[w.id] ? 'Level ' + D.unlock[w.id] : (w.id === 'missile' ? 'Start' : '—'), costTxt(w.id) || '—'];
    });
    return article({
      title: 'Category:Weapons', kicker: 'Category page',
      lead: 'Weapons are the powerups you fire. You can hold 3 weapons and 3 perks at once, with up to 10 of each weapon. ' +
        'A 0.75 second cooldown applies between all shots, on top of each weapon\'s reload. Damage is a share of a full health bar with no perks, so 1.0 is one whole bar.',
      sections: [
        { h: 'Weapons', html: table(['Weapon', 'Damage', 'Hits to kill', 'Reload', 'Unlocks', 'Loadout cost'], rows, 'fw-sortless') },
        { h: 'Perks', html: '<p>Perks change your tank for the whole match. See ' + link('Perks') + '.</p>' +
          '<div class="fw-iconlist">' + PERKS.map(function (p) { return '<a href="#/Perks">' + icon('pu-' + p.icon) + esc(p.name) + '</a>'; }).join('') + '</div>' },
        { h: 'Tools', html: ul([link('Shots-to-kill calculator') + ': how many hits a weapon needs against any health.', link('Match rules') + ': how blast damage drops off with distance.']) }
      ],
      navbox: navWeapons()
    });
  }
  function htkTable(w) {
    var dist = w.nofalloff ? [['Anywhere in range', 1]] : [['Direct hit', 1], ['Near (inside half the blast)', 0.75], ['Edge of the blast', 0.6]];
    return table(['Distance'].concat([0, 1, 2].map(function (h) { return h + ' Health perk' + (h === 1 ? '' : 's') + '<br><small>' + (1 + 0.2 * h).toFixed(1) + ' health</small>'; })),
      dist.map(function (d) { return [d[0]].concat([0, 1, 2].map(function (h) { var n = hitsToKill(w.dmg, h, d[1]); return '<b>' + n + '</b> ' + (w.pellets ? 'pieces' : n === 1 ? 'hit' : 'hits'); })); }));
  }
  function pageWeapon(w) {
    var onMaps = D.maps.filter(function (m) { return m.powerups.some(function (p) { return p[0] === w.pu; }); });
    var secs = [{ h: 'Overview', html: '<p>' + esc(w.notes) + '</p>' }];
    if (w.dmg) {
      secs.push({ h: 'Damage', html: '<p>One ' + (w.pellets ? 'piece' : 'hit') + ' does <b>' + w.dmg + '</b> of a perk-free health bar' +
        (w.pellets ? ', and a full volley of ' + w.pellets + ' does up to ' + (w.dmg * w.pellets).toFixed(2) : '') + '. ' +
        (w.nofalloff ? 'Its damage does not drop off with distance inside its radius.' : 'Damage drops off the further the blast is from the tank.') +
        (w.laser ? ' Glancing laser hits do half damage.' : '') + '</p>' });
      secs.push({ h: 'Hits to kill', sub: true, html: htkTable(w) + '<p class="fw-note">Try other numbers in the ' + link('Shots-to-kill calculator') + '.</p>' });
    }
    secs.push({ h: 'Getting it', html: ul([
      w.id === 'missile' ? 'Every tank always has missiles.' : (D.unlock[w.id] ? 'Unlocks at ' + link('Levels and XP', 'level ' + D.unlock[w.id]) + '.' : 'Available from the start.'),
      w.crate ? 'Can drop from crates during a match (see ' + link('Crates') + ').' : 'Does not drop from crates.',
      costTxt(w.id) ? 'Loadout cost: ' + costTxt(w.id) + '.' : 'Not part of the loadout.'
    ]) });
    if (onMaps.length) secs.push({ h: 'Maps where it is placed', html: '<p>' + esc(w.name) + ' is placed on ' + onMaps.length + ' maps from the start of the match.</p>' +
      '<ul class="fw-cols">' + mapsSorted(onMaps).map(function (m) { return '<li>' + link(m.name) + '</li>'; }).join('') + '</ul>' });
    return article({
      title: w.name, cats: ['Weapons'],
      lead: 'The <b>' + esc(w.name) + '</b> is a ' + (w.dmg ? 'weapon' : 'utility powerup') + ' in Rocket Bot Royale. ' + esc(w.notes.split('. ')[0].replace(/\.$/, '')) + '.',
      infobox: { title: w.name, image: icon('pu-' + w.icon, 'fw-ib-icon'),
        groups: [{ h: 'Stats', rows: [['Type', w.dmg ? 'Weapon' : 'Utility'], ['Damage', w.dmg ? (w.pellets ? w.dmg + ' x ' + w.pellets : String(w.dmg)) : (w.dot ? '0.15 a second' : 'None')],
          ['Hits to kill', w.dmg ? hitsToKill(w.dmg, 0, 1) + (w.pellets ? ' pieces' : '') + ' <small>(no perks)</small>' : ''], ['Reload', w.reload ? w.reload + ' s' : 'None'],
          ['Falloff', w.dmg ? (w.nofalloff ? 'None' : 'Yes') : '']] },
          { h: 'Getting it', rows: [['Unlocks', w.id === 'missile' ? 'Always' : D.unlock[w.id] ? 'Level ' + D.unlock[w.id] : ''], ['From crates', w.crate ? 'Yes' : 'No'], ['Loadout', costTxt(w.id) || '']] }] },
      sections: secs, navbox: navWeapons()
    });
  }
  function pagePerks() {
    var secs = PERKS.map(function (p) {
      return { h: p.name, html: '<div class="fw-perk">' + icon('pu-' + p.icon, 'fw-perk-ic') + '<div><p>' + esc(p.text) + '</p><p class="fw-note">' +
        [D.unlock[p.id] ? 'Unlocks at level ' + D.unlock[p.id] : '', costTxt(p.id) ? 'Loadout cost: ' + costTxt(p.id) : ''].filter(Boolean).join('. ') + '</p></div></div>' };
    });
    return article({ title: 'Perks', cats: ['Weapons'],
      lead: '<b>Perks</b> are loadout items that change your tank for the whole match instead of being fired. You can bring up to 3.',
      sections: [{ h: 'List of perks', html: table(['Perk', 'Effect', 'Unlocks'], PERKS.map(function (p) {
        return [icon('pu-' + p.icon) + ' ' + esc(p.name), esc(p.text), D.unlock[p.id] ? 'Level ' + D.unlock[p.id] : 'Start'];
      })) }].concat(secs.map(function (s) { s.sub = true; return s; })), navbox: navWeapons() });
  }
  function pageCalc() {
    var opts = WEAPONS.filter(function (w) { return w.dmg; }).map(function (w) { return '<option value="' + w.id + '">' + esc(w.name) + '</option>'; }).join('');
    return article({ title: 'Shots-to-kill calculator', cats: ['Weapons', 'Tools'],
      lead: 'Pick a weapon, how many Health perks the other tank has, and how close the hit lands.',
      sections: [{ h: 'Calculator', html: '<div class="fw-calc"><label>Weapon<select id="wk-c-w">' + opts + '</select></label>' +
        '<label>Their Health perks<select id="wk-c-h"><option>0</option><option>1</option><option>2</option></select></label>' +
        '<label>How close<select id="wk-c-f"><option value="1">Direct hit</option><option value="0.75">Near (inside half the blast)</option><option value="0.6">Edge of the blast</option></select></label>' +
        '<div class="fw-calc-out" id="wk-c-out"></div></div>' },
        { h: 'How it works', html: '<p>A tank has 1.0 health plus 0.2 for each Health perk. Each hit takes the weapon\'s damage times the distance factor ' +
          '(100%, 75% or 60%, see ' + link('Match rules') + '). The calculator divides the health by that and rounds up.</p>' }],
      navbox: navWeapons() });
  }
  function bindCalc() {
    if (!$('wk-c-w')) return;
    function calc() {
      var w = WEAPONS.filter(function (x) { return x.id === $('wk-c-w').value; })[0];
      var h = +$('wk-c-h').value, f = +$('wk-c-f').value;
      if (w.nofalloff) f = 1;
      var per = w.dmg * f, hp = 1 + 0.2 * h, n = hitsToKill(w.dmg, h, f);
      var txt = '<b>' + n + (w.pellets ? ' pieces' : (n === 1 ? ' hit' : ' hits')) + '</b> to take down a full ' +
        hp.toFixed(1) + ' health bar (' + per.toFixed(3) + ' per ' + (w.pellets ? 'piece' : 'hit') + ').';
      if (w.pellets) txt += ' One full volley of ' + w.pellets + ' does ' + (per * w.pellets).toFixed(2) + '.';
      if (w.laser) txt += ' Off-centre hits do half, so double it for glancing hits.';
      if (w.nofalloff) txt += ' This weapon ignores distance inside its radius.';
      $('wk-c-out').innerHTML = txt;
    }
    ['wk-c-w', 'wk-c-h', 'wk-c-f'].forEach(function (id) { $(id).addEventListener('change', calc); });
    calc();
  }

  /* ── Game modes ───────────────────────────────────────────────────── */
  function pageModesCat() {
    return article({ title: 'Category:Game modes', kicker: 'Category page',
      lead: 'Rocket Bot Royale has ' + MODES.filter(function (m) { return !m.special; }).length + ' regular modes and a special mode button that changes every day.',
      sections: [
        { h: 'Regular modes', html: table(['Mode', 'Players', 'Maps'], MODES.filter(function (m) { return !m.special; }).map(function (m) {
          return [icon(m.icon) + ' ' + link(m.name), esc(m.who), link('Category:' + POOL_CAT[m.pool], POOL_CAT[m.pool])]; })) },
        { h: 'Special modes', html: '<p>One special mode is on each day. See ' + link('Special modes') + ' for the schedule.</p>' +
          table(['Mode', 'Description', 'Loadout'], MODES.filter(function (m) { return m.special; }).map(function (m) {
            return [icon(m.icon) + ' ' + link(m.name), esc(m.text), m.noload ? 'Off' : 'On']; })) }
      ], navbox: navModes() });
  }
  function pageMode(m) {
    var today = todayUTC(), next = [];
    if (m.special) for (var i = 0; i < 30 && next.length < 3; i++) if (specialFor(today + i) === m.id) next.push(i === 0 ? 'Today' : dayLabel(today + i));
    var maps = mapsIn(m.pool);
    var secs = [{ h: 'Overview', html: '<p>' + esc(m.text) + '</p>' }];
    if (m.special) secs.push({ h: 'When it is on', html: '<p>' + esc(m.name) + ' is one of the ' + D.special.order.length + ' ' + link('Special modes', 'special modes') +
      '. Next days it is on (UTC): <b>' + (next.join(', ') || 'not in the next 30 days') + '</b>.</p>' });
    secs.push({ h: 'Maps', html: '<p>' + esc(m.name) + ' picks from the ' + link('Category:' + POOL_CAT[m.pool], POOL_CAT[m.pool]) + ' list (' + maps.length + ' maps).</p>' + gallery(maps) });
    return article({ title: m.name, cats: ['Game modes'],
      lead: '<b>' + esc(m.name) + '</b> is ' + (m.special ? 'a special' : 'a') + ' game mode in Rocket Bot Royale. ' + esc(m.text.replace(/^"[^"]*"\s*/, '')),
      infobox: { title: m.name, image: icon(m.icon, 'fw-ib-icon'),
        groups: [{ h: 'Details', rows: [['Players', esc(m.who)], ['Type', m.special ? link('Special modes', 'Special mode') : 'Regular'],
          ['Map list', link('Category:' + POOL_CAT[m.pool], POOL_CAT[m.pool])], ['Loadout', m.noload ? 'Off' : 'On']] }] },
      sections: secs, navbox: navModes() });
  }
  function pageSpecial() {
    var today = todayUTC(), rows = [];
    for (var i = 0; i < 14; i++) rows.push([(i === 0 ? '<b>Today</b>' : dayLabel(today + i)), link(MODE_NAME[specialFor(today + i)] || specialFor(today + i))]);
    return article({ title: 'Special modes', cats: ['Game modes'],
      lead: 'The <b>special mode</b> button changes to the next mode at midnight UTC every ' + (D.special.rotation_days > 1 ? D.special.rotation_days + ' days' : 'day') +
        ', going through ' + D.special.order.length + ' modes in a fixed order. The schedule below is worked out the same way the game does it.',
      sections: [{ h: 'Schedule', html: '<p class="fw-note" id="wk-next-swap"></p>' + table(['Day (UTC)', 'Mode'], rows) },
        { h: 'Order', html: '<ol>' + D.special.order.map(function (id) { return '<li>' + link(MODE_NAME[id] || id) + '</li>'; }).join('') + '</ol>' },
        { h: 'Notes', html: ul(['The game can override the rotation from its server settings, so an event can replace a day\'s mode.']) }],
      navbox: navModes() });
  }

  /* ── Progression ──────────────────────────────────────────────────── */
  function patch(level) { return ICON + 'patch-' + Math.min(15, 1 + Math.floor(level / 5)) + '.webp'; }
  function pageLevels() {
    var L = D.levels, max = L[L.length - 1];
    var rows = L.map(function (l, i) {
      var next = L[i + 1], r = [];
      if (l.coins) r.push(coins(l.coins));
      if (l.gems) r.push(gems(l.gems));
      l.powerups.filter(function (p) { return LOADOUT_NAME[p]; }).forEach(function (p) {
        var w = WEAPONS.filter(function (x) { return x.id === p; })[0];
        r.push('<span class="fw-item">' + icon('pu-' + p) + (w ? link(w.name) : link('Perks', LOADOUT_NAME[p])) + ' unlocked</span>');
      });
      if (l.token) r.push('<span class="fw-item">+1 loadout token</span>');
      l.awards.forEach(function (a) { r.push(awardHtml(a)); });
      return ['<span class="fw-lv"><img src="' + patch(l.level) + '" alt="">' + l.level + '</span>', fmt(l.xp), next ? fmt(next.xp - l.xp) : '—', r.join(' ') || '—'];
    });
    return article({ title: 'Levels and XP', cats: ['Progression'],
      lead: 'Players earn <b>XP</b> to go up <b>levels</b>. There are ' + L.length + ' levels. Kills give ' + D.economy.xp_per_kill + ' XP each, and ' + link('Goals', 'goals') + ' give more.',
      infobox: { title: 'Levels', image: '<img class="fw-ib-icon" src="' + patch(max.level) + '" alt="">', caption: 'Level ' + max.level + ' patch',
        groups: [{ h: 'Summary', rows: [['Levels', String(L.length)], ['XP for max level', fmt(max.xp)], ['Starting tokens', String(D.loadout.base_tokens)], ['Extra token', 'Every ' + D.loadout.token_every + ' levels']] }] },
      sections: [
        { h: 'Level patches', html: '<p>Your level patch changes every 5 levels.</p><div class="fw-patches">' + Array.apply(null, Array(15)).map(function (_, i) {
          var lo = i * 5, hi = Math.min(lo + 4, max.level);
          return '<figure><img src="' + ICON + 'patch-' + (i + 1) + '.webp" alt=""><figcaption>' + (lo || 1) + (i === 14 ? '+' : '–' + hi) + '</figcaption></figure>';
        }).join('') + '</div>' },
        { h: 'Loadout tokens', html: '<p>You start with ' + D.loadout.base_tokens + ' tokens to spend on your loadout and get 1 more every ' + D.loadout.token_every + ' levels.</p>' },
        { h: 'XP calculator', html: '<div class="fw-calc"><label>Your total XP<input id="wk-x-now" type="number" min="0" value="0"></label>' +
          '<label>Target level<input id="wk-x-to" type="number" min="1" max="' + max.level + '" value="' + max.level + '"></label><div class="fw-calc-out" id="wk-x-out"></div></div>' },
        { h: 'Level table', html: table(['Level', 'Total XP', 'XP to next', 'Rewards'], rows, 'fw-levels') }
      ], navbox: navGame() });
  }
  function bindXp() {
    if (!$('wk-x-now')) return;
    var L = D.levels, max = L[L.length - 1];
    function calc() {
      var now = Math.max(0, +$('wk-x-now').value || 0), to = Math.min(max.level, Math.max(1, +$('wk-x-to').value || 1));
      var cur = L.filter(function (l) { return l.xp <= now; }).pop() || L[0];
      var need = L[to - 1].xp - now;
      $('wk-x-out').innerHTML = 'That XP is <b>level ' + cur.level + '</b>. ' +
        (need > 0 ? 'You need <b>' + fmt(need) + ' more XP</b> for level ' + to + '.' : 'You have already reached level ' + to + '.');
    }
    $('wk-x-now').addEventListener('input', calc); $('wk-x-to').addEventListener('input', calc); calc();
  }
  function pageSeason() {
    var S = D.season, set = S.reward_sets[S.current % S.reward_sets.length] || {};
    function rw(r) {
      if (!r) return '—';
      var out = [];
      if (r.coins) out.push(coins(r.coins));
      if (r.gems) out.push(gems(r.gems));
      if (r.award) { var key = String(r.award).replace(/^\$/, ''), a = set[key]; out.push(a ? awardHtml(a) : esc(key)); }
      return out.join(' ') || '—';
    }
    var start = new Date(S.start * 1000), end = new Date(S.end * 1000);
    var dopt = { month: 'long', day: 'numeric', year: 'numeric' };
    var left = Math.max(0, Math.floor((S.end * 1000 - Date.now()) / 86400000));
    var main = (set.season_reward_0 || {});
    return article({ title: 'Season pass', cats: ['Progression'],
      lead: 'The <b>season pass</b> adds a premium reward track to each season. It costs ' + S.pass_gems + ' gems. Season points unlock rewards on both tracks.',
      infobox: { title: 'Season ' + S.current, image: main.img ? '<img class="fw-ib-icon" src="' + PFP + esc(main.img) + '.png" alt="">' : icon('trophy', 'fw-ib-icon'),
        caption: main.name ? esc(main.name) + ' set' : '',
        groups: [{ h: 'Dates', rows: [['Starts', start.toLocaleDateString(undefined, dopt)], ['Ends', end.toLocaleDateString(undefined, dopt)], ['Days left', left ? String(left) : 'Ended']] },
          { h: 'Pass', rows: [['Cost', gems(S.pass_gems)], ['Reward tiers', String(S.goals.length)]] }] },
      sections: [
        { h: 'Season ' + S.current + ' rewards', html: table(['Points', 'Free', 'Season pass'], S.goals.map(function (g) {
          return ['<b>' + (g.points ? fmt(g.points) : 'Pass bought') + '</b>', rw(g.free), rw(g.premium)]; })) },
        { h: 'Reward sets', html: '<p>The rewards follow a list of ' + S.reward_sets.length + ' themed sets, one per season, and start over at the end of the list.</p>' },
        { h: 'See also', html: ul([link('Goals'), link('Levels and XP')]) }
      ], navbox: navGame() });
  }
  function pageGoals() {
    return article({ title: 'Goals', cats: ['Progression'],
      lead: '<b>Goals</b> are tasks that give XP. You get a few at a time, and rerolling one costs ' + D.economy.goal_reroll + ' gems.',
      sections: [{ h: 'List of goals', html: table(['Goal', 'Reward', 'Needs'], D.player_goals.map(function (g) {
        var lv = g.min_level > 0 ? 'Level ' + g.min_level + '+' : '';
        if (g.max_level > 0) lv += (lv ? ', ' : '') + 'up to level ' + g.max_level;
        return [esc(g.name), fmt(g.xp) + ' XP', lv || '—']; })) }],
      navbox: navGame() });
  }

  /* ── Shop and rules ───────────────────────────────────────────────── */
  function pageCrates() {
    var c = D.crates, o = c.odds, tot = (o.common || 0) + (o.rare || 0) + (o.legendary || 0);
    var rows = ['common', 'rare', 'legendary'].map(function (r) {
      var k = c.counts[r] || {}, n = (k.skin_set || 0) + (k.trail || 0) + (k.parachute || 0);
      var what = [k.skin_set ? k.skin_set + ' tank sets' : '', k.trail ? k.trail + ' trails' : '', k.parachute ? k.parachute + ' parachutes' : ''].filter(Boolean).join(', ');
      return ['<span class="fw-rar fw-' + r + '">' + r.charAt(0).toUpperCase() + r.slice(1) + '</span>', '<b>' + pct(o[r] / tot) + '</b>', n + ' items: ' + what];
    });
    return article({ title: 'Crates', cats: ['Shop'],
      lead: '<b>Crates</b> give a random cosmetic when bought in the shop. Separate crates drop from the sky during a match and give powerups.',
      infobox: { title: 'Crates', image: icon('crate-basic', 'fw-ib-icon') + icon('crate-elite', 'fw-ib-icon'), caption: 'Crate and Elite crate',
        groups: [{ h: 'Cost', rows: [['Crate', coins(c.basic_cost)], ['Elite crate', coins(c.elite_cost)]] },
          { h: 'Odds', rows: [['Common', pct(o.common / tot)], ['Rare', pct(o.rare / tot)], ['Legendary', pct(o.legendary / tot)]] }] },
      sections: [
        { h: 'Shop crates', html: '<p>A crate gives one cosmetic. The rarity is rolled first, then an item of that rarity. An <b>Elite crate</b> only gives items you do not own yet, so it never gives a duplicate.</p>' },
        { h: 'Odds', sub: true, html: table(['Rarity', 'Chance', 'Pool'], rows) +
          '<p class="fw-note">These odds come from the game\'s server settings, not the game itself. The weights are ' + o.common + ' : ' + o.rare + ' : ' + o.legendary +
          '. The settings do not say how the item inside a rarity is picked, so an even pick is assumed. With an even pick, one exact legendary tank set from a regular crate is about ' +
          pct(o.legendary / tot / ((c.counts.legendary || {}).skin_set || 1)) + ' per crate.</p>' },
        { h: 'Crates during a match', html: ul([
          'The game rolls for new crates every 5 seconds. Each roll averages one crate for every 20 tanks still alive (2.5x as many in ' + link('Mine Mayhem') + ', 3.5x in ' + link('Laser Tag') + ').',
          'The powerup is picked from the crate weapons you have unlocked at your level that you still have room for.',
          'If all 3 weapon slots are full, you can only get more of a weapon you already hold.',
          'If you are hurt, there is an extra chance the crate heals you instead (+0.5 health): 1 in (number of possible powerups + 1).',
          link('Mine Mayhem') + ' crates are always mines, ' + link('Laser Tag') + ' crates are always lasers, and ' + link('Zero Gravity') + ' has no crate drops.']) }
      ], navbox: navGame() });
  }
  function pageEconomy() {
    var E = D.economy;
    return article({ title: 'Economy', cats: ['Shop'],
      lead: 'Rocket Bot Royale has two currencies: <b>coins</b> and <b>gems</b>.',
      infobox: { title: 'Currencies', image: icon('coin', 'fw-ib-icon') + icon('gem', 'fw-ib-icon'),
        groups: [{ h: 'New accounts', rows: [['Coins', fmt(E.default_wallet.coins)], ['Gems', fmt(E.default_wallet.gems)]] },
          { h: 'Free coins', rows: [['Gift', fmt(E.timed_bonus.coins) + ' coins'], ['Every', Math.round(E.timed_bonus.timer / 60) + ' minutes']] }] },
      sections: [
        { h: 'Gems to coins', html: table(['You pay', 'You get'], E.gems_to_coins.map(function (c) { return [gems(c.gems), coins(c.coins)]; })) },
        { h: 'Tank colours', html: '<p>Each extra colour of a tank set costs more coins than the last: ' + E.color_costs.map(fmt).join(', ') + ' coins.</p>' },
        { h: 'Other costs', html: ul(['Season pass: ' + D.season.pass_gems + ' gems (' + link('Season pass') + ').', 'Rerolling a goal: ' + E.goal_reroll + ' gems (' + link('Goals') + ').',
          'Crates: ' + fmt(D.crates.basic_cost) + ' coins, Elite crates ' + fmt(D.crates.elite_cost) + ' coins (' + link('Crates') + ').']) }
      ], navbox: navGame() });
  }
  function pageRules() {
    return article({ title: 'Match rules', cats: ['Gameplay'],
      lead: 'The numbers the game uses behind the scenes in a match.',
      sections: [
        { h: 'Health', html: ul(['Every tank starts with 1.0 health.', 'Each ' + link('Perks', 'Health perk') + ' adds 0.2, up to 2 perks.', 'A Healing crate gives back 0.5.', 'Bots have about a third of the health.']) },
        { h: 'Blast damage', html: table(['Distance from the blast', 'Damage'], [['Touching your tank (within 92)', '100%'], ['Inside half the blast radius', '75%'], ['Inside the blast radius', '60%'], ['Outside it', '0%']]) +
          '<p class="fw-note">' + link('Mine', 'Mines') + ' and ' + link('Drill', 'drills') + ' always do full damage inside their radius. Your own shots and your team\'s do not hurt you.</p>' },
        { h: 'Rising water', html: ul(['The water rises from the start of the match.', 'It speeds up when half the tanks are gone, again at a quarter, and again at an eighth.', 'Its starting height depends on how many players are in the match. Map previews show both lines.']) },
        { h: 'Kills and credit', html: ul(['Kills in a row within 8 seconds count as a streak.', 'You get an assist for damage in the last 10 seconds before a kill.', 'If you knock someone into the water, you get the kill if they die within 5 seconds.']) },
        { h: 'Spawning', html: ul(['The lobby lasts 60 seconds, then a 10 second countdown.', 'You cannot be hurt for 3 seconds after dropping in.']) },
        { h: 'Loadout', html: ul(['You start with ' + D.loadout.base_tokens + ' tokens and get 1 more every ' + D.loadout.token_every + ' levels.', 'Each item you bring costs tokens; each ' + link('Category:Weapons', 'weapon page') + ' lists its cost.', link('Mine Mayhem') + ' and ' + link('Laser Tag') + ' ignore your loadout.']) }
      ], navbox: navGame() });
  }

  /* ── Rail ─────────────────────────────────────────────────────────── */
  function rail() {
    var today = todayUTC(), sp = specialFor(today), S = D.season;
    var left = Math.max(0, Math.floor((S.end * 1000 - Date.now()) / 86400000));
    return '<section class="fw-rail-box"><h2>Special mode today</h2><p class="fw-rail-big">' + link(MODE_NAME[sp] || sp) + '</p>' +
      '<p class="fw-note">Tomorrow: ' + link(MODE_NAME[specialFor(today + 1)] || specialFor(today + 1)) + '</p><p class="fw-note" id="wk-rail-swap"></p></section>' +
      '<section class="fw-rail-box"><h2>Season ' + S.current + '</h2><p>' + (left ? left + ' days left.' : 'This season has ended.') + '</p><p>' + link('Season pass', 'See the rewards') + '</p></section>' +
      '<section class="fw-rail-box"><h2>Popular pages</h2><ul>' + [link('Category:Maps', 'Maps'), link('Shots-to-kill calculator'), link('Levels and XP'), link('Crates'), link('Special modes'), link('Nuke')]
        .map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></section>';
  }
  function tick() {
    var ms = 86400000 - (Date.now() % 86400000);
    var t = 'Next switch in ' + Math.floor(ms / 3600000) + 'h ' + (Math.floor(ms / 60000) % 60) + 'm.';
    ['wk-next-swap', 'wk-rail-swap'].forEach(function (id) { var n = $(id); if (n) n.textContent = t; });
  }

  /* ── Router ───────────────────────────────────────────────────────── */
  function current() {
    var h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    // Old tab links (wiki.html#maps etc.) still land somewhere sensible.
    var old = { maps: 'Category:Maps', weapons: 'Category:Weapons', levels: 'Levels_and_XP', modes: 'Category:Game_modes', crates: 'Crates', season: 'Season_pass', mechanics: 'Match_rules' };
    return old[h] || h || 'Main_Page';
  }
  function render() {
    var key = current(), p = PAGES[key];
    if (!p) {
      var r = search(key.replace(/_/g, ' '));
      p = { title: key.replace(/_/g, ' '), build: function () {
        return { title: key.replace(/_/g, ' '), kicker: '', html: '<p>There is no page with this name yet.</p>' +
          (r.length ? '<p>Did you mean:</p><ul>' + r.slice(0, 10).map(function (t) { return '<li>' + link(t) + '</li>'; }).join('') + '</ul>' : '') + '<p>' + link('Main Page', 'Back to the main page') + '</p>' };
      } };
    }
    var out = p.build();
    $('fw-title').textContent = out.title;
    $('fw-kicker').innerHTML = out.kicker || '';
    $('fw-article').innerHTML = out.html;
    $('fw-rail').innerHTML = rail();
    document.title = (key === 'Main_Page' ? 'Rocket Bot Royale Wiki' : out.title + ' | Rocket Bot Royale Wiki') + ' – Winterpixel Community';
    document.querySelectorAll('.fw-nav-item > a, .fw-nav-item > button').forEach(function (a) { a.parentNode.classList.remove('open'); });
    bindCalc(); bindXp(); tick();
    window.scrollTo(0, 0);
  }

  function bindChrome() {
    var art = $('fw-article');
    art.addEventListener('click', function (e) {
      var t = e.target.closest('[data-to]');
      if (t) { e.preventDefault(); var el = $(t.getAttribute('data-to')); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      var tg = e.target.closest('.fw-toc-toggle');
      if (tg) { var toc = $('fw-toc'); toc.classList.toggle('collapsed'); tg.textContent = toc.classList.contains('collapsed') ? 'show' : 'hide'; return; }
      var lb = e.target.closest('.fw-lightbox');
      if (lb) { e.preventDefault(); openLightbox(lb.getAttribute('href'), lb.querySelector('img') && lb.querySelector('img').alt); }
    });
    // Dropdown menus: click to open on touch screens, hover works on desktop through CSS.
    document.querySelector('.fw-nav').addEventListener('click', function (e) {
      var b = e.target.closest('.fw-nav-item > button'); if (!b) return;
      var it = b.parentNode, was = it.classList.contains('open');
      document.querySelectorAll('.fw-nav-item.open').forEach(function (x) { x.classList.remove('open'); });
      if (!was) it.classList.add('open');
    });
    document.addEventListener('click', function (e) { if (!e.target.closest('.fw-nav')) document.querySelectorAll('.fw-nav-item.open').forEach(function (x) { x.classList.remove('open'); }); });
    var box = $('fw-search'), sug = $('fw-suggest');
    function suggest() {
      var r = search(box.value).slice(0, 8);
      sug.innerHTML = r.map(function (t) { return '<li><a href="#/' + esc(slug(t)) + '">' + esc(t) + '</a></li>'; }).join('');
      sug.hidden = !r.length;
    }
    box.addEventListener('input', suggest);
    box.addEventListener('focus', suggest);
    box.addEventListener('blur', function () { setTimeout(function () { sug.hidden = true; }, 150); });
    $('fw-search-form').addEventListener('submit', function (e) {
      e.preventDefault();
      lastQuery = box.value; var r = search(lastQuery);
      var exact = r.filter(function (t) { return t.toLowerCase() === lastQuery.trim().toLowerCase(); })[0];
      sug.hidden = true; box.blur();
      var target = '#/' + slug(exact || 'Special:Search');
      if (location.hash === target) render(); else location.hash = target;
    });
    $('fw-random').addEventListener('click', function (e) {
      e.preventDefault();
      var k = Object.keys(PAGES).filter(function (x) { return x.indexOf(':') < 0; });
      location.hash = '#/' + k[Math.floor(Math.random() * k.length)];
    });
    $('wk-modal').addEventListener('click', function (e) { if (e.target === this || e.target.closest('.wk-modal-close')) closeLightbox(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeLightbox(); });
    setInterval(tick, 30000);
  }
  function openLightbox(src, alt) {
    var m = $('wk-modal');
    m.querySelector('.wk-modal-body').innerHTML = '<img src="' + esc(src) + '" alt="' + esc(alt || '') + '"><p>' + esc(alt || '') + '</p>';
    m.hidden = false; document.body.style.overflow = 'hidden';
  }
  function closeLightbox() { var m = $('wk-modal'); if (m) m.hidden = true; document.body.style.overflow = ''; }

  document.addEventListener('DOMContentLoaded', function () {
    fetch('data/wiki.json').then(function (r) {
      if (!r.ok) throw new Error(r.status); return r.json();
    }).then(function (d) {
      D = d; registerPages(); bindChrome(); render();
      window.addEventListener('hashchange', render);
    }).catch(function (e) {
      console.error(e);
      $('fw-article').innerHTML = '<p>Couldn\'t load the wiki data. Try refreshing the page.</p>';
    });
  });
})();
