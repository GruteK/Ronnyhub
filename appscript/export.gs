/**
 * export.gs – Ronnys Hub: synk med Google Drive och publicering (samma upplägg som Service 2027)
 *
 * Mappen Min enhet/AI/Ronnyhub:
 *   Kod/     – kopia av alla skriptfiler som textfiler (export), så att Claude alltid kan läsa senaste koden
 *   Import/  – Claude lägger nya/ändrade filer här (t.ex. "Ronny.html.txt"); importen skriver in dem i skriptet
 *   Backup/  – säkerhetskopia av filerna som ersätts vid import (de 5 senaste sparas)
 *   Media/   – bilder som familjen laddar upp eller som hämtas till quizen
 *
 * Publicering: import/publicera går till BETA-sidan. Live ändras bara med "Skicka beta till live".
 * Automatisk synk (på från början): varje minut läses Import-mappen. Ändrade filer kontrolleras, gamla versionen
 * sparas i Backup, filerna skrivs in och beta publiceras. Filer med fel hoppas över (de andra går in ändå), ligger kvar
 * i Import och visas med felet under Skriptfiler tills en rättad fil kommer. Live kräver fortfarande ett eget tryck.
 * Allt detta finns på familjesidan under Admin → Skriptfiler (bara superadmin).
 *
 * FÖRSTA GÅNGEN: klistra in den här filen i skriptet, spara och kör installera() en gång.
 */

var RH_MAPP_ID = '1fgt6ZcghxHGAJW7UcxM77e1FPuyP4HbL';  // Min enhet/AI/Ronnyhub
var EXPORT_INFOFIL = '_EXPORTINFO.txt';
var BACKUP_SPARA_ANTAL = 30;            // med synk varje minut behövs fler säkerhetskopior än förut
var AUTO_IMPORT_VILA_MS_ = 30000;       // en fil ska ha legat orörd så här länge innan den synkas (så att den hunnit laddas upp klart)
var AUTO_IMPORT_MINUTER_ = 1;           // Apps Scripts minsta intervall
var SYNK_VERSION_ = '2';                // höjs när synken ska ställas om automatiskt (v2 = varje minut + publicera beta)

/* ============================== Installation ============================== */

/** Kör EN gång från redigeraren (välj installera i listan och tryck Kör). */
function installera() {
  var p = PropertiesService.getScriptProperties();
  try { var ss = SpreadsheetApp.getActiveSpreadsheet(); if (ss) p.setProperty('SS_ID', ss.getId()); } catch (e) {}
  ['Kod', 'Import', 'Backup', 'Media'].forEach(rhMapp_);
  var rapport = [];
  var nya = hamtaImportfiler_();
  rapport.push(nya.length ? importeraSkriptfiler_(nya) : 'Inga filer i Import – hoppade över importen.');
  try { rapport.push(publiceraBeta_('Första installationen ' + tidText_())); }
  catch (e) { rapport.push('Kunde inte publicera beta: ' + e.message + '\nKontrollera att Apps Script API är påslaget: https://script.google.com/home/usersettings'); }
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'autoExport') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('autoExport').timeBased().everyMinutes(5).create();
  rapport.push('Automatisk export var 5:e minut är påslagen.');
  try { sakerstallSynk_(true); rapport.push('Automatisk synk till beta varje minut är påslagen.'); } catch (e) { rapport.push('Kunde inte slå på automatisk synk: ' + e.message); }
  rapport.push('Öppna beta-länken ovan, logga in som Niklas och välj din kod. Under Admin → Skriptfiler kan du sedan skicka beta till live.');
  var t = rapport.join('\n\n');
  console.log(t);
  return t;
}

function rhMapp_(namn) {
  if (!namn) return DriveApp.getFolderById(RH_MAPP_ID);
  // Mappens id sparas, så att synken varje minut bara behöver ett anrop till Drive för att hitta mappen
  var p = PropertiesService.getScriptProperties(), nyckel = 'MAPP_' + namn, id = p.getProperty(nyckel);
  if (id) { try { var m = DriveApp.getFolderById(id); if (!m.isTrashed()) return m; } catch (e) {} }
  var bas = DriveApp.getFolderById(RH_MAPP_ID), it = bas.getFoldersByName(namn), f = null;
  while (it.hasNext() && !f) { var x = it.next(); if (!x.isTrashed()) f = x; }
  if (!f) f = bas.createFolder(namn);
  p.setProperty(nyckel, f.getId());
  return f;
}

