/**
 * Analys.gs – Ronnys Hub: vad Ronny använder och reagerar på, och hur länge.
 * Ronnys platta samlar händelser i en kö och skickar dem några åt gången (apiRonnyAnalys). Admin ser en sammanställning (apiAnalys).
 * Fliken "Analys" i kalkylarket: en rad per händelse. Rader äldre än ett år tas bort.
 *
 * typ:  'tid'   = Ronny var i en del av sidan (sida, detalj, sek)
 *       'oppna' = öppnade ett quiz, bildspel, spel eller liknande
 *       'tryck' = tryckte på något i landskapet (djur, flaggor, …)
 *       'reakt' = reagerade (gillade, tackade för ett meddelande, tryckte på en pratbubbla, …)
 *       'klar'  = gjorde klart ett quiz eller spel
 */
var ANALYS_KOL = ['id', 'tid', 'typ', 'sida', 'detalj', 'sek'];
var ANALYS_TYPER = ['tid', 'oppna', 'tryck', 'reakt', 'klar'];

/** Från Ronnys platta: lista = [{ t, typ, sida, detalj, sek }] (högst 300 per anrop). */
function apiRonnyAnalys(r, lista) {
  ronnyKrav_(r);
  var nu = Date.now();
  var rader = (Array.isArray(lista) ? lista : []).slice(0, 300).map(function (h) {
    h = h || {};
    var t = Number(h.t) || nu; if (t > nu + 6e4 || t < nu - 30 * 864e5) t = nu;
    var typ = ANALYS_TYPER.indexOf(h.typ) >= 0 ? h.typ : '';
    if (!typ) return null;
    return [slump_(8), t, typ, text_(h.sida || '', 40), text_(h.detalj || '', 80), Math.max(0, Math.min(4 * 3600, Math.round(Number(h.sek) || 0)))];
  }).filter(Boolean);
  if (!rader.length) return 0;
  las_(function () {
    var sh = flik_('Analys', ANALYS_KOL);
    sh.getRange(sh.getLastRow() + 1, 1, rader.length, ANALYS_KOL.length).setValues(rader);
    if (Math.random() < .02) analysStada_(sh);
  });
  return rader.length;
}

function analysStada_(sh) {
  var n = sh.getLastRow(); if (n < 2) return;
  var tider = sh.getRange(2, 2, n - 1, 1).getValues(), grans = Date.now() - 365 * 864e5, k = 0;
  while (k < tider.length && Number(tider[k][0]) < grans) k++;
  if (k) sh.deleteRows(2, k);
}

