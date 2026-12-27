/**
 * Launcher.gs – Ronnys Hub: Android-launchern (hemskärmsappen på Ronnys platta).
 *
 * Launchern är bara en ram runt Ronnys sida. Den frågar sidan om sina inställningar, så att superadmin kan styra den på distans:
 *  - Ronnys sida (LauncherRonny.html) anropar apiLauncher var 2:a minut och när sidan laddas. Med i anropet är en rapport från
 *    plattan (launcherns version, modell, om den är hemskärm och vilka appar som finns installerade). Svaret är inställningarna.
 *  - Superadmin ändrar inställningarna under Inställningar → Launcher (LauncherAdmin.html): vilka appar och genvägar som syns
 *    i app-lådan och i vilken ordning, Appar-knappens namn, skärmen alltid på, helskärm, och "ladda om Ronnys sida".
 *
 * Inställningarna gäller en enhet i taget och är gemensamma för beta och live (från 2026-12-12): det superadmin sparar för
 * "Niklas platta" når den plattan oavsett om plattan eller familjesidan kör beta eller live, och "Ändra i: Live/Beta" spelar ingen roll.
 * Rapporterna från enheterna är också gemensamma, så att superadmin ser alla plattor och deras appar. Varje rapport säger om plattan kör beta.
 *   LAUNCHER_INST_<k> enhetens inställningar (JSON) (gemensam)
 *   LAUNCHER_INST     de gamla inställningarna per sida (prop_, beta har egna). Används bara av en enhet som inte fått egna än.
 *   LAUNCHER_ENHETER  enheterna som kört launchern [{k, tid}], senaste först (gemensam)
 *   LAUNCHER_R_<k>    en enhets rapport med apparna (JSON, max ~8 kB) (gemensam)
 */

var LAUNCHER_STD = { knapp: true, knappNamn: 'Appar', appar: [], mappar: [], ladKort: [], batteriKort: true, bgBilder: [], bgByt: 10, kategorier: [], kortKat: {}, genvagar: [], skarmPa: true, helskarm: true, avisDock: true, laddaOm: 0, pin: '0050', pinByt: true, pinDag: 1, pinT: 0, nattOm: true, nattOmTid: '03:00',
  volymMin: 0, ljus: -1, natt: false, nattFran: '22:00', nattTill: '07:00', nattLjus: 10, nattSlack: false, lage: 'auto',
  kiosk: false, kioskStrom: true, kioskInfo: false, kioskAvis: false, kioskExtra: [], kmd: null, t: 0 };