function tidText_() { return Utilities.formatDate(new Date(), 'Europe/Stockholm', 'yyyy-MM-dd HH:mm:ss'); }
function filandelse_(typ) { return typ === 'SERVER_JS' ? '.gs' : typ === 'HTML' ? '.html' : typ === 'JSON' ? '.json' : ''; }

function skriptApi_(url, metod, data) {
  var opt = { method: metod || 'get', headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
  if (data) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(data); }
  var svar = UrlFetchApp.fetch(url, opt), kod = svar.getResponseCode();
  if (kod !== 200) throw new Error('Apps Script API svarade ' + kod + ': ' + svar.getContentText().slice(0, 400));
  return JSON.parse(svar.getContentText());
}
function skriptBas_() { return 'https://script.googleapis.com/v1/projects/' + ScriptApp.getScriptId(); }

/* ============================== Export ============================== */

function autoExport() {
  // Exporten går var 5:e minut och ser till att synken varje minut finns (t.ex. direkt efter att den här filen importerats)
  try { sakerstallSynk_(false); } catch (e) { console.error('synk: ' + e); }
  try { exporteraSkriptfiler_(false); } catch (e) { console.error('autoExport: ' + e); }
}
function exporteraNu() { var t = exporteraSkriptfiler_(true); console.log(t); return t; }

function exporteraSkriptfiler_(tvinga, harLas) {
  var las = harLas ? null : LockService.getScriptLock();
  if (las && !las.tryLock(30000)) return 'Export pågår redan – försök igen om en stund.';
  try {
    var props = PropertiesService.getScriptProperties();
    var andrad = skriptApi_(skriptBas_()).updateTime || '';
    if (!tvinga && andrad && andrad === props.getProperty('EXPORT_ANDRAD')) return 'Ingen ändring sedan senaste export.';
    var filer = skriptApi_(skriptBas_() + '/content').files || [];
    var mapp = rhMapp_('Kod'), befintliga = {}, it = mapp.getFiles();
    while (it.hasNext()) { var f = it.next(); if (!f.isTrashed()) befintliga[f.getName()] = f; }
    var lista = [];
    filer.forEach(function (fil) {
      var namn = fil.name + filandelse_(fil.type) + '.txt', text = fil.source || '';
      lista.push(namn + ' (' + text.length + ' tecken)');
      if (befintliga[namn]) {
        if (befintliga[namn].getBlob().getDataAsString('UTF-8') !== text) befintliga[namn].setContent(text);
        delete befintliga[namn];
      } else mapp.createFile(namn, text, MimeType.PLAIN_TEXT);
    });
    var info = befintliga[EXPORT_INFOFIL]; delete befintliga[EXPORT_INFOFIL];
    Object.keys(befintliga).forEach(function (n) { if (/\.txt$/.test(n)) befintliga[n].setTrashed(true); });
    var infoText = 'Ronnys Hub – export av Apps Script\nExporterad: ' + tidText_() + ' (svensk tid)\nSkriptet ändrat: ' + andrad +
      '\nSkript-id: ' + ScriptApp.getScriptId() + '\n\nFiler (' + filer.length + '):\n' + lista.join('\n') + '\n';
    if (info) info.setContent(infoText); else mapp.createFile(EXPORT_INFOFIL, infoText, MimeType.PLAIN_TEXT);
    props.setProperty('EXPORT_ANDRAD', andrad);
    return 'Exporterade ' + filer.length + ' filer till Ronnyhub/Kod.';
  } finally { if (las) las.releaseLock(); }
}

/* ============================== Import ============================== */