/** Sammanställning för admin. dagar = hur långt bakåt (1–365). */
function apiAnalys(nyckel, dagar) {
  adminKrav_(nyckel);
  return analysData_(dagar);
}
function analysData_(dagar) {
  dagar = Math.max(1, Math.min(365, Math.round(Number(dagar) || 30)));
  var nu = Date.now(), fran = nu - dagar * 864e5, tz = 'Europe/Stockholm';
  var rader = rader_('Analys', ANALYS_KOL).filter(function (h) { return Number(h.tid) >= fran; });
  var sidor = {}, saker = {}, tryck = {}, reakt = {}, dag = {}, timme = [], klar = {};
  for (var i = 0; i < 24; i++) timme.push({ n: 0, sek: 0 });
  var dagNyckel = function (t) { return Utilities.formatDate(new Date(t), tz, 'yyyy-MM-dd'); };
  for (var d = 0; d < Math.min(dagar, 60); d++) dag[dagNyckel(nu - d * 864e5)] = { n: 0, sek: 0 };
  var oppnat = function (o, k) { if (!k) return; var x = o[k] || (o[k] = { n: 0, sek: 0 }); x.oppnat = (x.oppnat || 0) + 1; };
  var add = function (o, k, sek) { if (!k) return; var x = o[k] || (o[k] = { n: 0, sek: 0 }); x.n++; x.sek += sek || 0; };
  rader.forEach(function (h) {
    var t = Number(h.tid), sek = Number(h.sek) || 0, sida = String(h.sida || ''), det = String(h.detalj || '');
    var tim = Number(Utilities.formatDate(new Date(t), tz, 'H')), dk = dagNyckel(t);
    if (h.typ === 'tid') {
      add(sidor, sida, sek);
      if (det) add(saker, sida + '|' + det, sek);
      timme[tim].sek += sek;
      if (dag[dk]) dag[dk].sek += sek;
    } else {
      timme[tim].n++;
      if (dag[dk]) dag[dk].n++;
      if (h.typ === 'oppna') { oppnat(sidor, sida); if (det) oppnat(saker, sida + '|' + det); }
      else if (h.typ === 'tryck') { if (sida !== 'Kartan') add(tryck, det || sida, 0); }   // kartans tryck syns under Analys → Kartan
      else if (h.typ === 'reakt') add(reakt, (sida ? sida + ': ' : '') + det, 0);
      else if (h.typ === 'klar') add(klar, sida + (det ? ' – ' + det : ''), 0);
    }
  });
  var lista = function (o, max) {
    return Object.keys(o).map(function (k) { var x = o[k]; return { namn: k, n: Math.max(0, x.n), sek: Math.round(x.sek), oppnat: x.oppnat || 0 }; })
      .sort(function (a, b) { return (b.sek - a.sek) || ((b.oppnat + b.n) - (a.oppnat + a.n)); }).slice(0, max || 30);
  };
  return {
    dagar: dagar, antal: rader.length, totalSek: rader.reduce(function (s, h) { return s + (h.typ === 'tid' ? Number(h.sek) || 0 : 0); }, 0),
    forsta: rader.length ? Number(rader[0].tid) : 0,
    sidor: lista(sidor, 40), saker: lista(saker, 40), tryck: lista(tryck, 20), reakt: lista(reakt, 20), klar: lista(klar, 20),
    timme: timme, spel: spelAnalys_(rader, dagar, nu), karta: kartaAnalys_(rader, dagar, nu),
    dag: Object.keys(dag).sort().map(function (k) { return { dag: k, n: dag[k].n, sek: Math.round(dag[k].sek) }; })
  };
}

/* ---------- Spelen: hur mycket Ronny spelar och vilka spel och slags spel han tycker om ----------
 * Bygger bara på Ronnys platta (familjens spel på familjesidan hamnar inte i analysen).
 * Ett spel räknas som "spelat" när det öppnas, tiden är hur länge spelet var framme och "klart" när en omgång spelades till slut. */
