/** Meddelande.gs – familjen skriver en hälsning till Ronny från sin startsida (Min sida).
 *  Ronnys sida visar ett nytt meddelande som en stor avisering med texten (inget ljud, han hör dåligt).
 *  När han trycker "Tack" sparas det som läst, och familjen ser det. Sedan dyker hälsningen upp i
 *  pratbubblan och i matrutan tills den slutar gälla. Fliken "Meddelanden" i kalkylarket. */
var MEDD_KOL = ['id', 'vem', 'text', 'skapad', 'till', 'sett', 'ljud', 'ljudSek'];   // ljud = Drive-id för ett röstmeddelande
var MEDD_LJUD_MAX = 3 * 1024 * 1024;
var MEDD_MAX_DAGAR = 14;

function meddAlla_() {
  return rader_('Meddelanden', MEDD_KOL).map(function (r) {
    return { _rad: r._rad, id: String(r.id), vem: String(r.vem), text: String(r.text || ''), skapad: Number(r.skapad) || 0, till: Number(r.till) || 0, sett: Number(r.sett) || 0, ljud: String(r.ljud || ''), ljudSek: Number(r.ljudSek) || 0 };
  });
}
/** Meddelanden som fortfarande gäller, nyast först. */
function meddAktiva_() {
  var nu = Date.now();
  return meddAlla_().filter(function (m) { return m.till > nu; }).sort(function (a, b) { return b.skapad - a.skapad; });
}
/** Till Ronnys sida (apiRonny). */
function meddRonny_(anv) {
  var namn = namnKarta_(anv);
  return meddAktiva_().slice(0, 10).map(function (m) { return { id: m.id, text: m.text, fran: namn[m.vem] || '', skapad: m.skapad, sett: m.sett, ljud: !!m.ljud, ljudSek: m.ljudSek }; });
}
function meddUt_(jag) {
  var namn = namnKarta_(), grans = Date.now() - 30 * 864e5;
  return meddAlla_().filter(function (m) { return (m.vem === jag.id || jag.roll === 'admin') && m.skapad > grans; })
    .sort(function (a, b) { return b.skapad - a.skapad; }).slice(0, 30).map(function (m) {
      return { id: m.id, text: m.text, fran: namn[m.vem] || '', skapad: m.skapad, till: m.till, sett: m.sett, aktiv: m.till > Date.now(), min: m.vem === jag.id, ljud: !!m.ljud, ljudSek: m.ljudSek };
    });
}

function apiMeddLista(nyckel) {
  return meddUt_(anvKrav_(nyckel));
}
/** { text, dagar, ljud? } – dagar = hur länge hälsningen finns kvar på Ronnys sida (1–14).
 * ljud = { base64, mime, sek } – ett inspelat röstmeddelande (texten är då valfri). */