function hamtaImportfiler_() {
  var it = rhMapp_('Import').getFiles(), perNamn = {};
  while (it.hasNext()) {
    var f = it.next();
    if (f.isTrashed() || /^IMPORTERAD_/.test(f.getName())) continue;
    var m = f.getName().replace(/\.txt$/i, '').match(/^(.+)\.(gs|html|json)$/i);
    if (!m) continue;
    var typ = { gs: 'SERVER_JS', html: 'HTML', json: 'JSON' }[m[2].toLowerCase()];
    var k = m[1] + '|' + typ;
    if (!perNamn[k] || f.getLastUpdated() > perNamn[k].andrad) {
      var aldre = perNamn[k] ? perNamn[k].aldre.concat([perNamn[k].fil]) : [];
      perNamn[k] = { namn: m[1], typ: typ, fil: f, andrad: f.getLastUpdated(), aldre: aldre };
    } else perNamn[k].aldre.push(f);
  }
  return Object.keys(perNamn).map(function (k) { return perNamn[k]; });
}

/** Syntaxkontroll av en fil innan något ändras. Läser in texten i n.kalla. Svarar med felet, eller '' om filen är OK. */
function filKontroll_(n) {
  var namn = n.namn + filandelse_(n.typ), k, fel = '';
  var prova = function (vad, kod) { if (fel) return; try { new Function(kod); } catch (e) { if (e instanceof SyntaxError) fel = vad + ': ' + e.message; } };
  try { k = n.fil.getBlob().getDataAsString('UTF-8'); } catch (e) { return namn + ': kunde inte läsas'; }
  n.kalla = k;
  if (!String(k).trim()) return namn + ': filen är tom';
  if (n.typ === 'JSON') { try { JSON.parse(k); } catch (e) { return namn + ': ' + e.message; } return ''; }
  if (n.typ === 'SERVER_JS') { prova(namn, k); return fel; }
  var tagg = 'scr' + 'ipt';  // skrivs så för att koden ska gå att klistra in via chatten
  var re = new RegExp('<' + tagg + '(?![^>]*\\bsrc=)[^>]*>([\\s\\S]*?)</' + tagg + '>', 'gi'), m, i = 0;
  while ((m = re.exec(k))) { i++; prova(namn + ' (skript ' + i + ')', m[1].replace(/<\?[\s\S]*?\?>/g, 'null')); }
  return fel;
}
/** Syntaxkontroll av alla filer (lista med fel). */
function importKontroll_(nya) { return nya.map(filKontroll_).filter(String); }

/* ---------- Framsteg för importen (visas som en mätare på Skriptfiler-sidan) ---------- */
var STEG_ = { id: '', av: 6 };
function steg_(n, text) {
  try { CacheService.getScriptCache().put('IMPORT_STEG', JSON.stringify({ id: STEG_.id, n: n, av: STEG_.av, text: text, t: Date.now() }), 900); } catch (e) {}
}
function stegKlar_(ok, text) {
  try { CacheService.getScriptCache().put('IMPORT_STEG', JSON.stringify({ id: STEG_.id, n: STEG_.av, av: STEG_.av, text: text, klar: true, ok: ok, t: Date.now() }), 900); } catch (e) {}
}
function apiImportStatus(nyckel) {
  adminKrav_(nyckel);
  var v = CacheService.getScriptCache().get('IMPORT_STEG');
  return v ? JSON.parse(v) : null;
}

/** Vad senaste importen gjorde (läses av den automatiska synken). felPer: fil-id → felet. */
var SENASTE_IMPORT_ = { skrivna: 0, felPer: {} };