var SPEL_ANALYS = {
  fyra: ['4 i rad', 'tanka'], luffar: ['Luffarschack', 'tanka'], mahjong: ['Mahjong', 'tanka'], yatzy: ['Yatzy', 'tanka'], memory: ['Memory', 'tanka'],
  pussel: ['Pussel', 'tanka'], fia: ['Fia med knuff', 'tanka'],
  poker: ['Poker', 'kort'], solitar: ['Solitär', 'kort'], plump: ['Plump', 'kort'], vandatta: ['Vändåtta', 'kort'],
  bowling: ['Bowling', 'sikta'], lerduvor: ['Lerduvor', 'sikta'], biljard: ['Biljard', 'sikta'], dart: ['Dart', 'sikta'], skidskytte: ['Skidskytte', 'sikta'], hockey: ['Ishockey', 'sikta'],
  femfel: ['Finn fem fel', 'ord'], ordsprak: ['Ordspråk', 'ord'], hitta: ['Hitta ordet', 'ord'], gamlaord: ['Gamla ord', 'ord']
};
var SPEL_KAT = { kort: '🃏 Kortspel', tanka: '🧠 Tänka', sikta: '🎯 Sikta', ord: '🔤 Ord och bild' };
function spelAnalys_(rader, dagar, nu) {
  var tz = 'Europe/Stockholm', idAv = {}, spel = {}, kat = {}, tid = [], tidIndex = {}, speldag = {};
  Object.keys(SPEL_ANALYS).forEach(function (id) { idAv[id] = id; idAv[SPEL_ANALYS[id][0]] = id; });
  idAv['Hockeystraffar'] = 'hockey';
  // Över tid: per dag upp till 60 dagar, annars per vecka (måndag)
  var perVecka = dagar > 60, steg = perVecka ? 7 : 1, antal = Math.ceil(Math.min(dagar, 365) / steg);
  var bucket = function (t) {
    var d = new Date(t); if (perVecka) d = new Date(t - ((Number(Utilities.formatDate(d, tz, 'u')) - 1) * 864e5));
    return Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  };
  for (var i = antal - 1; i >= 0; i--) { var k = bucket(nu - i * steg * 864e5); if (!tidIndex[k]) { tidIndex[k] = { dag: k, sek: 0, n: 0 }; tid.push(tidIndex[k]); } }
  var ny = function (id) {
    return spel[id] || (spel[id] = { id: id, namn: SPEL_ANALYS[id][0], kat: SPEL_ANALYS[id][1], oppnat: 0, sek: 0, klar: 0, vann: 0, forlorade: 0, niva: {}, senast: 0 });
  };
  rader.forEach(function (h) {
    var id = idAv[String(h.sida || '')]; if (!id) return;
    var t = Number(h.tid), sek = Number(h.sek) || 0, x = ny(id), b = tidIndex[bucket(t)];
    if (h.typ === 'tid') { x.sek += sek; if (b) b.sek += sek; if (sek >= 20) speldag[Utilities.formatDate(new Date(t), tz, 'yyyy-MM-dd')] = 1; }
    else if (h.typ === 'oppna') { x.oppnat++; if (b) b.n++; x.senast = Math.max(x.senast, t); speldag[Utilities.formatDate(new Date(t), tz, 'yyyy-MM-dd')] = 1; }
    else if (h.typ === 'klar') {
      x.klar++; var d = String(h.detalj || '');
      var nv = (d.match(/^(Lätt|Mellan|Svår)/) || [])[1]; if (nv) x.niva[nv] = (x.niva[nv] || 0) + 1;
      if (/vann/.test(d)) x.vann++; else if (/förlorade/.test(d)) x.forlorade++;
    }
  });
  // Hur mycket han verkar tycka om spelet: minuter, gånger och omgångar spelade till slut
  var lista = Object.keys(spel).map(function (id) { var x = spel[id]; x.sek = Math.round(x.sek); x.poang = Math.round((x.sek / 60 + x.oppnat + 2 * x.klar) * 10) / 10; return x; })
    .filter(function (x) { return x.oppnat || x.sek || x.klar; })
    .sort(function (a, b) { return b.poang - a.poang; });
  lista.forEach(function (x) {
    var k = kat[x.kat] || (kat[x.kat] = { id: x.kat, namn: SPEL_KAT[x.kat], oppnat: 0, sek: 0, klar: 0, poang: 0, spel: 0 });
    k.oppnat += x.oppnat; k.sek += x.sek; k.klar += x.klar; k.poang += x.poang; k.spel++;
  });
  var spelade = {}; lista.forEach(function (x) { spelade[x.id] = 1; });
  return {
    sek: lista.reduce(function (s, x) { return s + x.sek; }, 0), oppnat: lista.reduce(function (s, x) { return s + x.oppnat; }, 0),
    klar: lista.reduce(function (s, x) { return s + x.klar; }, 0), vann: lista.reduce(function (s, x) { return s + x.vann; }, 0),
    forlorade: lista.reduce(function (s, x) { return s + x.forlorade; }, 0), dagar: Object.keys(speldag).length,
    lista: lista, kat: Object.keys(kat).map(function (k) { kat[k].poang = Math.round(kat[k].poang * 10) / 10; return kat[k]; }).sort(function (a, b) { return b.poang - a.poang; }),
    tid: tid, perVecka: perVecka,
    ejSpelat: Object.keys(SPEL_ANALYS).filter(function (id) { return !spelade[id]; }).map(function (id) { return SPEL_ANALYS[id][0]; })
  };
}

