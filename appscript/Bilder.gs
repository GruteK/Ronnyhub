/**
 * Bilder.gs – Ronnys Hub: uppladdning och bildförslag från nätet
 *
 * Alla bilder sparas i Min enhet/AI/Ronnyhub/Media och delas "alla med länken kan visa",
 * så att surfplattan kan visa dem utan inloggning (länkarna går inte att gissa).
 * Bildförslag hämtas från Wikimedia Commons och Openverse (fria bilder, ingen API-nyckel behövs).
 */

var BILD_MAX_BYTE = 9 * 1024 * 1024;
var STOPPORD = ('vad vilken vilket vilka heter hette är var en ett det den de som man på i av och till med för har hade kallas kallades ' +
  'du han hon när hur om kan kunde ofta gärna sin sitt sina sig dig mig vi ni oss er från ut upp ner över under efter innan ' +
  'brukar brukade bra mycket lite många mest alla allt inte nej ja eller också så då nu här där vem vems varför vart samma ' +
  'gör gjorde göra får fick ska skulle vill ville finns fanns ronny din ditt dina minns kommer ihåg vid ser hos mot utan genom alltid aldrig').split(' ');

function mediaMapp_() { return rhMapp_('Media'); }

function bildDela_(fil) {
  try { fil.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { console.error('Kunde inte dela bilden: ' + e); }
}

/** Uppladdning från familjens sida. f = { namn, mime, base64 } (bilden är redan förminskad i webbläsaren). */
function apiLaddaUpp(nyckel, f) {
  var a = anvKrav_(nyckel);
  f = f || {};
  var mime = /^image\/(jpeg|png|webp|gif)$/.test(String(f.mime)) ? f.mime : 'image/jpeg';
  var bytes = Utilities.base64Decode(String(f.base64 || ''));
  if (!bytes.length) throw new Error('Bilden var tom.');
  if (bytes.length > BILD_MAX_BYTE) throw new Error('Bilden är för stor.');
  var namn = a.id + '_' + Utilities.formatDate(new Date(), 'Europe/Stockholm', 'yyyyMMdd_HHmmss') + '_' + text_(f.namn, 40).replace(/[^\wåäöÅÄÖ.-]/g, '_');
  var fil = mediaMapp_().createFile(Utilities.newBlob(bytes, mime, namn));
  fil.setDescription('Uppladdad av ' + a.namn + ' i Ronnys Hub');
  bildDela_(fil);
  return { id: fil.getId(), kalla: 'Uppladdad av ' + a.namn };
}

/** Plockar fram sökord ur fråga + svar. */
function sokord_(text) {
  var ord = String(text || '').toLowerCase().replace(/[^a-zåäöéü0-9\s-]/g, ' ').split(/\s+/)
    .filter(function (w) { return w.length > 2 && STOPPORD.indexOf(w) < 0; });
  var ut = [];
  ord.forEach(function (w) { if (ut.indexOf(w) < 0) ut.push(w); });
  return ut.slice(0, 4).join(' ');
}

// Wikimedia nekar anrop utan en egen User-Agent (Api-User-Agent läses även om Google skriver över User-Agent)
var BILD_HUVUD = { 'Accept': 'application/json', 'User-Agent': 'RonnysHub/1.0 (privat familjesida; Google Apps Script)', 'Api-User-Agent': 'RonnysHub/1.0 (privat familjesida; Google Apps Script)' };
function hamtaJson_(url) {
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: BILD_HUVUD });
  if (r.getResponseCode() !== 200) throw new Error('Svar ' + r.getResponseCode());
  return JSON.parse(r.getContentText());
}
function utanHtml_(s) { return String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 120); }

function commons_(q, antal) {
  var url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6' +
    '&gsrlimit=' + (antal || 8) + '&gsrsearch=' + encodeURIComponent(q + ' filetype:bitmap') +
    '&prop=imageinfo&iiprop=url%7Cextmetadata%7Cmime&iiurlwidth=1280';
  var d = hamtaJson_(url), sidor = (d.query && d.query.pages) || {};
  return Object.keys(sidor).map(function (k) { return sidor[k]; })
    .sort(function (a, b) { return (a.index || 0) - (b.index || 0); })
    .map(function (s) {
      var ii = (s.imageinfo || [])[0]; if (!ii || !/^image\/(jpeg|png)/.test(ii.mime || '')) return null;
      var m = ii.extmetadata || {};
      return {
        tumme: ii.thumburl || ii.url, full: ii.thumburl || ii.url,
        titel: utanHtml_((m.ObjectName || {}).value || s.title),
        kalla: 'Wikimedia Commons · ' + utanHtml_((m.Artist || {}).value || 'okänd') + ' · ' + utanHtml_((m.LicenseShortName || {}).value || '')
      };
    }).filter(Boolean);
}

