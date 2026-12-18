/**
 * Kod.gs – Ronnys Hub (huvudskript)
 *
 * Webbappen öppnas med:
 *   .../exec?r=<Ronnys nyckel>   Ronnys sida (ingen inloggning, länken sparas på hans surfplatta)
 *   .../exec                     familjens sida (inloggning med namn + egen kod)
 *
 * Data ligger i kalkylarket (flikarna Anvandare, Innehall, Logg).
 * Bilder ligger i Drive: Min enhet/AI/Ronnyhub/Media.
 * Synk/publicering (export, import, beta → live) finns i export.gs.
 */

var APP_NAMN = 'Ronnys Hub';
var RONNY_FODD = '1946-01-07';
var ANV_KOL = ['id', 'namn', 'relation', 'roll', 'pinHash', 'salt', 'skapad', 'senast', 'foralder', 'partner', 'fodd'];
var INN_KOL = ['id', 'typ', 'titel', 'ikon', 'skapare', 'status', 'dold', 'fast', 'prio', 'skapad', 'andrad', 'spelad', 'data'];
var LOGG_KOL = ['tid', 'vem', 'handling', 'detalj'];
var SES_DAGAR = 90;     // så länge man är inloggad på sin telefon
var NY_DAGAR = 7;       // så länge något räknas som "Ny!" på Ronnys sida (kan ändras under Inställningar)
function nyDagar_() { try { return typeof inst_ === 'function' ? inst_().nyDagar : NY_DAGAR; } catch (e) { return NY_DAGAR; } }
var SAKER_V = '8';      // höjs när sakerstall_ ska köras om

/* [id, namn, relation, roll, förälder (id), partner till (id)] – styr släktträdet på inloggningssidan */
var START_ANV = [
  ['ronny', 'Ronny', 'Pappa och morfar', 'ronny', '', ''],
  ['jessi', 'Jessi', 'Dotter', 'familj', 'ronny', ''],
  ['niklas', 'Niklas', 'Jessis pojkvän', 'admin', '', 'jessi'],
  ['cissi', 'Cissi', 'Dotter', 'familj', 'ronny', ''],
  ['nicke', 'Nicke', 'Cissis sambo', 'familj', '', 'cissi'],
  ['mackan', 'Mackan', 'Dotterson', 'familj', 'cissi', ''],
  ['nika', 'Nika', 'Mackans flickvän', 'familj', '', 'mackan'],
  ['ralle', 'Ralle', 'Dotterson', 'familj', 'cissi', ''],
  ['ellen', 'Ellen', 'Ralles flickvän', 'familj', '', 'ralle']
];
/* Gamla relationstexter från första versionen som byts ut automatiskt (bara om ingen har ändrat dem). */
var GAMLA_REL = { niklas: 'Svärson', nicke: 'Svärson', ellen: 'Ihop med Ralle', nika: 'Ihop med Mackan' };

/* ============================== Sidorna ============================== */

function doGet(e) {
  var p = (e && e.parameter) || {};
  sakerstall_();
  var arRonny = !!p.r && p.r === prop_('RONNY_NYCKEL');
  var t = HtmlService.createTemplateFromFile(arRonny ? 'Ronny' : 'Familj');
  t.start = JSON.stringify({
    r: arRonny ? p.r : '',
    felLank: !!p.r && !arRonny,
    beta: p.beta === '1',
    som: /^som\w{20,40}$/.test(String(p.som || '')) ? String(p.som) : '',
    testdag: /^\d{2}-\d{2}(-\d{2})?$/.test(String(p.testdag || '')) ? String(p.testdag) : '',
    app: APP_NAMN,
    ram: ramUrsprung_(),
    ramSida: prop_('RAM_URL') || 'https://grutek.github.io/Ronnyhub/'
  });
  return t.evaluate()
    .setTitle(arRonny ? 'Ronnys Hub' : 'Ronnys Hub – familjen')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no')
    .addMetaTag('mobile-web-app-capable', 'yes')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Används i HTML-mallarna: <?!= include('Bakgrund') ?> */
function include(namn) {
  return HtmlService.createHtmlOutputFromFile(namn).getContent();
}

/* ============================== Grund ============================== */

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }
function setProp_(k, v) { PropertiesService.getScriptProperties().setProperty(k, String(v)); }
function delProp_(k) { PropertiesService.getScriptProperties().deleteProperty(k); }
function slump_(n) {
  var s = '';
  while (s.length < n) s += Utilities.getUuid().replace(/-/g, '');
  return s.slice(0, n);
}
/** Text som börjar med = + - @ tolkas annars som formel i arket. */
function sakra_(s) {
  s = String(s == null ? '' : s);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}
function text_(s, max) {
  return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max || 200);
}

function ss_() {
  var id = prop_('SS_ID');
  if (id) return SpreadsheetApp.openById(id);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) setProp_('SS_ID', ss.getId());
  return ss;
}

