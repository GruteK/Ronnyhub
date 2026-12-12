/**
 * Launcher.gs – Ronnys Hub: Android-launchern (hemskärmsappen på Ronnys platta).
 *
 * Launchern är bara en ram runt Ronnys sida. Den frågar sidan om sina inställningar, så att superadmin kan styra den på distans:
 *  - Ronnys sida (LauncherRonny.html) anropar apiLauncher var 2:a minut och när sidan laddas. Med i anropet är en rapport från
 *    plattan (launcherns version, modell, om den är hemskärm och vilka appar som finns installerade). Svaret är inställningarna.
 *  - Superadmin ändrar inställningarna under Inställningar → Launcher (LauncherAdmin.html): vilka appar och genvägar som syns
 *    i app-lådan och i vilken ordning, Appar-knappens namn, skärmen alltid på, helskärm, och "ladda om Ronnys sida".
 *
 * Inställningarna sparas med prop_/setProp_, så beta har egna inställningar (se Beta.gs).
 * Rapporterna från enheterna är däremot gemensamma för beta och live (testplattan kör beta, Ronnys platta live),
 * så att superadmin ser alla plattor och deras appar oavsett vilken sida Inställningar öppnas på. Varje rapport säger om plattan kör beta.
 *   LAUNCHER_INST     inställningarna (JSON)
 *   LAUNCHER_ENHETER  enheterna som kört launchern [{k, tid}], senaste först (gemensam)
 *   LAUNCHER_R_<k>    en enhets rapport med apparna (JSON, max ~8 kB) (gemensam)
 */

var LAUNCHER_STD = { knapp: true, knappNamn: 'Appar', appar: [], mappar: [], genvagar: [], skarmPa: true, helskarm: true, avisDock: true, laddaOm: 0, pin: '0050',
  volymMin: 0, ljus: -1, natt: false, nattFran: '22:00', nattTill: '07:00', nattLjus: 10, nattSlack: false, lage: 'auto' };