function apiMeddSkicka(nyckel, m) {
  var jag = anvKrav_(nyckel);
  m = m || {};
  var text = text_(m.text || '', 300);
  var ljud = m.ljud && m.ljud.base64 ? m.ljud : null;
  if (text.length < 2 && !ljud) throw new Error('Skriv något eller spela in ett meddelande till Ronny först.');
  var dagar = Math.max(1, Math.min(MEDD_MAX_DAGAR, Math.round(Number(m.dagar) || 3)));
  return las_(function () {
    if (meddAktiva_().filter(function (x) { return x.vem === jag.id; }).length >= 5) throw new Error('Du har redan 5 meddelanden som visas. Ta bort ett först.');
    var nu = Date.now(), id = slump_(10), ljudId = '', sek = 0;
    if (ljud) { ljudId = meddSparaLjud_(jag, id, ljud); sek = Math.max(1, Math.min(300, Math.round(Number(ljud.sek) || 0))); }
    var sh = flik_('Meddelanden', MEDD_KOL);
    if (!sh.getRange(1, 7).getValue()) sh.getRange(1, 7, 1, 2).setValues([['ljud', 'ljudSek']]).setFontWeight('bold');
    sh.appendRow([id, jag.id, sakra_(text), nu, nu + dagar * 864e5, '', ljudId, sek || '']);
    logg_(jag.namn, ljud ? 'spelade in röstmeddelande' : 'skrev meddelande', text.slice(0, 60));
    meddStada_();
    return meddUt_(jag);
  });
}
function apiMeddTaBort(nyckel, id) {
  var jag = anvKrav_(nyckel);
  return las_(function () {
    var g = meddAlla_().filter(function (x) { return x.id === String(id); })[0];
    if (g) {
      if (g.vem !== jag.id && jag.roll !== 'admin') throw new Error('Du kan bara ta bort dina egna meddelanden.');
      meddTaBortLjud_(g);
      flik_('Meddelanden', MEDD_KOL).deleteRow(g._rad);
      logg_(jag.namn, 'tog bort meddelande', g.text.slice(0, 60));
    }
    return meddUt_(jag);
  });
}
/** Ronny tryckte "Tack" – meddelandet är läst. */
function apiRonnyMeddSett(r, id) {
  ronnyKrav_(r);
  return las_(function () {
    var g = meddAlla_().filter(function (x) { return x.id === String(id); })[0];
    if (g && !g.sett) flik_('Meddelanden', MEDD_KOL).getRange(g._rad, MEDD_KOL.indexOf('sett') + 1).setValue(Date.now());
    return true;
  });
}
/** Sparar röstmeddelandet i Media-mappen och returnerar filens id. */
function meddSparaLjud_(jag, id, ljud) {
  var mime = /^audio\/(webm|ogg|mp4|mpeg|aac|wav)/.test(String(ljud.mime)) ? String(ljud.mime).split(';')[0] : 'audio/webm';
  var bytes = Utilities.base64Decode(String(ljud.base64 || ''));
  if (!bytes.length) throw new Error('Inspelningen var tom. Försök igen.');
  if (bytes.length > MEDD_LJUD_MAX) throw new Error('Inspelningen är för lång. Prata in ett kortare meddelande.');
  var ext = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/aac': 'aac', 'audio/wav': 'wav' }[mime] || 'webm';
  var fil = mediaMapp_().createFile(Utilities.newBlob(bytes, mime, 'rost_' + jag.id + '_' + Utilities.formatDate(new Date(), 'Europe/Stockholm', 'yyyyMMdd_HHmmss') + '_' + id + '.' + ext));
  fil.setDescription('Röstmeddelande till Ronny från ' + jag.namn);
  return fil.getId();
}
function meddTaBortLjud_(m) { if (m && m.ljud) try { DriveApp.getFileById(m.ljud).setTrashed(true); } catch (e) { console.error('Kunde inte ta bort ljudet: ' + e); } }
/** Ljudet till ett meddelande som { mime, base64 } (spelas upp i webbläsaren). */
function meddLjud_(id) {
  var g = meddAlla_().filter(function (x) { return x.id === String(id); })[0];
  if (!g || !g.ljud) throw new Error('Meddelandet har inget ljud.');
  var b = DriveApp.getFileById(g.ljud).getBlob();
  return { mime: b.getContentType(), base64: Utilities.base64Encode(b.getBytes()) };
}
function apiRonnyMeddLjud(r, id) { ronnyKrav_(r); return meddLjud_(id); }
function apiMeddLjud(nyckel, id) {
  var jag = anvKrav_(nyckel), g = meddAlla_().filter(function (x) { return x.id === String(id); })[0];
  if (g && g.vem !== jag.id && jag.roll !== 'admin') throw new Error('Du kan bara lyssna på dina egna röstmeddelanden.');
  return meddLjud_(id);
}

/** Tar bort meddelanden som slutade gälla för mer än 30 dagar sedan. */
function meddStada_() {
  var grans = Date.now() - 30 * 864e5, sh = flik_('Meddelanden', MEDD_KOL);
  var gamla = meddAlla_().filter(function (m) { return m.till && m.till < grans; });
  gamla.forEach(meddTaBortLjud_);
  gamla.map(function (m) { return m._rad; })
    .sort(function (a, b) { return b - a; }).forEach(function (r) { sh.deleteRow(r); });
}
