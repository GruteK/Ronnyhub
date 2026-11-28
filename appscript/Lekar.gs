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
  // explore.org sänder många naturkameror samtidigt: servern plockar de som pågår just nu (fågelbord, björnar, örnar …)
  { namn: 'Naturkameror', ikon: '🐦', yt: '@exploreLiveNatureCams', flera: 6 },
  { namn: 'Fågelbordet i Kanada', ikon: '🐦', yt: '@CornellLabBirdCams' },
  { namn: 'Vinterfåglar i Lappland', ikon: '🐦', yt: '@WWFSuomi' },
  // Reserv: YouTubes sökning bland sändningar som pågår just nu
  { namn: 'Fågelbord (sökning)', ikon: '🐦', sok: 'bird feeder live cam', flera: 2 },
  { namn: 'Djur (sökning)', ikon: '🦌', sok: 'wildlife live cam', flera: 2 },
  // Svenska kameror: YouTube-sökning bland sändningar som pågår just nu, och rubriken måste nämna platsen (krav).
  // Finns ingen sändning just nu (t.ex. Älgvandringen, som bara sänds på våren) syns kameran helt enkelt inte.
  { namn: 'Stockholm', ikon: '🏙️', sok: 'Stockholm live webcam', flera: 1, krav: /stockholm/i },
  { namn: 'Älgvandringen', ikon: '🫎', sok: 'den stora älgvandringen live', flera: 1, krav: /älgvandring|algvandring|moose migration/i },
  { namn: 'Kolmården', ikon: '🐬', sok: 'Kolmården live', flera: 1, krav: /kolm[aå]rden/i },
  { namn: 'Gävlebocken', ikon: '🐐', sok: 'Gävlebocken live', flera: 1, krav: /gävlebock|gavlebock|gävle ?goat|gavle ?goat/i },
  { namn: 'Fjällen', ikon: '🏔️', sok: 'Sweden ski resort live webcam', flera: 1, krav: /(^|[^a-zåäö])åre([^a-zåäö]|$)|sälen|salen|fjäll|abisko|riksgr[äa]nsen|vemdalen/i },
  { namn: 'Svensk natur', ikon: '🦅', sok: 'Sverige live kamera natur', flera: 2, krav: /sverige|sweden|swedish|svensk|havsörn|fiskgjuse|uggla|räv|naturum|getterön|storforsen/i }
];
// Engelska kamerarubriker → korta svenska namn. Bara sändningar som passar någon av dessa tas med.
var KAMERA_ORD = [
  [/manatee|sea cow/i, 'Sjökor under vattnet', '🌊'], [/feeder|bird ?feed|songbird/i, 'Fågelbord', '🐦'], [/bear|brooks falls|katmai/i, 'Björnar', '🐻'], [/wolf|wolves/i, 'Vargar', '🐺'], [/eagle|osprey|hawk|falcon/i, 'Rovfåglar', '🦅'],
  [/owl/i, 'Ugglor', '🦉'], [/puppy|puppies|dog/i, 'Valpar', '🐶'], [/kitten|cat\b/i, 'Kattungar', '🐱'],
  [/watering hole|africa|safari/i, 'Vattenhål i Afrika', '🦒'], [/penguin/i, 'Pingviner', '🐧'], [/aquarium|reef|fish|jelly/i, 'Akvarium', '🐠'],
  [/horse|pony/i, 'Hästar', '🐴'], [/farm|goat|chicken|\bcows?\b/i, 'Bondgård', '🐄'], [/moose|elk|deer|wildlife|nature/i, 'Djur i naturen', '🦌']
];
// Datorns webbläsare: mobilsidan (m.youtube.com) packar datan annorlunda
var KAMERA_HUVUD = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', 'Accept-Language': 'sv-SE,sv;q=0.9,en;q=0.8' };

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

