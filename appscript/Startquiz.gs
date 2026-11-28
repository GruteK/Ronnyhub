/**
 * Startquiz.gs – Ronnys Hub: quiz som Claude har skrivit, så att sidan inte är tom från början.
 * De visas sist på Ronnys sida (familjens quiz går alltid före). Admin kan dölja, ändra eller ta bort dem.
 * Bilder: Admin → Allt innehåll → "Hämta bilder till startquizen" söker bilder med bildSok och sparar dem i Media.
 *
 * Format per fråga: [fråga, [svar...], rättIndex, ledtråd, berättelse efter rätt svar, bildsökning (engelska)]
 */

var STARTQUIZ = [
  {
    titel: 'Väddö och Roslagen', ikon: '🌊', fragor: [
      ['Vilken kanal går rakt genom Väddö?', ['Väddö kanal', 'Göta kanal', 'Södertälje kanal', 'Panamakanalen'], 0,
        'Den har samma namn som ön.', 'Väddö kanal grävdes redan på 1800-talet, så att båtarna slapp åka runt ute på havet.', 'Väddö kanal'],
      ['På vilken ö ligger Senneby?', ['Väddö', 'Gotland', 'Öland', 'Orust'], 0,
        'Det är där du bodde med Niklas och familjen.', 'Senneby på Väddö, mitt i Roslagen. Där har du haft det fint!', 'Väddö Roslagen landscape'],
      ['Vad heter hamnen längst upp på Väddö där färjan går till Åland?', ['Grisslehamn', 'Nynäshamn', 'Visby', 'Ystad'], 0,
        'Namnet börjar på G.', 'Från Grisslehamn går Eckerölinjen över Ålands hav. Där ligger också Albert Engströms gamla hem.', 'Grisslehamn'],
      ['Vilken stad är störst i kommunen där Väddö ligger?', ['Norrtälje', 'Uppsala', 'Gävle', 'Västerås'], 0,
        'Staden ligger vid Norrtäljeviken.', 'Norrtälje är Roslagens huvudstad, med torget, ån och den gamla tullen.', 'Norrtälje town'],
      ['Vad kallas kusten och skärgården norr om Stockholm?', ['Roslagen', 'Bohuslän', 'Österlen', 'Lappland'], 0,
        'Det finns en känd "Roslagens famn"-visa.', 'Roslagen! Med kobbar och skär, sjöbodar och röda stugor.', 'Roslagen archipelago'],
      ['Vilken liten fisk har man fiskat i Roslagen i alla tider och gärna stekt?', ['Strömming', 'Lax', 'Tonfisk', 'Haj'], 0,
        'Man äter den stekt med potatismos och lingon.', 'Stekt strömming med mos och lingon – en riktig klassiker vid kusten.', 'fried herring Swedish'],
      ['Vilket djur ser man ofta beta vid åkerkanten på Väddö när det skymmer?', ['Rådjur', 'Kamel', 'Zebra', 'Pingvin'], 0,
        'Det har stora öron och en vit fläck baktill.', 'Rådjuren kommer fram i skymningen och betar i lugn och ro.', 'roe deer field']
    ]
  },
  {
    titel: 'Plåtslagarens verkstad', ikon: '🔨', fragor: [
      ['Vad använder en plåtslagare för att klippa plåt?', ['Plåtsax', 'Brödkniv', 'Hårsax', 'Sekatör'], 0,
        'Den har korta, kraftiga skär.', 'Med plåtsaxen klipper man både raka och böjda bitar. Du har säkert klippt kilometervis!', 'tin snips'],
      ['Vad kallas det när två plåtar viks ihop till en tät skarv på taket?', ['Falsning', 'Svetsning', 'Limning', 'Tejpning'], 0,
        'Ordet börjar på F.', 'Ett falsat plåttak håller tätt i femtio år eller mer om det är bra gjort.', 'standing seam metal roof'],
      ['Vilket verktyg använder man för att bocka falsen för hand?', ['Falstång', 'Sockertång', 'Pincett', 'Grilltång'], 0,
        'Det är en sorts tång med breda käftar.', 'Falstången – ett av plåtslagarens viktigaste verktyg.', 'seaming pliers sheet metal'],
      ['Vad sätter man längs takfoten för att leda bort regnvattnet?', ['Hängränna', 'Fönsterbleck', 'Antenn', 'Skorsten'], 0,
        'Vattnet rinner sedan ner i stuprören.', 'Hängrännor och stuprör – utan dem blir det blött runt hela huset.', 'rain gutter roof'],
      ['Vad är viktigast att ha med sig upp på ett brant tak?', ['Säkerhetslina och stadig stege', 'Paraply', 'Badbyxor', 'Cykel'], 0,
        'Det handlar om att inte ramla.', 'Säkerheten först! En plåtslagare vet att man aldrig ska slarva uppe på taket.', 'roofer safety harness'],
      ['Vilken färg har många plåttak på gamla gårdar i Roslagen?', ['Svart eller röd', 'Lila', 'Rosa', 'Randig'], 0,
        'Tänk på röda stugor med vita knutar.', 'Svarta och röda plåttak hör till landskapet här. Kanske har du lagt några av dem?', 'red metal roof Swedish farm'],
      ['Vad heter plåten som sitter under fönstret och leder bort vatten?', ['Fönsterbleck', 'Bakplåt', 'Kakplåt', 'Nummerplåt'], 0,
        'Ordet slutar på -bleck.', 'Fönsterbleck – en liten detalj som skyddar hela fasaden.', 'window sill flashing']
    ]
  },
  {
    titel: 'Livet på gården', ikon: '🚜', fragor: [
      ['Vad kallades den lilla grå Fergusontraktorn?', ['Grålle', 'Rödtjut', 'Blåbär', 'Gullan'], 0,
        'Namnet kommer från färgen.', 'Grålle – en Ferguson TE-20 som fanns på nästan varenda gård på 50-talet.', 'Ferguson TE20 tractor'],
      ['Vilket svenskt märke byggde traktorer ihop med Volvo?', ['Bolinder-Munktell', 'Saab', 'Husqvarna', 'Electrolux'], 0,
        'Förkortas BM.', 'BM Volvo – traktorerna från Eskilstuna. Många minns BM Volvo Boxer och Buster.', 'BM Volvo tractor'],
      ['Vad gör man när det är slåtter?', ['Slår gräs till hö', 'Plockar äpplen', 'Klipper får', 'Plogar snö'], 0,
        'Det sker på sommaren och djuren äter det på vintern.', 'Slåttern – varmt, dammigt och doftande hö. Sen in i ladan med alltihop!', 'haymaking'],
      ['Vad hängde man höet på förr för att det skulle torka?', ['Hässjor', 'Galgar', 'Klädstreck', 'Flaggstänger'], 0,
        'Långa rader av stolpar och tråd på ängen.', 'Hässjorna stod som långa staket över ängarna. Ett hårt men fint arbete.', 'hay drying rack Sweden'],
      ['När tar man upp potatisen?', ['På sensommaren och hösten', 'På julafton', 'I mars', 'Mitt i vintern'], 0,
        'Innan frosten kommer.', 'Potatisupptagning – hela familjen på knä i fåran med korgar.', 'potato harvest'],
      ['Vilket djur ger oss mjölk?', ['Kon', 'Hästen', 'Grisen', 'Hönan'], 0,
        'Den säger "muu".', 'Kon! Morgon och kväll skulle hon mjölkas, vad det än var för väder.', 'cow pasture Sweden'],
      ['Vad kallas en bonde som har ett annat jobb på dagen och sköter gården på kvällarna?', ['Månskensbonde', 'Solskensbonde', 'Stjärnbonde', 'Molnbonde'], 0,
        'Det är precis vad du har varit!', 'Månskensbonde – plåtslagare på dagen och bonde på kvällen. Det är du det, Ronny!', 'farm moonlight']
    ]
  },
  {
    titel: 'Minns du 50- och 60-talet?', ikon: '📻', fragor: [
      ['Vem sjöng "Är du kär i mig ännu, Klas-Göran?"', ['Lill-Babs', 'Alice Babs', 'Carola', 'Madonna'], 0,
        'Hon kom från Järvsö.', 'Lill-Babs slog igenom med den 1959 och blev hela Sveriges Babsan.', 'Lill-Babs'],
      ['Vilken svensk boxare blev världsmästare 1959?', ['Ingemar Johansson', 'Björn Borg', 'Ingemar Stenmark', 'Zlatan'], 0,
        'Han kallades "Ingo".', 'Ingo slog Floyd Patterson i New York – hela Sverige satt uppe och lyssnade på radion!', 'Ingemar Johansson boxer'],
      ['Vilken Volvo med "puckelrygg" var populär på 50-talet?', ['Volvo PV', 'Volvo 240', 'Volvo XC90', 'Volvo 850'], 0,
        'Den kallades ofta "Pv:n".', 'Volvo PV 444 och 544 – många familjers första bil.', 'Volvo PV544'],
      ['Vad tittar familjen på klockan tre på julafton?', ['Kalle Anka', 'Rapport', 'Melodifestivalen', 'Fotboll'], 0,
        'Han har en blå sjömanskostym.', 'Kalle Anka och hans vänner önskar god jul – sedan 1959!', 'Christmas tree Swedish'],
      ['Vilket år bytte Sverige till högertrafik?', ['1967', '1945', '1980', '1999'], 0,
        'Det kallades Dagen H.', 'Söndagen den 3 september 1967 klockan fem på morgonen bytte alla sida på vägen.', 'Dagen H 1967'],
      ['Vem kallades "The King" och sjöng "Love Me Tender"?', ['Elvis Presley', 'Frank Sinatra', 'Evert Taube', 'Cornelis Vreeswijk'], 0,
        'Han hade en berömd hårlugg och vickade på höfterna.', 'Elvis! Rock\'n\'roll kom till Sverige och allt blev aldrig sig likt.', 'Elvis Presley 1956'],
      ['Vem ledde det populära tv-programmet Hylands hörna?', ['Lennart Hyland', 'Povel Ramel', 'Hasse Alfredson', 'Sven Melander'], 0,
        'Programmet heter ju som han.', 'Lennart Hyland – "Hylands hörna" samlade hela Sverige framför tv:n.', 'old television 1960s'],
      ['Vilket land vann fotbolls-VM i Sverige 1958?', ['Brasilien', 'Sverige', 'Tyskland', 'Italien'], 0,
        'En ung Pelé var med i laget.', 'Brasilien vann finalen mot Sverige med 5–2. Sverige tog silver – stort ändå!', 'Rasunda stadium 1958']
    ]
  },
  {
    titel: 'Djuren i skogen och på ängen', ikon: '🦌', fragor: [
      ['Vad kallas ett rådjursbarn?', ['Kid', 'Kalv', 'Föl', 'Valp'], 0,
        'Samma ord som för ett getbarn.', 'Rådjurskiden har vita prickar på ryggen när de är små.', 'roe deer fawn'],
      ['Vad kallas hanen hos rådjuren?', ['Bock', 'Tjur', 'Hingst', 'Tupp'], 0,
        'Han har små horn.', 'Råbocken fäller hornen varje höst och får nya under vintern.', 'roe deer buck'],
      ['Vilket djur har långa öron och skuttar fram över gräset?', ['Kaninen', 'Kon', 'Grisen', 'Hästen'], 0,
        'Den gillar morötter.', 'Kaniner och harar – de skuttar och har en liten vit tofs till svans.', 'wild rabbit grass'],
      ['Vad äter kaniner helst?', ['Gräs och morötter', 'Korv', 'Fisk', 'Godis'], 0,
        'Det växer i trädgårdslandet.', 'Gräs, klöver och morötter – och gärna lite sallad ur landet!', 'rabbit eating carrot'],
      ['Vilken fågel knackar hål i träden?', ['Hackspetten', 'Duvan', 'Måsen', 'Svanen'], 0,
        'Den har röd fläck på huvudet.', 'Hör man ett "tok-tok-tok" i skogen är det hackspetten som jobbar.', 'great spotted woodpecker'],
      ['Vilken fågel ropar "ko-ko" i skogen på våren?', ['Göken', 'Kråkan', 'Ugglan', 'Svanen'], 0,
        'Det finns en klocka som heter som fågeln.', 'Göken! Hör man den i öster är det "tröstegök", säger man.', 'common cuckoo bird'],
      ['Vilken fågel röstades fram som Sveriges nationalfågel?', ['Koltrasten', 'Örnen', 'Papegojan', 'Pingvinen'], 0,
        'Den är svart med gul näbb och sjunger vackert om kvällarna.', 'Koltrasten blev nationalfågel 1962 – den sjunger så fint i vårkvällarna.', 'common blackbird singing'],
      ['Vilken liten blågul fågel kommer gärna till fågelbordet på vintern?', ['Blåmesen', 'Strutsen', 'Flamingon', 'Pelikanen'], 0,
        'Den är liten, blå och gul.', 'Blåmesen och talgoxen äter gärna talgbollar i vinterkylan.', 'blue tit bird feeder']
    ]
  }
];