function flik_(namn, kol) {
  var s = ss_(), sh = s.getSheetByName(namn);
  if (!sh) {
    sh = s.insertSheet(namn);
    sh.getRange(1, 1, 1, kol.length).setValues([kol]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function rader_(namn, kol) {
  var sh = flik_(namn, kol), n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, kol.length).getValues().map(function (r, i) {
    var o = { _rad: i + 2 };
    kol.forEach(function (k, j) { o[k] = r[j]; });
    return o;
  }).filter(function (o) { return o.id !== '' && o.id != null || namn === 'Logg'; });
}

function logg_(vem, handling, detalj) {
  try {
    flik_('Logg', LOGG_KOL).appendRow([
      Utilities.formatDate(new Date(), 'Europe/Stockholm', 'yyyy-MM-dd HH:mm:ss'),
      sakra_(vem || ''), sakra_(handling || ''), sakra_(String(detalj || '').slice(0, 45000))
    ]);
  } catch (e) { console.error('logg_: ' + e); }
}

function las_(fn) {
  if (SOM_AKTIV) throw new Error('Det här är bara en förhandsvisning – inget sparas.');
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/** Skapar flikar, användare, startquiz och Ronnys nyckel första gången. */
function sakerstall_() {
  var c = CacheService.getScriptCache();
  var okNyckel = 'RH_OK' + (typeof BETA !== 'undefined' && BETA ? '_B' : '');   // egen nyckel i beta, så att beta och live inte kör om varandra
  if (c.get(okNyckel) === SAKER_V) return;
  las_(function () {
    flik_('Anvandare', ANV_KOL);
    flik_('Innehall', INN_KOL);
    flik_('Logg', LOGG_KOL);
    if (!rader_('Anvandare', ANV_KOL).length) {
      var nu = Date.now();
      flik_('Anvandare', ANV_KOL).getRange(2, 1, START_ANV.length, ANV_KOL.length)
        .setValues(START_ANV.map(function (a) { return [a[0], a[1], a[2], a[3], '', '', nu, '', a[4], a[5], a[0] === 'ronny' ? "'" + RONNY_FODD : '']; }));
    }
    tradUppgradera_();
    if (!prop_('STARTQUIZ_V') && typeof laggInStartquiz_ === 'function') {
      laggInStartquiz_();
      setProp_('STARTQUIZ_V', '2');
    }
    if (prop_('STARTQUIZ_V') === '1' && typeof uppgraderaStartquiz2_ === 'function') {
      uppgraderaStartquiz2_();
      setProp_('STARTQUIZ_V', '2');
    }
    if (prop_('STARTQUIZ_V') === '2' && typeof laggInStartquiz_ === 'function') {
      laggInStartquiz_(8);   // version 3: fler startquiz på samma teman i andra svårighetsgrader
      setProp_('STARTQUIZ_V', '3');
    }
    if (prop_('STARTQUIZ_V') === '3' && typeof laggInStartquiz_ === 'function') {
      laggInStartquiz_(21);  // version 4: Gamla filmstjärnor (Niklas önskemål 2026-12-18)
      setProp_('STARTQUIZ_V', '4');
    }
    if (prop_('STARTQUIZ_V') === '4' && typeof filmBilderOm_ === 'function') {
      filmBilderOm_();       // version 5: nya, skarpare bildsökningar i Gamla filmstjärnor
      setProp_('STARTQUIZ_V', '5');
    }
    if (!prop_('RONNY_NYCKEL')) setProp_('RONNY_NYCKEL', slump_(24));
    try { startaAutoBilder_(); } catch (e) { console.error(e); }
    try { ss_().deleteSheet(ss_().getSheetByName('Blad1')); } catch (e) {}
    try { ss_().deleteSheet(ss_().getSheetByName('Sheet1')); } catch (e) {}
  });
  c.put(okNyckel, SAKER_V, 21600);
}

/* ============================== Användare och inloggning ============================== */

function anvAlla_() {
  return rader_('Anvandare', ANV_KOL).map(function (a) {
    a.id = String(a.id); a.namn = String(a.namn); a.relation = String(a.relation || ''); a.roll = String(a.roll || 'familj');
    // Födelsedagen sparas som text ÅÅÅÅ-MM-DD (kan ha blivit ett datum i arket)
    a.fodd = a.fodd instanceof Date ? Utilities.formatDate(a.fodd, 'Europe/Stockholm', 'yyyy-MM-dd') : String(a.fodd || '').replace(/^'/, '');
    return a;
  });
}
function anvHamta_(id) { return anvAlla_().filter(function (a) { return a.id === String(id); })[0] || null; }
function anvPublik_(a) {
  return { id: a.id, namn: a.namn, relation: a.relation, roll: a.roll, harKod: !!a.pinHash, admin: a.roll === 'admin',
    foralder: String(a.foralder || ''), partner: String(a.partner || ''), harFodd: !!a.fodd };
}
/** Som anvPublik_ men med födelsedagen – bara till personen själv och till admin (inloggningslistan är öppen). */
function anvMed_(a) { var p = anvPublik_(a); p.fodd = a.fodd || ''; return p; }

/** Kontrollerar en födelsedag (ÅÅÅÅ-MM-DD). Tom sträng om tom och inte krävs. */
function fodd_(s, kravs) {
  s = String(s || '').trim();
  if (!s) { if (kravs) throw new Error('Fyll i din födelsedag.'); return ''; }
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  var d = m && new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (!d || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3]) || Number(m[1]) < 1900 || d.getTime() > Date.now())
    throw new Error('Födelsedagen ser inte rätt ut.');
  return s;
}
function sparaFodd_(rad, fodd) { flik_('Anvandare', ANV_KOL).getRange(rad, ANV_KOL.indexOf('fodd') + 1).setValue("'" + fodd); }

/** Version 2: kolumnerna foralder/partner för släktträdet. Fyller i dem för familjen som fanns från början. */
function tradUppgradera_() {
  var sh = flik_('Anvandare', ANV_KOL);
  var rubrik = sh.getRange(1, 1, 1, ANV_KOL.length).getValues()[0];
  if (rubrik.join('|') !== ANV_KOL.join('|')) sh.getRange(1, 1, 1, ANV_KOL.length).setValues([ANV_KOL]).setFontWeight('bold');
  var start = {}; START_ANV.forEach(function (a) { start[a[0]] = a; });
  anvAlla_().forEach(function (a) {
    var s = start[a.id]; if (!s) return;
    if (!a.foralder && !a.partner && (s[4] || s[5])) sh.getRange(a._rad, 9, 1, 2).setValues([[s[4], s[5]]]);
    if (GAMLA_REL[a.id] && a.relation === GAMLA_REL[a.id]) sh.getRange(a._rad, 3).setValue(s[2]);
    if (a.id === 'ronny' && !a.fodd) sparaFodd_(a._rad, RONNY_FODD);
  });
}
function hash_(salt, pin) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pin, Utilities.Charset.UTF_8));
}
/** Ursprunget (https://värd) för GitHub-ramen. Ramen sparar inloggningen åt familjen så att den håller i telefonen. */
function ramUrsprung_() {
  var m = String(prop_('RAM_URL') || '').match(/^https:\/\/[^\/\s]+/);
  return m ? m[0] : 'https://grutek.github.io';
}
function sesNyckel_(n) { return 'SES_' + String(n || '').replace(/[^\w]/g, '').slice(0, 40); }

