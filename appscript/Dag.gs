/**
 * Dag.gs – Ronnys Hub: "Idag"-rutan som öppnas när Ronny trycker på klockan.
 * Servern ger väderprognosen (Open-Meteo) och några lugna nyheter (SVT:s RSS, utan länkar).
 * Maten, födelsedagarna och minnena har Ronnys sida redan.
 */
var DAG_LAT = 59.73, DAG_LON = 17.30;     // Örsundsbro

/** Prognos för idag och imorgon: { delar: [{namn, temp, kod, regn}], idag: {min,max,kod,regn,vind,upp,ned}, imorgon: {...} } */
function dagPrognos_() {
  var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + DAG_LAT + '&longitude=' + DAG_LON +
    '&timezone=Europe%2FStockholm&wind_speed_unit=ms&forecast_days=2' +
    '&hourly=temperature_2m,weather_code,precipitation_probability' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,sunrise,sunset';
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Väder svarade ' + r.getResponseCode());
  var d = JSON.parse(r.getContentText()), h = d.hourly || {}, dy = d.daily || {};
  var dag = function (i) {
    return { datum: (dy.time || [])[i], min: Math.round(dy.temperature_2m_min[i]), max: Math.round(dy.temperature_2m_max[i]), kod: Number(dy.weather_code[i]) || 0,
      regn: Number(dy.precipitation_sum[i]) || 0, regnChans: Number((dy.precipitation_probability_max || [])[i]) || 0,
      vind: Math.round(Number(dy.wind_speed_10m_max[i]) || 0), upp: String((dy.sunrise || [])[i] || '').slice(11, 16), ned: String((dy.sunset || [])[i] || '').slice(11, 16) };
  };
  // Förmiddag, eftermiddag och kväll idag (kl 9, 14 och 19)
  var delar = [['Förmiddag', 9], ['Eftermiddag', 14], ['Kväll', 19]].map(function (x) {
    var i = (h.time || []).indexOf(String((dy.time || [])[0]) + 'T' + ('0' + x[1]).slice(-2) + ':00');
    return i < 0 ? null : { namn: x[0], timme: x[1], temp: Math.round(h.temperature_2m[i]), kod: Number(h.weather_code[i]) || 0, regnChans: Number((h.precipitation_probability || [])[i]) || 0 };
  }).filter(Boolean);
  return { delar: delar, idag: dag(0), imorgon: dag(1) };
}

/* Nyheter: bara lugna nyheter – Ronny ska inte oroa sig. Rubriker med de här orden hoppas över. */
var NYHET_UNDVIK = /död|dödad|döda\b|mord|mörda|skjut|skott|kniv|våld|krig|attack|terror|bomb|explo|olyck|omkom|krasch|brand|brinn|cancer|sjuk|smitt|pandemi|kris|hot\b|hotad|hotet|rån|stöld|gripen|gripits|häkta|åtal|dömd|döms|fängelse|polis|larm|varning|evakuer|drunkn|självmord|narkotik|kollaps|katastrof|svält|flykt|gaza|israel|ukraina|ryssland|putin|iran|skadad|skadade|allvarlig|misstänk|utreds|dödl|offer|saknad|försvunn|kidnapp|övergrepp|avliden|begravning|sorg/i;
/* Ronny gillar sport: skidskytte, ishockey (helst Färjestad), OS och VM. Sportflödena kommer först och sorteras
 * efter vad han tycker om; sedan en lokal nyhet. Flera källor prövas – den som inte svarar hoppas över. */
