/** Besok.gs – familjens besök hos Ronny.
 *  Familjen lägger in när de kommer på sin sida. Ronnys sida visar besöken i veckokalendern under klockan (Idag)
 *  och på själva dagen som en avisering i matrutan. Fliken "Besok" i kalkylarket. */
var BESOK_KOL = ['id', 'vem', 'vilka', 'datum', 'tid', 'text', 'skapad'];

function besokYmd_(d) { return Utilities.formatDate(d, 'Europe/Stockholm', 'yyyy-MM-dd'); }
function besokAlla_() {
  return rader_('Besok', BESOK_KOL).map(function (r) {
    var d = r.datum instanceof Date ? besokYmd_(r.datum) : String(r.datum || '');
    var t = r.tid instanceof Date ? Utilities.formatDate(r.tid, 'Europe/Stockholm', 'HH:mm') : String(r.tid || '');
    return { _rad: r._rad, id: String(r.id), vem: String(r.vem), vilka: String(r.vilka || ''), datum: d, tid: t, text: String(r.text || ''), skapad: Number(r.skapad) || 0 };
  });
}
/** Besök från idag och framåt, sorterade. */
function besokKommande_() {
  var idag = besokYmd_(new Date());
  return besokAlla_().filter(function (b) { return b.datum >= idag; })
    .sort(function (a, b) { return (a.datum + (a.tid || '99')).localeCompare(b.datum + (b.tid || '99')); });
}
/** Till Ronnys sida: besöken de närmaste sju dagarna (idag och sex dagar till). */
function besokRonny_(alla) {
  var slut = besokYmd_(new Date(Date.now() + 6 * 864e5)), anv = {};
  (alla || anvAlla_()).forEach(function (a) { anv[a.id] = a; });
  return besokKommande_().filter(function (b) { return b.datum <= slut; }).map(function (b) {
    var a = anv[b.vem] || {};
    return { id: b.id, vilka: b.vilka || a.namn || '', relation: a.relation || '', datum: b.datum, tid: b.tid, text: b.text };
  });
}
function besokUt_(jag) {
  var namn = namnKarta_();
  return besokKommande_().map(function (b) {
    return { id: b.id, vilka: b.vilka || namn[b.vem] || '', fran: namn[b.vem] || '', datum: b.datum, tid: b.tid, text: b.text, min: b.vem === jag.id || jag.roll === 'admin' };
  });
}

function apiBesokLista(nyckel) {
  var jag = anvKrav_(nyckel);
  return besokUt_(jag);
}
/** Ny eller ändrad: { id?, vilka, datum: 'yyyy-mm-dd', tid: 'hh:mm' eller '', text } */
function apiBesokSpara(nyckel, b) {
  var jag = anvKrav_(nyckel);
  b = b || {};
  var datum = String(b.datum || ''), tid = String(b.tid || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) throw new Error('Välj vilken dag du kommer.');
  if (datum < besokYmd_(new Date())) throw new Error('Dagen har redan varit.');
  if (datum > besokYmd_(new Date(Date.now() + 366 * 864e5))) throw new Error('Välj en dag inom ett år.');
  if (tid && !/^\d{2}:\d{2}$/.test(tid)) throw new Error('Skriv tiden som till exempel 14:00.');
  var vilka = text_(b.vilka || jag.namn, 80), text = text_(b.text || '', 200);
  return las_(function () {
    var sh = flik_('Besok', BESOK_KOL);
    if (b.id) {
      var g = besokAlla_().filter(function (x) { return x.id === String(b.id); })[0];
      if (!g) throw new Error('Besöket finns inte längre.');
      if (g.vem !== jag.id && jag.roll !== 'admin') throw new Error('Du kan bara ändra dina egna besök.');
      sh.getRange(g._rad, 1, 1, BESOK_KOL.length).setValues([[g.id, g.vem, sakra_(vilka), "'" + datum, "'" + tid, sakra_(text), g.skapad]]);
      logg_(jag.namn, 'ändrade besök', datum + ' ' + tid + ' ' + vilka);
    } else {
      if (besokKommande_().filter(function (x) { return x.vem === jag.id; }).length >= 30) throw new Error('Du har redan 30 besök inlagda.');
      sh.appendRow([slump_(10), jag.id, sakra_(vilka), "'" + datum, "'" + tid, sakra_(text), Date.now()]);
      logg_(jag.namn, 'lade in besök', datum + ' ' + tid + ' ' + vilka);
    }
    besokStada_();
    return besokUt_(jag);
  });
}
function apiBesokTaBort(nyckel, id) {
  var jag = anvKrav_(nyckel);
  return las_(function () {
    var g = besokAlla_().filter(function (x) { return x.id === String(id); })[0];
    if (g) {
      if (g.vem !== jag.id && jag.roll !== 'admin') throw new Error('Du kan bara ta bort dina egna besök.');
      flik_('Besok', BESOK_KOL).deleteRow(g._rad);
      logg_(jag.namn, 'tog bort besök', g.datum + ' ' + g.vilka);
    }
    return besokUt_(jag);
  });
}
/** Tar bort besök som är mer än en vecka gamla (körs när någon sparar). */
function besokStada_() {
  var grans = besokYmd_(new Date(Date.now() - 7 * 864e5)), sh = flik_('Besok', BESOK_KOL);
  besokAlla_().filter(function (b) { return b.datum && b.datum < grans; }).map(function (b) { return b._rad; })
    .sort(function (a, b) { return b - a; }).forEach(function (r) { sh.deleteRow(r); });
}