function sesLas_(nyckel) {
  if (!nyckel) return null;
  var v = prop_(sesNyckel_(nyckel));
  if (!v) return null;
  var s; try { s = JSON.parse(v); } catch (e) { return null; }
  if (!s || s.ut < Date.now()) { delProp_(sesNyckel_(nyckel)); return null; }
  return s;
}

/* "Visa som": admin kan förhandsvisa familjesidan som någon annan ser den. Nyckeln gäller 2 timmar och kan bara läsa. */
var SOM_LASA = ['apiJag', 'apiMittInnehall', 'apiMeddLista', 'apiMeddLjud', 'apiBesokLista', 'apiOmRonny', 'apiFamiljTips', 'apiDagensSvar', 'apiLoggaUt', 'apiMinaReaktioner',
  'apiAdminOversikt', 'apiAnalys', 'apiInstallningar', 'apiOmRonnyAlla', 'apiSkriptStatus', 'apiImportStatus', 'apiUtseende'];
var SOM_AKTIV = false;
function somKoll_() {
  var st = String(new Error().stack || ''), m = st.match(/at (api\w+) /g) || [];
  var fn = m.length ? m[m.length - 1].replace(/^at | $/g, '') : '';
  if (SOM_LASA.indexOf(fn) < 0) throw new Error('Det här är bara en förhandsvisning – inget sparas.');
}
function apiVisaSom(nyckel, id) {
  var a = adminKrav_(nyckel), b = anvHamta_(id);
  if (!b || b.roll === 'ronny') throw new Error('Hittar inte användaren.');
  var n = 'som' + slump_(29);
  setProp_(sesNyckel_(n), JSON.stringify({ id: b.id, ut: Date.now() + 2 * 3600e3, som: a.id }));
  logg_(a.namn, 'Förhandsvisade sidan som ' + b.namn, '');
  return n;
}

function anvKrav_(nyckel) {
  var s = sesLas_(nyckel);
  if (!s) throw new Error('Du är utloggad – logga in igen.');
  if (s.som) { SOM_AKTIV = true; somKoll_(); }
  var a = anvHamta_(s.id);
  if (!a || a.roll === 'ronny') throw new Error('Användaren finns inte längre.');
  return a;
}
function adminKrav_(nyckel) {
  var a = anvKrav_(nyckel);
  if (a.roll !== 'admin') throw new Error('Bara admin får göra det här.');
  return a;
}

/** Namnen på inloggningssidan. */
function apiAnvandarLista() {
  sakerstall_();
  return anvAlla_().map(anvPublik_);   // Ronny är med för trädet men går inte att välja
}

function apiLoggaIn(id, pin, pin2, fodd) {
  pin = String(pin || '').replace(/\D/g, '');
  var c = CacheService.getScriptCache(), felK = 'FEL_' + String(id).replace(/[^\w]/g, '');
  var fel = Number(c.get(felK) || 0);
  if (fel >= 5) throw new Error('För många fel – vänta 10 minuter och prova igen.');
  if (pin.length < 4 || pin.length > 8) throw new Error('Koden ska vara 4–8 siffror.');
  return las_(function () {
    var a = anvHamta_(id);
    if (!a || a.roll === 'ronny') throw new Error('Hittar inte användaren.');
    var nyKod = false;
    var sh = flik_('Anvandare', ANV_KOL);
    if (!a.pinHash) {
      if (String(pin2 || '').replace(/\D/g, '') !== pin) throw new Error('Koderna är inte lika – skriv samma kod två gånger.');
      fodd = fodd_(fodd, true);
      var salt = slump_(16);
      sh.getRange(a._rad, 5, 1, 2).setValues([[hash_(salt, pin), salt]]);
      sparaFodd_(a._rad, fodd);
      nyKod = true;
    } else if (hash_(a.salt, pin) !== a.pinHash) {
      c.put(felK, String(fel + 1), 600);
      throw new Error('Fel kod.' + (fel + 1 >= 3 ? ' (' + (5 - fel - 1) + ' försök kvar)' : ''));
    }
    c.remove(felK);
    var nyckel = slump_(32);
    setProp_(sesNyckel_(nyckel), JSON.stringify({ id: a.id, ut: Date.now() + SES_DAGAR * 864e5 }));
    sh.getRange(a._rad, 8).setValue(Date.now());
    logg_(a.namn, nyKod ? 'Valde kod och loggade in' : 'Loggade in', '');
    a = anvHamta_(a.id);
    return { nyckel: nyckel, anv: anvMed_(a), nyKod: nyKod };
  });
}

function apiJag(nyckel) {
  var a = anvKrav_(nyckel);
  // Den som använder sidan förblir inloggad: tiden räknas om från senaste besöket.
  var s = sesLas_(nyckel);
  if (s && s.som) { var m = anvMed_(a); m.visaSom = true; return m; }
  if (s && s.ut - Date.now() < (SES_DAGAR - 1) * 864e5) { s.ut = Date.now() + SES_DAGAR * 864e5; setProp_(sesNyckel_(nyckel), JSON.stringify(s)); }
  return anvMed_(a);
}

