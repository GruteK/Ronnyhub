/**
 * Meny.gs – Ronnys Hub: dagens mat på Liljegården (menugo.se).
 * Steg 1: en engångskoll som sparar hur menysidan är uppbyggd (sidan och dess skript) i Ronnyhub-mappen,
 * så att den riktiga inläsningen kan byggas efter den. Körs av den automatiska importen.
 */
var MENY_URL = 'https://menugo.se/m/0381/Liljegardens_kok';

function menyKoll_() {
  var p = PropertiesService.getScriptProperties();
  if (p.getProperty('MENY_DIAG') === '1') return;
  var ut = [], hamta = function (url) {
    try {
      var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) RonnysHub' } });
      return { kod: r.getResponseCode(), typ: String(r.getHeaders()['Content-Type'] || ''), text: r.getContentText() };
    } catch (e) { return { kod: 0, typ: '', text: 'FEL: ' + e }; }
  };
  var sida = hamta(MENY_URL);
  ut.push('=== ' + MENY_URL + ' (' + sida.kod + ', ' + sida.typ + ')\n' + sida.text);
  var bas = 'https://menugo.se', adresser = [];
  var re = /<script[^>]+src=["']([^"']+)["']/gi, m;
  while ((m = re.exec(sida.text))) adresser.push(m[1]);
  var re2 = /["'`](\/?(?:api|rss|ajax|data|json)[^"'`\s]*)["'`]/gi;
  while ((m = re2.exec(sida.text))) adresser.push(m[1]);
  adresser.slice(0, 15).forEach(function (a) {
    var url = /^https?:/.test(a) ? a : bas + (a.charAt(0) === '/' ? '' : '/') + a;
    if (/googletagmanager|google-analytics|gstatic|jquery|bootstrap|cdn\./i.test(url)) { ut.push('=== (hoppar över) ' + url); return; }
    var r = hamta(url);
    ut.push('=== ' + url + ' (' + r.kod + ', ' + r.typ + ')\n' + r.text.slice(0, 150000));
  });
  rhMapp_().createFile('meny-diagnos.txt', ut.join('\n\n'), 'text/plain');
  p.setProperty('MENY_DIAG', '1');
}
