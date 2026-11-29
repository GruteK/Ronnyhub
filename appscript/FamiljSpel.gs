/** FamiljSpel.gs – familjen spelar varandras quiz på familjesidan.
 *  Resultatet sparas i fliken "FamiljSpelat" så att skaparen (och listan) ser t.ex. "Cissi gjorde ditt quiz: 4 av 5 rätt".
 *  Det här räknas inte som Ronnys spelningar (spelad/klar på hans sida påverkas inte). */
var FSPEL_KOL = ['id', 'innehall', 'vem', 'ratt', 'antal', 'tid'];

function fspelAlla_() {
  return rader_('FamiljSpelat', FSPEL_KOL).map(function (r) {
    return { _rad: r._rad, id: String(r.id), innehall: String(r.innehall), vem: String(r.vem), ratt: Number(r.ratt) || 0, antal: Number(r.antal) || 0, tid: Number(r.tid) || 0 };
  });
}
/** { innehållsId: [{ vem, namn, ratt, antal, tid, ggr }] } – senaste resultatet per person, nyast först. */
function fspelKarta_() {
  var namn = namnKarta_(), ut = {}, per = {};
  fspelAlla_().sort(function (a, b) { return b.tid - a.tid; }).forEach(function (s) {
    var k = s.innehall + '|' + s.vem;
    if (per[k]) { per[k].ggr++; return; }
    per[k] = { vem: s.vem, namn: namn[s.vem] || '', ratt: s.ratt, antal: s.antal, tid: s.tid, ggr: 1 };
    (ut[s.innehall] = ut[s.innehall] || []).push(per[k]);
  });
  return ut;
}
function apiFamiljSpelLista(nyckel) {
  anvKrav_(nyckel);
  return fspelKarta_();
}
/** Spara ett resultat: id = quizets id, ratt = antal rätt, antal = antal frågor. */
function apiFamiljSpelat(nyckel, id, ratt, antal) {
  var jag = anvKrav_(nyckel), o = innHamta_(id);
  if (!o || o.typ !== 'quiz') throw new Error('Hittar inte quizet.');
  antal = Math.max(1, Math.min(40, Math.round(Number(antal) || 0)));
  ratt = Math.max(0, Math.min(antal, Math.round(Number(ratt) || 0)));
  return las_(function () {
    flik_('FamiljSpelat', FSPEL_KOL).appendRow([slump_(10), o.id, jag.id, ratt, antal, Date.now()]);
    if (o.skapare !== jag.id) logg_(jag.namn, 'gjorde quiz', o.titel + ' ' + ratt + '/' + antal);
    return fspelKarta_();
  });
}