/** Spara sin egen födelsedag (krävs – de som skapade konto innan frågan fanns får fylla i den efter inloggning). */
function apiSparaFodd(nyckel, fodd) {
  var a = anvKrav_(nyckel);
  fodd = fodd_(fodd, true);
  las_(function () { sparaFodd_(a._rad, fodd); });
  logg_(a.namn, 'Fyllde i sin födelsedag', '');
  return anvMed_(anvHamta_(a.id));
}

function apiLoggaUt(nyckel) {
  delProp_(sesNyckel_(nyckel));
  return true;
}

/** Byt egen kod. */
function apiBytKod(nyckel, gammal, ny) {
  var a = anvKrav_(nyckel);
  gammal = String(gammal || '').replace(/\D/g, ''); ny = String(ny || '').replace(/\D/g, '');
  if (hash_(a.salt, gammal) !== a.pinHash) throw new Error('Den gamla koden stämmer inte.');
  if (ny.length < 4 || ny.length > 8) throw new Error('Den nya koden ska vara 4–8 siffror.');
  las_(function () {
    var salt = slump_(16);
    flik_('Anvandare', ANV_KOL).getRange(a._rad, 5, 1, 2).setValues([[hash_(salt, ny), salt]]);
  });
  logg_(a.namn, 'Bytte kod', '');
  return 'Din kod är bytt.';
}

/* ============================== Innehåll (quiz och bildspel) ============================== */

function innTolka_(r) {
  var d = {};
  try { d = JSON.parse(r.data || '{}') || {}; } catch (e) {}
  var sant = function (v) { return v === true || String(v).toUpperCase() === 'TRUE'; };
  return {
    _rad: r._rad, id: String(r.id), typ: String(r.typ), titel: String(r.titel || ''), ikon: String(r.ikon || ''),
    skapare: String(r.skapare || ''), status: String(r.status || 'utkast'), dold: sant(r.dold), fast: sant(r.fast),
    prio: Number(r.prio) || 0, skapad: Number(r.skapad) || 0, andrad: Number(r.andrad) || 0, spelad: Number(r.spelad) || 0,
    data: d
  };
}
function innAlla_() { return rader_('Innehall', INN_KOL).map(innTolka_); }
function innHamta_(id) { return innAlla_().filter(function (o) { return o.id === String(id); })[0] || null; }

function innSkriv_(o) {
  var json = JSON.stringify(o.data || {});
  if (json.length > 48000) throw new Error('Det här blev för stort att spara – dela upp det i två delar.');
  var rad = [o.id, o.typ, sakra_(o.titel), sakra_(o.ikon), o.skapare, o.status, !!o.dold, !!o.fast, o.prio || 0,
    o.skapad, o.andrad, o.spelad || 0, json];
  var sh = flik_('Innehall', INN_KOL);
  if (o._rad) sh.getRange(o._rad, 1, 1, rad.length).setValues([rad]);
  else sh.appendRow(rad);
}

/** Grupp för Ronnys ordning: 0 = fäst av admin, 1 = familjen, 2 = startquiz från Claude. */
function grupp_(o) { return o.fast ? 0 : (o.skapare === 'claude' ? 2 : 1); }
function ordna_(lista) {
  return lista.filter(function (o) { return o.status === 'live' && !o.dold; }).sort(function (a, b) {
    return grupp_(a) - grupp_(b) || (a.prio || 9999) - (b.prio || 9999) || b.skapad - a.skapad;
  });
}

function namnKarta_() {
  var m = { claude: 'Claude (startquiz)', it: 'IT Avdelningen' };   // it = launcherns PIN-varning (Launcher.gs)
  anvAlla_().forEach(function (a) { m[a.id] = a.namn; });
  return m;
}

function utan_(o, namn) {
  return {
    id: o.id, typ: o.typ, titel: o.titel, ikon: o.ikon, skapare: o.skapare, skaparNamn: namn[o.skapare] || o.skapare,
    status: o.status, dold: o.dold, fast: o.fast, prio: o.prio, skapad: o.skapad, andrad: o.andrad, spelad: o.spelad, data: o.data,
    gillat: (gillatMinne_()[o.id] || [0])[0]
  };
}

/** Allt innehåll. Alla ser allt (så man slipper göra dubbletter), men bara skaparen och admin kan ändra (agareKrav_). */
function apiMittInnehall(nyckel) {
  var a = anvKrav_(nyckel), namn = namnKarta_();
  var alla = innAlla_();
  var lista = alla.slice();
  var ordning = ordna_(alla).map(function (o) { return o.id; });
  lista.sort(function (x, y) { return y.andrad - x.andrad; });
  return { lista: lista.map(function (o) { return utan_(o, namn); }), ordning: ordning };
}

