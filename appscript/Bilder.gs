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

function hamtaJson_(url) {
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { 'Accept': 'application/json' } });
  if (r.getResponseCode() !== 200) throw new Error('Svar ' + r.getResponseCode());
  return JSON.parse(r.getContentText());
}
function utanHtml_(s) { return String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 120); }

function commons_(q, antal) {
  var url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6' +
    '&gsrlimit=' + (antal || 8) + '&gsrsearch=' + encodeURIComponent(q + ' filetype:bitmap') +
    '&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=1280';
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
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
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