/* ---------- Kartan: hur ofta och hur länge Ronny tittar på kartan, vilka platser han trycker på och vilket läge han använder ----------
 * Bara Ronnys platta räknas (händelserna kommer bara därifrån). Händelser med sidan "Kartan":
 *   oppna  detalj = läget när kartan öppnades ("Karta"/"Satellit", tomt i äldre rader)
 *   tid    detalj = läget under den tiden (tomt i äldre rader = okänt läge)
 *   tryck  detalj = platsens namn, "Läge: Satellit", "Närmare: <plats>" eller "Hörde hela: <plats>"
 *   reakt  detalj = "Lyssnade: <plats>" */
function kartaAnalys_(rader, dagar, nu) {
  var tz = 'Europe/Stockholm', dagNyckel = function (t) { return Utilities.formatDate(new Date(t), tz, 'yyyy-MM-dd'); };
  var perVecka = dagar > 60, steg = perVecka ? 7 : 1, antal = Math.ceil(Math.min(dagar, 365) / steg), tid = [], tidIndex = {};
  var bucket = function (t) {
    var d = new Date(t); if (perVecka) d = new Date(t - ((Number(Utilities.formatDate(d, tz, 'u')) - 1) * 864e5));
    return Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  };
  for (var i = antal - 1; i >= 0; i--) { var k = bucket(nu - i * steg * 864e5); if (!tidIndex[k]) { tidIndex[k] = { dag: k, sek: 0, n: 0, tryck: 0, lyssnat: 0 }; tid.push(tidIndex[k]); } }
  var timme = []; for (var j = 0; j < 24; j++) timme.push({ sek: 0, n: 0 });
  var lage = { Karta: { sek: 0, oppnat: 0, byten: 0 }, Satellit: { sek: 0, oppnat: 0, byten: 0 } }, okandSek = 0;
  var platser = {}, kartdag = {}, ut = { sek: 0, oppnat: 0, tryck: 0, lyssnat: 0, hela: 0, nara: 0, byten: 0, langst: 0 };
  var plats = function (n) { return platser[n] || (platser[n] = { namn: n, tryck: 0, lyssnat: 0, hela: 0, nara: 0, senast: 0 }); };
  rader.forEach(function (h) {
    if (String(h.sida || '') !== 'Kartan') return;
    var t = Number(h.tid), sek = Number(h.sek) || 0, det = String(h.detalj || ''), b = tidIndex[bucket(t)], tim = Number(Utilities.formatDate(new Date(t), tz, 'H')), m;
    if (h.typ === 'tid') {
      ut.sek += sek; if (b) b.sek += sek; timme[tim].sek += sek;
      if (lage[det]) lage[det].sek += sek; else okandSek += sek;
      if (sek >= 10) kartdag[dagNyckel(t)] = 1;
    } else if (h.typ === 'oppna') {
      ut.oppnat++; if (b) b.n++; timme[tim].n++; kartdag[dagNyckel(t)] = 1;
      if (lage[det]) lage[det].oppnat++;
    } else if (h.typ === 'tryck') {
      if ((m = det.match(/^Läge: (Karta|Satellit)$/))) { ut.byten++; lage[m[1]].byten++; }
      else if ((m = det.match(/^Närmare: (.*)$/))) { ut.nara++; plats(m[1]).nara++; }
      else if ((m = det.match(/^Hörde hela: (.*)$/))) { ut.hela++; plats(m[1]).hela++; }
      else if (det) { ut.tryck++; if (b) b.tryck++; var p = plats(det); p.tryck++; p.senast = Math.max(p.senast, t); }
    } else if (h.typ === 'reakt' && (m = det.match(/^Lyssnade: (.*)$/))) {
      ut.lyssnat++; if (b) b.lyssnat++; var q = plats(m[1]); q.lyssnat++; q.senast = Math.max(q.senast, t);
    }
  });
  // Platserna som finns på kartan nu: vem som lagt in dem, om de har en hälsning och vilka han inte har tryckt på
  var finns = [], namn = {};
  try { namn = namnKarta_(); finns = platsAlla_().filter(function (p) { return !p.dold; }); } catch (e) {}
  var info = {}; finns.forEach(function (p) { info[p.namn] = p; });
  var lista = Object.keys(platser).map(function (n) {
    var x = platser[n], p = info[n]; x.fran = p ? namn[p.vem] || '' : ''; x.ikon = p ? p.ikon : '📍'; x.harLjud = p ? !!p.ljud : x.lyssnat > 0; x.borta = !p && n !== 'Liljegården, Örsundsbro';
    x.poang = x.tryck + 2 * x.lyssnat + x.nara; return x;
  }).filter(function (x) { return x.tryck || x.lyssnat || x.nara; }).sort(function (a, b) { return b.poang - a.poang || b.senast - a.senast; });
  var perFran = {}; lista.forEach(function (x) { if (!x.fran) return; var f = perFran[x.fran] || (perFran[x.fran] = { namn: x.fran, tryck: 0, lyssnat: 0, platser: 0 }); f.tryck += x.tryck; f.lyssnat += x.lyssnat; f.platser++; });
  return {
    sek: Math.round(ut.sek), oppnat: ut.oppnat, tryck: ut.tryck, lyssnat: ut.lyssnat, hela: ut.hela, nara: ut.nara, byten: ut.byten, dagar: Object.keys(kartdag).length,
    lage: { karta: { sek: Math.round(lage.Karta.sek), oppnat: lage.Karta.oppnat, byten: lage.Karta.byten }, satellit: { sek: Math.round(lage.Satellit.sek), oppnat: lage.Satellit.oppnat, byten: lage.Satellit.byten }, okandSek: Math.round(okandSek) },
    platser: lista.slice(0, 40), fran: Object.keys(perFran).map(function (k) { return perFran[k]; }).sort(function (a, b) { return (b.tryck + 2 * b.lyssnat) - (a.tryck + 2 * a.lyssnat); }),
    antalPlatser: finns.length,
    ejTryckt: finns.filter(function (p) { return !platser[p.namn] || !platser[p.namn].tryck; }).map(function (p) { return (p.ikon || '📍') + ' ' + p.namn; }),
    ejLyssnat: finns.filter(function (p) { return p.ljud && (!platser[p.namn] || !platser[p.namn].lyssnat); }).map(function (p) { return { namn: p.namn, fran: namn[p.vem] || '' }; }),
    tid: tid.map(function (d) { d.sek = Math.round(d.sek); return d; }), perVecka: perVecka, timme: timme.map(function (x) { return { sek: Math.round(x.sek), n: x.n }; })
  };
}