/** Körs en gång av sakerstall_ (Kod.gs). Lägger in startquizen som live, sist i Ronnys ordning. */
function laggInStartquiz_() {
  var nu = Date.now();
  STARTQUIZ.forEach(function (q, i) {
    innSkriv_({
      id: 'q_start' + (i + 1), typ: 'quiz', titel: q.titel, ikon: q.ikon, skapare: 'claude', status: 'live',
      dold: false, fast: false, prio: i + 1, skapad: nu - i * 1000, andrad: nu, spelad: 0,
      data: {
        fragor: q.fragor.map(function (f) {
          return { fraga: f[0], svar: f[1], ratt: f[2], ledtrad: f[3], berattelse: f[4], bildSok: f[5], bild: null };
        })
      }
    });
  });
}

/**
 * Admin-knapp: hämtar en bild från Wikimedia Commons till varje startquizfråga som saknar bild.
 * Stannar efter ca 4 minuter (Apps Script tillåter 6) – tryck igen så fortsätter den där den slutade.
 */
function apiStartquizBilder(nyckel) {
  var a = adminKrav_(nyckel), start = Date.now(), klara = 0, kvar = 0, misslyckade = 0;
  innAlla_().filter(function (o) { return o.skapare === 'claude' && o.typ === 'quiz'; }).forEach(function (o) {
    var andrat = false;
    (o.data.fragor || []).forEach(function (f) {
      if (f.bild || !f.bildSok) return;
      if (Date.now() - start > 240000) { kvar++; return; }
      try {
        var lista = commons_(f.bildSok, 4);
        for (var i = 0; i < lista.length && !f.bild; i++) {
          try { f.bild = sparaWebbild_(lista[i].full, lista[i].kalla, 'Claude'); } catch (e) {}
        }
      } catch (e) { console.error(e); }
      if (f.bild) { klara++; andrat = true; } else misslyckade++;
    });
    if (andrat) las_(function () { var n = innHamta_(o.id); if (n) { n.data = o.data; innSkriv_(n); } });
  });
  logg_(a.namn, 'Hämtade bilder till startquizen', klara + ' st');
  return 'Hämtade ' + klara + ' bilder.' + (misslyckade ? ' ' + misslyckade + ' frågor fick ingen bild.' : '') +
    (kvar ? ' Det finns ' + kvar + ' kvar – tryck igen för att fortsätta.' : '');
}
