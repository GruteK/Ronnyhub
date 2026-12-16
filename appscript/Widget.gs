/**
 * Widget.gs – rutor (widgets) på Ronnys hemskärm: levande innehåll som syns direkt, utan att Ronny behöver trycka.
 * Ronnys sida: WidgetRonny.html (inkluderas efter LauncherRonny i Ronny.html). Familjesidan: WidgetAdmin.html
 * (Inställningar → Ronnys sida → Hemskärmens rutor, bara superadmin).
 *
 * Inställningarna gäller per enhet, som launcherns (samma nyckel, launcherNyckelAv_ i Launcher.gs), och är gemensamma
 * för beta och live:
 *   WIDGET_<k>   en launcherenhets rutor (JSON, gemensam)
 *   WIDGET_WEBB  Ronnys sida utan launcher, egen per sida (prop_, beta har egen)
 *   WIDGET_LIVE  'av' (standard) | 'launcher' | 'alla' (gemensam). Niklas 2026-12-12: inga rutor på Ronnys LIVE-sida förrän
 *                launchern är installerad på hans platta. På live svarar apiWidgets därför { av: true } tills superadmin slår på.
 *                Beta visar alltid rutorna.
 *
 * En ruta: { id, typ, stor (1 = en ruta, 2 = dubbelt så bred), sida (1 = huvudskärmen, 2 = andra skärmen), …typens val }.
 * Nya typer: lägg till i WIDGET_TYPER här, i WIDGETS i WidgetRonny.html (hur den ritas) och i WTYP i WidgetAdmin.html (namn och val).
 */

var WIDGET_TYPER = ['fbk', 'vader', 'besok', 'halsning', 'bildram', 'nedrakning'];
var WIDGET_STD = {
  lista: [
    { id: 'w1', typ: 'fbk', stor: 1, sida: 1 },
    { id: 'w2', typ: 'vader', stor: 1, sida: 1, senneby: true },
    { id: 'w3', typ: 'halsning', stor: 2, sida: 1 },
    { id: 'w4', typ: 'besok', stor: 2, sida: 1 },
    { id: 'w5', typ: 'nedrakning', stor: 1, sida: 1, lage: 'fodd' },
    { id: 'w6', typ: 'bildram', stor: 2, sida: 2 }
  ],
  tillbaka: 60,     // sekunder: plattan går alltid tillbaka till huvudskärmen när ingen rört den så länge
  t: 0
};
/* Platserna för väderrutan (Liljegården är samma som klockrutans väder, apiVader i Kod.gs) */
var WIDGET_PLATSER = { lilje: { namn: 'Liljegården', lat: 59.73, lon: 17.30 }, senneby: { namn: 'Senneby', lat: 60.02, lon: 18.79 } };