/** Admin: tömmer analysen (t.ex. efter att familjen har testat). */
function apiAnalysNollstall(nyckel) {
  var a = adminKrav_(nyckel);
  las_(function () {
    var sh = flik_('Analys', ANALYS_KOL), n = sh.getLastRow();
    if (n > 1) sh.deleteRows(2, n - 1);
  });
  try { CacheService.getScriptCache().remove('RH_TIPS'); } catch (e) {}
  logg_(a.namn, 'Nollställde analysen', '');
  return true;
}

/** Till alla i familjen: några korta tips utifrån statistiken, så att man vet vad man ska göra mer av.
 * Räknas fram med enkla regler från analysen och från hur ofta quiz/bildspel har öppnats och gillats. */
function apiFamiljTips(nyckel) {
  anvKrav_(nyckel);
  var c = CacheService.getScriptCache(), cache = c.get('RH_TIPS');
  if (cache) return JSON.parse(cache);
  var a = analysData_(30), namn = namnKarta_(), tips = [];
  var inn = innAlla_().filter(function (o) { return o.status === 'live' && !o.dold && (o.typ === 'quiz' || o.typ === 'bildspel' || o.typ === 'veckans'); });
  var gill = gillatMinne_(), poang = function (o) { return (Number(o.spelad) || 0) + 3 * ((gill[o.id] || [0])[0] || 0); };
  var aktivaDagar = a.dag.filter(function (d) { return d.n || d.sek; }).length;
  var funk = a.sidor.filter(function (x) { return x.namn && !/^(Aviseringar|Spelmenyn|Quizlistan)$/.test(x.namn) && (x.sek || x.oppnat); });
  if (aktivaDagar && funk.length) tips.push('Ronny har använt plattan ' + aktivaDagar + (aktivaDagar === 1 ? ' dag' : ' dagar') + ' den senaste månaden, mest ' + lista_(funk.slice(0, 3).map(function (x) { return x.namn.toLowerCase().replace(/^4 i rad$/, '4 i rad'); })) + '.');
  // Quizen han använder mest
  var quiz = inn.filter(function (o) { return o.typ === 'quiz' && poang(o) > 0; }).sort(function (x, y) { return poang(y) - poang(x); });
  if (quiz.length) tips.push('Quiz han öppnar mest: ' + lista_(quiz.slice(0, 3).map(function (o) { return '"' + o.titel + '"' + (o.skapare === 'claude' ? '' : ' (' + (namn[o.skapare] || '') + ')'); })) + '. Gör gärna fler i samma stil.');
  // Nivå
  var perNiva = {}, totQ = 0;
  quiz.forEach(function (o) { var n = (o.data && o.data.niva) || 0; if (!n) return; perNiva[n] = (perNiva[n] || 0) + poang(o); totQ += poang(o); });
  var nivaNamn = { 1: 'lätta', 2: 'mellansvåra', 3: 'svåra' }, bastN = Object.keys(perNiva).sort(function (x, y) { return perNiva[y] - perNiva[x]; })[0];
  if (bastN && totQ >= 4 && perNiva[bastN] / totQ >= .5) tips.push('Han väljer helst ' + nivaNamn[bastN] + ' quiz (' + Math.round(perNiva[bastN] / totQ * 100) + ' %).');
  // Familjens eller AI:s
  var fam = inn.filter(function (o) { return o.typ === 'quiz' && o.skapare !== 'claude'; }), ai = inn.filter(function (o) { return o.typ === 'quiz' && o.skapare === 'claude'; });
  var snitt = function (l) { return l.length ? l.reduce(function (s, o) { return s + poang(o); }, 0) / l.length : 0; };
  if (fam.length && ai.length && snitt(fam) > 0 && snitt(fam) >= snitt(ai) * 1.5) tips.push('Quiz från familjen används ' + (snitt(ai) ? Math.round(snitt(fam) / snitt(ai) * 10) / 10 + ' gånger' : 'mycket') + ' mer än de färdiga. Era egna betyder mest!');
  // Gillat
  var gillade = inn.filter(function (o) { return (gill[o.id] || [0])[0] > 0; }).sort(function (x, y) { return (gill[y.id][0]) - (gill[x.id][0]); });
  if (gillade.length) tips.push('Han har gett 👍 till ' + lista_(gillade.slice(0, 3).map(function (o) { return '"' + o.titel + '"'; })) + '.');
  // Bilder
  var bilder = inn.filter(function (o) { return o.typ === 'bildspel'; }), bildPoang = bilder.reduce(function (s, o) { return s + poang(o); }, 0);
  if (bilder.length && bildPoang >= 3) tips.push('Bildspelen har öppnats ' + bildPoang + ' gånger. Fler bilder från förr uppskattas säkert.');
  // Landskapet
  if (a.tryck[0] && a.tryck[0].n >= 3) tips.push('I landskapet trycker han oftast på ' + a.tryck[0].namn.toLowerCase() + '.');
  // Kartan
  var kt = a.karta;
  if (kt && kt.platser.length && kt.platser[0].tryck + kt.platser[0].lyssnat >= 3) tips.push('På kartan trycker han oftast på ' + kt.platser[0].namn + (kt.platser[0].fran ? ' (från ' + kt.platser[0].fran + ')' : '') + '.' + (kt.lyssnat ? ' Han har lyssnat på hälsningarna där ' + kt.lyssnat + (kt.lyssnat === 1 ? ' gång.' : ' gånger.') : ''));
  // Tid på dygnet
  var b = -1; a.timme.forEach(function (t, i) { if (t.sek + t.n * 30 > 0 && (b < 0 || t.sek + t.n * 30 > a.timme[b].sek + a.timme[b].n * 30)) b = i; });
  if (b >= 0 && a.antal >= 20) tips.push('Han är mest aktiv runt klockan ' + b + '–' + (b + 1) + '. Då är chansen störst att han ser ett nytt meddelande direkt.');
  var ut = { tips: tips.slice(0, 6), tid: Date.now() };
  try { c.put('RH_TIPS', JSON.stringify(ut), 1800); } catch (e) {}
  return ut;
}
function lista_(l) { return l.length <= 1 ? (l[0] || '') : l.slice(0, -1).join(', ') + ' och ' + l[l.length - 1]; }