var NYHET_KALLOR = [
  { id: 'svtSport', etikett: 'SVT Sport', namn: 'Sport', url: 'https://www.svt.se/sport/rss.xml', sport: true },
  { id: 'svtHockey', etikett: 'SVT Ishockey', namn: 'Sport', url: 'https://www.svt.se/sport/ishockey/rss.xml', sport: true },
  { id: 'svtVinter', etikett: 'SVT Vintersport (skidskytte, längd)', namn: 'Sport', url: 'https://www.svt.se/sport/vintersport/rss.xml', sport: true },
  { id: 'expSport', etikett: 'Expressen Sport', namn: 'Sport', url: 'https://www.expressen.se/rss/sport', sport: true },
  { id: 'uppsala', etikett: 'SVT Uppsala (lokalt, Örsundsbro)', namn: 'Uppsala', url: 'https://www.svt.se/nyheter/lokalt/uppsala/rss.xml', antal: 1 },
  { id: 'stockholm', etikett: 'SVT Stockholm (lokalt, Väddö)', namn: 'Stockholm', url: 'https://www.svt.se/nyheter/lokalt/stockholm/rss.xml', antal: 1 },
  { id: 'sverige', etikett: 'SVT Nyheter (hela Sverige)', namn: 'Sverige', url: 'https://www.svt.se/nyheter/rss.xml', antal: 1, topp: true }
];
/** Källorna som är påslagna i inställningarna, plus egna källor. */
function nyhetKallor_(inst) {
  var k = NYHET_KALLOR.filter(function (x) { return inst.kallor[x.id] !== false; });
  (inst.egnaKallor || []).forEach(function (e) { k.push({ id: 'egen', namn: e.sport ? 'Sport' : e.namn, url: e.url, sport: !!e.sport, antal: 1 }); });
  return k;
}
function lagOrd_(lag) { return String(lag || '').toLowerCase().replace(/[^a-zåäöéü ]/g, '').trim(); }
/* Viktiga nyheter kommer alltid med, även om de är tråkiga: allt som händer där familjen bor (Örsundsbro, Väddö),
 * och riktigt stora händelser som ligger överst hos SVT (terrordåd i Sverige, krig, katastrofer, kungahuset …). */
