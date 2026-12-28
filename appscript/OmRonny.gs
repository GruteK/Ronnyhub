/**
 * OmRonny.gs – Ronnys Hub: familjens svar om Ronny.
 *
 * Varje familjemedlem får ett litet frågeformulär första gången de loggar in (alla frågor är frivilliga).
 * Svaren går att ändra under Mitt konto, och admin ser allas svar. Ronnys sida använder dem,
 * t.ex. kommenterar menyn när det blir hans favoritmat.
 * Fliken OmRonny har en rad per person: id (personens id), svar (JSON {fråga: svar}), tid.
 */
var OM_KOL = ['id', 'svar', 'tid'];
var OM_MAX_MINNEN = 10;
var OM_FRAGOR = [
  { id: 'mat', text: 'Vad är Ronnys favoritmat?', tips: 't.ex. pannbiff med lök, kåldolmar, stekt strömming' },
  { id: 'efterratt', text: 'Vilken efterrätt eller fika gillar han mest?', tips: 't.ex. äppelkaka med vaniljsås, wienerbröd' },
  { id: 'ogillar', text: 'Finns det mat han inte tycker om?', tips: 't.ex. fisk, lever' },
  { id: 'djur', text: 'Vilka djur tycker han om att titta på?', tips: 't.ex. rådjur, fåglar vid fågelbordet' },
  { id: 'husdjur', text: 'Har han haft några husdjur? Vad hette de?', tips: 't.ex. hunden Ludde' },
  { id: 'musik', text: 'Vilken musik eller vilka artister gillar han?', tips: 't.ex. dansband, Evert Taube' },
  { id: 'platser', text: 'Vilka platser tycker han om eller pratar om?', tips: 't.ex. Senneby, Väddö, Grisslehamn' },
  { id: 'fordon', text: 'Bilar, traktorer eller maskiner han har haft eller gillar?', tips: 't.ex. Volvo Amazon, Grålle' },
  { id: 'intressen', text: 'Vad har han för intressen och hobbyer?', tips: 't.ex. fiske, snickra, jakt' },
  { id: 'prata', text: 'Vad tycker han om att prata om?', tips: 't.ex. jobbet som plåtslagare, gården' },
  { id: 'ovrigt', text: 'Något annat som är bra att veta om Ronny?', tips: '' }
];

function omAlla_() {
  return rader_('OmRonny', OM_KOL).map(function (o) {
    var s = {}; try { s = JSON.parse(o.svar || '{}') || {}; } catch (e) {}
    return { id: String(o.id), svar: s, tid: Number(o.tid) || 0, _rad: o._rad };
  });
}
function omFor_(id) { return omAlla_().filter(function (o) { return o.id === String(id); })[0] || null; }

/** Mina svar och frågorna. klar = har svarat eller hoppat över (då visas formuläret inte igen). */
function apiOmRonny(nyckel) {
  var a = anvKrav_(nyckel), o = omFor_(a.id);
  return { fragor: OM_FRAGOR, svar: o ? o.svar : {}, klar: !!o };
}

/** Spara mina svar (tomma svar är ok – "Hoppa över" sparar en tom rad så att formuläret inte visas igen). */
function apiSparaOmRonny(nyckel, svar) {
  var a = anvKrav_(nyckel);
  svar = svar || {};
  var ren = {};
  OM_FRAGOR.forEach(function (f) { var t = text_(svar[f.id], 400); if (t) ren[f.id] = t; });
  // Minnen med datum: på årsdagen får Ronny en pratbubbla, "Idag för 47 år sedan …"
  var minnen = (Array.isArray(svar.minnen) ? svar.minnen : []).slice(0, OM_MAX_MINNEN).map(function (m) {
    var t = text_(m && m.text, 400), d = String((m && m.datum) || '').trim();
    if (d) { try { d = fodd_(d, false); } catch (e) { throw new Error('Datumet för minnet "' + t.slice(0, 30) + '" ser inte rätt ut.'); } }
    return t ? { text: t, datum: d } : null;
  }).filter(Boolean);
  if (minnen.length) ren.minnen = minnen;
  las_(function () {
    var sh = flik_('OmRonny', OM_KOL), o = omFor_(a.id);
    var rad = [sakra_(a.id), JSON.stringify(ren), Date.now()];
    if (o) sh.getRange(o._rad, 1, 1, OM_KOL.length).setValues([rad]); else sh.appendRow(rad);
  });
  logg_(a.namn, Object.keys(ren).length ? 'Svarade på frågor om Ronny' : 'Hoppade över frågorna om Ronny', Object.keys(ren).join(', '));
  return apiOmRonny(nyckel);
}

/** Admin: allas svar, fråga för fråga. */
function apiOmRonnyAlla(nyckel) {
  adminKrav_(nyckel);
  var namn = {}; anvAlla_().forEach(function (a) { namn[a.id] = a.namn; });
  var alla = omAlla_().filter(function (o) { return namn[o.id]; });
  var lista = OM_FRAGOR.map(function (f) {
    return { fraga: f.text, svar: alla.filter(function (o) { return o.svar[f.id]; }).map(function (o) { return { namn: namn[o.id], text: o.svar[f.id] }; }) };
  });
  var minnen = [];
  alla.forEach(function (o) { (o.svar.minnen || []).forEach(function (m) { minnen.push({ namn: namn[o.id], text: (m.datum ? m.datum + ': ' : '') + m.text }); }); });
  lista.unshift({ fraga: 'Minnen med Ronny', svar: minnen });
  return { fragor: lista, svarat: alla.map(function (o) { return namn[o.id]; }) };
}