function rensaQuiz_(d) {
  var fr = Array.isArray(d.fragor) ? d.fragor : [];
  if (!fr.length) throw new Error('Lägg till minst en fråga.');
  if (fr.length > 40) throw new Error('Max 40 frågor i ett quiz.');
  return {
    niva: [1, 2, 3].indexOf(Number(d.niva)) >= 0 ? Number(d.niva) : 0,   // 1 Lätt, 2 Mellan, 3 Svår (0 = ingen nivå)
    fragor: fr.map(function (f, i) {
      f = f || {};
      var fraga = text_(f.fraga, 250);
      if (!fraga) throw new Error('Fråga ' + (i + 1) + ' saknar text.');
      var svar = (Array.isArray(f.svar) ? f.svar : []).map(function (s) { return text_(s, 90); }).filter(String).slice(0, 4);
      if (svar.length < 2) throw new Error('Fråga ' + (i + 1) + ' behöver minst två svar.');
      var ratt = Math.max(0, Math.min(svar.length - 1, Number(f.ratt) || 0));
      return {
        fraga: fraga, svar: svar, ratt: ratt,
        ledtrad: text_(f.ledtrad, 250), berattelse: text_(f.berattelse, 500),
        bild: rensaBild_(f.bild), bildSok: text_(f.bildSok, 80),
        bildAuto: !!(f.bildAuto && f.bild)
      };
    })
  };
}
function rensaBildspel_(d) {
  var b = Array.isArray(d.bilder) ? d.bilder : [];
  b = b.map(function (x) { x = x || {}; var bild = rensaBild_(x); return bild ? { id: bild.id, kalla: bild.kalla, text: text_(x.text, 250) } : null; })
    .filter(Boolean).slice(0, 80);
  if (!b.length) throw new Error('Lägg till minst en bild.');
  return { bilder: b };
}
/** "Kommer du ihåg när vi …" – visas i en pratbubbla på Ronnys sida. */
function rensaMinne_(d) {
  var t = text_(d.text, 300);
  if (t.replace(/^kommer du ihåg( när)?( vi)?\s*(…|\.\.\.)?/i, '').trim().length < 3) throw new Error('Skriv minnet först.');
  return { text: t };
}
/** Veckans bild: ett gammalt foto, "Vem är det här?" och ett svar som Ronny får se när han trycker. */
function rensaVeckans_(d) {
  var bild = rensaBild_(d.bild);
  if (!bild) throw new Error('Välj en bild först.');
  var svar = text_(d.svar, 200);
  if (!svar) throw new Error('Skriv svaret, t.ex. vem som är på bilden.');
  // Svarsalternativ som i ett quiz (valfritt): rätt alternativ + upp till tre fel
  var alt = text_(d.alt, 60), fel = (Array.isArray(d.fel) ? d.fel : []).map(function (x) { return text_(x, 60); }).filter(String).slice(0, 3);
  if (!alt || !fel.length) { alt = ''; fel = []; }
  return { bild: bild, fraga: text_(d.fraga, 120) || 'Vem är det här?', svar: svar, berattelse: text_(d.berattelse, 500), alt: alt, fel: fel };
}
function rensaBild_(b) {
  if (!b || !/^[\w-]{10,100}$/.test(String(b.id || ''))) return null;
  return { id: String(b.id), kalla: text_(b.kalla, 200) };
}

function agareKrav_(a, o) {
  if (!o) throw new Error('Hittar inte det – det kan ha tagits bort.');
  if (a.roll !== 'admin' && o.skapare !== a.id) throw new Error('Du kan bara ändra det du själv har gjort.');
}

function apiSpara(nyckel, in_) {
  var a = anvKrav_(nyckel);
  in_ = in_ || {};
  var typ = ['bildspel', 'minne', 'veckans'].indexOf(in_.typ) >= 0 ? in_.typ : 'quiz';
  var d = in_.data || {};
  var data = typ === 'quiz' ? rensaQuiz_(d) : typ === 'bildspel' ? rensaBildspel_(d) : typ === 'veckans' ? rensaVeckans_(d) : rensaMinne_(d);
  var titel = typ === 'minne' ? text_(data.text, 60) : text_(in_.titel, 60) || (typ === 'veckans' ? 'Veckans bild' : '');
  if (!titel) throw new Error('Skriv ett namn.');
  var status = in_.status === 'live' ? 'live' : 'utkast';
  return las_(function () {
    var nu = Date.now(), o;
    if (in_.id) {
      o = innHamta_(in_.id);
      agareKrav_(a, o);
    } else {
      o = { id: ({ quiz: 'q_', bildspel: 'b_', minne: 'm_', veckans: 'v_' })[typ] + slump_(10), typ: typ, skapare: a.id, skapad: nu, spelad: 0, prio: 0, fast: false, dold: false };
    }
    o.titel = titel; o.ikon = typ === 'minne' ? '💬' : typ === 'veckans' ? '🔍' : text_(in_.ikon, 8) || (typ === 'quiz' ? '❓' : '🖼️');
    o.status = status; o.andrad = nu; o.data = data;
    innSkriv_(o);
    if (typ === 'quiz' && data.fragor.some(function (f) { return !f.bild; })) { try { startaAutoBilder_(); } catch (e) { console.error(e); } }
    logg_(a.namn, (in_.id ? 'Ändrade ' : 'Skapade ') + typ + (status === 'live' ? ' (visas för Ronny)' : ' (utkast)'), titel);
    return utan_(innHamta_(o.id), namnKarta_());
  });
}

function apiStatus(nyckel, id, live) {
  var a = anvKrav_(nyckel);
  return las_(function () {
    var o = innHamta_(id); agareKrav_(a, o);
    o.status = live ? 'live' : 'utkast'; o.andrad = Date.now();
    innSkriv_(o);
    logg_(a.namn, live ? 'Visar för Ronny' : 'Gömde (utkast)', o.titel);
    return true;
  });
}

function apiTaBort(nyckel, id) {
  var a = anvKrav_(nyckel);
  return las_(function () {
    var o = innHamta_(id); agareKrav_(a, o);
    logg_(a.namn, 'Tog bort ' + o.typ, JSON.stringify(utan_(o, {})));   // kopia i loggen om något behöver återställas
    flik_('Innehall', INN_KOL).deleteRow(o._rad);
    return true;
  });
}

/* ---------- Admin: ordning, dölja, fästa ---------- */