function openverse_(q, antal) {
  var d = hamtaJson_('https://api.openverse.org/v1/images/?page_size=' + (antal || 8) + '&mature=false&q=' + encodeURIComponent(q));
  return (d.results || []).map(function (r) {
    return {
      tumme: r.thumbnail || r.url, full: r.url, titel: utanHtml_(r.title),
      kalla: 'Openverse · ' + utanHtml_(r.creator || 'okänd') + ' · ' + String(r.license || '').toUpperCase()
    };
  });
}

/** Försöker översätta sökorden till engelska (bildbankerna är mest på engelska). */
function engelska_(q) {
  try { return LanguageApp.translate(q, 'sv', 'en'); } catch (e) { return ''; }
}

/** Bildförslag till en fråga. text = fritt sökord eller fråga + svar. */
function apiBildForslag(nyckel, text, redanSokord) {
  anvKrav_(nyckel);
  return bildForslag_(text, redanSokord);
}
function bildForslag_(text, redanSokord) {
  var q = redanSokord ? text_(text, 80) : sokord_(text);
  if (!q) throw new Error('Skriv några ord att söka på.');
  var en = engelska_(q), ut = [], sett = {};
  var lagg = function (lista) { lista.forEach(function (b) { if (b && b.full && !sett[b.full]) { sett[b.full] = 1; ut.push(b); } }); };
  [en, q].filter(String).forEach(function (sok) {
    if (ut.length >= 8) return;
    try { lagg(commons_(sok, 8)); } catch (e) { console.error('commons: ' + e); }
    if (ut.length < 6) { try { lagg(openverse_(sok, 8)); } catch (e) { console.error('openverse: ' + e); } }
  });
  return { sokord: q, engelska: en, bilder: ut.slice(0, 9) };
}

/** Sparar en vald webbild i Media så att den finns kvar även om källan försvinner. */
function sparaWebbild_(url, kalla, vem) {
  url = String(url || '');
  if (!/^https:\/\//.test(url)) throw new Error('Ogiltig bildadress.');
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': BILD_HUVUD['User-Agent'], 'Api-User-Agent': BILD_HUVUD['Api-User-Agent'] } });
  if (r.getResponseCode() !== 200) throw new Error('Kunde inte hämta bilden (' + r.getResponseCode() + ').');
  var blob = r.getBlob(), mime = String(blob.getContentType() || '');
  if (!/^image\/(jpeg|png|webp|gif)/.test(mime)) throw new Error('Det var ingen bild.');
  if (blob.getBytes().length > BILD_MAX_BYTE) throw new Error('Bilden är för stor.');
  blob.setName('webb_' + Utilities.formatDate(new Date(), 'Europe/Stockholm', 'yyyyMMdd_HHmmss') + '_' + slump_(4) + (mime.indexOf('png') >= 0 ? '.png' : '.jpg'));
  var fil = mediaMapp_().createFile(blob);
  fil.setDescription('Hämtad till Ronnys Hub' + (vem ? ' av ' + vem : '') + '. Källa: ' + (kalla || url));
  bildDela_(fil);
  return { id: fil.getId(), kalla: text_(kalla, 200) };
}

function apiSparaWebbild(nyckel, url, kalla) {
  var a = anvKrav_(nyckel);
  return sparaWebbild_(url, kalla, a.namn);
}

/** "Jag har ingen bild": ta första bästa förslag direkt. */
function apiAutoBild(nyckel, text) {
  var a = anvKrav_(nyckel);
  var f = apiBildForslag(nyckel, text);
  for (var i = 0; i < f.bilder.length && i < 4; i++) {
    try { return sparaWebbild_(f.bilder[i].full, f.bilder[i].kalla, a.namn); } catch (e) { console.error(e); }
  }
  return null;
}

/* ============================== Automatiska bilder ==============================
 * Frågor som saknar bild får en bild från nätet (Wikimedia Commons / Openverse).
 * En bild som någon har laddat upp eller valt själv rörs aldrig – bara tomma frågor fylls i.
 * Körs av utlösaren autoBilder var 10:e minut så länge något saknar bild, sedan tar den bort sig själv.
 */
var AUTO_BILD_MAX_FORSOK = 3;

function startaAutoBilder_() {
  var finns = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'autoBilder'; });
  if (!finns) ScriptApp.newTrigger('autoBilder').timeBased().everyMinutes(10).create();
}
function stoppaAutoBilder_() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'autoBilder') ScriptApp.deleteTrigger(t); });
}
function autoBilder() {
  var r = fyllSaknadeBilder_(160000), kvarBeta = 0;
  // Utlösaren körs utan beta-läge. Beta har ett eget kalkylark (Beta.gs), så det går igenom det också,
  // annars får quiz som bara finns i beta aldrig några bilder.
  if (typeof BETA !== 'undefined' && PropertiesService.getScriptProperties().getProperty('BETA_SS_ID')) {
    try { BETA = true; kvarBeta = fyllSaknadeBilder_(160000).kvar; }
    catch (e) { console.error('autoBilder beta: ' + e); }
    finally { BETA = false; }
  }
  if (!r.kvar && !kvarBeta) stoppaAutoBilder_();
}

