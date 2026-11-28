/**
 * Lekar.gs – Ronnys Hub: livekameror ("fönster mot världen") och dagens fråga.
 * Ordlekarna ligger helt i LekarVy.html (Apps Script tillåter inte samma namn på .gs och .html). Allt går att stänga av under Admin → Inställningar.
 */

/* ---------- Livekameror ----------
 * Två sorters kameror:
 *  - yt:   YouTube-sändning. Anges med kanalens @namn (då letar servern upp sändningen som pågår nu) eller ett video-id.
 *  - bild: en webbkamera som tar en ny bild då och då (bilden laddas om varje minut på plattan).
 * Servern provar varje kamera ett par gånger om dagen och skickar bara de som fungerar till plattan.
 * Vad som fungerade skrivs till kamera-diagnos.txt i Ronnyhub-mappen. */
var KAMEROR_STD = [
  { namn: 'Fågelbordet i Kanada', ikon: '🐦', yt: '@CornellLabBirdCams' },
  { namn: 'Vinterfåglar i Lappland', ikon: '🐦', yt: '@WWFSuomi' },
  { namn: 'Djur i naturen', ikon: '🦌', yt: '@exploreLiveNatureCams' },
  { namn: 'Grisslehamn', ikon: '⛴️', bild: 'https://images-webcams.windy.com/70/1408387570/current/full/1408387570.jpg' },
  { namn: 'Grisslehamn', ikon: '⛴️', bild: 'https://images-webcams.windy.com/94/1352787294/current/full/1352787294.jpg' }
];
var KAMERA_HUVUD = { 'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', 'Accept-Language': 'sv-SE,sv;q=0.9,en;q=0.8' };

/** Gör om en länk från inställningarna till en kamera: YouTube-länk, @kanal eller bildadress. */
function kameraFranLank_(namn, lank) {
  lank = String(lank || '').trim();
  var m;
  if ((m = lank.match(/^@[\w.-]{2,60}$/))) return { namn: namn, yt: m[0] };
  if ((m = lank.match(/youtube\.com\/(@[\w.-]{2,60})/))) return { namn: namn, yt: m[1] };
  if ((m = lank.match(/youtube\.com\/channel\/(UC[\w-]{20,30})/))) return { namn: namn, yt: m[1] };
  if ((m = lank.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/live\/)([\w-]{11})(?![\w-])/))) return { namn: namn, yt: m[1] };
  if (/^https:\/\/[^\s"'<>|]+$/.test(lank)) return { namn: namn, bild: lank };
  return null;
}

/** YouTube: hitta video-id för sändningen som pågår just nu (eller kolla att ett video-id finns och får bäddas in). */
function ytVideo_(k) {
  if (/^[\w-]{11}$/.test(k)) {
    var o = UrlFetchApp.fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + k), { muteHttpExceptions: true });
    if (o.getResponseCode() !== 200) throw new Error('video ' + k + ' svarade ' + o.getResponseCode());
    return k;
  }
  var bas = /^UC/.test(k) ? 'https://www.youtube.com/channel/' + k : 'https://www.youtube.com/' + k;
  var r = UrlFetchApp.fetch(bas + '/live', { muteHttpExceptions: true, followRedirects: true, headers: KAMERA_HUVUD });
  if (r.getResponseCode() !== 200) throw new Error(k + ' svarade ' + r.getResponseCode());
  var html = r.getContentText();
  var m = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/);
  if (!m) throw new Error(k + ': ingen sändning just nu');
  if (!/"isLive(Now|Content)?":true/.test(html)) throw new Error(k + ': videon sänds inte live');
  return m[1];
}

