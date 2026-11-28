/**
 * Startquiz.gs – Ronnys Hub: quiz som Claude har skrivit, så att sidan inte är tom från början.
 * De visas sist på Ronnys sida (familjens quiz går alltid före). Admin kan dölja, ändra eller ta bort dem.
 * Bilder: Admin → Allt innehåll → "Hämta bilder till startquizen" söker bilder med bildSok och sparar dem i Media.
 *
 * niva: 1 = Lätt, 2 = Mellan, 3 = Svår (syns tydligt på Ronnys kort).
 * Format per fråga: [fråga, [svar...], rättIndex, ledtråd, berättelse efter rätt svar, bildsökning (engelska)]
 */

var STARTQUIZ = [
  {
    titel: 'Väddö och Roslagen', ikon: '🌊', niva: 1, fragor: [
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
    titel: 'Plåtslagarens verkstad', ikon: '🔨', niva: 1, fragor: [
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
    titel: 'Livet på gården', ikon: '🚜', niva: 1, fragor: [
      ['Vad kallades den lilla grå Fergusontraktorn?', ['Grålle', 'Rödtjut', 'Blåbär', 'Gullan'], 0,
        'Namnet kommer från färgen.', 'Grålle – en Ferguson TE-20 som fanns på nästan varenda gård på 50-talet.', 'Ferguson TE20 grey tractor'],
      ['Vilket svenskt märke byggde traktorer ihop med Volvo?', ['Bolinder-Munktell', 'Saab', 'Husqvarna', 'Electrolux'], 0,
        'Förkortas BM.', 'BM Volvo – traktorerna från Eskilstuna. Många minns BM Volvo Boxer och Buster.', 'Volvo BM Boxer tractor'],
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
    titel: 'Minns du 50- och 60-talet?', ikon: '📻', niva: 1, fragor: [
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
    titel: 'Djuren i skogen och på ängen', ikon: '🦌', niva: 1, fragor: [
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
  },
  {
    titel: 'Hockey, skidor och OS', ikon: '🏒', niva: 2, fragor: [
      ['I vilken stad spelar Färjestad sina hemmamatcher?', ['Karlstad', 'Örebro', 'Västerås', 'Gävle'], 0,
        'Det är Värmlands största stad.', 'Färjestad spelar i Löfbergs Arena i Karlstad, och publiken där är bland de bästa i landet.', 'Löfbergs Arena Karlstad'],
      ['Vad kallas Sveriges herrlandslag i ishockey?', ['Tre Kronor', 'Blågult', 'Lejonen', 'Vikingarna'], 0,
        'Det finns tre stycken i riksvapnet.', 'Tre Kronor! Lejonen är förresten Finlands lag.', 'Sweden national ice hockey team'],
      ['Hur många perioder spelar man i en ishockeymatch?', ['Tre', 'Två', 'Fyra', 'Fem'], 0,
        'Varje period är 20 minuter.', 'Tre perioder à 20 minuter, och blir det oavgjort kan det bli förlängning och straffar.', 'ice hockey faceoff'],
      ['Hur många skott skjuter man vid varje skjutning i skidskytte?', ['Fem', 'Tre', 'Tio', 'Sju'], 0,
        'Lika många som det finns fingrar på en hand.', 'Fem tavlor att träffa, liggande eller stående. Varje miss kostar.', 'biathlon shooting range'],
      ['Vad får man göra för varje bom i en sprint i skidskytte?', ['Åka en straffrunda', 'Börja om från start', 'Stå över nästa lopp', 'Ingenting'], 0,
        'Det är en extra runda på 150 meter.', 'En straffrunda på 150 meter för varje miss – därför är det så nervöst vid skjutvallen!', 'biathlon skiing race'],
      ['Vilken svensk slalomåkare tog två OS-guld i Lake Placid 1980?', ['Ingemar Stenmark', 'Stig Strand', 'Pernilla Wiberg', 'Anja Pärson'], 0,
        'Han kom från Tärnaby.', 'Ingemar Stenmark vann både storslalom och slalom 1980. Hela Sverige stod still när han åkte.', 'Ingemar Stenmark'],
      ['Var hölls vinter-OS 1994 då Tre Kronor tog guld?', ['Lillehammer', 'Calgary', 'Nagano', 'Albertville'], 0,
        'Det ligger i Norge.', 'I Lillehammer avgjorde Peter Forsberg finalen mot Kanada på straffar. Det blev till och med ett frimärke av straffen!', 'Lillehammer Olympic'],
      ['Hur långt är Vasaloppet, från Sälen till Mora?', ['9 mil', '3 mil', '5 mil', '15 mil'], 0,
        'Det är längre än 5 mil men kortare än 10.', 'Nio mil på skidor! Och längs spåret bjuds det på blåbärssoppa.', 'Vasaloppet skiers']
    ]
  },
  {
    titel: 'Kluriga sportfrågor', ikon: '🏆', niva: 3, fragor: [
      ['Vilket år vann Färjestad sitt allra första SM-guld i ishockey?', ['1981', '1972', '1986', '1997'], 0,
        'Det var i början av 80-talet.', '1981 tog Färjestad sitt första SM-guld. Sedan dess har det blivit många fler.', 'Färjestad BK ice hockey'],
      ['Vem satte den berömda straffen i OS-finalen 1994?', ['Peter Forsberg', 'Mats Sundin', 'Håkan Loob', 'Tomas Jonsson'], 0,
        'Han kommer från Örnsköldsvik och kallas Foppa.', 'Foppa fintade Kanadas målvakt med en enhandsfint. Straffen finns på ett svenskt frimärke.', 'Peter Forsberg'],
      ['I vilket NHL-lag spelade Börje Salming i 16 säsonger?', ['Toronto Maple Leafs', 'Montreal Canadiens', 'Detroit Red Wings', 'New York Rangers'], 0,
        'Laget kommer från Kanada och har ett blått löv i loggan.', 'Börje Salming från Kiruna blev en legend i Toronto och var en av de första svenska stjärnorna i NHL.', 'Toronto Maple Leafs'],
      ['I vilken gren tog Hanna Öberg OS-guld 2018?', ['Distans, 15 km', 'Sprint', 'Masstart', 'Jaktstart'], 0,
        'Det är det längsta loppet för damerna.', 'Hanna Öberg vann distansloppet i Pyeongchang, bara 22 år gammal.', 'Hanna Öberg biathlon'],
      ['Vem har vunnit Vasaloppet flest gånger?', ['Mora-Nisse Karlsson', 'Sixten Jernberg', 'Gunde Svan', 'Oskar Svärd'], 0,
        'Han hade en stad i Dalarna i smeknamnet.', 'Nils "Mora-Nisse" Karlsson vann Vasaloppet nio gånger mellan 1943 och 1953.', 'Vasaloppet finish Mora'],
      ['Vilken fotbollsspelare kallades "Nacka"?', ['Lennart Skoglund', 'Gunnar Gren', 'Nils Liedholm', 'Kurt Hamrin'], 0,
        'Han kom från Södermalm och spelade i Inter i Italien.', 'Nacka Skoglund var en riktig artist med bollen och spelade VM-final 1958.', 'football 1958 World Cup'],
      ['Vilken svensk stad var värd för sommar-OS 1912?', ['Stockholm', 'Göteborg', 'Malmö', 'Uppsala'], 0,
        'Stadion byggdes till de här spelen.', 'Stockholmsolympiaden 1912 – Stockholms stadion byggdes just för OS och används än idag.', 'Stockholm Olympic Stadium'],
      ['Ungefär hur mycket väger en ishockeypuck?', ['170 gram', '50 gram', '500 gram', '1 kilo'], 0,
        'Ungefär som en liten apelsin.', 'Runt 160–170 gram, av hårt gummi. Det gör ont att få en sådan på foten!', 'ice hockey puck']
    ]
  },
  {
    titel: 'Sverige genom tiderna', ikon: '🇸🇪', niva: 2, fragor: [
      ['Vem var Sveriges statsminister från 1946 till 1969?', ['Tage Erlander', 'Olof Palme', 'Per Albin Hansson', 'Ingvar Carlsson'], 0,
        'Han var lång och kom från Värmland.', 'Tage Erlander var statsminister i 23 år – längst av alla i Sverige.', 'Tage Erlander'],
      ['Vilket år fick kvinnor rösta i riksdagsvalet för första gången?', ['1921', '1866', '1909', '1945'], 0,
        'Det var i början av 1920-talet.', 'I valet 1921 fick kvinnor rösta för första gången, och fem kvinnor kom in i riksdagen.', 'Swedish parliament building'],
      ['Vilket år började de riktiga tv-sändningarna i Sverige?', ['1956', '1936', '1965', '1972'], 0,
        'Det var i mitten av 50-talet.', 'Hösten 1956 startade tv:n på riktigt. Folk samlades hos den som hade en tv-apparat.', 'vintage television 1950s'],
      ['Vilket regalskepp sjönk i Stockholm 1628 och bärgades 1961?', ['Vasa', 'Kronan', 'Svärdet', 'Amphion'], 0,
        'Det har samma namn som en gammal kungaätt.', 'Vasa kantrade på sin första resa och låg på botten i 333 år. Nu står hon på Vasamuseet.', 'Vasa ship museum'],
      ['Vad hette pengarna i Sverige innan kronan kom 1873?', ['Riksdaler', 'Mark', 'Gulden', 'Pund'], 0,
        'Ordet börjar som riksdagen.', 'Riksdaler! Kronan och örena kom 1873.', 'old Swedish coins'],
      ['Vem var kung före Carl XVI Gustaf?', ['Gustaf VI Adolf', 'Gustaf V', 'Oscar II', 'Karl XV'], 0,
        'Han var morfar till kungen och var intresserad av arkeologi.', 'Gustaf VI Adolf var kung 1950–1973. Sedan blev hans sonson kung.', 'Gustaf VI Adolf'],
      ['Vilken bro mellan Sverige och Danmark öppnade år 2000?', ['Öresundsbron', 'Ölandsbron', 'Tjörnbron', 'Högakustenbron'], 0,
        'Den går från Malmö.', 'Öresundsbron går från Malmö till Köpenhamn, delvis i en tunnel under havet.', 'Öresund Bridge'],
      ['Vilket svenskt företag gjorde de första mjölkpaketen i papp?', ['Tetra Pak', 'Ikea', 'Electrolux', 'Ericsson'], 0,
        'De första paketen såg ut som små pyramider.', 'Tetra Pak från Lund – de första tetraedriska grädd- och mjölkpaketen kom på 50-talet.', 'Tetra Pak carton']
    ]
  }
];

/** Körs av sakerstall_ (Kod.gs). Lägger in startquizen som live, sist i Ronnys ordning.
 * fran: hoppa över de första (redan inlagda) – används när nya quiz läggs till senare. */
function laggInStartquiz_(fran) {
  var nu = Date.now();
  STARTQUIZ.forEach(function (q, i) {
    if (i < (fran || 0) || innHamta_('q_start' + (i + 1))) return;
    innSkriv_({
      id: 'q_start' + (i + 1), typ: 'quiz', titel: q.titel, ikon: q.ikon, skapare: 'claude', status: 'live',
      dold: false, fast: false, prio: i + 1, skapad: nu - i * 1000, andrad: nu, spelad: 0,
      data: {
        fragor: q.fragor.map(function (f) {
          return { fraga: f[0], svar: f[1], ratt: f[2], ledtrad: f[3], berattelse: f[4], bildSok: f[5], bild: null };
        }),
        niva: q.niva || 0
      }
    });
  });
}

/** Version 2: nivå på de första fem startquizen (om familjen inte satt någon) och tre nya quiz. */
function uppgraderaStartquiz2_() {
  STARTQUIZ.slice(0, 5).forEach(function (q, i) {
    var o = innHamta_('q_start' + (i + 1));
    if (o && o.data && !o.data.niva) { o.data.niva = q.niva; innSkriv_(o); }
  });
  laggInStartquiz_(5);
}

/** Admin-knapp: hämtar bilder direkt till alla frågor som saknar (annars sker det automatiskt inom 10 minuter). */
function apiStartquizBilder(nyckel) {
  var a = adminKrav_(nyckel);
  var r = fyllSaknadeBilder_(240000);
  if (r.kvar) startaAutoBilder_();
  logg_(a.namn, 'Hämtade bilder från nätet', r.klara + ' st');
  return 'Hämtade ' + r.klara + ' bilder.' + (r.misslyckade ? ' ' + r.misslyckade + ' frågor fick ingen bild den här gången.' : '') +
    (r.kvar ? ' Resten hämtas automatiskt inom en stund.' : '');
}
