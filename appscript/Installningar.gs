/**
 * Installningar.gs – Ronnys Hub: inställningar som superadmin ändrar på familjesidan (Admin → Inställningar).
 * Sparas som JSON i skriptets egenskaper (INSTALLNINGAR). Ronnys platta får dem med varje hämtning,
 * så ändringar når plattan inom en minut.
 */
var INST_TAKTER = ['aldrig', 'sallan', 'ibland', 'ofta'];
var RONNY_TEMAN = ['standard', 'skog', 'hav', 'varm', 'kvall', 'kontrast'];
var INST_STD = {
  // Bakgrunden
  djur: 'ibland',          // rådjur och harar som vandrar förbi
  faglarMat: true,         // knackar man på samma ställe kommer fåglar och tror att de ska få mat
  vaderBakgrund: true,     // vädret syns i bakgrunden (regn, snö, moln)
  hogtider: true,          // jul, midsommar … i bakgrunden och hälsningar
  gardsfolk: true,         // folk som pysslar runt stugan (skottar, hugger ved, krattar, klipper gräset)
  batar: true,             // en fiskebåt ibland och Finlandsfärjan en gång om dagen
  tema: 'auto',           // temabakgrund att prova: 'auto' = dagens datum, annars en högtid eller årstid
  dygn: 'auto',           // tid på dygnet att prova: 'auto' = riktig tid, annars morgon, dag, kvall eller natt
  nattMorker: 70,          // hur mörk bakgrunden blir på natten (0 = som förut, 100 = nästan svart)
  ikonStil: 'nuvarande',
  glasGenom: 24,           // hur genomskinligt glaset på Ronnys kort, klockruta och docka är (0 = tätt)
  glasFarg: '',
  glasOskarpa: 24,         // oskärpan bakom glaset i punkter            // glasets ton ('' = mörk ton efter temat, annars #rrggbb)   // hur ikonerna på Ronnys kort ser ut: nuvarande, moderna, farggranna, skrikiga, animerade
  ronnyTema: 'standard',   // färgtema för rutor och knappar på Ronnys sida: 'standard' = så som sidan alltid sett ut
  miljo: 'auto',           // landskapet: 'auto' = byts varje vecka, annars ett fast (norrtalje, hav, skog, bergigt, stockholm, norge)
  // Klockrutan
  klockHalsning: true, klockDatum: true, klockVader: true, klockIdag: true,
  // Idag-rutan (öppnas från klockan)
  dagLag: true, skidskytte: true, sportKort: true, dagKalender: true, dagFodd: true, dagMinnen: true, dagVader: true, dagMat: true, dagNyheter: true,
  // Nyheter
  kallor: { svtSport: true, svtHockey: true, svtVinter: true, expSport: true, uppsala: true, stockholm: false, sverige: true },
  egnaKallor: [],          // [{ namn, url, sport }]
  antalSport: 5, antalOvrigt: 2, viktiga: true,
  lag: 'Färjestad',        // favoritlaget: nästa match visas i Idag-rutan
  // Övrigt på Ronnys sida
  upplasning: false,       // plattan läser upp text (av: Ronny hör dåligt)
  bubblor: 'ibland',       // hur ofta pratbubblor med minnen kommer
  hemEfter: 10,            // minuter utan tryck innan sidan går tillbaka hem
  vilaDagar: 2,            // ett klart quiz vilar så här många dagar
  nyDagar: 7,              // så länge något räknas som "Ny!"
  foddDagar: 6,            // födelsedagar visas så många dagar innan
  matKort: true,           // Dagens mat-rutan uppe till höger
  // Lekar
  kameror: true,           // kameror: "fönster mot världen" (Lekar.gs)
  kameraAv: {},            // kameror i standardlistan som är avstängda: { index: true }
  egnaKameror: [],         // [{ namn, url }] – YouTube-länk eller adress till en webbkamerabild
  ordlekar: true,          // ordspråk och hitta ordet i Spel
  dagensFraga: true,       // en fråga om Ronnys liv varje dag
  karta: true,             // kartan med familjens platser (Platser.gs)
  spelAv: {},              // spel som är dolda i spelmenyn: { id: true }
  spelNy: {}               // när ett spel senast slogs på (ÅÅÅÅ-MM-DD) – visas som Ny! för Ronny; sätts av servern
};
var SPEL_IDS = ['fyra', 'memory', 'pussel', 'femfel', 'poker', 'solitar', 'bowling', 'lerduvor', 'biljard', 'dart', 'ordsprak', 'hitta', 'luffar', 'yatzy', 'plump', 'vandatta', 'mahjong', 'gamlaord', 'skidskytte', 'fia', 'hockey'];