function importeraSkriptfiler_(nya) {
  var las = LockService.getScriptLock();
  SENASTE_IMPORT_ = { skrivna: 0, felPer: {} };
  steg_(1, 'Väntar på att få börja …');
  if (!las.tryLock(30000)) throw new Error('En export eller import pågår redan – försök igen om en stund.');
  try {
    steg_(1, 'Kontrollerar koden i ' + nya.length + ' fil' + (nya.length === 1 ? '' : 'er') + ' …');
    var felPer = SENASTE_IMPORT_.felPer;
    nya.forEach(function (n) { var f = filKontroll_(n); if (f) felPer[n.fil.getId()] = f; });
    steg_(2, 'Hämtar skriptets nuvarande filer …');
    var filer = skriptApi_(skriptBas_() + '/content').files || [];
    // Apps Script tillåter inte två filer med samma namn, inte ens med olika filtyp (t.ex. Platser.gs och Platser.html)
    var tagna = {};
    filer.forEach(function (f) { tagna[f.name] = f.type; });
    nya.forEach(function (n) {
      var id = n.fil.getId(), t = tagna[n.namn];
      if (felPer[id]) return;
      if (t && t !== n.typ) felPer[id] = n.namn + filandelse_(n.typ) + ': det finns redan en fil som heter ' + n.namn + filandelse_(t) +
        '. Apps Script tillåter inte två filer med samma namn, inte ens med olika filtyp – den nya filen behöver ett annat namn (t.ex. ' +
        n.namn + 'Vy' + filandelse_(n.typ) + ').';
      else tagna[n.namn] = n.typ;
    });
    var felLista = [], bra = nya.filter(function (n) { var f = felPer[n.fil.getId()]; if (f) felLista.push(f); return !f; });
    if (!bra.length) throw new Error('Inget importerades – fel i filerna: ' + felLista.join(' · '));
    // Bara filer som faktiskt är ändrade säkerhetskopieras, skrivs in och exporteras (snabbare synk)
    var lika = function (a, b) { return String(a || '').replace(/\r\n/g, '\n') === String(b || '').replace(/\r\n/g, '\n'); };
    var ersatts = [], andrade = [], tillagda = [], oforandrade = [], skrivna = [];
    bra.forEach(function (n) {
      var finns = filer.filter(function (f) { return f.name === n.namn && f.type === n.typ; })[0], namn = n.namn + filandelse_(n.typ);
      if (finns && lika(finns.source, n.kalla)) { oforandrade.push(namn); return; }
      if (finns) { ersatts.push({ name: finns.name, type: finns.type, source: finns.source }); finns.source = n.kalla; andrade.push(namn); }
      else { filer.push({ name: n.namn, type: n.typ, source: n.kalla }); tillagda.push(namn); }
      skrivna.push(n);
    });
    var backup = '';
    if (ersatts.length) { steg_(3, 'Sparar säkerhetskopia av ' + ersatts.length + ' ändrade fil' + (ersatts.length === 1 ? '' : 'er') + ' …'); backup = sparaBackup_(ersatts); }
    if (skrivna.length) {
      steg_(4, 'Skriver in ' + skrivna.length + ' fil' + (skrivna.length === 1 ? '' : 'er') + ' …');
      skriptApi_(skriptBas_() + '/content', 'put', { files: filer.map(function (f) { return { name: f.name, type: f.type, source: f.source }; }) });
      SENASTE_IMPORT_.skrivna = skrivna.length;
    }
    steg_(5, 'Städar Import-mappen …');
    // Filer med fel ligger kvar i Import, så att de syns och kan ersättas av en rättad fil
    bra.forEach(function (n) { [n.fil].concat(n.aldre).forEach(markeraImporterad_); });
    if (skrivna.length) {
      steg_(6, 'Sparar de ändrade filerna i Drive …');
      try { exporteraAndrade_(skrivna); } catch (e) { console.error('Export efter import: ' + e); }
    }
    try { CacheService.getScriptCache().remove('RH_OK'); } catch (e) {}
    return (andrade.length ? 'Ersatta: ' + andrade.join(', ') + '\n' : '') + (tillagda.length ? 'Nya: ' + tillagda.join(', ') + '\n' : '') +
      (oforandrade.length ? 'Oförändrade (hoppades över): ' + oforandrade.join(', ') + '\n' : '') +
      (felLista.length ? 'FEL – hoppades över och ligger kvar i Import:\n  ' + felLista.join('\n  ') + '\n' : '') +
      (backup ? 'Säkerhetskopia: Backup/' + backup : 'Ingen säkerhetskopia behövdes');
  } finally { las.releaseLock(); }
}

/** Efter en import: skriv bara de ändrade filerna till Kod-mappen (i stället för att gå igenom alla). */
function exporteraAndrade_(skrivna) {
  var mapp = rhMapp_('Kod');
  skrivna.forEach(function (n) {
    var namn = n.namn + filandelse_(n.typ) + '.txt', it = mapp.getFilesByName(namn), f = null;
    while (it.hasNext()) { var x = it.next(); if (!x.isTrashed()) { f = x; break; } }
    if (f) f.setContent(n.kalla); else mapp.createFile(namn, n.kalla, MimeType.PLAIN_TEXT);
  });
  try { PropertiesService.getScriptProperties().setProperty('EXPORT_ANDRAD', skriptApi_(skriptBas_()).updateTime || ''); } catch (e) {}
}