/** Sökord till en fråga: startquizens egna sökord, annars frågan + rätt svar. */
function autoSok_(o, f) {
  if (o.skapare === 'claude' && typeof STARTQUIZ !== 'undefined') {
    for (var i = 0; i < STARTQUIZ.length; i++) for (var j = 0; j < STARTQUIZ[i].fragor.length; j++)
      if (STARTQUIZ[i].fragor[j][0] === f.fraga && STARTQUIZ[i].fragor[j][5]) return { q: STARTQUIZ[i].fragor[j][5], fast: true };
  }
  if (f.bildSok) return { q: f.bildSok, fast: true };
  return { q: f.fraga + ' ' + ((f.svar || [])[f.ratt] || ''), fast: false };
}

function autoCommons_(text, redanSokord) {
  var q = redanSokord ? text_(text, 80) : sokord_(text), en = q ? engelska_(q) : '', ut = [];
  [en, q].filter(String).forEach(function (sok) { if (!ut.length) { try { ut = commons_(sok, 6); } catch (e) { console.error('commons: ' + e); } } });
  return ut;
}

/** Går igenom alla quiz och hämtar bild till frågor som saknar. Returnerar { klara, misslyckade, kvar }. */
function fyllSaknadeBilder_(maxMs) {
  var start = Date.now(), klara = 0, misslyckade = 0, kvar = 0;
  innAlla_().filter(function (o) { return o.typ === 'quiz'; }).forEach(function (o) {
    var nya = {};
    (o.data.fragor || []).forEach(function (f, i) {
      if (f.bild || (f.bildForsok || 0) >= AUTO_BILD_MAX_FORSOK) return;
      if (Date.now() - start > maxMs) { kvar++; return; }
      var s = autoSok_(o, f), bild = null, lista = [];
      try { lista = s.fast ? commons_(s.q, 6) : []; } catch (e) { console.error('commons: ' + e); }
      // Automatiskt tas bara bilder från Wikimedia Commons (beskrivna och sorterade). Openverse söker på lösa taggar
      // och gav fel saker (en hund till "slåtter"); den finns kvar när man väljer bild själv.
      if (!lista.length) { try { lista = autoCommons_(s.q, s.fast); } catch (e) { console.error(e); } }
      for (var k = 0; k < lista.length && k < 4 && !bild; k++) {
        try { bild = sparaWebbild_(lista[k].full, lista[k].kalla, 'Claude'); } catch (e) { console.error(e); }
      }
      if (bild) { klara++; nya[i] = { fraga: f.fraga, bild: bild }; }
      else { misslyckade++; nya[i] = { fraga: f.fraga, fel: true }; if ((f.bildForsok || 0) + 1 < AUTO_BILD_MAX_FORSOK) kvar++; }
    });
    if (!Object.keys(nya).length) return;
    // Skriv bara in i frågor som fortfarande saknar bild – någon kan ha ändrat quizet under tiden.
    las_(function () {
      var n = innHamta_(o.id); if (!n || !n.data || !n.data.fragor) return;
      Object.keys(nya).forEach(function (i) {
        var f = n.data.fragor[i], u = nya[i];
        if (!f || f.fraga !== u.fraga || f.bild) return;
        if (u.bild) { f.bild = u.bild; f.bildAuto = true; delete f.bildForsok; }
        else f.bildForsok = (f.bildForsok || 0) + 1;
      });
      innSkriv_(n);
    });
  });
  if (klara) logg_('Claude', 'Hämtade bilder från nätet till frågor som saknade bild', klara + ' st');
  return { klara: klara, misslyckade: misslyckade, kvar: kvar };
}