function apiDolj(nyckel, id, dold) {
  var a = adminKrav_(nyckel);
  return las_(function () {
    var o = innHamta_(id); if (!o) throw new Error('Hittar inte det.');
    o.dold = !!dold; innSkriv_(o);
    logg_(a.namn, dold ? 'Dolde för Ronny' : 'Visar igen', o.titel);
    return true;
  });
}
function apiFast(nyckel, id, fast) {
  var a = adminKrav_(nyckel);
  return las_(function () {
    var o = innHamta_(id); if (!o) throw new Error('Hittar inte det.');
    o.fast = !!fast; o.prio = 0; innSkriv_(o);
    logg_(a.namn, fast ? 'Fäste överst' : 'Lossade', o.titel);
    return true;
  });
}
/** Flytta upp/ner bland dem i samma grupp på Ronnys sida. riktning = -1 upp, 1 ner. */
function apiFlytta(nyckel, id, riktning) {
  adminKrav_(nyckel);
  return las_(function () {
    var lista = ordna_(innAlla_());
    var o = lista.filter(function (x) { return x.id === String(id); })[0];
    if (!o) throw new Error('Bara det som visas för Ronny kan flyttas.');
    var g = lista.filter(function (x) { return grupp_(x) === grupp_(o); });
    var i = g.indexOf(o), j = i + (riktning < 0 ? -1 : 1);
    if (j < 0 || j >= g.length) return false;
    g[i] = g[j]; g[j] = o;
    var sh = flik_('Innehall', INN_KOL), kol = INN_KOL.indexOf('prio') + 1;
    g.forEach(function (x, k) { sh.getRange(x._rad, kol).setValue(k + 1); });
    return true;
  });
}

/* ---------- Admin: användare ---------- */

function apiAdminOversikt(nyckel) {
  adminKrav_(nyckel);
  var r = prop_('RONNY_NYCKEL');
  var live = prop_('LIVE_URL') || '', beta = prop_('BETA_URL') || '';
  var ram = prop_('RAM_URL') || '';
  var bas = ram || live || beta;
  return {
    anv: anvAlla_().map(anvMed_),
    ronnyLank: bas ? bas + (bas.indexOf('?') >= 0 ? '&' : '?') + 'r=' + r : '',
    ronnyLankBeta: beta ? beta + '?beta=1&r=' + r : '',
    familjLank: ram ? ram + (ram.indexOf('?') >= 0 ? '&' : '?') + 'familj=1' : bas,
    ramUrl: ram,
    alg: algTakt_()
  };
}

/* Hur ofta älgen kommer förbi på Ronnys sida. Ronnys sida får inställningen inom en minut. */
var ALG_TAKTER = ['aldrig', 'sallan', 'ibland', 'ofta', 'test'];
function algTakt_() { var v = prop_('ALG_TAKT'); return ALG_TAKTER.indexOf(v) >= 0 ? v : 'ibland'; }
function apiSparaAlgTakt(nyckel, v) {
  var a = adminKrav_(nyckel);
  if (ALG_TAKTER.indexOf(v) < 0) throw new Error('Okänt val.');
  setProp_('ALG_TAKT', v);
  logg_(a.namn, 'Ändrade hur ofta älgen kommer', v);
  return apiAdminOversikt(nyckel);
}

function apiAnvSpara(nyckel, u) {
  var a = adminKrav_(nyckel);
  u = u || {};
  var namn = text_(u.namn, 30), rel = text_(u.relation, 40);
  if (!namn) throw new Error('Skriv ett namn.');
  var roll = u.roll === 'admin' ? 'admin' : 'familj';
  return las_(function () {
    var sh = flik_('Anvandare', ANV_KOL), alla = anvAlla_();
    var finns = function (id) { return !id || alla.some(function (y) { return y.id === id; }); };
    var foralder = String(u.foralder || ''), partner = String(u.partner || '');
    if (!finns(foralder) || !finns(partner)) throw new Error('Hittar inte personen i släktträdet.');
    if (u.id && (foralder === u.id || partner === u.id)) throw new Error('Man kan inte kopplas till sig själv.');
    if (u.id) {
      var x = anvHamta_(u.id); if (!x) throw new Error('Hittar inte användaren.');
      if (x.roll === 'ronny') roll = 'ronny';
      if (x.id === a.id && roll !== 'admin') throw new Error('Du kan inte ta bort din egen adminbehörighet.');
      sh.getRange(x._rad, 2, 1, 3).setValues([[sakra_(namn), sakra_(rel), roll]]);
      if (x.roll !== 'ronny') sh.getRange(x._rad, 9, 1, 2).setValues([[foralder, partner]]);
      var fd = fodd_(u.fodd, false); if (fd) sparaFodd_(x._rad, fd);
      logg_(a.namn, 'Ändrade användare', namn);
    } else {
      var id = namn.toLowerCase().replace(/å|ä/g, 'a').replace(/ö/g, 'o').replace(/[^a-z0-9]/g, '') || 'anv';
      var bas = id, n = 2;
      while (alla.some(function (y) { return y.id === id; })) id = bas + (n++);
      var fd2 = fodd_(u.fodd, false);
      sh.appendRow([id, sakra_(namn), sakra_(rel), roll, '', '', Date.now(), '', foralder, partner, fd2 ? "'" + fd2 : '']);
      logg_(a.namn, 'Lade till användare', namn);
    }
    return anvAlla_().map(anvMed_);
  });
}

function sesRensaFor_(id) {
  var p = PropertiesService.getScriptProperties(), alla = p.getProperties();
  Object.keys(alla).forEach(function (k) {
    if (k.indexOf('SES_') !== 0) return;
    try { var s = JSON.parse(alla[k]); if (!s || s.id === id || s.ut < Date.now()) p.deleteProperty(k); } catch (e) { p.deleteProperty(k); }
  });
}

function apiAnvNollstall(nyckel, id) {
  var a = adminKrav_(nyckel);
  return las_(function () {
    var x = anvHamta_(id); if (!x) throw new Error('Hittar inte användaren.');
    flik_('Anvandare', ANV_KOL).getRange(x._rad, 5, 1, 2).setValues([['', '']]);
    sesRensaFor_(x.id);
    logg_(a.namn, 'Nollställde koden', x.namn);
    return x.namn + ' får välja en ny kod nästa gång hen loggar in.';
  });
}

