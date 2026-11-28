/**
 * Meny.gs – Ronnys Hub: dagens mat på Liljegården (menugo.se).
 *
 * Menysidan https://menugo.se/m/0381/Liljegardens_kok fyller i maten med JavaScript. Det skriptet hämtar
 *   1) /FetchTheMenu/{"Kommunkod":"0381","LänkNamn":"Liljegardens_kok"}  → köket (id, mall, veckor, meddelande)
 *   2) /FetchTheMenuObject?ParentID=…&Vecka=…&År=…                       → veckans dagar (Datum + Maträtt)
 * Vi gör samma sak här och sparar dagens meny, så att Ronnys sida bara behöver läsa den.
 * Den automatiska importen (var 5:e minut) ser till att menyn hämtas en gång per dag (och igen om den saknades).
 */
var MENY_BAS = 'https://menugo.se';
var MENY_FRAGA = { Kommunkod: '0381', 'LänkNamn': 'Liljegardens_kok' };

function menyHamta_(url) {
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true,
    headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) RonnysHub' } });
  if (r.getResponseCode() !== 200) throw new Error('Menysidan svarade ' + r.getResponseCode());
  return JSON.parse(r.getContentText());
}

/** ISO-vecka och år för ett datum (som menysidan räknar). */
function isoVecka_(d) {
  var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  var dag = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dag);
  var ar = t.getUTCFullYear();
  return { vecka: Math.ceil(((t - Date.UTC(ar, 0, 1)) / 864e5 + 1) / 7), ar: ar };
}
function ymd_(d) { return Utilities.formatDate(d, 'Europe/Stockholm', 'yyyy-MM-dd'); }

/** Hämtar veckans meny och plockar ut en dag. Returnerar { datum, ratter: [{namn, grupp}], meddelande, kok } */
function hamtaMeny_(datum) {
  datum = datum || new Date();
  var kok = menyHamta_(MENY_BAS + '/FetchTheMenu/' + encodeURIComponent(JSON.stringify(MENY_FRAGA)));
  var c = kok.CacheObjekt || {};
  var v = isoVecka_(datum);
  var q = {
    ParentID: c._id || '', OrganisationID: c.OrganisationID || '', TemplateID: (c.Mall && c.Mall._id) || '',
    Vecka: String(v.vecka), 'År': String(v.ar), h: '0', hID: c.HistorikObjID || ''
  };
  var url = MENY_BAS + '/FetchTheMenuObject?' + Object.keys(q).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]); }).join('&');
  var vecka = menyHamta_(url);
  // Veckans egna dagar går före mallens (samma som menysidan gör)
  var dagar = {};
  ((vecka._templateWeek && vecka._templateWeek.DatumObjekt) || []).forEach(function (d) { dagar[d.Datum] = d; });
  ((vecka._week && vecka._week.DatumObjekt) || []).forEach(function (d) { dagar[d.Datum] = d; });
  var idag = dagar[ymd_(datum)] || {};
  var ratter = (idag['Maträtt'] || []).map(function (r) {
    return { namn: String(r.Namn || '').trim(), grupp: (r.Matgrupp || []).join(', ') };
  }).filter(function (r) { return r.namn; });
  // Kökets meddelande (öppettider, telefon för restaurangen) visas inte för Ronny
  return { datum: ymd_(datum), ratter: ratter, meddelande: '', kok: String(c.Namn || 'Liljegårdens kök'), hamtad: Date.now() };
}

/** Körs av den automatiska importen: hämtar dagens meny en gång per dag (från kl 05). Saknas maten försöker den igen var 30:e minut. */
function menyKoll_() {
  var p = PropertiesService.getScriptProperties(), nu = new Date();
  if (nu.getHours() < 5) return;
  var sparad = null; try { sparad = JSON.parse(p.getProperty('MENY') || 'null'); } catch (e) {}
  if (sparad && sparad.datum === ymd_(nu) && sparad.ratter.length) return;          // klart för idag
  var senast = Number(p.getProperty('MENY_FORSOK_T') || 0);
  if (Date.now() - senast < 30 * 60000) return;                                      // inte för ofta
  p.setProperty('MENY_FORSOK_T', String(Date.now()));
  try {
    var m = hamtaMeny_(nu);
    p.setProperty('MENY', JSON.stringify(m));
    p.deleteProperty('MENY_FEL');
  } catch (e) {
    p.setProperty('MENY_FEL', tidText_() + ' ' + e.message);
    console.error('meny: ' + e);
  }
  // Första gången: spara svaret från menysidan som en fil, så att det går att kontrollera att allt tolkas rätt
  if (p.getProperty('MENY_DIAG2') !== '1') {
    try {
      var kok = menyHamta_(MENY_BAS + '/FetchTheMenu/' + encodeURIComponent(JSON.stringify(MENY_FRAGA)));
      rhMapp_().createFile('meny-diagnos2.txt', 'MENY=' + p.getProperty('MENY') + '\nFEL=' + p.getProperty('MENY_FEL') +
        '\n\nFetchTheMenu:\n' + JSON.stringify(kok).slice(0, 20000), 'text/plain');
    } catch (e) { rhMapp_().createFile('meny-diagnos2.txt', 'FEL: ' + e + '\nMENY_FEL=' + p.getProperty('MENY_FEL'), 'text/plain'); }
    p.setProperty('MENY_DIAG2', '1');
  }
}

/** Ronnys sida: dagens meny (null om den inte har hämtats än idag). */
function menyIdag_() {
  var m = null; try { m = JSON.parse(prop_('MENY') || 'null'); } catch (e) {}
  if (!m || m.datum !== ymd_(new Date())) return null;
  return m;
}
function apiMeny(r) {
  ronnyKrav_(r);
  var m = menyIdag_();
  if (!m) { try { menyKoll_(); } catch (e) {} m = menyIdag_(); }
  // Familjens svar om favoritmat ger en kommentar, t.ex. "Oj, det är ju en av dina favoriter!"
  if (m) { try { m.kommentar = typeof matKommentar_ === 'function' ? matKommentar_(m.ratter) : null; } catch (e) { m.kommentar = null; } }
  return m;
}

/** Admin: hämta om menyn direkt och visa resultatet (för felsökning). */
function apiMenyTest(nyckel) {
  adminKrav_(nyckel);
  var m = hamtaMeny_(new Date());
  PropertiesService.getScriptProperties().setProperty('MENY', JSON.stringify(m));
  return m;
}