/** Alla svar på en fråga, med vem som svarade: [{id, namn, text}] */
function omSvar_(fragaId) {
  var namn = {}; anvAlla_().forEach(function (a) { namn[a.id] = a.namn; });
  return omAlla_().filter(function (o) { return o.svar[fragaId] && namn[o.id]; })
    .map(function (o) { return { id: o.id, namn: namn[o.id], text: o.svar[fragaId] }; });
}

/** Familjens minnen från formuläret till Ronnys sida: [{text, datum, fran}]. Med datum visas de på årsdagen. */
function omMinnen_(anv) {
  var namn = {}; (anv || anvAlla_()).forEach(function (a) { namn[a.id] = a.namn; });
  var ut = [];
  omAlla_().forEach(function (o) {
    if (!namn[o.id] || !Array.isArray(o.svar.minnen)) return;
    o.svar.minnen.forEach(function (m) { if (m && m.text) ut.push({ text: m.text, datum: m.datum || '', fran: namn[o.id] }); });
  });
  return ut;
}

/* ---------- Favoritmat på menyn ---------- */

/** Gör om ett ord till en enkel stam: "köttbullarna" → "köttbull", "pannbiffen" → "pannbiff". */
function matStam_(ord) {
  ord = String(ord || '').toLowerCase().replace(/[^a-zåäöéü]/g, '');
  var andelser = ['arna', 'erna', 'orna', 'ar', 'or', 'er', 'en', 'na', 'et', 'a', 'e'];
  for (var i = 0; i < andelser.length; i++) {
    var e = andelser[i];
    if (ord.length - e.length >= 4 && ord.slice(-e.length) === e) return ord.slice(0, -e.length);
  }
  return ord;
}
var MAT_SMAORD = ['med', 'och', 'samt', 'till', 'eller', 'gärna', 'hans', 'mest', 'allt', 'sås', 'lunch', 'middag', 'kvällsmat', 'potatis', 'kokt', 'stekt', 'ugnsbakad', 'hemlagad', 'serveras'];

/** Delar ett svar i rätter: "Pannbiff med lök, kåldolmar och sill" → ["pannbiff med lök", "kåldolmar", "sill"] */
function matRatter_(text) {
  return String(text || '').toLowerCase().replace(/t\.ex\.?/g, '').split(/[,;\/\n]|\s+och\s+|\s+eller\s+/)
    .map(function (s) { return s.trim(); }).filter(function (s) { return s.length >= 3; });
}

/** Stämmer en favorit med en maträtt? Alla viktiga ord i favoriten måste finnas i rätten. */
function matMatchar_(favorit, ratt) {
  var rattStam = String(ratt || '').toLowerCase().split(/[^a-zåäöéü]+/).map(matStam_).join(' ');
  var ord = favorit.split(/[^a-zåäöéü]+/).filter(function (w) { return w.length >= 3 && MAT_SMAORD.indexOf(w) < 0; }).map(matStam_);
  if (!ord.length) return false;
  return ord.every(function (w) { return rattStam.indexOf(w) >= 0; });
}

/** Kollar dagens rätter mot familjens svar om favoritmat och efterrätt. Returnerar { text, vem } eller null. */
function matKommentar_(ratter) {
  var svar = omSvar_('mat').concat(omSvar_('efterratt'));
  if (!svar.length || !ratter || !ratter.length) return null;
  var vem = [], traff = null;
  ratter.forEach(function (r) {
    svar.forEach(function (s) {
      matRatter_(s.text).forEach(function (fav) {
        if (matMatchar_(fav, r.namn)) { if (!traff) traff = r.namn; if (vem.indexOf(s.namn) < 0) vem.push(s.namn); }
      });
    });
  });
  if (!traff) return null;
  return { text: 'Oj, det är ju en av dina favoriter!', vem: vem, ratt: traff };
}

/** Markerar rätter efter familjens svar: favoritmat/efterrätt och mat han inte tycker om.
 *  Tar en lista med rättnamn och returnerar { 'Rättens namn': { fav: ['Jessi'], ogillar: ['Cissi'] } } (bara rätter med träff). */
function matMarkeringar_(namnLista) {
  var fav = omSvar_('mat').concat(omSvar_('efterratt')), ogillar = omSvar_('ogillar'), ut = {};
  var kolla = function (svar, ratt) {
    var vem = [];
    svar.forEach(function (s) { matRatter_(s.text).forEach(function (f) { if (matMatchar_(f, ratt) && vem.indexOf(s.namn) < 0) vem.push(s.namn); }); });
    return vem;
  };
  (namnLista || []).forEach(function (n) {
    // "Lunch: Fiskgratäng" – bara själva rätten jämförs, inte måltiden
    var ratt = String(n).replace(/^\s*[A-Za-zÅÄÖåäö]{3,12}\s*:\s*/, '');
    var f = kolla(fav, ratt), o = kolla(ogillar, ratt);
    if (f.length || o.length) ut[n] = { fav: f, ogillar: o };
  });
  return ut;
}
