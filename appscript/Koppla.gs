/**
 * Koppla.gs – Ronnys Hub: koppla Ronnys platta med en kod i stället för med länken (Niklas 2026-12-27).
 *
 * Plattan (launchern, Koppling.java) visar en kod som Niklas godkänner i Savidden Hub → Mobilkontroll. Sedan skickar plattan sin
 * hemlighet hit. Det här skriptet frågar Savidden Hub om just den hemligheten är godkänd, och svarar i så fall med Ronnys nyckel.
 * Hubben får aldrig nyckeln, och ingen hemlighet delas mellan skripten. Ronnys länk (?r=…) fungerar precis som förut.
 *
 * Hubben kan också läsa PIN-koden till inställningarna på Ronnys platta, samma kod som familjens sida visar (LauncherKod.gs).
 * Svaret ges bara om hubben själv känner igen engångsvärdet i frågan, alltså när Niklas är inloggad i hubben och tittar på plattan.
 */
var KOPPLA_HUBB = 'https://script.google.com/macros/s/AKfycbwJoIuH3Q32aQP6DGPucxxz2ViX4Yui18nTqiOOaPOZIso9iizkOOxlfh-BJnA_eUd8AA/exec';
var KOPPLA_MAX = 200;   // försök i timmen, alla tillsammans

/** POST: { action: 'koppla', hemlig, beta } ger { r }, { action: 'pin', fraga, modell, beta } ger { pin, test }. Svar: { ok, data } eller { ok: false, error }. */
function doPost(e) {
  var ut;
  try {
    var text = (e && e.postData && e.postData.contents) || '', q = {};
    if (text.length > 1000) throw new Error('För stort anrop.');
    try { q = JSON.parse(text) || {}; } catch (x) { throw new Error('Ogiltigt anrop.'); }
    if (q.action === 'pin') ut = { ok: true, data: kopplaPin_(q.fraga, String(q.modell || ''), q.beta === true) };
    else if (q.action === 'koppla') {
      BETA = q.beta === true;   // som i doGet: beta kan ha en egen nyckel (Beta.gs)
      ut = { ok: true, data: { r: kopplaNyckel_(q.hemlig) } };
    } else throw new Error('Okänd åtgärd.');
  } catch (x) {
    ut = { ok: false, error: x.message };
  }
  return ContentService.createTextOutput(JSON.stringify(ut)).setMimeType(ContentService.MimeType.JSON);
}

/** Frågar Savidden Hub om en hemlighet (64 tecken) från anropet. Varje sorts fråga har ett eget tak i timmen. */
function kopplaHubb_(action, falt, hemlig) {
  hemlig = String(hemlig || '');
  if (!/^[0-9a-f]{64}$/.test(hemlig)) throw new Error('Ogiltigt anrop.');
  var c = CacheService.getScriptCache(), k = 'KOPPLA_' + action + Math.floor(Date.now() / 3600e3), n = Number(c.get(k) || 0) + 1, svar = null, fraga = { action: action };
  if (n > KOPPLA_MAX) throw new Error('För många försök. Vänta en stund.');
  c.put(k, String(n), 3700);
  fraga[falt] = hemlig;
  try {
    svar = JSON.parse(UrlFetchApp.fetch(KOPPLA_HUBB, { method: 'post', contentType: 'text/plain', muteHttpExceptions: true, payload: JSON.stringify(fraga) }).getContentText());
  } catch (x) { console.error('koppla: ' + x); }
  if (!svar || svar.ok !== true || !svar.data) throw new Error('Savidden Hub svarar inte. Försöker igen av sig själv.');
  return svar.data;
}

function kopplaNyckel_(hemlig) {
  var svar = kopplaHubb_('ronnykoppling', 'hemlig', hemlig);
  if (svar.godkand !== true) throw new Error('Koden är inte godkänd, eller godkändes för länge sedan.');
  var r = prop_('RONNY_NYCKEL');
  if (!r) throw new Error('Ronnys nyckel saknas.');
  logg_('Plattan', 'Kopplades med kod', text_(svar.modell, 60));
  return r;
}

/** PIN-koden som gäller nu på en viss platta. Koden byts varje vecka och är olika på varje platta. Läser bara.
 *  Hubben känner inte launcherns id, så plattan hittas på modellen. Finns flera av samma modell går den som kör rätt sida (beta eller
 *  live) först, sedan den som hördes av senast. Utan träff på modellen: för live samma val som familjens sida (LauncherKod.gs),
 *  alltså plattan som kör live, annars en testplatta, annars live-sidans kod. För beta inget svar, hellre det än fel kod.
 *  test = koden kommer från en platta som kör beta. */
function kopplaPin_(fraga, modell, beta) {
  if (kopplaHubb_('ronnypin', 'fraga', fraga).ja !== true) throw new Error('Inte tillåtet.');
  var plattor = [];
  launcherEnheter_().forEach(function (e) {
    var r = launcherJson_('LAUNCHER_R_' + e.k, true);
    if (r) plattor.push({ k: e.k, modell: launcherEnhetNyckel_(r.modell).toLowerCase(), beta: r.beta === true, tid: Number(r.tid) || 0 });
  });
  var sokt = launcherEnhetNyckel_(modell).toLowerCase(), lika = plattor.filter(function (p) { return p.modell === sokt; });
  if (!lika.length && beta) throw new Error('Plattan har inte hört av sig till Ronnys Hub.');
  var bast = (lika.length ? lika : plattor).sort(function (a, b) { return (a.beta === b.beta ? 0 : a.beta === beta ? -1 : 1) || b.tid - a.tid; })[0];
  var inst = bast ? launcherInstFor_(bast.k, bast.beta) : launcherSidaInst_(false);
  return { pin: String(inst.pin || '0050'), test: !!bast && bast.beta };
}