function markeraImporterad_(fil) {
  try { fil.setTrashed(true); return; } catch (e) {}
  try { fil.setName('IMPORTERAD_' + tidText_().replace(/[: ]/g, '') + '_' + fil.getName()); } catch (e) { console.error(e); }
}

function sparaBackup_(filer) {
  var bas = rhMapp_('Backup'), namn = tidText_().replace(/:/g, '.'), mapp = bas.createFolder(namn);
  filer.forEach(function (f) { mapp.createFile(f.name + filandelse_(f.type) + '.txt', f.source || '', MimeType.PLAIN_TEXT); });
  try {
    var alla = [], it = bas.getFolders();
    while (it.hasNext()) { var m = it.next(); if (!m.isTrashed()) alla.push(m); }
    alla.sort(function (a, b) { return b.getName() < a.getName() ? -1 : 1; });
    alla.slice(BACKUP_SPARA_ANTAL).forEach(function (m) { try { m.setTrashed(true); } catch (e) {} });
  } catch (e) {}
  return namn;
}

/* ---------- Automatisk synk varje minut (på från början, kan slås av i Skriptfiler) ---------- */

/** Ser till att synken går varje minut. Första gången med den här versionen (eller tvinga) slås den på och publicerar beta. */
function sakerstallSynk_(tvinga) {
  var p = PropertiesService.getScriptProperties();
  if (tvinga || p.getProperty('SYNK_V') !== SYNK_VERSION_) {
    p.setProperty('AUTO_IMPORT_PA', '1');
    p.setProperty('AUTO_IMPORT_PUBL', '1');
    startaAutoImport_();
    p.setProperty('SYNK_V', SYNK_VERSION_);
    return;
  }
  if (p.getProperty('AUTO_IMPORT_PA') === '1' && !autoImportPa_()) startaAutoImport_();
}

/** Filer som misslyckats och inte ändrats sedan dess: fil-id → { t: ändrad (ms), fel }. */
function felMinne_() {
  try { var m = JSON.parse(PropertiesService.getScriptProperties().getProperty('AUTO_IMPORT_FEL') || '{}'); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; }
  catch (e) { return {}; }   // äldre format (en textnyckel) – börja om
}
function sparaFelMinne_(m) {
  var p = PropertiesService.getScriptProperties();
  if (Object.keys(m).length) p.setProperty('AUTO_IMPORT_FEL', JSON.stringify(m)); else p.deleteProperty('AUTO_IMPORT_FEL');
}
function sparaSynk_(ok, text) {
  PropertiesService.getScriptProperties().setProperty('AUTO_IMPORT_SENAST', JSON.stringify({ t: tidText_(), ok: ok, text: String(text || '').slice(0, 1500) }));
}
/** Publicerar beta. Misslyckas det försöker synken igen om en stund (BETA_VANTAR). */
function forsokBeta_(beskrivning) {
  var p = PropertiesService.getScriptProperties();
  p.setProperty('BETA_VANTAR', '1');
  p.setProperty('BETA_FORSOK_T', String(Date.now()));
  try { return { ok: true, text: publiceraBeta_(beskrivning) }; }
  catch (e) { return { ok: false, text: 'Beta kunde inte publiceras (försöker igen om 5 minuter): ' + e.message }; }
}