/** Kollar alla kameror och returnerar de som fungerar: [{namn, ikon, yt?: videoId, bild?: url}]. Sparas sex timmar. */
function kameror_(tvinga) {
  var c = CacheService.getScriptCache(), sparat = c.get('KAMEROR');
  if (sparat && !tvinga) return JSON.parse(sparat);
  var inst = typeof inst_ === 'function' ? inst_() : {}, diag = [], ut = [], status = {};
  var lista = KAMEROR_STD.filter(function (k, i) { return !(inst.kameraAv || {})[i]; })
    .concat((inst.egnaKameror || []).map(function (e) { var k = kameraFranLank_(e.namn, e.url); if (k) k.ikon = '📹'; return k; }).filter(Boolean));
  lista.forEach(function (k) {
    try {
      if (k.yt) { var v = ytVideo_(k.yt); ut.push({ namn: k.namn, ikon: k.ikon || '📹', yt: v }); diag.push('OK  ' + k.namn + ' (' + k.yt + ') → ' + v); status[k.yt] = 'ok'; return; }
      var r = UrlFetchApp.fetch(k.bild, { muteHttpExceptions: true, followRedirects: true, headers: KAMERA_HUVUD });
      var typ = String((r.getHeaders() || {})['Content-Type'] || (r.getHeaders() || {})['content-type'] || '');
      if (r.getResponseCode() !== 200 || !/^image\//.test(typ)) throw new Error('svarade ' + r.getResponseCode() + ' ' + typ);
      ut.push({ namn: k.namn, ikon: k.ikon || '📹', bild: k.bild }); diag.push('OK  ' + k.namn + ' (bild) ' + k.bild); status[k.bild] = 'ok';
    } catch (e) { diag.push('FEL ' + k.namn + ': ' + e.message); status[k.yt || k.bild] = e.message; }
  });
  // Två kameror med samma namn: skilj dem åt
  var antal = {}; ut.forEach(function (k) { antal[k.namn] = (antal[k.namn] || 0) + 1; });
  var nr = {}; ut.forEach(function (k) { if (antal[k.namn] > 1) { nr[k.namn] = (nr[k.namn] || 0) + 1; k.namn += ' ' + nr[k.namn]; } });
  c.put('KAMEROR', JSON.stringify(ut), 6 * 3600);
  c.put('KAMERA_STATUS', JSON.stringify(status), 6 * 3600);
  try {
    if (prop_('KAMERA_DIAG') !== new Date().toDateString()) {
      rhMapp_().createFile('kamera-diagnos.txt', new Date().toISOString() + '\n' + diag.join('\n'), 'text/plain');
      setProp_('KAMERA_DIAG', new Date().toDateString());
    }
  } catch (e) {}
  return ut;
}

function apiKameror(r) {
  ronnyKrav_(r);
  if (typeof inst_ === 'function' && !inst_().kameror) return [];
  return kameror_();
}

/* ---------- Dagens fråga ----------
 * En lätt fråga om Ronnys liv varje dag. Han skriver (eller pratar in med mikrofonen på tangentbordet) sitt svar,
 * och familjen läser svaren på sin sida. Fliken DagensFraga: id, datum, fraga, svar, tid. */
var DF_KOL = ['id', 'datum', 'fraga', 'svar', 'tid'];   // id = datum (rader_ hoppar över rader utan id)
var DAGENS_FRAGOR = [
  'Vad hette din första bil?', 'Vad gjorde du på somrarna när du var liten?', 'Vilken var din favoriträtt när du var barn?',
  'Vad hette din bästa kompis i skolan?', 'Vilket var ditt första jobb?', 'Var åkte du på din bästa semester?',
  'Vilken traktor tyckte du bäst om?', 'Vad är det bästa med att vara plåtslagare?', 'Vilken låt får dig på gott humör?',
  'Vad gjorde ni på julafton när du var liten?', 'Vilket djur har du tyckt mest om?', 'Vad gjorde du helst på lördagarna?',
  'Vilken hockeymatch minns du bäst?', 'Vem var din idol när du var ung?', 'Vad är det finaste stället på Väddö?',
  'Vad åt ni till midsommar?', 'Vilken är den roligaste händelsen på jobbet du minns?', 'Hur träffade du din fru?',
  'Vad hade du för leksaker som liten?', 'Vilken årstid tycker du bäst om, och varför?', 'Vad är det bästa du vet att göra en söndag?',
  'Vilken var din första cykel eller moped?', 'Vad gjorde ni i skolan på rasterna?', 'Vilket var ditt bästa fiske?',
  'Vad brukade din mamma laga för mat?', 'Vad gjorde din pappa för jobb?', 'Vilken film minns du att du såg på bio?',
  'Vilket tak är du mest stolt över att ha lagt?', 'Vad odlade ni på gården?', 'Vilken skidåkare eller skidskytt tycker du bäst om?',
  'Hur var det när Jessi och Cissi var små?', 'Vad tycker du om att titta på genom fönstret?', 'Vilket radioprogram lyssnade ni på förr?',
  'Vad är din bästa fika?', 'Vilken var den kallaste vintern du minns?', 'Vad lärde du dig av din pappa?',
  'Har du någon gång sett en älg riktigt nära?', 'Vad gjorde ni när det var nyår förr?', 'Vilka spel spelade ni förr, kort eller brädspel?',
  'Vad var det bästa med att bo i Senneby?', 'Vilket är ditt bästa minne från en båttur?', 'Vad skulle du vilja göra i sommar?'
];
function dagensFraga_(d) {
  d = d || new Date();
  var dag = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 864e5);
  var n = DAGENS_FRAGOR.length;
  return DAGENS_FRAGOR[((dag % n) + n) % n];
}
function dfDatum_(x) { var v = x.datum; return v instanceof Date ? Utilities.formatDate(v, 'Europe/Stockholm', 'yyyy-MM-dd') : String(v).replace(/^'/, ''); }
function dfIdag_() { return Utilities.formatDate(new Date(), 'Europe/Stockholm', 'yyyy-MM-dd'); }

/** Ronnys sida: dagens fråga och om han redan svarat. */
function apiDagensFraga(r) {
  ronnyKrav_(r);
  if (typeof inst_ === 'function' && !inst_().dagensFraga) return null;
  var datum = dfIdag_(), rad = rader_('DagensFraga', DF_KOL).filter(function (x) { return dfDatum_(x) === datum; })[0];
  return { datum: datum, fraga: rad ? String(rad.fraga) : dagensFraga_(new Date(datum + 'T12:00:00')), svar: rad ? String(rad.svar) : '' };
}
function apiSvaraDagensFraga(r, svar) {
  ronnyKrav_(r);
  svar = text_(svar, 1000);
  if (!svar) throw new Error('Skriv ett svar först.');
  var datum = dfIdag_(), fraga = dagensFraga_(new Date(datum + 'T12:00:00'));
  las_(function () {
    var sh = flik_('DagensFraga', DF_KOL), rad = rader_('DagensFraga', DF_KOL).filter(function (x) { return dfDatum_(x) === datum; })[0];
    var v = ['df_' + datum, "'" + datum, sakra_(fraga), sakra_(svar), Date.now()];
    if (rad) sh.getRange(rad._rad, 1, 1, DF_KOL.length).setValues([v]); else sh.appendRow(v);
  });
  logg_('Ronny', 'Svarade på dagens fråga', fraga + ' → ' + svar);
  return { datum: datum, fraga: fraga, svar: svar };
}
/** Familjen: Ronnys svar, nyast först. */
function apiDagensSvar(nyckel) {
  anvKrav_(nyckel);
  return rader_('DagensFraga', DF_KOL).filter(function (x) { return String(x.svar); })
    .map(function (x) { return { datum: dfDatum_(x), fraga: String(x.fraga), svar: String(x.svar) }; })
    .sort(function (a, b) { return a.datum < b.datum ? 1 : -1; }).slice(0, 60);
}