/* ---------- Byt ut tveksamma bilder i startquizen ----------
 * De första automatiska bilderna kom från Openverse, som söker på lösa taggar och gav fel saker (en röd Massey Ferguson
 * i stället för en grå Grålle, en hund till "slåtter"). Wikimedia Commons svarade inte då (saknad User-Agent).
 * Nu byts alla sådana bilder i Claudes quiz mot bilder från Commons – några frågor får en handplockad fil.
 * Bara automatiska bilder byts; en bild som familjen har valt rörs aldrig. Körs av den automatiska importen
 * (högst ett par minuter åt gången) tills allt är klart, sedan aldrig igen. */
var STARTBILD_V = '2';
var STARTBILD_FASTA = {
  'Vad kallades den lilla grå Fergusontraktorn?': 'Traktor, Grålle, Årsmodell 1947, Ferguson TE20, Molkom Grålledag 29 juli 2017.jpg',
  'Vilket svenskt märke byggde traktorer ihop med Volvo?': 'OLD Volvo BM 350 (3).jpg'
};
function commonsFilUrl_(fil) { return 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(fil.replace(/ /g, '_')) + '?width=1024'; }

function rattaStartBilder_(maxMs) {
  var p = PropertiesService.getScriptProperties();
  if (p.getProperty('STARTBILD_V') === STARTBILD_V) return 0;
  if (Date.now() - Number(p.getProperty('STARTBILD_T') || 0) < 8 * 60000) return 0;     // inte oftare än var 8:e minut
  p.setProperty('STARTBILD_T', String(Date.now()));
  // Svarar Commons alls? Annars: skriv en diagnosfil och försök igen senare.
  try { if (!commons_('Ferguson TE20 tractor', 2).length) throw new Error('inga träffar'); }
  catch (e) {
    try { rhMapp_().createFile('bild-diagnos.txt', 'Commons svarar inte: ' + e.message + '\n' + new Date(), 'text/plain'); } catch (e2) {}
    return 0;
  }
  var start = Date.now(), bytta = 0, kvar = 0;
  maxMs = maxMs || 150000;
  innAlla_().filter(function (o) { return o.typ === 'quiz' && o.skapare === 'claude'; }).forEach(function (o) {
    (o.data.fragor || []).forEach(function (f, i) {
      var fil = STARTBILD_FASTA[f.fraga];
      var behover = fil ? f.bildFil !== fil : (f.bildAuto && f.bild && /^Openverse/.test(f.bild.kalla || '')) || (!f.bild && (f.bildForsok || 0) > 0);
      if (!behover || (f.bild && !f.bildAuto)) return;
      if (Date.now() - start > maxMs) { kvar++; return; }
      var bild = null;
      try {
        if (fil) bild = sparaWebbild_(commonsFilUrl_(fil), 'Wikimedia Commons · ' + fil, 'Claude');
        else {
          var s = autoSok_(o, f), lista = autoCommons_(s.q, s.fast);
          for (var k = 0; k < lista.length && k < 3 && !bild; k++) { try { bild = sparaWebbild_(lista[k].full, lista[k].kalla, 'Claude'); } catch (e) { console.error(e); } }
        }
      } catch (e) { console.error('startbild: ' + e); }
      if (!bild) return;                 // ingen bättre bild hittades – den gamla får vara kvar
      las_(function () {
        var n = innHamta_(o.id), g = n && n.data && n.data.fragor && n.data.fragor[i];
        if (!g || g.fraga !== f.fraga || (g.bild && !g.bildAuto)) return;
        g.bild = bild; g.bildAuto = true; if (fil) g.bildFil = fil; delete g.bildForsok;
        innSkriv_(n); bytta++;
      });
    });
  });
  if (!kvar) p.setProperty('STARTBILD_V', STARTBILD_V);
  if (bytta) logg_('Claude', 'Bytte bilder i startquizen mot bilder från Wikimedia Commons', bytta + ' st');
  return bytta;
}