/** Min sida: vad Ronny har gjort med det just den här personen har skapat (👍, klarade quiz, öppnat, tackat för och sett meddelanden).
 * Bygger på innehållet (spelad, 👍), meddelandena (sett) och analysen (tidpunkter). */
function apiMinaReaktioner(nyckel) {
  var a = anvKrav_(nyckel), gill = gillatMinne_(), nu = Date.now(), fran = nu - 90 * 864e5;
  var mina = innAlla_().filter(function (o) { return o.skapare === a.id; });
  var perTitel = {}, h = [];
  mina.forEach(function (o) { var t = o.typ === 'minne' ? String((o.data && o.data.text) || '').slice(0, 60) : String(o.titel || ''); if (t) perTitel[t] = o; o._klar = 0; o._senast = 0; });
  var minaPlatser = {}; try { platsAlla_().forEach(function (p) { if (p.vem === a.id) minaPlatser[p.namn] = 1; }); } catch (e) {}
  var typNamn = { quiz: 'quizet', bildspel: 'bildalbumet', veckans: 'veckans bild', minne: 'minnet' };
  var namnPa = function (o) { return o.typ === 'minne' ? 'minnet "' + text_((o.data && o.data.text) || '', 70) + '"' : typNamn[o.typ] + ' "' + o.titel + '"'; };
  rader_('Analys', ANALYS_KOL).forEach(function (r) {
    var t = Number(r.tid); if (t < fran) return;
    var typ = String(r.typ), sida = String(r.sida || ''), det = String(r.detalj || ''), o;
    if (typ === 'klar' && (o = perTitel[det])) { o._klar++; h.push({ t: t, ikon: '🏁', text: 'Ronny gjorde klart ' + namnPa(o) }); }
    else if (typ === 'oppna' && (o = perTitel[det])) { o._senast = Math.max(o._senast, t); }
    else if (typ === 'reakt') {
      var m = det.match(/^(👍 |Tryckte: )(.*)$/);
      if (m && (o = perTitel[m[2]])) h.push({ t: t, ikon: m[1] === '👍 ' ? '👍' : '💬', text: (m[1] === '👍 ' ? 'Ronny gav 👍 till ' : 'Ronny tryckte på ') + namnPa(o) });
      else if (sida === 'Meddelanden' && det === 'Tack till ' + a.namn) h.push({ t: t, ikon: '❤️', text: 'Ronny tackade för ditt meddelande' });
      else if (sida === 'Kartan' && (m = det.match(/^Lyssnade: (.*)$/)) && minaPlatser[m[1]]) h.push({ t: t, ikon: '🗺️', text: 'Ronny lyssnade på din hälsning vid "' + m[1] + '" på kartan' });
    }
  });
  meddAlla_().filter(function (m) { return m.vem === a.id && Number(m.sett) >= fran; }).forEach(function (m) {
    h.push({ t: Number(m.sett), ikon: '👀', text: 'Ronny har sett ' + (m.ljud ? 'ditt röstmeddelande' : 'ditt meddelande') + (m.text ? ' "' + text_(m.text, 60) + '"' : '') });
  });
  h.sort(function (x, y) { return y.t - x.t; });
  var saker = mina.filter(function (o) { return o.status === 'live'; }).map(function (o) {
    return { id: o.id, typ: o.typ, titel: o.typ === 'minne' ? text_((o.data && o.data.text) || '', 70) : o.titel, ikon: o.ikon, spelad: Number(o.spelad) || 0,
      gillat: (gill[o.id] || [0])[0] || 0, klar: o._klar, senast: Math.max(o._senast, (gill[o.id] || [0, 0])[1] || 0) };
  }).sort(function (x, y) { return (y.gillat * 3 + y.spelad + y.klar) - (x.gillat * 3 + x.spelad + x.klar) || y.senast - x.senast; });
  return { handelser: h.slice(0, 40), saker: saker };
}