function widgetJson_(k, delad) {
  try { var v = JSON.parse((delad ? PropertiesService.getScriptProperties().getProperty(k) : prop_(k)) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; }
}
function widgetArBeta_() { return typeof BETA !== 'undefined' && !!BETA; }
function widgetLive_() { var v = PropertiesService.getScriptProperties().getProperty('WIDGET_LIVE'); return ['launcher', 'alla'].indexOf(v) >= 0 ? v : 'av'; }
function widgetK_(k) { return String(k || '').replace(/[^\w]/g, '').slice(0, 50); }
function widgetFor_(k) {
  var s = k === 'webb' ? widgetJson_('WIDGET_WEBB') : k ? widgetJson_('WIDGET_' + k, true) : null;
  var ut = JSON.parse(JSON.stringify(s || WIDGET_STD));
  ut.egen = !!s;
  return ut;
}

/** Tvättar det superadmin skickar: bara kända typer och fält, rimliga längder. */
function widgetTvatta_(x) {
  x = x || {};
  var txt = function (s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n); };
  var lista = [], sedda = {};
  (Array.isArray(x.lista) ? x.lista : []).forEach(function (w) {
    if (!w || WIDGET_TYPER.indexOf(w.typ) < 0 || lista.length >= 16) return;
    var id = /^w\w{1,15}$/.test(String(w.id || '')) && !sedda[w.id] ? String(w.id) : 'w' + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
    sedda[id] = 1;
    var u = { id: id, typ: w.typ, stor: Number(w.stor) === 2 ? 2 : 1, sida: Number(w.sida) === 2 ? 2 : 1 };
    if (w.av) u.av = true;
    if (w.typ === 'vader') u.senneby = !!w.senneby;
    if (w.typ === 'nedrakning') {
      u.lage = w.lage === 'eget' ? 'eget' : 'fodd';
      u.titel = txt(w.titel, 40); u.ikon = txt(w.ikon, 8);
      u.datum = /^\d{4}-\d{2}-\d{2}$/.test(String(w.datum || '')) ? String(w.datum) : '';
    }
    lista.push(u);
  });
  var tb = Math.round(Number(x.tillbaka));
  var ut = { lista: lista, tillbaka: isFinite(tb) ? Math.max(15, Math.min(600, tb)) : 60 };
  if (x.avstangd) ut.avstangd = true;   // alla rutor av på den här enheten (launcherns meny eller familjesidan)
  return ut;
}

/* Väderprognos (idag och imorgon) för rutans platser. Cachas en halvtimme. */
function widgetVader_(platser) {
  var c = cache_(), ut = {};
  platser.forEach(function (p) {
    var pl = WIDGET_PLATSER[p]; if (!pl) return;
    var ck = 'WVADER_' + p, s = c.get(ck);
    if (s) { try { ut[p] = JSON.parse(s); return; } catch (e) {} }
    try {
      var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + pl.lat + '&longitude=' + pl.lon + '&timezone=Europe%2FStockholm&wind_speed_unit=ms&forecast_days=2' +
        '&current=temperature_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min';
      var svar = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      if (svar.getResponseCode() !== 200) return;
      var j = JSON.parse(svar.getContentText()), n = j.current || {}, d = j.daily || {};
      var v = { namn: pl.namn, temp: Number(n.temperature_2m), kod: Number(n.weather_code) || 0, vind: Number(n.wind_speed_10m) || 0,
        dagar: (d.time || []).map(function (t, i) { return { datum: t, kod: Number((d.weather_code || [])[i]) || 0, max: Number((d.temperature_2m_max || [])[i]), min: Number((d.temperature_2m_min || [])[i]) }; }),
        tid: Date.now() };
      c.put(ck, JSON.stringify(v), 1800);
      ut[p] = v;
    } catch (e) {}
  });
  return ut;
}

/** Ronnys sida frågar efter sina rutor. rapport = launcherns rapport (null i webbläget). */
function apiWidgets(r, rapport) {
  ronnyKrav_(r);
  var enhet = '';
  try { enhet = rapport && typeof launcherNyckelAv_ === 'function' ? launcherNyckelAv_(rapport) : ''; } catch (e) {}
  // Live: av tills superadmin slår på (Niklas). Beta: alltid.
  if (!widgetArBeta_()) {
    var l = widgetLive_();
    if (l === 'av' || (l === 'launcher' && !enhet)) return { av: true };
  }
  var w = widgetFor_(enhet || 'webb');
  if (w.avstangd) return { av: true, avstangd: true };   // avstängda för den här enheten (Niklas 2026-12-16: på/av i launcherns inställningar)
  var platser = ['lilje'];
  if (w.lista.some(function (x) { return x.typ === 'vader' && !x.av && x.senneby; })) platser.push('senneby');
  if (w.lista.some(function (x) { return x.typ === 'vader' && !x.av; })) w.vader = widgetVader_(platser);
  w.nu = Date.now();
  return w;
}

/** Launcherns meny (PIN-skyddad på plattan): slå på/av alla rutor för den här enheten. rapport = launcherns rapport.
 *  Behåller enhetens rutor; utan egna rutor sparas standardrutorna med avstangd. */
