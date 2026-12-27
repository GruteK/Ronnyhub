/**
 * FelRapport.gs – Ronnys Hub: "Rapportera fel" på Ronnys sida (Niklas 2026-12-26).
 *
 * Ronny väljer vad som är fel och kan skriva själv (FelRapportVy.html). Rapporten sparas i fliken Felrapporter tillsammans med
 * det senaste dygnets felkoder från plattan (FelLogg.gs). Savidden Hub läser fliken, ber Fjärrhjälp på plattan om loggen och
 * visar allt under Fjärrhjälp → Ronny.
 *
 * Niklas och Jessi får en avisering på familjens sida (FelRapportAvis.html) tills var och en har tryckt Jag har sett det.
 *
 * Fliken ligger alltid i live-arket, även när rapporten kommer från beta-sidan: då är kolumnen beta ifylld. Så går hela kedjan
 * att prova innan sidan skickas till live.
 */
var FELRAPPORT_KOL = ['id', 'tid', 'val', 'text', 'info', 'fel', 'beta'];
var FELRAPPORT_HUBB = 'https://script.google.com/macros/s/AKfycbwJoIuH3Q32aQP6DGPucxxz2ViX4Yui18nTqiOOaPOZIso9iizkOOxlfh-BJnA_eUd8AA/exec';

function felRapportFlik_() {
  var s = SpreadsheetApp.openById(liveSsId_()), sh = s.getSheetByName('Felrapporter');
  if (sh) return sh;
  sh = s.insertSheet('Felrapporter');
  sh.getRange(1, 1, 1, FELRAPPORT_KOL.length).setValues([FELRAPPORT_KOL]).setFontWeight('bold');
  sh.setFrozenRows(1);
  return sh;
}

/** x = { id, tid, val: [text, …], text, info: { … } }. Samma id sparas bara en gång: plattan skickar igen om svaret inte kom fram. */
function apiRonnyFelRapport(r, x) {
  ronnyKrav_(r);
  x = x || {};
  var id = String(x.id || '');
  if (!/^[a-z0-9]{8,24}$/.test(id)) throw new Error('Ogiltig rapport.');
  var nu = Date.now(), tid = Number(x.tid);
  if (!(tid > nu - 14 * 864e5 && tid <= nu)) tid = nu;   // en rapport kan ha väntat på internet
  var val = (Array.isArray(x.val) ? x.val : []).slice(0, 10).map(function (v) { return text_(v, 80); }).filter(String).join('\n');
  var text = text_(x.text, 1500), info = {}, i = x.info && typeof x.info === 'object' ? x.info : {};
  Object.keys(i).slice(0, 20).forEach(function (k) { if (/^\w{1,20}$/.test(k) && i[k] !== '' && i[k] != null) info[k] = text_(i[k], 200); });
  if (!val && !text) throw new Error('Tom rapport.');
  var fel = felRapportKoder_();
  return las_(function () {
    var sh = felRapportFlik_(), n = sh.getLastRow() - 1, antal = Math.min(n, 100);
    var senaste = antal > 0 ? sh.getRange(n + 2 - antal, 1, antal, 2).getValues() : [];
    if (senaste.some(function (rad) { return String(rad[0]) === id; })) return true;
    if (senaste.filter(function (rad) { return Number(rad[1]) > nu - 3600e3; }).length >= 20) throw new Error('För många rapporter just nu.');
    sh.getRange(n + 2, 1, 1, FELRAPPORT_KOL.length).setValues([[id, tid, sakra_(val), sakra_(text), JSON.stringify(info), sakra_(fel), BETA ? 'beta' : '']]);
    return true;
  });
}