function launcherJson_(k, delad) {
  try { var v = JSON.parse((delad ? launcherProps_().getProperty(k) : prop_(k)) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; }
}
/* Gemensamt för beta och live: rapporterna från plattorna */
function launcherProps_() { return PropertiesService.getScriptProperties(); }
function launcherArBeta_() { return typeof BETA !== 'undefined' && !!BETA; }

function launcherFyll_(s) {
  s = s || {}; var ut = {};
  Object.keys(LAUNCHER_STD).forEach(function (k) { ut[k] = s[k] !== undefined ? s[k] : LAUNCHER_STD[k]; });
  return ut;
}
/* De gamla inställningarna för den sida koden körs på (beta/live) */
function launcherInst_() { return launcherFyll_(launcherJson_('LAUNCHER_INST')); }
/* Ronnys sida utan launcher (webbläget): egna inställningar per sida (prop_, beta har egna), LAUNCHER_WEBB. Tomt = inget ändras på sidan. */
function launcherWebb_() { return launcherFyll_(launcherJson_('LAUNCHER_WEBB')); }
/* De gamla inställningarna för en viss sida, oavsett var koden körs (beta: egna om de finns, annars lives) */
function launcherSidaInst_(beta) {
  var P = launcherProps_(), las = function (k) { try { var v = JSON.parse(P.getProperty(k) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
  var live = las('LAUNCHER_INST'), b = beta ? las('BETA__LAUNCHER_INST') : null;
  // En betaplatta tar det som sparades senast på beta eller live (t = när det sparades; lika eller okänt: live). Live tar aldrig betans.
  if (b && live && (Number(live.t) || 0) >= (Number(b.t) || 0)) b = null;
  return launcherFyll_(b || live);
}
/* En enhets inställningar: egna om de finns, annars de gamla för sidan enheten kör. egen: om enheten har egna. */
function launcherInstFor_(k, beta) {
  var egen = k ? launcherJson_('LAUNCHER_INST_' + k, true) : null;
  var ut = egen ? launcherFyll_(egen) : launcherSidaInst_(beta);
  ut.egen = !!egen;
  return ut;
}
function launcherSparaFor_(k, x) { delete x.egen; x.t = Date.now(); launcherProps_().setProperty('LAUNCHER_INST_' + k, JSON.stringify(x)); }
function launcherK_(k) { return String(k || '').replace(/[^\w]/g, '').slice(0, 50); }

/** Tvättar det superadmin skickar: bara kända fält, rimliga längder. */
function launcherTvatta_(x, bas) {
  x = x || {}; bas = bas || launcherInst_();
  var txt = function (s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n); };
  // Mappar i Ronnys docka (t.ex. "TV" med alla streamingappar): {id, namn, ikon}
  var mappar = [], mappId = {}, kortSedda = {};
  // Sidans egna dockkort som kan ligga i en mapp (samma id som i dockOrdning, DockOrdning.html)
  var SIDANS_KORT = ['spel', 'medd', 'fbk', 'positiva', 'veckans', 'fler', 'bilder', 'kameror', 'dagfraga', 'karta', 'rapport'];
  (Array.isArray(x.mappar) ? x.mappar : []).forEach(function (m) {
    var id = txt(m && m.id, 16);
    if (!/^m[\w]{1,15}$/.test(id) || mappId[id] || mappar.length >= 10) return;
    mappId[id] = 1;
    var kort = (Array.isArray(m.kort) ? m.kort : []).map(String).filter(function (k) { if (SIDANS_KORT.indexOf(k) < 0 || kortSedda[k]) return false; kortSedda[k] = 1; return true; });
    mappar.push({ id: id, namn: txt(m.namn, 24) || 'Mapp', ikon: txt(m.ikon, 8) || '📁', kort: kort });
  });
  // Sidans kort i app-lådan (lyfts upp i dockan när de har något nytt). Ett kort i en mapp kan inte också ligga i lådan.
  var ladKort = (Array.isArray(x.ladKort) ? x.ladKort : []).map(String).filter(function (k) { if (SIDANS_KORT.indexOf(k) < 0 || kortSedda[k]) return false; kortSedda[k] = 1; return true; });
  // Kategorier i app-lådan (rubriker och flikar som i quizlistan): {id, namn, ikon}. Appar, genvägar och sidans kort i lådan får kat.
  var kategorier = [], katId = {};
  (Array.isArray(x.kategorier) ? x.kategorier : []).forEach(function (k) {
    var id = txt(k && k.id, 16);
    if (!/^k[\w]{1,15}$/.test(id) || katId[id] || kategorier.length >= 12) return;
    katId[id] = 1;
    kategorier.push({ id: id, namn: txt(k.namn, 24) || 'Kategori', ikon: txt(k.ikon, 8) || '📂' });
  });
  var kat = function (v) { return katId[v] ? String(v) : ''; };
  var kortKat = {};
  Object.keys(x.kortKat && typeof x.kortKat === 'object' ? x.kortKat : {}).forEach(function (k) { if (SIDANS_KORT.indexOf(k) >= 0 && kat(x.kortKat[k])) kortKat[k] = kat(x.kortKat[k]); });
  var appar = [], sedda = {};
  (Array.isArray(x.appar) ? x.appar : []).forEach(function (a) {
    var pkg = txt(a && a.pkg, 150);
    if (!/^[\w.]+$/.test(pkg) || sedda[pkg] || appar.length >= 40) return;
    sedda[pkg] = 1;
    var mapp = mappId[a.mapp] ? String(a.mapp) : '';
    // dock: eget kort i Ronnys docka; mapp: ligger i en mapp i dockan; annars i app-lådan
    appar.push({ pkg: pkg, namn: txt(a.namn, 40), dock: !mapp && !!a.dock, mapp: mapp, kat: kat(a.kat) });
  });
  var tal = function (v, min, max, std) { v = Math.round(Number(v)); return isFinite(v) ? Math.max(min, Math.min(max, v)) : std; };
  var tid = function (v, std) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || '')) ? String(v) : std; };
  var genvagar = [];
  (Array.isArray(x.genvagar) ? x.genvagar : []).forEach(function (g) {
    var url = txt(g && g.url, 500);
    if (!/^https:\/\/[^\s"'<>]+$/.test(url) || genvagar.length >= 20) return;
    var farg = txt(g.farg, 7);
    genvagar.push({ namn: txt(g.namn, 40) || 'Genväg', ikon: txt(g.ikon, 8) || '🔗', url: url, farg: /^#[0-9a-f]{6}$/i.test(farg) ? farg : '', kat: kat(g.kat),
      logo: launcherAutoLogo_(url) || (['fb', 'svt', 'messenger'].indexOf(g.logo) >= 0 ? g.logo : g.logo ? 'webb' : ''),   // 'fb' = riktig Facebook-ikon, 'webb' = webbsidans egen logga
      mapp: mappId[g.mapp] ? String(g.mapp) : '',   // i en mapp i dockan (som appar, Niklas 2026-12-16)
      dock: !mappId[g.mapp] && !!g.dock });  // eget kort i Ronnys docka i stället för i app-lådan (Niklas 2026-12-16: Facebook som webbsida)
  });
  return {
    knapp: x.knapp !== false,
    knappNamn: txt(x.knappNamn, 24) || 'Appar',
    appar: appar,
    mappar: mappar,
    ladKort: ladKort,
    kategorier: kategorier,
    kortKat: kortKat,
    genvagar: genvagar,
    skarmPa: x.skarmPa !== false,
    avisDock: x.avisDock !== false,
    batteriKort: x.batteriKort !== false,
    // Växlande bakgrund (Niklas 2026-12-16): flera av familjens bilder, byts var bgByt:e minut (0 = byts inte). Väljs i plattans meny.
    bgBilder: (Array.isArray(x.bgBilder) ? x.bgBilder : []).map(String).filter(function (id, n, l) { return /^[\w-]{10,100}$/.test(id) && l.indexOf(id) === n; }).slice(0, 60),
    bgByt: [0, 5, 10, 15, 30, 60].indexOf(Number(x.bgByt)) >= 0 ? Number(x.bgByt) : 10,
    helskarm: x.helskarm !== false,
    laddaOm: Number(bas.laddaOm) || 0,
    nattOm: x.nattOm !== false,                    // Ronnys sida laddas om varje natt (när ingen rört plattan på 10 min)
    nattOmTid: tid(x.nattOmTid, '03:00'),
    // PIN-koden till launcherns meny. Har servern bytt koden (veckobytet) efter att familjesidan laddades gäller den nya.
    pin: (Number(x.pinT) || 0) < (Number(bas.pinT) || 0) ? (bas.pin || '0050') : /^\d{4,8}$/.test(String(x.pin || '')) ? String(x.pin) : (bas.pin || '0050'),
    pinByt: x.pinByt !== false,                    // byt koden automatiskt en gång i veckan (Ronny ser när man knappar)
    pinDag: tal(x.pinDag, 1, 7, 1),                // veckodag för bytet: 1 = måndag … 7 = söndag (natten, kl. 03)
    pinT: Math.max(Number(bas.pinT) || 0, Number(x.pinT) || 0),
    volymMin: tal(x.volymMin, 0, 100, 0),          // lägsta mediavolym i %, 0 = rör inte
    ljus: tal(x.ljus, -1, 100, -1),                // ljusstyrka dag i %, -1 = som Android
    natt: !!x.natt,
    nattFran: tid(x.nattFran, '22:00'), nattTill: tid(x.nattTill, '07:00'),
    nattLjus: tal(x.nattLjus, -1, 100, 10),
    nattSlack: !!x.nattSlack,                      // skärmen får slockna på natten
    lage: ['auto', 'liggande', 'staende'].indexOf(x.lage) >= 0 ? x.lage : 'auto',
    // Kioskläge (Niklas 2026-12-19): gäller bara en platta där launchern är enhetsägare (adb). Tillåtna appar = appar + kioskExtra.
    kiosk: !!x.kiosk,
    kioskStrom: x.kioskStrom !== false,            // strömmenyn (stäng av / starta om) går att nå
    kioskInfo: !!x.kioskInfo,                      // klocka och batteri i Androids rad upptill
    kioskAvis: !!x.kioskAvis,                      // rullgardinen med aviseringar går att dra ner
    kioskExtra: (Array.isArray(x.kioskExtra) ? x.kioskExtra : []).map(function (p) { return String(p || '').trim(); })
      .filter(function (p, n, l) { return /^[a-zA-Z]\w*(\.\w+)+$/.test(p) && p.length <= 120 && l.indexOf(p) === n; }).slice(0, 20),
    kmd: bas.kmd && typeof bas.kmd === 'object' ? bas.kmd : null   // senaste fjärrkommandot sätts bara av apiLauncherKommando
  };
}

/* Varje enhet (platta, telefon) som kör launchern sparar sin rapport för sig: LAUNCHER_ENHETER är listan,
 * LAUNCHER_R_<nyckel> rapporten med apparna. Nyckeln är modellnamnet. Högst 6 enheter, de äldsta tas bort. */
function launcherEnhetNyckel_(modell) { return String(modell || 'okand').replace(/[^\w]/g, '').slice(0, 40) || 'okand'; }
/* Enhetens nyckel ur rapporten: installationens id (från 1.0.15), annars modellnamnet */
function launcherNyckelAv_(rapport) {
  if (!rapport || typeof rapport !== 'object') return '';
  var id = /^[0-9a-f]{8,40}$/.test(String(rapport.id || '')) ? String(rapport.id) : '';
  return id ? 'i' + id : launcherEnhetNyckel_(String(rapport.modell == null ? '' : rapport.modell).slice(0, 60));
}
function launcherEnheter_() { var l = launcherJson_('LAUNCHER_ENHETER', true); return Array.isArray(l) ? l : []; }

/** Versionsnumret som beta- eller live-adressen kör just nu (Apps Script API, sparas 10 min i cachen).
 *  Ronnys sida minns numret den startade med och laddar om sig när plattan står orörd och numret ändrats. */
function launcherKodVersion_() {
  var beta = launcherArBeta_(), c = CacheService.getScriptCache(), nyckel = 'rh_kodv_' + (beta ? 'b' : 'l');
  var v = c.get(nyckel);
  if (v !== null) return v;
  var id = PropertiesService.getScriptProperties().getProperty(beta ? 'BETA_DEPLOY_ID' : 'LIVE_DEPLOY_ID');
  v = id ? String(deployVersion_(id) || '') : '';
  c.put(nyckel, v, 600);
  return v;
}

/* Bakgrunden från launcherns meny (PIN-skyddad på plattan). Samma nycklar och värden som Installningar.gs
 * (Inställningar → Bakgrund och landskapet), sparas i sidans egna INSTALLNINGAR (beta och live var för sig). */
var LAUNCHER_BG = {
  bakgrundTyp: ['animerad', 'levande', 'bild'], miljo: ['auto', 'dag', 'norrtalje', 'hav', 'skog', 'bergigt', 'stockholm', 'norge'],
  djur: ['aldrig', 'sallan', 'ibland', 'ofta'], ronnyRorelser: ['aldrig', 'sallan', 'ibland', 'ofta', 'jamt'],
  norrsken: ['aldrig', 'sallan', 'ibland', 'ofta', 'alltid'],
  vaderBakgrund: 'bool', hogtider: 'bool', gardsfolk: 'bool', batar: 'bool', faglarMat: 'bool', bakgrundMork: 'tal',
  bakgrundBild: 'bild'   // Drive-id: en av familjens bilder (bildalbumen), vald i launcherns meny (Niklas 2026-12-16)
};
/* Familjens bilder (publicerade bildalbum, nyast först) som bakgrunden kan väljas från i launcherns meny. Cachas 10 min. */
function launcherFamiljBilder_() {
  var c = cache_(), ck = 'LFAMBILDER_' + (launcherArBeta_() ? 'b' : 'l'), s = c.get(ck);
  if (s) { try { return JSON.parse(s); } catch (e) {} }
  var ut = [], sedda = {};
  innAlla_().filter(function (o) { return o.typ === 'bildspel' && o.status === 'live' && !o.dold; })
    .sort(function (a, b) { return (Number(b.skapad) || 0) - (Number(a.skapad) || 0); })
    .forEach(function (o) {
      ((o.data && o.data.bilder) || []).forEach(function (b) {
        if (ut.length >= 150 || !b || !/^[\w-]{10,100}$/.test(String(b.id || '')) || sedda[b.id]) return;
        sedda[b.id] = 1; ut.push({ id: String(b.id), a: String(o.titel || '').slice(0, 40) });
      });
    });
  try { c.put(ck, JSON.stringify(ut), 600); } catch (e) {}
  return ut;
}
function launcherBg_() {
  var i = inst_(), ut = {};
  Object.keys(LAUNCHER_BG).forEach(function (k) { if (i[k] !== undefined) ut[k] = i[k]; });
  return ut;
}
function apiLauncherBakgrund(r, x, rapport) {
  ronnyKrav_(r);
  x = x || {};
  // Växlande bilder gäller den här plattan (launcherns egna inställningar), bara familjens bilder
  var kE = launcherNyckelAv_(rapport);
  if (kE && (Array.isArray(x.bgBilder) || x.bgByt !== undefined)) {
    var fam = {}; launcherFamiljBilder_().forEach(function (b) { fam[b.id] = 1; });
    var bas = launcherInstFor_(kE, launcherArBeta_()), ny = JSON.parse(JSON.stringify(bas));
    if (Array.isArray(x.bgBilder)) ny.bgBilder = x.bgBilder.map(String).filter(function (id) { return fam[id]; });
    if (x.bgByt !== undefined) ny.bgByt = x.bgByt;
    var t = launcherTvatta_(ny, bas);
    if (JSON.stringify([t.bgBilder, t.bgByt]) !== JSON.stringify([bas.bgBilder || [], bas.bgByt])) {
      var tf = bas.t; launcherProps_().setProperty('LAUNCHER_INST_' + kE, JSON.stringify(Object.assign(t, { t: tf || 0 })));   // t (familjens senaste sparning) lämnas orört
      try { logg_(launcherEnhetNamn_(kE), 'Valde växlande bakgrund i launcherns meny', t.bgBilder.length + ' bilder, byts ' + (t.bgByt ? 'var ' + t.bgByt + ':e minut' : 'inte')); } catch (e) {}
    }
  }
  return las_(function () {
    var s = {}; try { s = JSON.parse(prop_('INSTALLNINGAR') || '{}') || {}; } catch (e) {}
    var fore = launcherBg_(), andrat = [];
    Object.keys(LAUNCHER_BG).forEach(function (k) {
      var regel = LAUNCHER_BG[k], v = x[k];
      if (v === undefined) return;
      if (regel === 'bool') v = !!v;
      else if (regel === 'bild') {
        v = String(v);
        if (v !== fore[k] && !launcherFamiljBilder_().some(function (b) { return b.id === v; })) return;   // bara familjens egna bilder
      }
      else if (regel === 'tal') { v = Math.round(Number(v)); if (isNaN(v)) return; v = Math.max(0, Math.min(80, v)); }
      else if (regel.indexOf(v) < 0) return;
      if (JSON.stringify(v) !== JSON.stringify(fore[k])) andrat.push(k);
      s[k] = v;
    });
    if (!andrat.length) return launcherBg_();
    setProp_('INSTALLNINGAR', JSON.stringify(s));
    var k = launcherNyckelAv_(rapport);
    try { logg_(k ? launcherEnhetNamn_(k) : 'Ronnys platta', 'Ändrade bakgrunden i launcherns meny', andrat.join(', ')); } catch (e) {}
    return launcherBg_();
  });
}

/** Veckobytet av PIN-koden. Görs bara när plattan själv hämtar (apiLauncher), så att plattan får den nya koden i
 *  samma svar och familjens kodkort (LauncherKod.gs) aldrig visar en kod som plattan inte har än. Efter veckodagen
 *  pinDag kl. 03 byts koden till en ny slumpad fyrsiffrig kod (inte samma som förut). Admin-koden i appen påverkas inte. */
function launcherPinVecka_(k, ut) {
  if (!ut || ut.pinByt === false) return ut;
  var dag = Math.max(1, Math.min(7, Number(ut.pinDag) || 1)), d = new Date();
  d.setHours(3, 0, 0, 0);
  while (((d.getDay() + 6) % 7) + 1 !== dag || d.getTime() > Date.now()) d.setDate(d.getDate() - 1);
  if ((Number(ut.pinT) || 0) >= d.getTime()) return ut;
  var lock = LockService.getScriptLock(); if (!lock.tryLock(5000)) return ut;
  try {
    var nu = launcherInstFor_(k, launcherArBeta_());
    if ((Number(nu.pinT) || 0) >= d.getTime()) return nu;
    var gammal = String(nu.pin || ''), ny = gammal;
    if (!(Number(nu.pinT) || 0)) ny = 'x';   // första gången: koden behålls, och första bytet sker nästa vecka
    else while (ny === gammal || /^(\d)\1{3}$/.test(ny) || ny === '1234') ny = ('000' + Math.floor(Math.random() * 10000)).slice(-4);
    if (ny !== 'x') nu.pin = ny;
    nu.pinT = Date.now();
    var egen = nu.egen; delete nu.egen;
    var t = nu.t; launcherProps_().setProperty('LAUNCHER_INST_' + k, JSON.stringify(nu));   // t (senast sparad av familjen) lämnas orört
    nu.egen = true; nu.t = t;
    if (ny !== 'x') try { logg_(launcherEnhetNamn_(k), 'PIN-koden byttes automatiskt', 'Veckobytet. Familjen ser den nya koden på kortet i appen.'); } catch (e) {}
    return nu;
  } finally { lock.releaseLock(); }
}

/** Ronnys sida (i launchern) frågar efter inställningarna och lämnar enhetens rapport. */
function apiLauncher(r, rapport) {
  ronnyKrav_(r);
  var enhet = launcherNyckelAv_(rapport);
  // Utan rapport (webbläget, ingen launcher): sidans inställningar för Ronnys sida utan launcher
  var ut = enhet ? launcherInstFor_(enhet, launcherArBeta_()) : launcherWebb_();
  if (enhet) try { ut = launcherPinVecka_(enhet, ut); } catch (e) { console.error('PIN-bytet: ' + e); }
  try { ut.kv = launcherKodVersion_(); } catch (e) {}
  try { if (enhet) ut.bg = launcherBg_(); } catch (e) {}
  try { if (enhet) ut.bilder = launcherFamiljBilder_(); } catch (e) {}   // bakgrundsbilder att välja bland i launcherns meny
  try { if (enhet && typeof widgetFor_ === 'function') ut.wpa = !widgetFor_(enhet).avstangd; } catch (e) {}   // widgetar på/av, visas i launcherns meny   // bakgrunden, så att launcherns meny visar det som gäller nu   // versionen som körs nu: sidan laddar om sig när den ändras
  if (rapport && typeof rapport === 'object') {
    var txt = function (s, n) { return String(s == null ? '' : s).slice(0, n); };
    var appar = (Array.isArray(rapport.appar) ? rapport.appar : []).filter(function (a) { return a && /^[\w.]+$/.test(String(a.pkg || '')); })
      .map(function (a) { return { pkg: txt(a.pkg, 120), namn: txt(a.namn, 40), sys: !!a.sys }; });
    var ny = { version: txt(rapport.version, 20), modell: txt(rapport.modell, 60), android: txt(rapport.android, 10), hem: !!rapport.hem,
      batteri: isFinite(Number(rapport.batteri)) && rapport.batteri !== null && rapport.batteri !== undefined ? Math.round(Number(rapport.batteri)) : null, laddar: !!rapport.laddar,
      wifi: isFinite(Number(rapport.wifi)) && rapport.wifi !== null && rapport.wifi !== undefined ? Math.round(Number(rapport.wifi)) : null,
      avis: rapport.avis === true ? true : rapport.avis === false ? false : null,
      beta: launcherArBeta_(), webview: txt(rapport.webview, 30), text: isFinite(Number(rapport.text)) && rapport.text ? Math.round(Number(rapport.text)) : null, dpi: isFinite(Number(rapport.dpi)) && rapport.dpi ? Math.round(Number(rapport.dpi)) : null, fps: isFinite(Number(rapport.fps)) && rapport.fps ? Math.max(0, Math.min(240, Math.round(Number(rapport.fps)))) : null, appar: appar,
      agare: rapport.agare === true, kiosk: ['av', 'paus', 'pa', 'vantar'].indexOf(rapport.kiosk) >= 0 ? rapport.kiosk : '',
      kioskPaus: Number(rapport.kioskPaus) > 0 ? Number(rapport.kioskPaus) : 0,
      webbFel: rapport.webbFel && typeof rapport.webbFel === 'object' && Number(rapport.webbFel.t) > 0 ? { sida: txt(rapport.webbFel.sida, 40), t: Number(rapport.webbFel.t) } : null,
      kmdSvar: rapport.kmdSvar && typeof rapport.kmdSvar === 'object' && rapport.kmdSvar.id ? { id: txt(rapport.kmdSvar.id, 20), typ: txt(rapport.kmdSvar.typ, 20), ok: rapport.kmdSvar.ok === true, text: txt(rapport.kmdSvar.text, 160), t: Number(rapport.kmdSvar.t) || 0 } : null,
      fick: { appar: ut.appar.length, mappar: ut.mappar.length, egen: !!ut.egen, t: Number(ut.t) || 0 } };   // vad plattan fick (syns i admin)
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
    // En webbgenväg (Facebook) gav bara en tom sida på plattan: syns i dagsloggen en gång, så att någon kan logga ut och in igen
    if (ny.webbFel && (!gammal.webbFel || gammal.webbFel.t !== ny.webbFel.t)) {
      try { logg_('Launchern', ny.webbFel.sida + ' fungerar inte på plattan', launcherEnhetNamn_(nyckel) + ': sidan är tom. Öppna ' + ny.webbFel.sida + ' på plattan, håll inne Ladda om och välj Logga ut, och logga in igen.'); } catch (e) {}
    }
    if (andrat || !gammal.tid || nu - gammal.tid > 10 * 60e3) {
      var P = launcherProps_();
      ny.tid = nu; P.setProperty(pk, JSON.stringify(ny));
      var l = launcherEnheter_().filter(function (e) { return e.k !== nyckel; });
      l.unshift({ k: nyckel, tid: nu });
      l.slice(6).forEach(function (e) { P.deleteProperty('LAUNCHER_R_' + e.k); });
      P.setProperty('LAUNCHER_ENHETER', JSON.stringify(l.slice(0, 6)));
    }
  }
  return ut;
}

/** Superadmin: inställningarna och rapporterna från enheterna (senaste först). */
function apiLauncherAdmin(nyckel, k) {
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
  // Inställningarna för den valda enheten (först i listan om ingen är vald). Har den inga egna än används de gamla för
  // sidan den kör, och båda sidornas gamla skickas med så att superadmin kan välja det som sparades på andra sidan.
  k = launcherK_(k);
  // "Ronnys sida utan launcher" (webbläget): sidans egna inställningar för den sida familjesidan är på (beta/live)
  var webb = { k: 'webb', webb: true, beta: launcherArBeta_(), namn: '🌐 Ronnys sida utan launcher (' + (launcherArBeta_() ? 'beta' : 'live') + ')' };
  enheter.push(webb);
  var vald = enheter.filter(function (e) { return e.k === k; })[0] || enheter[0] || null;
  var inst = vald && !vald.webb ? launcherInstFor_(vald.k, vald.beta === true) : vald && vald.webb ? launcherWebb_() : launcherInst_();
  var ut = { inst: inst, k: vald ? vald.k : '', enheter: enheter, rapport: vald, nu: Date.now(), beta: launcherArBeta_() };
  if (vald && !vald.webb && !inst.egen) ut.sidor = { live: launcherSidaInst_(false), beta: launcherSidaInst_(true) };
  return ut;
}
function launcherEnhetNamn_(k) { var n = (launcherJson_('LAUNCHER_NAMN', true) || {})[k]; return n || k; }

/** Superadmin sparar. Med k (enhetens nyckel) gäller det bara den enheten, på både beta och live. */
function apiLauncherSpara(nyckel, inst, k) {
  var a = superKrav_(nyckel);
  k = launcherK_(k);
  if (!k || k === 'webb') {   // Ronnys sida utan launcher (LAUNCHER_WEBB), eller äldre familjesida utan enhetsval (LAUNCHER_INST)
    var g = launcherTvatta_(inst, k ? launcherWebb_() : launcherInst_()); g.t = Date.now();
    setProp_(k ? 'LAUNCHER_WEBB' : 'LAUNCHER_INST', JSON.stringify(g));
    try { logg_(a.namn, 'Ändrade launcherns inställningar', (k ? 'Ronnys sida utan launcher (' + (launcherArBeta_() ? 'beta' : 'live') + '): ' : '') + g.appar.length + ' appar, ' + g.ladKort.length + ' kort i app-lådan, ' + g.mappar.length + ' mappar'); } catch (e) {}
    return apiLauncherAdmin(nyckel, k);
  }
  var bas = launcherInstFor_(k, launcherArBeta_());
  var x = launcherTvatta_(inst, bas);
  launcherSparaFor_(k, x);
  try { logg_(a.namn, 'Ändrade launcherns inställningar', launcherEnhetNamn_(k) + ': ' + x.appar.length + ' appar, ' + x.mappar.length + ' mappar, ' + x.genvagar.length + ' genvägar'); } catch (e) {}
  return apiLauncherAdmin(nyckel, k);
}

/** Superadmin: Ronnys sida på plattan laddas om nästa gång launchern frågar (inom ett par minuter). */
function apiLauncherLaddaOm(nyckel, k) {
  var a = superKrav_(nyckel);
  k = launcherK_(k);
  if (!k || k === 'webb') {
    var g = k ? launcherWebb_() : launcherInst_(); g.laddaOm = Date.now();
    setProp_(k ? 'LAUNCHER_WEBB' : 'LAUNCHER_INST', JSON.stringify(g));
    try { logg_(a.namn, 'Bad launchern ladda om Ronnys sida', k ? 'Ronnys sida utan launcher' : ''); } catch (e) {}
    return apiLauncherAdmin(nyckel, k);
  }
  var r = launcherJson_('LAUNCHER_R_' + k, true) || {};
  var x = launcherInstFor_(k, r.beta === true);
  x.laddaOm = Date.now();
  launcherSparaFor_(k, x);
  try { logg_(a.namn, 'Bad launchern ladda om Ronnys sida', launcherEnhetNamn_(k)); } catch (e) {}
  return apiLauncherAdmin(nyckel, k);
}

/** Plattan själv (PIN-menyn → Välj appar och mappar): vilka appar som syns, var de ligger och mapparna.
 *  Kommer via Ronnys sida med Ronnys länk (r). Bara appar och mappar ändras, inget annat. */
function apiLauncherLokal(r, lokal, rapport) {
  ronnyKrav_(r);
  lokal = lokal || {};
  var k = launcherNyckelAv_(rapport);
  var bas = k ? launcherInstFor_(k, launcherArBeta_()) : launcherInst_(), x = JSON.parse(JSON.stringify(bas));
  if (Array.isArray(lokal.appar)) {
    // Plattans väljare känner inte till kategorierna: de som redan satts på familjesidan behålls
    var katAv = {}; (bas.appar || []).forEach(function (a) { if (a && a.kat) katAv[a.pkg] = a.kat; });
    x.appar = lokal.appar.map(function (a) { if (a && a.kat === undefined && katAv[a.pkg]) a.kat = katAv[a.pkg]; return a; });
  }
  if (Array.isArray(lokal.mappar)) x.mappar = lokal.mappar;
  if (Array.isArray(lokal.ladKort)) x.ladKort = lokal.ladKort;
  var t = launcherTvatta_(x, bas);
  if (k) launcherSparaFor_(k, t); else { t.t = Date.now(); setProp_('LAUNCHER_INST', JSON.stringify(t)); }
  try { logg_(k ? launcherEnhetNamn_(k) : 'Ronnys platta', 'Ändrade appar på plattan', t.appar.length + ' appar, ' + t.mappar.length + ' mappar'); } catch (e) {}
  return k ? launcherInstFor_(k, launcherArBeta_()) : launcherInst_();
}

/** PIN-försök i launcherns meny (Inställningar i app-lådan eller 5 tryck i hörnet) → dagsloggen.
 *  utfall: rätt (öppnade menyn), avbröt (stängde efter fel försök), låst (5 fel, spärrad en minut), spärrad (öppnade under spärren). */
function apiLauncherPin(r, p, rapport) {
  ronnyKrav_(r);
  p = p || {};
  var k = launcherNyckelAv_(rapport), vem = k ? launcherEnhetNamn_(k) : 'Ronnys platta';
  var fel = Math.max(0, Math.min(99, Number(p.fel) || 0)), fran = String(p.fran || '').replace(/[<>]/g, '').slice(0, 40);
  var utfall = String(p.utfall || ''), txt;
  if (utfall === 'rätt') txt = (fel ? 'Rätt PIN efter ' + fel + ' fel försök' : 'Rätt PIN på första försöket') + (p.admin ? ' (admin-koden)' : '');
  else if (utfall === 'låst') txt = fel + ' fel PIN-försök, spärrad en minut';
  else if (utfall === 'avbröt') txt = 'Stängde efter ' + fel + ' fel PIN-försök';
  else if (utfall === 'spärrad') txt = 'Försökte öppna under spärren';
  else if (utfall === 'varning') txt = '10 fel PIN-försök i rad – varning skickad till Ronnys Meddelanden från IT Avdelningen';
  else return false;
  try { logg_(vem, utfall === 'rätt' ? 'Öppnade launcherns meny' : 'Fel PIN-kod i launchern', txt + (fran ? ' (' + fran + ')' : '')); } catch (e) {}
  if (utfall === 'varning') try { launcherPinVarning_(); } catch (e) { console.error('PIN-varningen kunde inte skickas: ' + e); }
  return true;
}

/** Meddelande till Ronny från "IT Avdelningen" (vem 'it', namnet i namnKarta_) efter 10 fel PIN i rad.
 *  Gäller ett dygn. Högst ett per 10 minuter, så att samma varning inte radas upp. */
var LAUNCHER_PIN_VARNING = 'Sluta tryck in pinkoden, ett misslyckat försök till så låser sig systemet';
function launcherPinVarning_() {
  las_(function () {
    var nu = Date.now();
    if (meddAlla_().some(function (m) { return m.vem === 'it' && nu - m.skapad < 10 * 60000; })) return;
    var sh = flik_('Meddelanden', MEDD_KOL), rad = MEDD_KOL.map(function () { return ''; });
    rad[MEDD_KOL.indexOf('id')] = slump_(10);
    rad[MEDD_KOL.indexOf('vem')] = 'it';
    rad[MEDD_KOL.indexOf('text')] = LAUNCHER_PIN_VARNING;
    rad[MEDD_KOL.indexOf('skapad')] = nu;
    rad[MEDD_KOL.indexOf('till')] = nu + 864e5;
    sh.appendRow(rad);
  });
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


/* Facebook- och SVT-länkar får alltid rätt logga (Niklas 2026-12-16) */
function launcherAutoLogo_(url) {
  var m = String(url || '').toLowerCase().match(/^https:\/\/([^\/?#:]+)/); var h = m ? m[1] : '';
  if (/(^|\.)messenger\.com$/.test(h)) return 'messenger';
  if (/(^|\.)facebook\.com$/.test(h) && /^https:\/\/[^\/]+\/messages/.test(String(url || '').toLowerCase())) return 'messenger';
  if (/(^|\.)(facebook\.com|fb\.com|fb\.me|fb\.watch|messenger\.com)$/.test(h)) return 'fb';
  if (/(^|\.)(svt\.se|svtplay\.se)$/.test(h)) return 'svt';
  return '';
}

/** Superadmin: fjärrkommando till en platta (Niklas 2026-12-19, för kioskläget). Plattan hämtar det inom 2 minuter och kör det
 *  en gång, inte om det är äldre än 30 min. Svaret syns i rapporten (kmdSvar). omstart, skarmAv och uppdatera kräver enhetsägare. */
var LAUNCHER_KMD = { ladda: 'Ladda om Ronnys sida', paus: 'Pausa kioskläget', ater: 'Slå på kioskläget igen', uppdatera: 'Uppdatera launchern', omstart: 'Starta om plattan', skarmAv: 'Släck skärmen' };
function apiLauncherKommando(nyckel, k, typ, min) {
  var a = superKrav_(nyckel);
  k = launcherK_(k);
  if (!k || k === 'webb') throw new Error('Välj en platta först.');
  if (!LAUNCHER_KMD[typ]) throw new Error('Okänt kommando.');
  var r = launcherJson_('LAUNCHER_R_' + k, true) || {};
  var x = launcherInstFor_(k, r.beta === true);
  x.kmd = { id: Utilities.getUuid().replace(/-/g, '').slice(0, 10), typ: typ, min: typ === 'paus' ? Math.max(1, Math.min(1440, Number(min) || 30)) : 0, t: Date.now() };
  delete x.egen; if (!x.t) x.t = Date.now();   // sparad-tiden ändras inte: ett kommando är ingen ändring av inställningarna
  launcherProps_().setProperty('LAUNCHER_INST_' + k, JSON.stringify(x));
  try { logg_(a.namn, 'Skickade kommando till launchern', launcherEnhetNamn_(k) + ': ' + LAUNCHER_KMD[typ] + (typ === 'paus' ? ' ' + x.kmd.min + ' min' : '')); } catch (e) {}
  var ut = apiLauncherAdmin(nyckel, k); ut.kmd = x.kmd; return ut;
}