function apiAnvTaBort(nyckel, id) {
  var a = adminKrav_(nyckel);
  return las_(function () {
    var x = anvHamta_(id); if (!x) throw new Error('Hittar inte användaren.');
    if (x.roll === 'ronny') throw new Error('Ronny kan inte tas bort.');
    if (x.id === a.id) throw new Error('Du kan inte ta bort dig själv.');
    flik_('Anvandare', ANV_KOL).deleteRow(x._rad);
    sesRensaFor_(x.id);
    logg_(a.namn, 'Tog bort användare', x.namn + ' (deras quiz finns kvar)');
    return anvAlla_().map(anvMed_);
  });
}

function apiNyRonnyLank(nyckel) {
  var a = adminKrav_(nyckel);
  setProp_('RONNY_NYCKEL', slump_(24));
  logg_(a.namn, 'Skapade ny länk till Ronnys sida', 'Den gamla länken slutar fungera');
  return apiAdminOversikt(nyckel);
}

/** Adressen till GitHub-ramen (valfri). Då pekar Ronnys länk och familjelänken dit. */
function apiSparaRamUrl(nyckel, url) {
  var a = adminKrav_(nyckel);
  url = String(url || '').trim();
  if (url && !/^https:\/\/[^\s"'<>]+$/.test(url)) throw new Error('Skriv en adress som börjar med https://');
  if (url) setProp_('RAM_URL', url); else delProp_('RAM_URL');
  logg_(a.namn, 'Ändrade GitHub-ramens adress', url);
  return apiAdminOversikt(nyckel);
}

/* ============================== Ronnys sida ============================== */

function ronnyKrav_(r) {
  if (!r || r !== prop_('RONNY_NYCKEL')) throw new Error('Länken gäller inte längre.');
}

/** Ronnys sida frågar varje minut. Har inget ändrats (samma "sig") skickas bara ett kort svar tillbaka. */
function apiRonny(r, sigFore) {
  ronnyKrav_(r);
  var namn = namnKarta_(), nu = Date.now();
  var synligt = ordna_(innAlla_());
  var minnen = synligt.filter(function (o) { return o.typ === 'minne'; }).map(function (o) {
    return { id: o.id, text: o.data.text, fran: namn[o.skapare] || '' };
  });
  var nyDagar = nyDagar_();
  // AI-quiz räknas som nya bara om de kom till efter de första startquizen (inte de som fanns från början)
  // "Inget är nytt just nu" (Inställningar): bara sådant som skapats efter den tiden räknas som nytt
  // "Allt är nytt": allt räknas som nytt i "Ny!"-dagarna från den tiden
  var nyttFran = Number(prop_('NYTT_FRAN')) || 0, alltNytt = Number(prop_('NYTT_ALLA')) || 0;
  var forstaAi = synligt.filter(function (o) { return o.skapare === 'claude'; }).reduce(function (m, o) { return Math.min(m, o.skapad || nu); }, nu);
  var kort = synligt.filter(function (o) { return o.typ !== 'minne'; }).map(function (o) {
    var fran = o.skapare === 'claude' ? '' : (namn[o.skapare] || '');
    return {
      id: o.id, typ: o.typ, titel: o.titel, ikon: o.ikon, fran: fran,
      ny: alltNytt ? nu - Math.max(o.skapad || 0, alltNytt) < nyDagar * 864e5
        : nu - o.skapad < nyDagar * 864e5 && o.skapad > nyttFran && (o.skapare !== 'claude' || o.skapad - forstaAi > 3600e3),
      data: o.data
    };
  });
  // Släktens födelsedagar – Ronnys sida säger till på dagen och några dagar innan
  var fodelsedagar = anvAlla_().filter(function (a) { return a.roll !== 'ronny' && a.fodd; })
    .map(function (a) { return { namn: a.namn, fodd: a.fodd, relation: a.relation || '' }; });
  // Minnen från frågorna om Ronny: utan datum blir de vanliga pratbubblor, med datum visas de även på årsdagen
  var arsdagar = [];
  try {
    if (typeof omMinnen_ === 'function') omMinnen_().forEach(function (m, i) {
      if (m.datum) arsdagar.push(m);
      else minnen.push({ id: 'om' + i, text: m.text, fran: m.fran });
    });
  } catch (e) { console.error('omMinnen_: ' + e); }
  // Familjens besök de närmaste sju dagarna (Besok.gs)
  var besok = [];
  try { if (typeof besokRonny_ === 'function') besok = besokRonny_(); } catch (e) { console.error('besokRonny_: ' + e); }
  // Familjens meddelanden till Ronny (Meddelande.gs)
  var meddelanden = [];
  try { if (typeof meddRonny_ === 'function') meddelanden = meddRonny_(); } catch (e) { console.error('meddRonny_: ' + e); }
  var sig = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify([kort, minnen, fodelsedagar, arsdagar, besok, meddelanden]), Utilities.Charset.UTF_8));
  var inst = typeof instRonny_ === 'function' ? instRonny_() : {};
  var vila = inst.vilaDagar === undefined ? VILA_DAGAR : inst.vilaDagar;
  if (sigFore && sigFore === sig) return { samma: true, sig: sig, alg: algTakt_(), klar: klarLista_(), vila: vila, inst: inst };
  return { kort: kort, minnen: minnen, fodelsedagar: fodelsedagar, arsdagar: arsdagar, besok: besok, meddelanden: meddelanden, fodd: RONNY_FODD, hamtad: nu, sig: sig, alg: algTakt_(), klar: klarLista_(), vila: vila, inst: inst };
}