function autoImport() {
  var props = PropertiesService.getScriptProperties(), nya;
  if (props.getProperty('SYNK_V') !== SYNK_VERSION_) { try { sakerstallSynk_(false); } catch (e) { console.error('synk: ' + e); } }
  // Inställningen sparas som en egenskap. Är den avslagen tar utlösaren bort sig själv (även en som sidan inte kunde se).
  var pa = props.getProperty('AUTO_IMPORT_PA');
  if (pa === null) props.setProperty('AUTO_IMPORT_PA', '1');
  else if (pa !== '1') { stoppaAutoImport_(); return; }
  try { if (typeof menyKoll_ === 'function') menyKoll_(); } catch (e) { console.error('meny: ' + e); }
  try { if (typeof rattaStartBilder_ === 'function') rattaStartBilder_(); } catch (e) { console.error('startbild: ' + e); }
  try { nya = hamtaImportfiler_(); } catch (e) { console.error('Import-mappen: ' + e); return; }   // tillfälligt Drive-fel: nästa minut igen
  var publ = props.getProperty('AUTO_IMPORT_PUBL') === '1';

  // Hoppa över filer som redan misslyckats och inte ändrats sedan dess; glöm filer som inte längre finns
  var minne = felMinne_(), kvar = {};
  nya.forEach(function (n) { var id = n.fil.getId(); if (minne[id]) kvar[id] = minne[id]; });
  if (Object.keys(kvar).length !== Object.keys(minne).length) { minne = kvar; sparaFelMinne_(minne); }
  var att = nya.filter(function (n) { var m = minne[n.fil.getId()]; return !m || m.t !== n.andrad.getTime(); });

  if (!att.length) {
    // Inget nytt. Misslyckades en beta-publicering försöker vi igen var 5:e minut.
    if (publ && props.getProperty('BETA_VANTAR') === '1' && Date.now() - Number(props.getProperty('BETA_FORSOK_T') || 0) > 5 * 60000) {
      var b = forsokBeta_('Automatisk synk (nytt försök) ' + tidText_());
      sparaSynk_(b.ok && !Object.keys(minne).length, b.text + vantarText_(minne));
      if (b.ok) logg_('Automatisk synk', 'Publicerade beta', b.text);
    }
    return;
  }
  if (Date.now() - Math.max.apply(null, att.map(function (n) { return n.andrad.getTime(); })) < AUTO_IMPORT_VILA_MS_) return;

  STEG_ = { id: 'auto', av: publ ? 7 : 6 };
  var t, ok = true;
  try { t = importeraSkriptfiler_(att); }
  catch (e) {
    if (/pågår redan/.test(e.message)) return;
    t = e.message; ok = false;
  }
  // Kom ihåg filerna med fel (de prövas igen först när de ändras)
  att.forEach(function (n) { var id = n.fil.getId(), f = SENASTE_IMPORT_.felPer[id]; if (f) minne[id] = { t: n.andrad.getTime(), fel: f }; });
  sparaFelMinne_(minne);
  if (ok && publ && SENASTE_IMPORT_.skrivna) {
    steg_(7, 'Publicerar beta …');
    var b = forsokBeta_('Automatisk synk ' + tidText_());
    t += '\n' + b.text; if (!b.ok) ok = false;
  }
  if (Object.keys(minne).length) ok = false;
  stegKlar_(ok, ok ? 'Automatisk synk klar.' : 'Automatisk synk: något gick inte – se Skriptfiler.');
  var text = t + vantarText_(minne, att);
  sparaSynk_(ok, text);
  // Loggen får en rad när något skrevs in eller ett nytt fel uppstod (inte varje minut)
  var nyttFel = !ok && (t !== String(props.getProperty('AUTO_IMPORT_LOGGAT') || '')) && (Object.keys(SENASTE_IMPORT_.felPer).length || !SENASTE_IMPORT_.skrivna && !/Oförändrade/.test(t));
  if (SENASTE_IMPORT_.skrivna || nyttFel) logg_('Automatisk synk', ok ? 'Synkade till beta' : 'Synk med fel', text);
  if (!ok) props.setProperty('AUTO_IMPORT_LOGGAT', t.slice(0, 2000)); else props.deleteProperty('AUTO_IMPORT_LOGGAT');
}
/** Text om filer som fortfarande väntar på att bli rättade (utom de som just prövades, de står redan i texten). */
function vantarText_(minne, just) {
  var prova = {}; (just || []).forEach(function (n) { prova[n.fil.getId()] = 1; });
  var l = Object.keys(minne).filter(function (id) { return !prova[id]; }).map(function (id) { return minne[id].fel; });
  return l.length ? '\nVäntar fortfarande på en rättad fil:\n  ' + l.join('\n  ') : '';
}
/** Namnen på filerna i Import, med en markering på dem som har fel. */
function importNamn_() {
  var minne = felMinne_();
  return hamtaImportfiler_().map(function (f) {
    var m = minne[f.fil.getId()], namn = f.namn + filandelse_(f.typ);
    return m && m.t === f.andrad.getTime() ? namn + ' (FEL: ' + String(m.fel).replace(/^[^:]*:\s*/, '').slice(0, 160) + ')' : namn;
  });
}
function autoImportPa_() { return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'autoImport'; }); }
function startaAutoImport_() {
  stoppaAutoImport_();
  ScriptApp.newTrigger('autoImport').timeBased().everyMinutes(AUTO_IMPORT_MINUTER_).create();
}
function stoppaAutoImport_() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'autoImport') ScriptApp.deleteTrigger(t); });
}

