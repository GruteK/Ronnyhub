/**
 * Dag.gs – Ronnys Hub: "Idag"-rutan som öppnas när Ronny trycker på klockan.
 * Servern ger väderprognosen (Open-Meteo) och några lugna nyheter (SVT:s RSS, utan länkar).
 * Maten, födelsedagarna och minnena har Ronnys sida redan.
 */
var DAG_LAT = 59.73, DAG_LON = 17.30;     // Örsundsbro

/** Prognos för idag och imorgon: { delar: [{namn, temp, kod, regn}], idag: {min,max,kod,regn,vind,upp,ned}, imorgon: {...} } */
function dagPrognos_() {
  var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + DAG_LAT + '&longitude=' + DAG_LON +
    '&timezone=Europe%2FStockholm&wind_speed_unit=ms&forecast_days=2' +
    '&hourly=temperature_2m,weather_code,precipitation_probability' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,sunrise,sunset';
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Väder svarade ' + r.getResponseCode());
  var d = JSON.parse(r.getContentText()), h = d.hourly || {}, dy = d.daily || {};
  var dag = function (i) {
    return { datum: (dy.time || [])[i], min: Math.round(dy.temperature_2m_min[i]), max: Math.round(dy.temperature_2m_max[i]), kod: Number(dy.weather_code[i]) || 0,
      regn: Number(dy.precipitation_sum[i]) || 0, regnChans: Number((dy.precipitation_probability_max || [])[i]) || 0,
      vind: Math.round(Number(dy.wind_speed_10m_max[i]) || 0), upp: String((dy.sunrise || [])[i] || '').slice(11, 16), ned: String((dy.sunset || [])[i] || '').slice(11, 16) };
  };
  // Förmiddag, eftermiddag och kväll idag (kl 9, 14 och 19)
  var delar = [['Förmiddag', 9], ['Eftermiddag', 14], ['Kväll', 19]].map(function (x) {
    var i = (h.time || []).indexOf(String((dy.time || [])[0]) + 'T' + ('0' + x[1]).slice(-2) + ':00');
    return i < 0 ? null : { namn: x[0], timme: x[1], temp: Math.round(h.temperature_2m[i]), kod: Number(h.weather_code[i]) || 0, regnChans: Number((h.precipitation_probability || [])[i]) || 0 };
  }).filter(Boolean);
  return { delar: delar, idag: dag(0), imorgon: dag(1) };
}

/* Nyheter: bara lugna nyheter – Ronny ska inte oroa sig. Rubriker med de här orden hoppas över. */
var NYHET_UNDVIK = /död|dödad|döda\b|mord|mörda|skjut|skott|kniv|våld|krig|attack|terror|bomb|explo|olyck|omkom|krasch|brand|brinn|cancer|sjuk|smitt|pandemi|kris|hot\b|hotad|hotet|rån|stöld|gripen|gripits|häkta|åtal|dömd|döms|fängelse|polis|larm|varning|evakuer|drunkn|självmord|narkotik|kollaps|katastrof|svält|flykt|gaza|israel|ukraina|ryssland|putin|iran|skadad|skadade|allvarlig|misstänk|utreds|dödl|offer|saknad|försvunn|kidnapp|övergrepp|avliden|begravning|sorg/i;
var NYHET_KALLOR = [
  { namn: 'Uppsala', url: 'https://www.svt.se/nyheter/lokalt/uppsala/rss.xml', antal: 2 },
  { namn: 'Sverige', url: 'https://www.svt.se/nyheter/rss.xml', antal: 4 }
];
function dagNyheter_() {
  var ut = [], sett = {};
  NYHET_KALLOR.forEach(function (k) {
    try {
      var r = UrlFetchApp.fetch(k.url, { muteHttpExceptions: true, followRedirects: true });
      if (r.getResponseCode() !== 200) throw new Error('svarade ' + r.getResponseCode());
      var kanal = XmlService.parse(r.getContentText()).getRootElement().getChild('channel');
      var n = 0;
      (kanal ? kanal.getChildren('item') : []).forEach(function (it) {
        if (n >= k.antal) return;
        var titel = utanTaggar_(it.getChildText('title')), text = utanTaggar_(it.getChildText('description'));
        if (!titel || sett[titel] || NYHET_UNDVIK.test(titel + ' ' + text)) return;
        sett[titel] = 1; n++;
        ut.push({ titel: titel.slice(0, 140), text: text.slice(0, 260), omrade: k.namn });
      });
    } catch (e) { console.error('nyheter ' + k.namn + ': ' + e); }
  });
  return ut;
}
function utanTaggar_(s) {
  return String(s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
}

/** Ronnys sida: prognos och nyheter. Sparas en timme så att alla anrop delar på samma svar. */
function apiDagen(r) {
  ronnyKrav_(r);
  var c = CacheService.getScriptCache(), sparat = c.get('DAGEN');
  if (sparat) return JSON.parse(sparat);
  var ut = { prognos: null, nyheter: [], tid: Date.now() };
  try { ut.prognos = dagPrognos_(); } catch (e) { console.error('prognos: ' + e); }
  try { ut.nyheter = dagNyheter_(); } catch (e) { console.error('nyheter: ' + e); }
  if (ut.prognos || ut.nyheter.length) c.put('DAGEN', JSON.stringify(ut), 3600);
  return ut;
}