/** Alla inställningar, med standardvärden för det som inte är sparat. */
function inst_() {
  var s = {}; try { s = JSON.parse(prop_('INSTALLNINGAR') || '{}') || {}; } catch (e) {}
  var ut = {};
  Object.keys(INST_STD).forEach(function (k) { ut[k] = s[k] === undefined ? INST_STD[k] : s[k]; });
  ut.kallor = {}; Object.keys(INST_STD.kallor).forEach(function (k) { ut.kallor[k] = (s.kallor || {})[k] === undefined ? INST_STD.kallor[k] : !!s.kallor[k]; });
  return ut;
}

/** Det som Ronnys platta behöver (inte nyhetskällorna). */
function instRonny_() {
  var i = inst_(), ut = {};
  Object.keys(i).forEach(function (k) { if (['kallor', 'egnaKallor', 'antalSport', 'antalOvrigt', 'viktiga', 'kameraAv', 'egnaKameror'].indexOf(k) < 0) ut[k] = i[k]; });
  return ut;
}

function apiInstallningar(nyckel) {
  adminKrav_(nyckel);
  var status = {}; try { status = JSON.parse(CacheService.getScriptCache().get('KAMERA_STATUS') || '{}'); } catch (e) {}
  return { inst: inst_(), std: INST_STD, kallor: NYHET_KALLOR.map(function (k) { return { id: k.id, namn: k.etikett }; }),
    kameror: typeof KAMEROR_STD === 'undefined' ? [] : KAMEROR_STD.map(function (k) { return { namn: k.namn, ikon: k.ikon, kalla: k.yt || k.sok || k.bild, status: status[k.yt || k.sok || k.bild] || '' }; }),
    egnaStatus: (inst_().egnaKameror || []).map(function (e) { var k = typeof kameraFranLank_ === 'function' ? kameraFranLank_(e.namn, e.url) : null; return k ? status[k.yt || k.bild] || '' : 'fel'; }) };
}