/* ============================== Beta och live ============================== */

function deployUrl_(dep) {
  var ut = '';
  (dep && dep.entryPoints || []).forEach(function (e) { if (e.entryPointType === 'WEB_APP' && e.webApp && e.webApp.url) ut = e.webApp.url; });
  if (!ut && dep && dep.deploymentId) ut = 'https://script.google.com/macros/s/' + dep.deploymentId + '/exec';
  return ut;
}
function deployVersion_(id) {
  try { return skriptApi_(skriptBas_() + '/deployments/' + id).deploymentConfig.versionNumber; } catch (e) { return ''; }
}

/** Ny version på BETA-adressen. Live lämnas orörd. Beta skapas första gången. */
function publiceraBeta_(beskrivning) {
  var p = PropertiesService.getScriptProperties(), sid = ScriptApp.getScriptId();
  var v = skriptApi_(skriptBas_() + '/versions', 'post', { description: 'Beta – ' + beskrivning });
  var cfg = { scriptId: sid, versionNumber: v.versionNumber, manifestFileName: 'appsscript', description: 'BETA – ' + beskrivning };
  var id = p.getProperty('BETA_DEPLOY_ID'), dep = null, ny = false;
  if (id) {
    try { dep = skriptApi_(skriptBas_() + '/deployments/' + id, 'put', { deploymentConfig: cfg }); }
    catch (e) { if (!/404|NOT_FOUND|not found/i.test(e.message)) throw e; }
  }
  if (!dep) { dep = skriptApi_(skriptBas_() + '/deployments', 'post', cfg); ny = true; }
  p.setProperty('BETA_DEPLOY_ID', dep.deploymentId);
  var url = deployUrl_(dep); if (url) p.setProperty('BETA_URL', url);
  p.deleteProperty('BETA_VANTAR');
  return 'Beta är publicerad som version ' + v.versionNumber + (ny ? ' (ny beta-adress)' : '') + '.\nBeta-sidan: ' + url + '?beta=1' +
    (v.versionNumber >= 180 && v.versionNumber % 10 === 0 ? '\nObs: skriptet har nu ' + v.versionNumber + ' versioner. Börjar publiceringen ge fel kan gamla versioner behöva raderas i redigeraren (Projekthistorik).' : '');
}

/** Lägger samma version som beta kör på LIVE-adressen (skapar live första gången). */
function publiceraLive_(beskrivning) {
  var p = PropertiesService.getScriptProperties(), sid = ScriptApp.getScriptId();
  var bid = p.getProperty('BETA_DEPLOY_ID');
  if (!bid) throw new Error('Det finns ingen beta-version än. Publicera till beta först.');
  var bv = deployVersion_(bid);
  if (!bv) throw new Error('Hittar inte beta-versionen.');
  var cfg = { scriptId: sid, versionNumber: bv, manifestFileName: 'appsscript', description: 'LIVE – ' + beskrivning };
  var lid = p.getProperty('LIVE_DEPLOY_ID'), dep = null, lv = '';
  if (lid) {
    lv = deployVersion_(lid);
    if (lv === bv) return 'Live kör redan samma version som beta (version ' + bv + ').';
    try { dep = skriptApi_(skriptBas_() + '/deployments/' + lid, 'put', { deploymentConfig: cfg }); }
    catch (e) { if (!/404|NOT_FOUND|not found/i.test(e.message)) throw e; }
  }
  var ny = false;
  if (!dep) { dep = skriptApi_(skriptBas_() + '/deployments', 'post', cfg); ny = true; }
  p.setProperty('LIVE_DEPLOY_ID', dep.deploymentId);
  var url = deployUrl_(dep); if (url) p.setProperty('LIVE_URL', url);
  p.setProperty('LIVE_SENAST', tidText_());
  return 'Live kör nu version ' + bv + (lv ? ' (tidigare ' + lv + ')' : '') + '.' +
    (ny ? '\nNy live-adress: ' + url + '\nRonnys länk finns under Admin → Användare.' : '\nAlla får den nya versionen när sidan laddas om.');
}