var NYHET_HEMMA = /örsundsbro|väddö|senneby|grisslehamn|älmsta/i;
var NYHET_STOR = /terror|attentat|krigsutbrott|förklarar krig|anfall mot sverige|invader|kärnvapen|katastrof|jordbävning|tsunami|ny statsminister|regeringen avgår|undantagstillstånd|kungen är död|kungen har avlidit/i;
var SPORT_POANG = [
  [/färjestad|fbk\b|löfbergs/i, 10], [/skidskytt|biathlon|öberg|samuelsson|ponsiluoma|magnusson/i, 6],
  [/ishockey|hockey|shl\b|tre kronor|damkronor|nhl/i, 4], [/\bos\b|olympi|\bvm\b|världsmästerskap|\bem\b|världscup/i, 3],
  [/längdskid|skidor|alpint|bandy|skidskytte/i, 2]
];
function sportPoang_(t, lag) {
  var p = 0; SPORT_POANG.forEach(function (x) { if (x[0].test(t)) p += x[1]; });
  var o = lagOrd_(lag); if (o && !/färjestad/.test(o) && t.toLowerCase().indexOf(o) >= 0) p += 10;   // annat favoritlag i inställningarna
  return p;
}
function rssPoster_(url) {
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
  if (r.getResponseCode() !== 200) throw new Error('svarade ' + r.getResponseCode());
  var kanal = XmlService.parse(r.getContentText()).getRootElement().getChild('channel');
  return (kanal ? kanal.getChildren('item') : []).map(function (it) {
    var lank = String(it.getChildText('link') || it.getChildText('guid') || '').trim();
    return { titel: utanTaggar_(it.getChildText('title')), text: utanTaggar_(it.getChildText('description')), lank: /^https:\/\//.test(lank) ? lank : '' };
  });
}
function dagNyheter_(diag, inst) {
  inst = inst || (typeof inst_ === 'function' ? inst_() : { kallor: {}, antalSport: 5, antalOvrigt: 2, viktiga: true, lag: 'Färjestad' });
  var sport = [], ovrigt = [], viktiga = [], sett = {};
  nyhetKallor_(inst).forEach(function (k) {
    try {
      var poster = rssPoster_(k.url), n = 0;
      if (diag) diag.push(k.url + ': ' + poster.length + ' poster');
      poster.forEach(function (p, i) {
        if (!p.titel || sett[p.titel]) return;
        var allt = p.titel + ' ' + p.text;
        var post = { titel: p.titel.slice(0, 140), text: p.text.slice(0, 260), omrade: k.namn, lank: p.lank };
        if (inst.viktiga !== false && !k.sport && (NYHET_HEMMA.test(allt) || (k.topp && i < 3 && NYHET_STOR.test(allt)))) {
          post.viktig = true; post.stor = NYHET_STOR.test(allt); sett[p.titel] = 1; viktiga.push(post); return;
        }
        if (NYHET_UNDVIK.test(allt)) return;
        if (k.sport) { post.poang = sportPoang_(allt, inst.lag); if (post.poang > 0) { sett[p.titel] = 1; sport.push(post); } return; }
        if (n >= k.antal) return;
        sett[p.titel] = 1; n++; ovrigt.push(post);
      });
    } catch (e) { if (diag) diag.push(k.url + ': FEL ' + e.message); console.error('nyheter ' + k.url + ': ' + e); }
  });
  sport.sort(function (a, b) { return b.poang - a.poang; });
  viktiga.sort(function (a, b) { return (b.stor ? 1 : 0) - (a.stor ? 1 : 0); });
  return viktiga.slice(0, 3).map(function (p) { delete p.stor; return p; })
    .concat(sport.slice(0, inst.antalSport).map(function (p) { delete p.poang; return p; }), ovrigt.slice(0, inst.antalOvrigt));
}

/* ---------- Skidskytte: världscupens lopp idag och imorgon (IBU:s öppna resultattjänst) ----------
 * Svenskarna är med i nästan alla världscuplopp, så alla lopp på världscupnivå tas med. Kalendern sparas sex timmar. */
var IBU_API = 'https://www.biathlonresults.com/modules/sportapi/api/';
var IBU_GREN = { SP: 'sprint', PU: 'jaktstart', IN: 'distans', SI: 'kort distans', MS: 'masstart', RL: 'stafett', SR: 'singelmixed' };
var IBU_KLASS = { SW: 'Damernas', SM: 'Herrarnas', MX: 'Mixed', JW: 'Juniordamernas', JM: 'Juniorherrarnas' };
function ibu_(sokvag) {
  var r = UrlFetchApp.fetch(IBU_API + sokvag, { muteHttpExceptions: true, headers: { Accept: 'application/json' } });
  if (r.getResponseCode() !== 200) throw new Error('IBU svarade ' + r.getResponseCode());
  return JSON.parse(r.getContentText());
}
function ibuLoppNamn_(c) {
  var gren = IBU_GREN[c.DisciplineId], klass = IBU_KLASS[c.catId] || IBU_KLASS[c.CatId];
  if (!gren) {
    var d = String(c.ShortDescription || c.Description || '');
    gren = /mass/i.test(d) ? 'masstart' : /pursuit/i.test(d) ? 'jaktstart' : /sprint/i.test(d) ? 'sprint' : /single mixed/i.test(d) ? 'singelmixed' : /relay/i.test(d) ? 'stafett' : /individual/i.test(d) ? 'distans' : 'lopp';
    if (!klass) klass = /women/i.test(d) ? 'Damernas' : /men/i.test(d) ? 'Herrarnas' : /mixed/i.test(d) ? 'Mixed' : '';
  }
  if (klass === 'Mixed') return gren === 'singelmixed' ? 'Singelmixed' : 'Mixedstafett';
  return (klass ? klass + ' ' : '') + gren;
}
function skidskytte_(diag) {
  var c = CacheService.getScriptCache(), sparat = c.get('SKIDSKYTTE');
  var lopp = sparat ? JSON.parse(sparat) : null;
  if (!lopp) {
    var d = new Date(), y = d.getFullYear() % 100, sasong = d.getMonth() >= 6 ? ('0' + y).slice(-2) + ('0' + (y + 1)).slice(-2) : ('0' + (y - 1)).slice(-2) + ('0' + y).slice(-2);
    var nu = Date.now(), events = ibu_('Events?SeasonId=' + sasong + '&Level=1') || [];
    lopp = [];
    events.filter(function (e) {
      var start = new Date(String(e.StartDate).slice(0, 10) + 'T00:00:00Z').getTime(), slut = new Date(String(e.EndDate).slice(0, 10) + 'T23:59:59Z').getTime();
      return start - 3 * 864e5 < nu && slut + 864e5 > nu;
    }).forEach(function (e) {
      (ibu_('Competitions?EventId=' + encodeURIComponent(e.EventId)) || []).forEach(function (t) {
        var ts = new Date(t.StartTime).getTime();
        if (isNaN(ts)) return;
        lopp.push({ ts: ts, namn: ibuLoppNamn_(t), ort: String(e.Organizer || e.ShortDescription || '').replace(/^.*(world cup|championships?)\s*/i, '').trim() });
      });
    });
    lopp.sort(function (a, b) { return a.ts - b.ts; });
    if (diag) diag.push('Skidskytte säsong ' + sasong + ': ' + events.length + ' tävlingar, ' + lopp.length + ' lopp nära i tiden');
    c.put('SKIDSKYTTE', JSON.stringify(lopp), 6 * 3600);
  }
  // Lopp som pågår eller börjar inom två dygn, i svensk tid
  var nu2 = Date.now();
  return lopp.filter(function (l) { return l.ts > nu2 - 2 * 3600e3 && l.ts < nu2 + 2 * 864e5; }).slice(0, 6).map(function (l) {
    var t = new Date(l.ts);
    return { namn: l.namn, ort: l.ort, ts: l.ts, datum: Utilities.formatDate(t, 'Europe/Stockholm', 'yyyy-MM-dd'), tid: Utilities.formatDate(t, 'Europe/Stockholm', 'HH.mm') };
  });
}

/* ---------- Färjestads nästa match (TheSportsDB, gratis) ---------- */
var FBK_NAMN = 'Farjestad';
function sportsDb_(sokvag) {
  var fel = '';
  for (var i = 0, nycklar = ['123', '3']; i < nycklar.length; i++) {
    try {
      var r = UrlFetchApp.fetch('https://www.thesportsdb.com/api/v1/json/' + nycklar[i] + '/' + sokvag, { muteHttpExceptions: true });
      if (r.getResponseCode() === 200) return JSON.parse(r.getContentText());
      fel = 'svarade ' + r.getResponseCode();
    } catch (e) { fel = e.message; }
  }
  throw new Error('TheSportsDB ' + fel);
}
function fbkMatch_(diag, lag) {
  lag = lag || 'Färjestad';
  var namn = /färjestad/i.test(lag) ? FBK_NAMN : lag.normalize ? lag.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : lag;
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('FBK_ID');
  if (!id) {
    var lagen = sportsDb_('searchteams.php?t=' + encodeURIComponent(namn)).teams || [];
    var t = lagen.filter(function (x) { return /ice hockey/i.test(x.strSport || ''); })[0] || lagen[0];
    if (!t) throw new Error('hittar inte ' + lag);
    id = t.idTeam; p.setProperty('FBK_ID', id);
  }
  var ev = (sportsDb_('eventsnext.php?id=' + id).events || []).filter(Boolean);
  if (diag) diag.push('Färjestad id ' + id + ', nästa: ' + JSON.stringify(ev.slice(0, 2).map(function (e) { return [e.strEvent, e.dateEvent, e.strTime, e.strTimestamp, e.strTVStation]; })));
  var e = ev[0]; if (!e) return null;
  // strTimestamp är UTC (2026-11-28T18:00:00), räkna om till svensk tid
  var t = e.strTimestamp ? new Date(String(e.strTimestamp).replace(/(\+00:00)?$/, '') + 'Z') : new Date(e.dateEvent + 'T' + (e.strTime || '00:00:00').slice(0, 8) + 'Z');
  if (isNaN(t)) return null;
  var hemma = /farjestad|färjestad/i.test(lag) ? /farjestad|färjestad/i.test(e.strHomeTeam || '') : String(e.idHomeTeam || '') === String(id), mot = hemma ? e.strAwayTeam : e.strHomeTeam;
  return { lag: lag, datum: Utilities.formatDate(t, 'Europe/Stockholm', 'yyyy-MM-dd'), tid: Utilities.formatDate(t, 'Europe/Stockholm', 'HH.mm'),
    mot: String(mot || ''), hemma: hemma, tv: e.strTVStation || '' };
}

function utanTaggar_(s) {
  return String(s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
}

/** Ronnys sida: prognos och nyheter. Sparas en timme så att alla anrop delar på samma svar. */
function apiDagen(r) {
  ronnyKrav_(r);
  var c = CacheService.getScriptCache(), sparat = c.get('DAGEN2');
  if (sparat) return JSON.parse(sparat);
  var ut = { prognos: null, nyheter: [], tid: Date.now() };
  try { ut.prognos = dagPrognos_(); } catch (e) { console.error('prognos: ' + e); }
  var p = PropertiesService.getScriptProperties(), diag = p.getProperty('DAG_DIAG') !== '1' ? [] : null;
  var inst = typeof inst_ === 'function' ? inst_() : null;
  try { if (!inst || inst.dagNyheter) ut.nyheter = dagNyheter_(diag, inst); } catch (e) { console.error('nyheter: ' + e); }
  try { if (!inst || inst.skidskytte !== false) ut.skidskytte = skidskytte_(diag); } catch (e) { if (diag) diag.push('Skidskytte: FEL ' + e.message); console.error('skidskytte: ' + e); }
  try { if (!inst || inst.dagLag) ut.fbk = fbkMatch_(diag, inst && inst.lag); } catch (e) { if (diag) diag.push('Färjestad: FEL ' + e.message); console.error('fbk: ' + e); }
  // Första gången: spara vad källorna svarade, så att det går att se att allt fungerar
  if (diag) { try { rhMapp_().createFile('dag-diagnos.txt', diag.join('\n') + '\n\n' + JSON.stringify(ut).slice(0, 8000), 'text/plain'); p.setProperty('DAG_DIAG', '1'); } catch (e) {} }
  if (ut.prognos || ut.nyheter.length) c.put('DAGEN2', JSON.stringify(ut), 3600);
  return ut;
}

/* ---------- Mer text ur en nyhet (Ronny trycker på nyheten) ----------
 * Hämtar artikeln och plockar ut brödtexten. Bara från nyhetskällornas egna webbplatser, och aldrig några länkar. */
function domanBas_(url) { var m = String(url).match(/^https:\/\/([^\/?#:]+)/i); return m ? m[1].toLowerCase().split('.').slice(-2).join('.') : ''; }
function nyhetBrodtext_(html) {
  var avkoda = function (t) {
    return String(t || '').replace(/\\u([0-9a-fA-F]{4})/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); }).replace(/\\n/g, '\n').replace(/\\"/g, '"');
  };
  // 1) Strukturerad data: "articleBody"
  var m = html.match(/"articleBody"\s*:\s*"((?:[^"\\]|\\.){80,})"/);
  var stycken = [];
  if (m) stycken = avkoda(m[1]).split(/\n+/);
  // 2) Annars styckena (<p>) i artikeln
  if (!stycken.join('').length) {
    var del = (html.match(/<article[\s\S]*?<\/article>/i) || [html])[0];
    stycken = (del.match(/<p[^>]*>[\s\S]*?<\/p>/gi) || []).map(utanTaggar_);
  }
  var bort = /cookie|prenumer|logga in|annons|läs också|läs mer|foto:|bild:|^\s*\(?TT\)?\s*$|javascript|dela artikeln|kopiera länk/i;
  var ut = [], langd = 0;
  stycken.map(function (x) { return utanTaggar_(x).replace(/\s+/g, ' ').replace(/\s+([.,!?:;])/g, '$1').trim(); }).forEach(function (x) {
    if (x.length < 40 || bort.test(x) || langd > 1600 || ut.indexOf(x) >= 0) return;
    ut.push(x); langd += x.length;
  });
  return ut.slice(0, 8);
}
function apiNyhetMer(r, lank) {
  ronnyKrav_(r);
  lank = String(lank || '');
  var tillatna = nyhetKallor_(typeof inst_ === 'function' ? inst_() : { kallor: {} }).map(function (k) { return domanBas_(k.url); });
  if (!/^https:\/\/[^\s"'<>]+$/.test(lank) || tillatna.indexOf(domanBas_(lank)) < 0) return { stycken: [] };
  var c = CacheService.getScriptCache(), nyckel = 'NYMER_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, lank)).slice(0, 22);
  var sparat = c.get(nyckel); if (sparat) return JSON.parse(sparat);
  var ut = { stycken: [] };
  try {
    var svar = UrlFetchApp.fetch(lank, { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', 'Accept-Language': 'sv-SE,sv;q=0.9' } });
    if (svar.getResponseCode() === 200) ut.stycken = nyhetBrodtext_(svar.getContentText());
  } catch (e) { console.error('nyhet mer ' + lank + ': ' + e); }
  try { c.put(nyckel, JSON.stringify(ut), 6 * 3600); } catch (e) {}
  return ut;
}