/** Det senaste dygnets felkoder från Ronnys platta, nyast sist. */
function felRapportKoder_() {
  try {
    var sh = flik_('Logg', LOGG_KOL), n = sh.getLastRow() - 1, antal = Math.min(n, 400);
    if (antal < 1) return '';
    var gransen = Utilities.formatDate(new Date(Date.now() - 864e5), 'Europe/Stockholm', 'yyyy-MM-dd HH:mm:ss');
    return sh.getRange(n + 2 - antal, 1, antal, 4).getValues().filter(function (rad) {
      return rad[1] === FEL_VEM && String(rad[2]).indexOf('Ronnys platta: ') === 0;
    }).map(function (rad) {
      var t = rad[0] instanceof Date ? Utilities.formatDate(rad[0], 'Europe/Stockholm', 'yyyy-MM-dd HH:mm:ss') : String(rad[0]);
      return t < gransen ? '' : t + ' ' + String(rad[2]).slice(15) + (rad[3] ? ' (' + rad[3] + ')' : '');
    }).filter(String).slice(-30).join('\n').slice(0, 8000);
  } catch (e) { return 'Felkoderna gick inte att läsa: ' + e.message; }
}

/** Säger åt Savidden Hub att titta nu. Skickar inget innehåll. Svarar den inte läser den ändå fliken en gång i timmen. */
function apiRonnyFelVack(r) {
  ronnyKrav_(r);
  if (SOM_AKTIV) return false;
  try {
    return UrlFetchApp.fetch(FELRAPPORT_HUBB, { method: 'post', contentType: 'text/plain', payload: '{"action":"ronnyrapport"}', muteHttpExceptions: true }).getResponseCode() === 200;
  } catch (e) { return false; }
}

/* Vilka på familjens sida som ser aviseringen (id i fliken Anvandare). */
var FELRAPPORT_TILL = ['niklas', 'jessi'];
var FELRAPPORT_DAGAR = 14;
/* Sista sedda rapportens id per person. Delas av beta och live, precis som arket: det man sett på den ena är sett på den andra. */
function felRapportSett_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('FELRAPPORT_SETT') || '{}') || {}; } catch (e) { return {}; } }
/** De senaste rapporterna i den ordning de kom in. En rapport som väntat på internet har en gammal tid men ligger ändå sist, så sett räknas på platsen. */
function felRapportSenaste_() {
  var sh = SpreadsheetApp.openById(liveSsId_()).getSheetByName('Felrapporter'), n = sh ? sh.getLastRow() - 1 : 0, antal = Math.min(n, 50);
  if (antal < 1) return [];
  return sh.getRange(n + 2 - antal, 1, antal, FELRAPPORT_KOL.length).getValues().map(function (r) {
    return { id: String(r[0]), tid: Number(r[1]) || 0, val: String(r[2]), text: String(r[3]), beta: !!r[6] };
  }).filter(function (r) { return r.id; });
}
function felRapportPlats_(lista, id) { return lista.map(function (r) { return r.id; }).indexOf(String(id || '')); }

/** Rapporter som den inloggade inte har sett, nyast först. Provrapporter från beta-sidan syns bara på beta-sidan. till = false: fråga inte igen. */
function apiFelRapportNya(nyckel) {
  var a = anvKrav_(nyckel);
  if (FELRAPPORT_TILL.indexOf(String(a.id)) < 0) return { till: false, lista: [] };
  var alla = felRapportSenaste_(), grans = Date.now() - FELRAPPORT_DAGAR * 864e5;
  return { till: true, lista: alla.slice(felRapportPlats_(alla, felRapportSett_()[a.id]) + 1).filter(function (r) { return r.tid > grans && (BETA || !r.beta); }).reverse() };
}

/** Den inloggade har sett rapporterna till och med id. Gäller bara den personen, på alla hens enheter. */
function apiFelRapportSedd(nyckel, id) {
  var a = anvKrav_(nyckel);
  if (FELRAPPORT_TILL.indexOf(String(a.id)) < 0) return false;
  return las_(function () {
    var s = felRapportSett_(), alla = felRapportSenaste_();
    if (felRapportPlats_(alla, id) <= felRapportPlats_(alla, s[a.id])) return true;
    s[a.id] = String(id);
    PropertiesService.getScriptProperties().setProperty('FELRAPPORT_SETT', JSON.stringify(s));
    return true;
  });
}
