/**
 * Platser.gs – Ronnys Hub: kartan med platser kopplade till Ronny (var familjen bor, Senneby, Liljegården, gamla ställen …).
 * Familjen lägger till platser själva: namn, punkt på kartan, en ikon, några ord, en bild och gärna ett inspelat röstmeddelande.
 * Bara den som gjort platsen och admin kan ändra eller ta bort den. Ronnys sida visar dem på en stor karta (OpenStreetMap, ingen nyckel).
 * Fliken "Platser" i kalkylarket: en rad per plats. Ljudet sparas i Drive (Media), som röstmeddelandena.
 */
var PLATS_KOL = ['id', 'vem', 'namn', 'lat', 'lng', 'ikon', 'text', 'bild', 'ljud', 'ljudSek', 'skapad', 'andrad', 'dold'];
var PLATS_IKONER = ['📍', '🏠', '🏡', '🛖', '🏥', '⛪', '🌲', '🌊', '⚓', '🎣', '🚜', '🔨', '🏒', '⛷️', '☕', '❤️', '⭐', '🫎'];

function platsAlla_() {
  return rader_('Platser', PLATS_KOL).map(function (r) {
    var bild = null; try { bild = r.bild ? JSON.parse(r.bild) : null; } catch (e) {}
    return { _rad: r._rad, id: String(r.id), vem: String(r.vem || ''), namn: String(r.namn || ''), lat: Number(r.lat), lng: Number(r.lng),
      ikon: String(r.ikon || '📍'), text: String(r.text || ''), bild: bild, ljud: String(r.ljud || ''), ljudSek: Number(r.ljudSek) || 0,
      skapad: Number(r.skapad) || 0, andrad: Number(r.andrad) || 0, dold: r.dold === true || String(r.dold).toUpperCase() === 'TRUE' };
  }).filter(function (p) { return p.id && isFinite(p.lat) && isFinite(p.lng); });
}
function platsUt_(p, namn, jag) {
  return { id: p.id, namn: p.namn, lat: p.lat, lng: p.lng, ikon: p.ikon, text: p.text, bild: p.bild, ljud: !!p.ljud, ljudSek: p.ljudSek,
    fran: namn[p.vem] || '', vem: p.vem, skapad: p.skapad, andrad: p.andrad, dold: p.dold, min: !!jag && (p.vem === jag.id || jag.roll === 'admin') };
}

/** Familjesidan: alla platser (alla ser allt, men bara sina egna eller admin kan ändra). */
function apiPlatser(nyckel) {
  var jag = anvKrav_(nyckel), namn = namnKarta_();
  return { lista: platsAlla_().sort(function (a, b) { return b.andrad - a.andrad; }).map(function (p) { return platsUt_(p, namn, jag); }), ikoner: PLATS_IKONER };
}

/** p = { id?, namn, lat, lng, ikon, text, bild: {id, kalla} | null, ljud: {base64, mime, sek} | 'behall' | null, dold } */
function apiPlatsSpara(nyckel, p) {
  var jag = anvKrav_(nyckel);
  p = p || {};
  var namn = text_(p.namn, 60), lat = Number(p.lat), lng = Number(p.lng);
  if (!namn) throw new Error('Skriv vad platsen heter, t.ex. "Här bor Niklas och Jessi".');
  if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (!lat && !lng)) throw new Error('Välj var platsen ligger: sök på en adress eller tryck på kartan.');
  var ikon = PLATS_IKONER.indexOf(String(p.ikon)) >= 0 ? String(p.ikon) : '📍';
  var bild = typeof rensaBild_ === 'function' ? rensaBild_(p.bild) : null;
  return las_(function () {
    var sh = flik_('Platser', PLATS_KOL), nu = Date.now(), gammal = null;
    if (p.id) {
      gammal = platsAlla_().filter(function (x) { return x.id === String(p.id); })[0];
      if (!gammal) throw new Error('Hittar inte platsen – den kan ha tagits bort.');
      if (jag.roll !== 'admin' && gammal.vem !== jag.id) throw new Error('Du kan bara ändra platser du själv har lagt in.');
    }
    var id = gammal ? gammal.id : 'p_' + slump_(10), ljud = gammal ? gammal.ljud : '', sek = gammal ? gammal.ljudSek : 0;
    if (p.ljud && p.ljud.base64) {
      if (gammal) platsTaBortLjud_(gammal);
      ljud = meddSparaLjud_(jag, id, p.ljud); sek = Math.max(1, Math.min(300, Math.round(Number(p.ljud.sek) || 0)));
    } else if (p.ljud !== 'behall' && gammal && gammal.ljud) { platsTaBortLjud_(gammal); ljud = ''; sek = 0; }
    var rad = [id, gammal ? gammal.vem : jag.id, sakra_(namn), lat, lng, ikon, sakra_(text_(p.text, 400)), bild ? JSON.stringify(bild) : '', ljud, sek || '',
      gammal ? gammal.skapad : nu, nu, !!p.dold];
    if (gammal) sh.getRange(gammal._rad, 1, 1, rad.length).setValues([rad]); else sh.appendRow(rad);
    logg_(jag.namn, (gammal ? 'Ändrade' : 'Lade till') + ' plats på kartan', namn);
    return apiPlatser(nyckel);
  });
}

function apiPlatsTaBort(nyckel, id) {
  var jag = anvKrav_(nyckel);
  return las_(function () {
    var p = platsAlla_().filter(function (x) { return x.id === String(id); })[0];
    if (!p) throw new Error('Hittar inte platsen – den kan redan ha tagits bort.');
    if (jag.roll !== 'admin' && p.vem !== jag.id) throw new Error('Du kan bara ta bort platser du själv har lagt in.');
    platsTaBortLjud_(p);
    flik_('Platser', PLATS_KOL).deleteRow(p._rad);
    logg_(jag.namn, 'Tog bort plats från kartan', p.namn);
    return apiPlatser(nyckel);
  });
}
function platsTaBortLjud_(p) { if (p && p.ljud) try { DriveApp.getFileById(p.ljud).setTrashed(true); } catch (e) { console.error('Kunde inte ta bort ljudet: ' + e); } }
function platsLjud_(id) {
  var p = platsAlla_().filter(function (x) { return x.id === String(id); })[0];
  if (!p || !p.ljud) throw new Error('Platsen har inget ljud.');
  var b = DriveApp.getFileById(p.ljud).getBlob();
  return { mime: b.getContentType(), base64: Utilities.base64Encode(b.getBytes()) };
}
function apiPlatsLjud(nyckel, id) { anvKrav_(nyckel); return platsLjud_(id); }

/* ---------- Ronnys sida ---------- */
function apiRonnyPlatser(r) {
  ronnyKrav_(r);
  var namn = namnKarta_();
  return platsAlla_().filter(function (p) { return !p.dold; }).sort(function (a, b) { return a.skapad - b.skapad; }).map(function (p) { var u = platsUt_(p, namn, null); delete u.min; delete u.vem; delete u.dold; return u; });
}
function apiRonnyPlatsLjud(r, id) { ronnyKrav_(r); return platsLjud_(id); }