function apiWidgetPa(r, pa, rapport) {
  ronnyKrav_(r);
  var k = '';
  try { k = rapport && typeof launcherNyckelAv_ === 'function' ? launcherNyckelAv_(rapport) : ''; } catch (e) {}
  k = widgetK_(k) || 'webb';
  var nu = widgetFor_(k);
  var w = widgetTvatta_({ lista: nu.lista, tillbaka: nu.tillbaka, avstangd: !pa }); w.t = Date.now();
  if (k === 'webb') setProp_('WIDGET_WEBB', JSON.stringify(w));
  else PropertiesService.getScriptProperties().setProperty('WIDGET_' + k, JSON.stringify(w));
  try { logg_('Launchern', pa ? 'Slog på hemskärmens rutor' : 'Stängde av hemskärmens rutor', k === 'webb' ? 'Ronnys sida utan launcher' : (typeof launcherEnhetNamn_ === 'function' ? launcherEnhetNamn_(k) : k)); } catch (e) {}
  return { pa: !w.avstangd };
}

/** Superadmin: rutorna för en enhet (k), listan med enheter (samma som launcherns) och live-läget. */
function apiWidgetAdmin(nyckel, k) {
  superKrav_(nyckel);
  var namn = {}; try { namn = widgetJson_('LAUNCHER_NAMN', true) || {}; } catch (e) {}
  var enheter = [];
  try {
    enheter = (typeof launcherEnheter_ === 'function' ? launcherEnheter_() : []).map(function (e) {
      var rp = widgetJson_('LAUNCHER_R_' + e.k, true) || {};
      return { k: e.k, namn: namn[e.k] || rp.modell || e.k, beta: rp.beta === true, tid: rp.tid || e.tid || 0, version: rp.version || '' };
    });
  } catch (e) {}
  enheter.push({ k: 'webb', webb: true, namn: '🌐 Ronnys sida utan launcher (' + (widgetArBeta_() ? 'beta' : 'live') + ')' });
  k = widgetK_(k);
  var vald = enheter.filter(function (e) { return e.k === k; })[0] || enheter[0];
  return { k: vald.k, enheter: enheter, w: widgetFor_(vald.k), live: widgetLive_(), beta: widgetArBeta_(), nu: Date.now() };
}

/** Superadmin sparar rutorna för en enhet. */
function apiWidgetSpara(nyckel, k, x) {
  var a = superKrav_(nyckel);
  k = widgetK_(k);
  if (!k) throw new Error('Välj en enhet först.');
  var w = widgetTvatta_(x); w.t = Date.now();
  if (k === 'webb') setProp_('WIDGET_WEBB', JSON.stringify(w));
  else PropertiesService.getScriptProperties().setProperty('WIDGET_' + k, JSON.stringify(w));
  try { logg_(a.namn, 'Ändrade hemskärmens rutor', (k === 'webb' ? 'Ronnys sida utan launcher' : (typeof launcherEnhetNamn_ === 'function' ? launcherEnhetNamn_(k) : k)) + ': ' + w.lista.filter(function (u) { return !u.av; }).length + ' rutor'); } catch (e) {}
  return apiWidgetAdmin(nyckel, k);
}

/** Superadmin: ska rutorna synas på Ronnys LIVE-sida? 'av' | 'launcher' | 'alla'. Gäller både beta- och live-koden. */
function apiWidgetLive(nyckel, v) {
  var a = superKrav_(nyckel);
  v = ['launcher', 'alla'].indexOf(v) >= 0 ? v : 'av';
  PropertiesService.getScriptProperties().setProperty('WIDGET_LIVE', v);
  try { logg_(a.namn, 'Hemskärmens rutor på live', v === 'av' ? 'Av (bara beta)' : v === 'launcher' ? 'På i launchern' : 'På överallt'); } catch (e) {}
  return widgetLive_();
}