/** Vädret i Örsundsbro just nu (Open-Meteo, ingen nyckel). Sparas en knapp timme så att alla anrop delar på samma svar. */
function apiVader(r) {
  ronnyKrav_(r);
  var c = CacheService.getScriptCache(), sparat = c.get('VADER');
  if (sparat) return JSON.parse(sparat);
  try {
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=59.73&longitude=17.30&timezone=Europe%2FStockholm&wind_speed_unit=ms' +
      '&current=temperature_2m,weather_code,cloud_cover,precipitation,wind_speed_10m,snow_depth';
    var svar = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (svar.getResponseCode() !== 200) throw new Error('Väder svarade ' + svar.getResponseCode());
    var n = JSON.parse(svar.getContentText()).current || {};
    var v = { temp: Number(n.temperature_2m), kod: Number(n.weather_code) || 0, moln: Number(n.cloud_cover) || 0,
      nederbord: Number(n.precipitation) || 0, vind: Number(n.wind_speed_10m) || 0, snodjup: Number(n.snow_depth) || 0, tid: Date.now() };
    c.put('VADER', JSON.stringify(v), 3000);
    return v;
  } catch (e) {
    logg_('System', 'Kunde inte hämta väder', String(e && e.message || e));
    return null;
  }
}

function apiRonnySpelat(r, id) {
  ronnyKrav_(r);
  las_(function () {
    var o = innHamta_(id); if (!o) return;
    flik_('Innehall', INN_KOL).getRange(o._rad, INN_KOL.indexOf('spelad') + 1).setValue(o.spelad + 1);
  });
  return true;
}

/* ---------- Tumme upp: Ronny trycker 👍 på det han gillar, och familjen ser det i sin lista ---------- */
function gillatLista_() {
  var g = {}; try { g = JSON.parse(prop_('RONNY_GILLAT') || '{}') || {}; } catch (e) {}
  return g;
}
var GILLAT_ = null;
function gillatMinne_() { if (!GILLAT_) GILLAT_ = gillatLista_(); return GILLAT_; }
function apiRonnyGilla(r, id) {
  ronnyKrav_(r);
  id = String(id || ''); if (!/^[\w-]{1,60}$/.test(id)) return false;
  var titel = '';
  las_(function () {
    var g = gillatLista_(), o = innHamta_(id);
    if (!o) return;
    titel = o.typ === 'minne' ? o.data.text : o.titel;
    g[id] = [((g[id] || [0])[0] || 0) + 1, Date.now()];
    setProp_('RONNY_GILLAT', JSON.stringify(g));
  });
  if (titel) logg_('Ronny', '👍 Gillade', titel);
  return !!titel;
}

/** Admin: nollställ hur många gånger allt har öppnats, och vilka quiz som vilar (t.ex. efter egna tester). */
function apiNollaSpelad(nyckel) {
  var a = adminKrav_(nyckel), n = 0;
  las_(function () {
    var sh = flik_('Innehall', INN_KOL), kol = INN_KOL.indexOf('spelad') + 1;
    innAlla_().forEach(function (o) { if (o.spelad) { sh.getRange(o._rad, kol).setValue(0); n++; } });
    delProp_('RONNY_KLAR'); delProp_('RONNY_GILLAT');
  });
  logg_(a.namn, 'Nollställde antal visningar', n + ' st');
  return 'Klart! Räknarna och tummarna står på 0, och alla quiz syns igen på Ronnys sida.';
}

/** Superadmin: inget som finns nu räknas som nytt på Ronnys sida. Bara det som läggs till härefter får "Ny!". */
function apiIngetNytt(nyckel) {
  var a = adminKrav_(nyckel);
  setProp_('NYTT_FRAN', String(Date.now()));
  delProp_('NYTT_ALLA');
  logg_(a.namn, 'Markerade allt som inte nytt', '');
  return 'Klart! Inget av det som finns nu visas som nytt. Det som familjen lägger till härefter får "Ny!" som vanligt. Plattan ändras inom en minut.';
}
/** Superadmin: allt som finns visas som nytt (i "Ny!"-dagarna från nu). */
function apiAlltNytt(nyckel) {
  var a = adminKrav_(nyckel);
  setProp_('NYTT_ALLA', String(Date.now())); delProp_('NYTT_FRAN');
  logg_(a.namn, 'Markerade allt som nytt', '');
  return 'Klart! Allt visas som nytt de närmaste ' + nyDagar_() + ' dagarna. Plattan ändras inom en minut.';
}
/** Tillbaka till det vanliga: nytt = skapat de senaste "Ny!"-dagarna. */
function apiAngraIngetNytt(nyckel) {
  var a = adminKrav_(nyckel);
  delProp_('NYTT_FRAN'); delProp_('NYTT_ALLA');
  logg_(a.namn, 'Nytt som vanligt', '');
  return 'Som vanligt igen: det som lagts till de senaste ' + nyDagar_() + ' dagarna visas som nytt.';
}

/* När Ronny har gjort klart ett quiz vilar det ett par dagar (syns bara under "Fler quiz"). */
var VILA_DAGAR = 2;
function klarLista_() {
  var k = {}; try { k = JSON.parse(prop_('RONNY_KLAR') || '{}') || {}; } catch (e) {}
  return k;
}
function apiRonnyKlar(r, id) {
  ronnyKrav_(r);
  id = String(id || ''); if (!/^[\w-]{1,60}$/.test(id)) return klarLista_();
  return las_(function () {
    var k = klarLista_(), nu = Date.now();
    Object.keys(k).forEach(function (x) { if (nu - k[x] > 30 * 864e5) delete k[x]; });   // städa bort gamla
    k[id] = nu;
    setProp_('RONNY_KLAR', JSON.stringify(k));
    return k;
  });
}