/* ============================== Skriptfiler på webbsidan (bara superadmin) ============================== */

function apiSkriptStatus(nyckel) {
  adminKrav_(nyckel);
  var p = PropertiesService.getScriptProperties(), info = '';
  try { var it = rhMapp_('Kod').getFilesByName(EXPORT_INFOFIL); if (it.hasNext()) info = Utilities.formatDate(it.next().getLastUpdated(), 'Europe/Stockholm', 'yyyy-MM-dd HH:mm'); } catch (e) {}
  var bid = p.getProperty('BETA_DEPLOY_ID'), lid = p.getProperty('LIVE_DEPLOY_ID'), senast = null;
  try { senast = JSON.parse(p.getProperty('AUTO_IMPORT_SENAST') || 'null'); } catch (e) {}
  return {
    exporterad: info,
    importfiler: importNamn_(),
    beta: { version: bid ? deployVersion_(bid) : '', url: p.getProperty('BETA_URL') || '' },
    live: { version: lid ? deployVersion_(lid) : '', url: p.getProperty('LIVE_URL') || '', senast: p.getProperty('LIVE_SENAST') || '' },
    autoImport: { pa: autoImportInstalld_(), publicera: p.getProperty('AUTO_IMPORT_PUBL') === '1', senast: senast }
  };
}
/** Lätt koll för toppknappen: vilka skriptfiler väntar i Import på att synkas in. */
function apiSkriptNya(nyckel) {
  adminKrav_(nyckel);
  return importNamn_();
}
function apiExportera(nyckel) { var a = adminKrav_(nyckel); var t = exporteraSkriptfiler_(true); logg_(a.namn, 'Export', t); return t; }
function apiImportera(nyckel, publicera, id) {
  var a = adminKrav_(nyckel);
  STEG_ = { id: String(id || ''), av: publicera ? 7 : 6 };
  var nya = hamtaImportfiler_();
  if (!nya.length) { stegKlar_(true, 'Inga filer att importera.'); return 'Det finns inga filer att importera i Ronnyhub/Import.'; }
  var t;
  try { t = importeraSkriptfiler_(nya); } catch (e) { stegKlar_(false, e.message); throw e; }
  var minne = felMinne_(); nya.forEach(function (n) { var id = n.fil.getId(); if (!SENASTE_IMPORT_.felPer[id]) delete minne[id]; }); sparaFelMinne_(minne);
  if (publicera) { steg_(7, 'Publicerar beta …'); try { t += '\n' + publiceraBeta_('Import ' + tidText_()); } catch (e) { t += '\nPubliceringen till beta misslyckades: ' + e.message; } }
  stegKlar_(true, 'Klart!');
  logg_(a.namn, 'Import', t);
  return t;
}
function apiPubliceraBeta(nyckel) { var a = adminKrav_(nyckel); var t = publiceraBeta_('Publicerad ' + tidText_()); logg_(a.namn, 'Publicerade beta', t); return t; }
function apiSkickaLive(nyckel) { var a = adminKrav_(nyckel); var t = publiceraLive_('Från beta ' + tidText_()); logg_(a.namn, 'Skickade beta till live', t); return t; }
/** Är automatisk import på? Egenskapen gäller; finns den inte (äldre installation) avgör utlösaren. */
function autoImportInstalld_() {
  var p = PropertiesService.getScriptProperties(), v = p.getProperty('AUTO_IMPORT_PA');
  if (v === null) { v = autoImportPa_() ? '1' : '0'; p.setProperty('AUTO_IMPORT_PA', v); }
  return v === '1';
}
function apiAutoImport(nyckel, pa, publicera) {
  var a = adminKrav_(nyckel), p = PropertiesService.getScriptProperties();
  p.setProperty('AUTO_IMPORT_PUBL', publicera ? '1' : '0');
  p.setProperty('AUTO_IMPORT_PA', pa ? '1' : '0');
  if (pa) { if (!autoImportPa_()) startaAutoImport_(); } else stoppaAutoImport_();
  logg_(a.namn, 'Automatisk import', pa ? 'på' + (publicera ? ' (publicerar beta)' : '') : 'av');
  return apiSkriptStatus(nyckel);
}