function launcherJson_(k, delad) {
  try { var v = JSON.parse((delad ? launcherProps_().getProperty(k) : prop_(k)) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; }
}
/* Gemensamt för beta och live: rapporterna från plattorna */
function launcherProps_() { return PropertiesService.getScriptProperties(); }
function launcherArBeta_() { return typeof BETA !== 'undefined' && !!BETA; }

function launcherInst_() {
  var s = launcherJson_('LAUNCHER_INST') || {}, ut = {};
  Object.keys(LAUNCHER_STD).forEach(function (k) { ut[k] = s[k] !== undefined ? s[k] : LAUNCHER_STD[k]; });
  return ut;
}

/** Tvättar det superadmin skickar: bara kända fält, rimliga längder. */
function launcherTvatta_(x) {
  x = x || {};
  var txt = function (s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n); };
  // Mappar i Ronnys docka (t.ex. "TV" med alla streamingappar): {id, namn, ikon}
  var mappar = [], mappId = {}, kortSedda = {};
  // Sidans egna dockkort som kan ligga i en mapp (samma id som i dockOrdning, DockOrdning.html)
  var SIDANS_KORT = ['spel', 'medd', 'positiva', 'veckans', 'fler', 'bilder', 'kameror', 'dagfraga', 'karta'];
  (Array.isArray(x.mappar) ? x.mappar : []).forEach(function (m) {
    var id = txt(m && m.id, 16);
    if (!/^m[\w]{1,15}$/.test(id) || mappId[id] || mappar.length >= 10) return;
    mappId[id] = 1;
    var kort = (Array.isArray(m.kort) ? m.kort : []).map(String).filter(function (k) { if (SIDANS_KORT.indexOf(k) < 0 || kortSedda[k]) return false; kortSedda[k] = 1; return true; });
    mappar.push({ id: id, namn: txt(m.namn, 24) || 'Mapp', ikon: txt(m.ikon, 8) || '📁', kort: kort });
  });
  var appar = [], sedda = {};
  (Array.isArray(x.appar) ? x.appar : []).forEach(function (a) {
    var pkg = txt(a && a.pkg, 150);
    if (!/^[\w.]+$/.test(pkg) || sedda[pkg] || appar.length >= 40) return;
    sedda[pkg] = 1;
    var mapp = mappId[a.mapp] ? String(a.mapp) : '';
    // dock: eget kort i Ronnys docka; mapp: ligger i en mapp i dockan; annars i app-lådan
    appar.push({ pkg: pkg, namn: txt(a.namn, 40), dock: !mapp && !!a.dock, mapp: mapp });
  });
  var tal = function (v, min, max, std) { v = Math.round(Number(v)); return isFinite(v) ? Math.max(min, Math.min(max, v)) : std; };
  var tid = function (v, std) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || '')) ? String(v) : std; };
  var genvagar = [];
  (Array.isArray(x.genvagar) ? x.genvagar : []).forEach(function (g) {
    var url = txt(g && g.url, 500);
    if (!/^https:\/\/[^\s"'<>]+$/.test(url) || genvagar.length >= 20) return;
    var farg = txt(g.farg, 7);
    genvagar.push({ namn: txt(g.namn, 40) || 'Genväg', ikon: txt(g.ikon, 8) || '🔗', url: url, farg: /^#[0-9a-f]{6}$/i.test(farg) ? farg : '' });
  });
  return {
    knapp: x.knapp !== false,
    knappNamn: txt(x.knappNamn, 24) || 'Appar',
    appar: appar,
    mappar: mappar,
    genvagar: genvagar,
    skarmPa: x.skarmPa !== false,
    avisDock: x.avisDock !== false,
    helskarm: x.helskarm !== false,
    laddaOm: Number(launcherInst_().laddaOm) || 0,
    pin: /^\d{4,8}$/.test(String(x.pin || '')) ? String(x.pin) : launcherInst_().pin,   // PIN-koden till launcherns hemliga meny
    volymMin: tal(x.volymMin, 0, 100, 0),          // lägsta mediavolym i %, 0 = rör inte
    ljus: tal(x.ljus, -1, 100, -1),                // ljusstyrka dag i %, -1 = som Android
    natt: !!x.natt,
    nattFran: tid(x.nattFran, '22:00'), nattTill: tid(x.nattTill, '07:00'),
    nattLjus: tal(x.nattLjus, -1, 100, 10),
    nattSlack: !!x.nattSlack,                      // skärmen får slockna på natten
    lage: ['auto', 'liggande', 'staende'].indexOf(x.lage) >= 0 ? x.lage : 'auto'
  };
}

/* Varje enhet (platta, telefon) som kör launchern sparar sin rapport för sig: LAUNCHER_ENHETER är listan,
 * LAUNCHER_R_<nyckel> rapporten med apparna. Nyckeln är modellnamnet. Högst 6 enheter, de äldsta tas bort. */
function launcherEnhetNyckel_(modell) { return String(modell || 'okand').replace(/[^\w]/g, '').slice(0, 40) || 'okand'; }
function launcherEnheter_() { var l = launcherJson_('LAUNCHER_ENHETER', true); return Array.isArray(l) ? l : []; }

/** Ronnys sida (i launchern) frågar efter inställningarna och lämnar enhetens rapport. */
function apiLauncher(r, rapport) {
  ronnyKrav_(r);
  if (rapport && typeof rapport === 'object') {
    var txt = function (s, n) { return String(s == null ? '' : s).slice(0, n); };
    var appar = (Array.isArray(rapport.appar) ? rapport.appar : []).filter(function (a) { return a && /^[\w.]+$/.test(String(a.pkg || '')); })
      .map(function (a) { return { pkg: txt(a.pkg, 120), namn: txt(a.namn, 40), sys: !!a.sys }; });
    var ny = { version: txt(rapport.version, 20), modell: txt(rapport.modell, 60), android: txt(rapport.android, 10), hem: !!rapport.hem,
      batteri: isFinite(Number(rapport.batteri)) && rapport.batteri !== null && rapport.batteri !== undefined ? Math.round(Number(rapport.batteri)) : null, laddar: !!rapport.laddar,
      wifi: isFinite(Number(rapport.wifi)) && rapport.wifi !== null && rapport.wifi !== undefined ? Math.round(Number(rapport.wifi)) : null,
      avis: rapport.avis === true ? true : rapport.avis === false ? false : null,
      beta: launcherArBeta_(), webview: txt(rapport.webview, 30), fps: isFinite(Number(rapport.fps)) && rapport.fps ? Math.max(0, Math.min(240, Math.round(Number(rapport.fps)))) : null, appar: appar };
    // Får inte bli för stort för en property (9 kB): systemappar tas bort först, sedan klipps listan
    var json = function () { return JSON.stringify(ny); };
    if (json().length > 8000) ny.appar = appar.filter(function (a) { return !a.sys; }).concat(appar.filter(function (a) { return a.sys; }));
    while (json().length > 8000 && ny.appar.length) ny.appar.pop();
    // Nyckeln är installationens eget id (från 1.0.15), så att två likadana plattor hålls isär; äldre versioner: modellnamnet
    var id = /^[0-9a-f]{8,40}$/.test(String(rapport.id || '')) ? String(rapport.id) : '';
    if (id) ny.id = id;
    var nyckel = id ? 'i' + id : launcherEnhetNyckel_(ny.modell), pk = 'LAUNCHER_R_' + nyckel;
    var gammal = launcherJson_(pk, true) || {}, nu = Date.now();
    var andrat = JSON.stringify(Object.assign({}, gammal, { tid: 0 })) !== JSON.stringify(Object.assign({}, ny, { tid: 0 }));
    // Skrivs när något har ändrats, annars högst var 10:e minut (så att "senast kontakt" stämmer ungefär)
    if (andrat || !gammal.tid || nu - gammal.tid > 10 * 60e3) {
      var P = launcherProps_();
      ny.tid = nu; P.setProperty(pk, JSON.stringify(ny));
      var l = launcherEnheter_().filter(function (e) { return e.k !== nyckel; });
      l.unshift({ k: nyckel, tid: nu });
      l.slice(6).forEach(function (e) { P.deleteProperty('LAUNCHER_R_' + e.k); });
      P.setProperty('LAUNCHER_ENHETER', JSON.stringify(l.slice(0, 6)));
    }
  }
  return launcherInst_();
}

/** Superadmin: inställningarna och rapporterna från enheterna (senaste först). */
function apiLauncherAdmin(nyckel) {
  superKrav_(nyckel);
  var enheter = launcherEnheter_().map(function (e) { var r = launcherJson_('LAUNCHER_R_' + e.k, true); if (r) r.k = e.k; return r; }).filter(Boolean);
  // Rapporter som sparades i betans egna nycklar innan rapporterna blev gemensamma
  var gamlaBeta = launcherJson_('LAUNCHER_ENHETER');
  if (Array.isArray(gamlaBeta)) gamlaBeta.forEach(function (e) {
    if (enheter.some(function (x) { return x.k === e.k; })) return;
    var r = launcherJson_('LAUNCHER_R_' + e.k); if (r) { r.k = e.k; enheter.push(r); }
  });
  if (!enheter.length) { var g = launcherJson_('LAUNCHER_RAPPORT'); if (g) { g.k = launcherEnhetNyckel_(g.modell); enheter.push(g); } }   // från första versionen
  enheter.sort(function (a, b) { return (b.tid || 0) - (a.tid || 0); });
  var namn = launcherJson_('LAUNCHER_NAMN', true) || {};
  enheter.forEach(function (e) { e.namn = namn[e.k] || ''; });
  return { inst: launcherInst_(), enheter: enheter, rapport: enheter[0] || null, nu: Date.now(), beta: launcherArBeta_() };
}

function apiLauncherSpara(nyckel, inst) {
  var a = superKrav_(nyckel);
  var x = launcherTvatta_(inst);
  setProp_('LAUNCHER_INST', JSON.stringify(x));
  try { logg_(a.namn, 'Ändrade launcherns inställningar', x.appar.length + ' appar, ' + x.genvagar.length + ' genvägar'); } catch (e) {}
  return apiLauncherAdmin(nyckel);
}

/** Superadmin: Ronnys sida på plattan laddas om nästa gång launchern frågar (inom ett par minuter). */
function apiLauncherLaddaOm(nyckel) {
  var a = superKrav_(nyckel);
  var x = launcherInst_();
  x.laddaOm = Date.now();
  setProp_('LAUNCHER_INST', JSON.stringify(x));
  try { logg_(a.namn, 'Bad launchern ladda om Ronnys sida', ''); } catch (e) {}
  return apiLauncherAdmin(nyckel);
}

/** Plattan själv (PIN-menyn → Välj appar och mappar): vilka appar som syns, var de ligger och mapparna.
 *  Kommer via Ronnys sida med Ronnys länk (r). Bara appar och mappar ändras, inget annat. */
function apiLauncherLokal(r, lokal) {
  ronnyKrav_(r);
  lokal = lokal || {};
  var x = launcherInst_();
  if (Array.isArray(lokal.appar)) x.appar = lokal.appar;
  if (Array.isArray(lokal.mappar)) x.mappar = lokal.mappar;
  var t = launcherTvatta_(x);
  setProp_('LAUNCHER_INST', JSON.stringify(t));
  try { logg_('Ronnys platta', 'Ändrade appar på plattan', t.appar.length + ' appar, ' + t.mappar.length + ' mappar'); } catch (e) {}
  return launcherInst_();
}

/** Superadmin: eget namn på en enhet (t.ex. "Ronnys platta", "Niklas testplatta"). Gemensamt för beta och live. */
function apiLauncherNamn(nyckel, k, namn) {
  superKrav_(nyckel);
  k = String(k || '').replace(/[^\w]/g, '').slice(0, 50);
  if (!k) throw new Error('Ingen enhet vald.');
  var l = launcherJson_('LAUNCHER_NAMN', true) || {};
  namn = String(namn == null ? '' : namn).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 40);
  if (namn) l[k] = namn; else delete l[k];
  launcherProps_().setProperty('LAUNCHER_NAMN', JSON.stringify(l));
  return apiLauncherAdmin(nyckel);
}

/** Superadmin: glöm en enhet (t.ex. en gammal post från innan plattorna fick eget id). Hör den av sig igen kommer den tillbaka. */
function apiLauncherGlom(nyckel, k) {
  superKrav_(nyckel);
  k = String(k || '').replace(/[^\w]/g, '').slice(0, 50);
  var P = launcherProps_();
  P.deleteProperty('LAUNCHER_R_' + k);
  P.setProperty('LAUNCHER_ENHETER', JSON.stringify(launcherEnheter_().filter(function (e) { return e.k !== k; })));
  try { delProp_('LAUNCHER_R_' + k); } catch (e) {}
  var gl = launcherJson_('LAUNCHER_ENHETER');
  if (Array.isArray(gl)) setProp_('LAUNCHER_ENHETER', JSON.stringify(gl.filter(function (e) { return e.k !== k; })));
  return apiLauncherAdmin(nyckel);
}