function apiSparaInstallningar(nyckel, in_) {
  var a = adminKrav_(nyckel);
  in_ = in_ || {};
  var gammal = inst_(), ny = {};
  var tal = function (v, min, max, std) { v = Math.round(Number(v)); return isNaN(v) ? std : Math.max(min, Math.min(max, v)); };
  Object.keys(INST_STD).forEach(function (k) {
    var std = INST_STD[k], v = in_[k];
    if (v === undefined) { ny[k] = gammal[k]; return; }
    if (typeof std === 'boolean') ny[k] = !!v;
    else if (k === 'djur' || k === 'bubblor') ny[k] = INST_TAKTER.indexOf(v) >= 0 ? v : std;
    else if (k === 'lag') ny[k] = text_(v, 40) || std;
    else if (k === 'tema') ny[k] = ['auto', 'fodelsedag', 'jul', 'nyar', 'lucia', 'pask', 'valborg', 'nationaldag', 'midsommar', 'vinter', 'var', 'sommar', 'host'].indexOf(v) >= 0 ? v : std;
    else if (k === 'ronnyTema') ny[k] = RONNY_TEMAN.indexOf(v) >= 0 ? v : std;
    else if (k === 'ikonStil') ny[k] = ['nuvarande', 'moderna', 'farggranna', 'skrikiga', 'animerade'].indexOf(v) >= 0 ? v : std;
    else if (k === 'dygn') ny[k] = ['auto', 'morgon', 'dag', 'kvall', 'natt'].indexOf(v) >= 0 ? v : std;
    else if (k === 'miljo') ny[k] = ['auto', 'norrtalje', 'hav', 'skog', 'bergigt', 'stockholm', 'norge'].indexOf(v) >= 0 ? v : std;
    else if (k === 'kallor') { ny.kallor = {}; Object.keys(INST_STD.kallor).forEach(function (x) { ny.kallor[x] = !!(v || {})[x]; }); }
    else if (k === 'egnaKallor') {
      ny.egnaKallor = (Array.isArray(v) ? v : []).slice(0, 5).map(function (e, i) {
        var url = String(e && e.url || '').trim();
        if (!url) return null;
        if (!/^https:\/\/[^\s"'<>|]+$/.test(url)) throw new Error('Egen källa ' + (i + 1) + ': adressen måste börja med https:// och får inte innehålla mellanslag.');
        return { namn: text_(e.namn, 30) || 'Egen källa', url: url, sport: !!e.sport };
      }).filter(Boolean);
    }
    else if (k === 'spelAv') { ny.spelAv = {}; Object.keys(v || {}).forEach(function (x) { if (SPEL_IDS.indexOf(x) >= 0 && v[x]) ny.spelAv[x] = true; }); }
    else if (k === 'spelNy') ny.spelNy = gammal.spelNy || {};   // klienten bestämmer inte detta
    else if (k === 'kameraAv') { ny.kameraAv = {}; Object.keys(v || {}).forEach(function (x) { if (/^\d{1,2}$/.test(x) && v[x]) ny.kameraAv[x] = true; }); }
    else if (k === 'egnaKameror') {
      ny.egnaKameror = (Array.isArray(v) ? v : []).slice(0, 5).map(function (e, i) {
        var url = String(e && e.url || '').trim();
        if (!url) return null;
        if (typeof kameraFranLank_ === 'function' && !kameraFranLank_('x', url)) throw new Error('Egen kamera ' + (i + 1) + ': klistra in en YouTube-länk, ett @kanalnamn eller en bildadress som börjar med https://');
        return { namn: text_(e.namn, 30) || 'Egen kamera', url: url };
      }).filter(Boolean);
    }
    else if (k === 'hemEfter') ny[k] = tal(v, 2, 60, std);
    else if (k === 'vilaDagar') ny[k] = tal(v, 0, 14, std);
    else if (k === 'nyDagar') ny[k] = tal(v, 1, 30, std);
    else if (k === 'glasGenom') ny[k] = tal(v, 0, 90, std);
    else if (k === 'glasOskarpa') ny[k] = tal(v, 0, 40, std);
    else if (k === 'nattMorker') ny[k] = tal(v, 0, 100, std);
    else if (k === 'glasFarg') ny[k] = /^#[0-9a-f]{6}$/i.test(String(v)) ? String(v).toLowerCase() : '';
    else if (k === 'foddDagar') ny[k] = tal(v, 0, 14, std);
    else if (k === 'antalSport') ny[k] = tal(v, 0, 10, std);
    else if (k === 'antalOvrigt') ny[k] = tal(v, 0, 6, std);
    else ny[k] = std;
  });
  // Ett spel som slås på igen räknas som nytt för Ronny
  ny.spelNy = JSON.parse(JSON.stringify(gammal.spelNy || {}));
  SPEL_IDS.forEach(function (id) { if ((gammal.spelAv || {})[id] && !(ny.spelAv || {})[id]) ny.spelNy[id] = Utilities.formatDate(new Date(), 'Europe/Stockholm', 'yyyy-MM-dd'); });
  setProp_('INSTALLNINGAR', JSON.stringify(ny));
  if (ny.lag !== gammal.lag) delProp_('FBK_ID');           // leta upp det nya laget nästa gång
  try { CacheService.getScriptCache().remove('DAGEN3'); } catch (e) {}   // nyheterna hämtas om med de nya källorna
  var andrat = Object.keys(ny).filter(function (k) { return JSON.stringify(ny[k]) !== JSON.stringify(gammal[k]); });
  // Ändrade kameror: prova dem direkt så att familjesidan kan visa vilka som fungerar
  if (typeof kameror_ === 'function' && andrat.some(function (k) { return ['kameror', 'kameraAv', 'egnaKameror'].indexOf(k) >= 0; }) && ny.kameror) {
    try { kameror_(true); } catch (e) {}
  }
  logg_(a.namn, 'Ändrade inställningar', andrat.join(', '));
  return apiInstallningar(nyckel);
}

/** Återställ allt till standard. */
function apiAterstallInstallningar(nyckel) {
  var a = adminKrav_(nyckel);
  delProp_('INSTALLNINGAR'); delProp_('FBK_ID');
  try { CacheService.getScriptCache().removeAll(['DAGEN3', 'KAMEROR7']); } catch (e) {}
  logg_(a.namn, 'Återställde inställningarna', '');
  return apiInstallningar(nyckel);
}

/* ---------- Skicka djur nu: superadmin trycker, Ronnys platta visar djuret inom ett par sekunder ----------
 * Kön ligger i cachen (bara de senaste 30, i 15 minuter). Plattan frågar var 5:e sekund (snabbt: bara cache). */
var DJUR_TYPER = ['radjur', 'kanin', 'alg', 'algNara', 'bjorn', 'bjornNara', 'faglar', 'fjaril', 'bat', 'farja', 'folk'];
function djurKo_() { try { return JSON.parse(CacheService.getScriptCache().get('DJUR_KO') || 'null') || { n: 0, lista: [] }; } catch (e) { return { n: 0, lista: [] }; } }
function apiSkickaDjur(nyckel, typer) {
  adminKrav_(nyckel);
  typer = (Array.isArray(typer) ? typer : [typer]).filter(function (t) { return DJUR_TYPER.indexOf(t) >= 0; }).slice(0, 12);
  if (!typer.length) throw new Error('Okänt djur.');
  var las = LockService.getScriptLock(); las.tryLock(5000);
  try {
    var ko = djurKo_();
    typer.forEach(function (t) { ko.n++; ko.lista.push({ n: ko.n, typ: t }); });
    ko.lista = ko.lista.slice(-30);
    CacheService.getScriptCache().put('DJUR_KO', JSON.stringify(ko), 900);
    return 'Skickat! Syns på Ronnys platta inom några sekunder.';
  } finally { try { las.releaseLock(); } catch (e) {} }
}
/** Ronnys platta: djur efter nummer "efter". Första gången (efter = -1) bara senaste numret, så gamla djur inte spelas upp igen. */
function apiDjurKo(r, efter) {
  ronnyKrav_(r);
  var ko = djurKo_();
  efter = Number(efter);
  if (!(efter >= 0) || efter > ko.n) return { n: ko.n, lista: [] };
  return { n: ko.n, lista: ko.lista.filter(function (x) { return x.n > efter; }).map(function (x) { return x.typ; }) };
}

/* ---------- Familjesidans utseende (inte Ronnys sida) ----------
 * Sparas i skriptets egenskaper (FAMILJ_UTSEENDE). Superadmin väljer färgerna för det dynamiska temat,
 * den vandrande färglinjen och dess glöd, och vilket tema familjen får från början (för alla eller per person).
 * Var och en kan ändå byta tema själv på sin enhet. */
var UTS_TEMAN = ['auto', 'ljus', 'mork', 'dyn'];
var UTS_STD = { farger: ['#7c5cff', '#00b4d8', '#2ec4b6', '#ff6b6b'], linje: true, glod: 50, fart: 8, langd: 32, tjock: 3.5, glas: 30, kortGlas: 0, kortBlur: 14, mKortGlas: 35, mKortBlur: 16, mKortFarg: '', std: 'auto', anvStd: {},
  // Mobilversionen: visas på skärmar smalare än grans punkter. flikar = knapparna i menyn längst ner, start = fliken som öppnas först.
  mobil: { pa: true, flikar: ['start', 'skapa', 'mitt', 'konto'], start: 'start', grans: 700 } };
var MOB_FLIKAR = ['start', 'skapa', 'mitt', 'konto'];

function uts_() {
  var s = {}; try { s = JSON.parse(prop_('FAMILJ_UTSEENDE') || '{}') || {}; } catch (e) {}
  var ut = {};
  Object.keys(UTS_STD).forEach(function (k) { ut[k] = s[k] === undefined ? UTS_STD[k] : s[k]; });
  return ut;
}

/** Det som en inloggad behöver: färgerna, linjen och sitt eget standardtema. Admin får även allas. */
function apiUtseende(nyckel) {
  var a = anvKrav_(nyckel), u = uts_();
  var eget = temaVal_();
  var ut = { farger: u.farger, linje: u.linje, glod: u.glod, fart: u.fart, langd: u.langd, tjock: u.tjock, glas: u.glas, kortGlas: u.kortGlas, kortBlur: u.kortBlur, mKortGlas: u.mKortGlas, mKortBlur: u.mKortBlur, mKortFarg: u.mKortFarg, tema: u.anvStd[a.id] || u.std, mobil: u.mobil,
    eget: (eget[a.id] || {}).t || '' };
  if (a.roll === 'admin') {
    ut.std = u.std; ut.anvStd = u.anvStd; ut.anvEget = {};
    Object.keys(eget).forEach(function (id) { if (eget[id] && eget[id].t) ut.anvEget[id] = eget[id].t; });
  }
  return ut;
}

/* Vilket tema var och en själv har valt på sin enhet ('' = standardtemat). Sparas bara för att admin ska se det. */
function temaVal_() { try { return JSON.parse(prop_('ANV_TEMAVAL') || '{}') || {}; } catch (e) { return {}; } }
function apiMittTema(nyckel, tema) {
  var a = anvKrav_(nyckel), m = temaVal_();
  tema = UTS_TEMAN.indexOf(tema) >= 0 ? tema : '';
  if (((m[a.id] || {}).t || '') === tema) return true;
  m[a.id] = { t: tema, d: Utilities.formatDate(new Date(), 'Europe/Stockholm', 'yyyy-MM-dd') };
  setProp_('ANV_TEMAVAL', JSON.stringify(m));
  return true;
}

function apiSparaUtseende(nyckel, in_) {
  var a = adminKrav_(nyckel), g = uts_(), ny = {};
  in_ = in_ || {};
  var tal = function (v, min, max, std) { v = Math.round(Number(v)); return isNaN(v) ? std : Math.max(min, Math.min(max, v)); };
  ny.farger = Array.isArray(in_.farger) ? in_.farger.map(function (f) { return String(f || '').toLowerCase(); }).filter(function (f) { return /^#[0-9a-f]{6}$/.test(f); }).slice(0, 8) : g.farger;
  if (ny.farger.length < 2) throw new Error('Välj minst två färger.');
  ny.linje = in_.linje === undefined ? g.linje : !!in_.linje;
  ny.glod = in_.glod === undefined ? g.glod : tal(in_.glod, 0, 100, UTS_STD.glod);
  ny.fart = in_.fart === undefined ? g.fart : tal(in_.fart, 2, 30, UTS_STD.fart);
  ny.langd = in_.langd === undefined ? g.langd : tal(in_.langd, 8, 80, UTS_STD.langd);
  ny.glas = in_.glas === undefined ? g.glas : tal(in_.glas, 0, 85, UTS_STD.glas);
  ny.kortGlas = in_.kortGlas === undefined ? g.kortGlas : tal(in_.kortGlas, 0, 80, 0);
  ny.mKortGlas = in_.mKortGlas === undefined ? g.mKortGlas : tal(in_.mKortGlas, 0, 80, 35);
  ny.mKortBlur = in_.mKortBlur === undefined ? g.mKortBlur : tal(in_.mKortBlur, 0, 40, 14);
  ny.mKortFarg = in_.mKortFarg === undefined ? g.mKortFarg : (/^#[0-9a-f]{6}$/i.test(String(in_.mKortFarg)) ? String(in_.mKortFarg).toLowerCase() : '');
  ny.kortBlur = in_.kortBlur === undefined ? g.kortBlur : tal(in_.kortBlur, 0, 40, 14);
  ny.tjock = in_.tjock === undefined ? g.tjock : tal(in_.tjock * 2, 2, 20, 7) / 2;
  ny.std = in_.std === undefined ? g.std : (UTS_TEMAN.indexOf(in_.std) >= 0 ? in_.std : UTS_STD.std);
  if (in_.anvStd === undefined) ny.anvStd = g.anvStd;
  else {
    ny.anvStd = {};
    Object.keys(in_.anvStd || {}).forEach(function (id) { var t = in_.anvStd[id]; if (UTS_TEMAN.indexOf(t) >= 0 && anvHamta_(id)) ny.anvStd[id] = t; });
  }
  if (in_.mobil === undefined) ny.mobil = g.mobil;
  else {
    var m = in_.mobil || {}, f = (Array.isArray(m.flikar) ? m.flikar : []).filter(function (x, i, l) { return MOB_FLIKAR.indexOf(x) >= 0 && l.indexOf(x) === i; });
    if (!f.length) throw new Error('Välj minst en flik till mobilmenyn.');
    ny.mobil = { pa: !!m.pa, flikar: f, start: f.indexOf(m.start) >= 0 && m.start !== 'konto' ? m.start : (f.filter(function (x) { return x !== 'konto'; })[0] || 'start'), grans: tal(m.grans, 480, 1000, 700) };
  }
  setProp_('FAMILJ_UTSEENDE', JSON.stringify(ny));
  logg_(a.namn, 'Ändrade familjesidans utseende', '');
  return apiUtseende(nyckel);
}