/** Sändningar som pågår just nu → [{ id, titel }], från en kanals flik "Live" (k = @kanal/UC…) eller en sökning (sok). */
function ytStrommar_(k, sok, diag) {
  var url = sok ? 'https://www.youtube.com/results?search_query=' + encodeURIComponent(sok) + '&sp=EgJAAQ%253D%253D'
    : (/^UC/.test(k) ? 'https://www.youtube.com/channel/' + k : 'https://www.youtube.com/' + k) + '/streams';
  var vem = sok ? 'sökning "' + sok + '"' : k;
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, headers: KAMERA_HUVUD });
  if (r.getResponseCode() !== 200) throw new Error(vem + ' svarade ' + r.getResponseCode());
  var html = r.getContentText(), ut = [], sett = {};
  // Mobilsidan skriver datan som '\x7b\x22…': packa upp den
  if (!/"(videoRenderer|lockupViewModel)"/.test(html) && html.indexOf('\\x22') >= 0) html = html.replace(/\\x([0-9a-fA-F]{2})/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); });
  // Sökningen filtrerar redan på "Live" (sp=EgJAAQ), så där behövs ingen live-märkning i varje träff.
  var lagg = function (id, bit, titel) {
    if (!/^[\w-]{11}$/.test(id) || sett[id] || (!sok && !/"style":"LIVE"|BADGE_STYLE_TYPE_LIVE_NOW|"LIVE"|"isLive":true/.test(bit))) return;
    sett[id] = 1; ut.push({ id: id, titel: String(titel || '').replace(/\\u0026/g, '&').replace(/\\"/g, '"') });
  };
  // Mobilsidans sökträffar (videoWithContextRenderer) har videoId längre in, inte först
  var vr = html.split(/"(?:videoRenderer|compactVideoRenderer|gridVideoRenderer|videoWithContextRenderer)":\{/);
  vr.slice(1).forEach(function (d) {
    var bit = d.slice(0, 8000), id = bit.match(/"videoId":"([\w-]{11})"/),
      t = bit.match(/"(?:title|headline)":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/) || bit.match(/"(?:title|headline)":\{"simpleText":"((?:[^"\\]|\\.)*)"/);
    if (id) lagg(id[1], bit, t && t[1]);
  });
  // Nyare sidformat (lockupViewModel)
  var lv = html.split('"lockupViewModel":{');
  lv.slice(1).forEach(function (d) {
    var bit = d.slice(0, 8000), id = bit.match(/"contentId":"([\w-]{11})"/), t = bit.match(/"title":\{"content":"((?:[^"\\]|\\.)*)"/);
    if (id) lagg(id[1], bit, t && t[1]);
  });
  if (diag) diag.push('    ' + vem + ': sidan ' + Math.round(html.length / 1024) + ' kB' + (html.indexOf('m.youtube.com') >= 0 ? ' (mobil)' : '') + ', ' + (vr.length - 1) + '+' + (lv.length - 1) + ' videor, ' + ut.length + ' live' + (/consent\.(youtube|google)/.test(html) && !ut.length ? ' (samtyckessida?)' : ''));
  if (diag && !ut.length) {
    // Ledtråd till hur sidan ser ut, så att läsningen kan rättas
    var namn = {}; (html.match(/"\w+(?:Renderer|ViewModel)":\{/g) || []).forEach(function (x) { namn[x] = (namn[x] || 0) + 1; });
    diag.push('      delar: ' + Object.keys(namn).sort(function (a, b) { return namn[b] - namn[a]; }).slice(0, 12).map(function (x) { return x.slice(1, -3) + '×' + namn[x]; }).join(', '));
    var vid = html.split('"videoId":"').length - 1, i0 = html.indexOf('"videoId":"');
    diag.push('      videoId på sidan: ' + vid + (i0 >= 0 ? ', runt första: ' + html.slice(Math.max(0, i0 - 160), i0 + 40).replace(/\s+/g, ' ') : ', början: ' + html.slice(0, 200).replace(/\s+/g, ' ')));
  }
  if (!ut.length) throw new Error(vem + ': inga sändningar just nu');
  return ut;
}

/** Ett passande svenskt namn för en sändning, eller null om den inte passar Ronny. */
function kameraNamn_(titel) {
  for (var i = 0; i < KAMERA_ORD.length; i++) if (KAMERA_ORD[i][0].test(titel)) return { namn: KAMERA_ORD[i][1], ikon: KAMERA_ORD[i][2] };
  return null;
}

/** En bildkamera: måste svara med en bild, och bilden får inte vara gammal (en död kamera visar ofta sin sista bild i åratal). */
function bildKoll_(url) {
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, headers: KAMERA_HUVUD });
  var h = r.getHeaders() || {}, typ = String(h['Content-Type'] || h['content-type'] || ''), andrad = h['Last-Modified'] || h['last-modified'];
  if (r.getResponseCode() !== 200 || !/^image\//.test(typ)) throw new Error('svarade ' + r.getResponseCode() + ' ' + typ);
  if (andrad && Date.now() - new Date(andrad).getTime() > 2 * 864e5) throw new Error('bilden är gammal (' + andrad + ')');
}

/** Kollar alla kameror och returnerar de som fungerar: [{namn, ikon, yt?: videoId, bild?: url}]. Sparas sex timmar. */
function kameror_(tvinga) {
  var c = CacheService.getScriptCache(), sparat = c.get('KAMEROR7');
  if (sparat && !tvinga) return JSON.parse(sparat);
  var inst = typeof inst_ === 'function' ? inst_() : {}, diag = [], ut = [], status = {};
  var lista = KAMEROR_STD.filter(function (k, i) { return !(inst.kameraAv || {})[i]; })
    .concat((inst.egnaKameror || []).map(function (e) { var k = kameraFranLank_(e.namn, e.url); if (k) k.ikon = '📹'; return k; }).filter(Boolean));
  lista.forEach(function (k) {
    try {
      if (k.flera) {
        var namnSett = {}, kalla = k.yt || k.sok, strommar;
        k.fran = kalla;
        try { strommar = ytStrommar_(k.yt, k.sok, diag); }
        catch (e) {
          // Reserv för en kanal: sidan /live visar kanalens huvudsändning
          if (!k.yt) throw e;
          diag.push('    ' + e.message + ' – provar ' + k.yt + '/live');
          var v0 = ytVideo_(k.yt); ut.push({ namn: k.namn, ikon: k.ikon, yt: v0, fran: kalla }); diag.push('OK  ' + k.namn + ' (' + k.yt + '/live) → ' + v0); status[kalla] = 'ok'; return;
        }
        strommar.forEach(function (st) {
          var n = k.krav ? (k.krav.test(st.titel) ? { namn: k.namn, ikon: k.ikon } : null) : kameraNamn_(st.titel);
          if (!n || ut.some(function (x) { return x.yt === st.id; }) || ut.filter(function (x) { return x.fran === kalla; }).length >= k.flera || namnSett[n.namn] >= 2) { diag.push('    hoppar över: ' + st.titel); return; }
          namnSett[n.namn] = (namnSett[n.namn] || 0) + 1;
          ut.push({ namn: n.namn, ikon: n.ikon, yt: st.id, fran: kalla }); diag.push('OK  ' + n.namn + ' (' + st.titel + ') → ' + st.id);
        });
        if (!ut.some(function (x) { return x.fran === kalla; })) throw new Error(kalla + ': ingen passande sändning just nu');
        status[kalla] = 'ok'; return;
      }
      if (k.yt) { var v = ytVideo_(k.yt); ut.push({ namn: k.namn, ikon: k.ikon || '📹', yt: v }); diag.push('OK  ' + k.namn + ' (' + k.yt + ') → ' + v); status[k.yt] = 'ok'; return; }
      bildKoll_(k.bild);
      ut.push({ namn: k.namn, ikon: k.ikon || '📹', bild: k.bild }); diag.push('OK  ' + k.namn + ' (bild) ' + k.bild); status[k.bild] = 'ok';
    } catch (e) { diag.push('FEL ' + k.namn + ': ' + e.message); status[k.yt || k.sok || k.bild] = e.message; }
  });
  // Två kameror med samma namn: skilj dem åt
  var antal = {}; ut.forEach(function (k) { antal[k.namn] = (antal[k.namn] || 0) + 1; });
  var nr = {}; ut.forEach(function (k) { if (antal[k.namn] > 1) { nr[k.namn] = (nr[k.namn] || 0) + 1; k.namn += ' ' + nr[k.namn]; } });
  ut.forEach(function (k) { delete k.fran; });
  // Hittades inget provas det igen om 20 minuter i stället för sex timmar
  var tid = ut.length ? 6 * 3600 : 1200;
  c.put('KAMEROR7', JSON.stringify(ut), tid);
  c.put('KAMERA_STATUS', JSON.stringify(status), tid);
  try {
    var text = new Date().toISOString() + '  (' + ut.length + ' kameror fungerar)\n' + diag.join('\n'), m = rhMapp_(), f = m.getFilesByName('kamera-diagnos.txt');
    if (f.hasNext()) f.next().setContent(text); else m.createFile('kamera-diagnos.txt', text, 'text/plain');
  } catch (e) {}
  return ut;
}

function apiKameror(r) {
  ronnyKrav_(r);
  if (typeof inst_ === 'function' && !inst_().kameror) return [];
  return kameror_();
}

/* ---------- Dagens fråga ----------
 * En lätt fråga om Ronnys liv varje dag. Han skriver (eller pratar in med mikrofonknappen) sitt svar,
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
/** Superadmin: tar bort svaret för en dag (raden tas bort, så Ronny kan svara igen om det är idag). */
function apiTaBortDagensSvar(nyckel, datum) {
  var jag = anvKrav_(nyckel);
  if (jag.roll !== 'admin') throw new Error('Bara admin kan ta bort svar.');
  datum = String(datum || '');
  las_(function () {
    var rad = rader_('DagensFraga', DF_KOL).filter(function (x) { return dfDatum_(x) === datum; })[0];
    if (rad) { flik_('DagensFraga', DF_KOL).deleteRow(rad._rad); logg_(jag.namn, 'tog bort Ronnys svar', datum + ' ' + rad.svar); }
  });
  return apiDagensSvar(nyckel);
}
/** Familjen: Ronnys svar, nyast först. */
function apiDagensSvar(nyckel) {
  anvKrav_(nyckel);
  return rader_('DagensFraga', DF_KOL).filter(function (x) { return String(x.svar); })
    .map(function (x) { return { datum: dfDatum_(x), fraga: String(x.fraga), svar: String(x.svar) }; })
    .sort(function (a, b) { return a.datum < b.datum ? 1 : -1; }).slice(0, 60);
}
