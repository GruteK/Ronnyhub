/**
 * Launcher.gs – Ronnys Hub: Android-launchern (hemskärmsappen på Ronnys platta).
 *
 * Launchern är bara en ram runt Ronnys sida. Den frågar sidan om sina inställningar, så att superadmin kan styra den på distans:
 *  - Ronnys sida (LauncherRonny.html) anropar apiLauncher var 2:a minut och när sidan laddas. Med i anropet är en rapport från
 *    plattan (launcherns version, modell, om den är hemskärm och vilka appar som finns installerade). Svaret är inställningarna.
 *  - Superadmin ändrar inställningarna under Inställningar → Launcher (LauncherAdmin.html): vilka appar och genvägar som syns
 *    i app-lådan och i vilken ordning, Appar-knappens namn, skärmen alltid på, helskärm, och "ladda om Ronnys sida".
 *
 * Allt sparas med prop_/setProp_, så beta har egna inställningar (se Beta.gs).
 *   LAUNCHER_INST     inställningarna (JSON)
 *   LAUNCHER_RAPPORT  senaste rapporten från plattan (JSON, max ~8 kB)
 */

var LAUNCHER_STD = { knapp: true, knappNamn: 'Appar', appar: [], genvagar: [], skarmPa: true, helskarm: true, laddaOm: 0 };

function launcherJson_(k) {
  try { var v = JSON.parse(prop_(k) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; }
}

function launcherInst_() {
  var s = launcherJson_('LAUNCHER_INST') || {}, ut = {};
  Object.keys(LAUNCHER_STD).forEach(function (k) { ut[k] = s[k] !== undefined ? s[k] : LAUNCHER_STD[k]; });
  return ut;
}

/** Tvättar det superadmin skickar: bara kända fält, rimliga längder. */
function launcherTvatta_(x) {
  x = x || {};
  var txt = function (s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n); };
  var appar = [], sedda = {};
  (Array.isArray(x.appar) ? x.appar : []).forEach(function (a) {
    var pkg = txt(a && a.pkg, 150);
    if (!/^[\w.]+$/.test(pkg) || sedda[pkg] || appar.length >= 40) return;
    sedda[pkg] = 1;
    appar.push({ pkg: pkg, namn: txt(a.namn, 40) });
  });
  var genvagar = [];
  (Array.isArray(x.genvagar) ? x.genvagar : []).forEach(function (g) {
    var url = txt(g && g.url, 500);
    if (!/^https:\/\/[^\s"'<>]+$/.test(url) || genvagar.length >= 20) return;
    var farg = txt(g.farg, 7);
    genvagar.push({ namn: txt(g.namn, 40) || 'Genväg', ikon: txt(g.ikon, 8) || '🔗', url: url, farg: /^#[0-9a-f]{6}$/i.test(farg) ? farg : '' });
  });
  return {
    knapp: x.knapp !== false,
    knappNamn: txt(x.knappNamn, 24) || 'Appar',
    appar: appar,
    genvagar: genvagar,
    skarmPa: x.skarmPa !== false,
    helskarm: x.helskarm !== false,
    laddaOm: Number(launcherInst_().laddaOm) || 0
  };
}

/** Ronnys sida (i launchern) frågar efter inställningarna och lämnar plattans rapport. */
function apiLauncher(r, rapport) {
  ronnyKrav_(r);
  if (rapport && typeof rapport === 'object') {
    var txt = function (s, n) { return String(s == null ? '' : s).slice(0, n); };
    var appar = (Array.isArray(rapport.appar) ? rapport.appar : []).filter(function (a) { return a && /^[\w.]+$/.test(String(a.pkg || '')); })
      .map(function (a) { return { pkg: txt(a.pkg, 120), namn: txt(a.namn, 40), sys: !!a.sys }; });
    var ny = { version: txt(rapport.version, 20), modell: txt(rapport.modell, 60), android: txt(rapport.android, 10), hem: !!rapport.hem, appar: appar };
    // Får inte bli för stort för en property (9 kB): systemappar tas bort först, sedan klipps listan
    var json = function () { return JSON.stringify(ny); };
    if (json().length > 8000) ny.appar = appar.filter(function (a) { return !a.sys; }).concat(appar.filter(function (a) { return a.sys; }));
    while (json().length > 8000 && ny.appar.length) ny.appar.pop();
    var gammal = launcherJson_('LAUNCHER_RAPPORT') || {}, nu = Date.now();
    var andrat = JSON.stringify(Object.assign({}, gammal, { tid: 0 })) !== JSON.stringify(Object.assign({}, ny, { tid: 0 }));
    // Skrivs när något har ändrats, annars högst var 10:e minut (så att "senast kontakt" stämmer ungefär)
    if (andrat || !gammal.tid || nu - gammal.tid > 10 * 60e3) { ny.tid = nu; setProp_('LAUNCHER_RAPPORT', JSON.stringify(ny)); }
  }
  return launcherInst_();
}

/** Superadmin: inställningarna och senaste rapporten från plattan. */
function apiLauncherAdmin(nyckel) {
  superKrav_(nyckel);
  return { inst: launcherInst_(), rapport: launcherJson_('LAUNCHER_RAPPORT'), nu: Date.now() };
}

function apiLauncherSpara(nyckel, inst) {
  var a = superKrav_(nyckel);
  var x = launcherTvatta_(inst);
  setProp_('LAUNCHER_INST', JSON.stringify(x));
  try { logg_(a.namn, 'Ändrade launcherns inställningar', x.appar.length + ' appar, ' + x.genvagar.length + ' genvägar'); } catch (e) {}
  return apiLauncherAdmin(nyckel);
}

/** Superadmin: Ronnys sida på plattan laddas om nästa gång launchern frågar (inom ett par minuter). */
function apiLauncherLaddaOm(nyckel) {
  var a = superKrav_(nyckel);
  var x = launcherInst_();
  x.laddaOm = Date.now();
  setProp_('LAUNCHER_INST', JSON.stringify(x));
  try { logg_(a.namn, 'Bad launchern ladda om Ronnys sida', ''); } catch (e) {}
  return apiLauncherAdmin(nyckel);
}
