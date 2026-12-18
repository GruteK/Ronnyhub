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
  },
  /* ===== Version 3: fler quiz på samma teman, i andra svårighetsgrader ===== */
  {
    titel: 'Mer om Roslagen', ikon: '⛴️', niva: 2, fragor: [
      ['Vilken konstnär och författare hade sitt sommarhem i Grisslehamn?', ['Albert Engström', 'Carl Larsson', 'Anders Zorn', 'Bruno Liljefors'], 0,
        'Han ritade gubbar med stora skägg och skrev roliga historier.', 'Albert Engströms gård i Grisslehamn är museum idag. Han älskade Roslagen och folket där.', 'Grisslehamn harbour'],
      ['Till vilken hamn på Åland går färjan från Grisslehamn?', ['Eckerö', 'Mariehamn', 'Åbo', 'Helsingfors'], 0,
        'Den ligger längst västerut på Åland.', 'Eckerölinjen tar dig över Ålands hav på ett par timmar.', 'ferry Åland sea'],
      ['Vad kallas folk som kommer från Roslagen?', ['Rospiggar', 'Gutar', 'Skåningar', 'Norrlänningar'], 0,
        'Ordet börjar som Roslagen.', 'Rospiggar! Gutar är förresten de som kommer från Gotland.', 'Roslagen fishing village'],
      ['Vad heter den största orten på Väddö, där bron går över kanalen?', ['Älmsta', 'Hallstavik', 'Rimbo', 'Östhammar'], 0,
        'Namnet börjar på Ä.', 'I Älmsta finns affärerna, bron över Väddö kanal och båtarna som ligger förtöjda längs kajen.', 'Väddö canal bridge'],
      ['Vad heter det lilla tåget som går från Stockholms östra station ut mot Roslagen?', ['Roslagsbanan', 'Saltsjöbanan', 'Inlandsbanan', 'Malmbanan'], 0,
        'Det har samma namn som landskapet.', 'Roslagsbanan är smalspårig och har gått sedan 1800-talet. Förr gick den ända upp till Norrtälje.', 'narrow gauge train Sweden'],
      ['Vad tillverkas i det stora bruket i Hallstavik?', ['Papper', 'Bilar', 'Stål', 'Glas'], 0,
        'Det görs av träd från skogen.', 'Hallsta pappersbruk gör tidningspapper, och många i trakten har jobbat där.', 'paper mill'],
      ['Vilket hav ligger mellan Väddö och Åland?', ['Ålands hav', 'Kattegatt', 'Skagerrak', 'Bottenviken'], 0,
        'Det har samma namn som ögruppen på andra sidan.', 'Ålands hav kan vara både blankt och stormigt. Från Väddö ser man solen gå upp över det.', 'Baltic sea sunrise']
    ]
  },
  {
    titel: 'Kluriga Roslagsfrågor', ikon: '⚓', niva: 3, fragor: [
      ['Vilken kung gav Norrtälje stadsrättigheter år 1622?', ['Gustav II Adolf', 'Gustav Vasa', 'Karl XII', 'Oscar II'], 0,
        'Han stupade senare vid Lützen.', 'Gustav II Adolf gjorde Norrtälje till stad, och där byggdes ett stort gevärsfaktori.', 'Norrtälje old town'],
      ['Vad tillverkades i den stora fabriken i Norrtälje på 1600-talet?', ['Gevär', 'Porslin', 'Klockor', 'Segel'], 0,
        'Soldaterna behövde dem i krigen.', 'Norrtälje gevärsfaktori gjorde vapen åt armén. Byggnaderna finns kvar vid ån.', 'old musket'],
      ['Vad rodde man över Ålands hav från Grisslehamn i flera hundra år?', ['Posten', 'Kungen', 'Mjölken', 'Timmer'], 0,
        'Det handlade om brev.', 'Postrodden! Bönderna på Väddö fick ro posten till Åland, även i storm och is. Idag är det en kapprodd varje år.', 'rowing boat sea'],
      ['Var kommer namnet Roslagen ifrån?', ['Roddarlagen som skulle ro åt kungen', 'Rosorna längs kusten', 'En kung som hette Ros', 'Ett skepp som hette Rosa'], 0,
        'Det har med båtar att göra.', 'Kustborna var indelade i "rodslag" som skulle ställa upp med roddare och båtar åt kungen i ofred.', 'viking longboat'],
      ['Från vilken hamn i Norrtälje kommun går de stora färjorna till Mariehamn och Estland?', ['Kapellskär', 'Nynäshamn', 'Oxelösund', 'Gävle'], 0,
        'Hamnen ligger längst ut mot havet öster om Norrtälje.', 'Från Kapellskär går stora färjor ut över Östersjön dygnet runt.', 'Baltic sea ferry'],
      ['Vad tillverkade Pythagoras verkstad i Norrtälje?', ['Båtmotorer', 'Cyklar', 'Radioapparater', 'Symaskiner'], 0,
        'Fiskarna i skärgården behövde dem.', 'Pythagoras gjorde glödkulemotorer som puttrade i fiskebåtarna. Verkstaden är museum idag.', 'old boat engine']
    ]
  },
  {
    titel: 'Plåtslagarens kunskap', ikon: '🏠', niva: 2, fragor: [
      ['Vad kallas plåten som är vanligast på tak i Sverige?', ['Förzinkad stålplåt', 'Guldplåt', 'Blyplåt', 'Aluminiumfolie'], 0,
        'Den är behandlad så att den inte rostar.', 'Förzinkad stålplåt, ofta målad röd, svart eller grön. Den håller i många år.', 'metal roof Sweden'],
      ['Varför förzinkar man stålplåt?', ['Så att den inte rostar', 'Så att den blir mjukare', 'Så att den luktar gott', 'Så att den blir lättare'], 0,
        'Regn och snö är plåtens fiende.', 'Zinken skyddar stålet mot rost, så att taket håller i årtionden.', 'galvanized steel sheet'],
      ['Vad heter röret som leder vattnet från hängrännan ner till marken?', ['Stupröret', 'Avloppsröret', 'Ventilationsröret', 'Skorstenen'], 0,
        'Vattnet "störtar" ner genom det.', 'Stuprör och hängrännor hör ihop. Det är ett noggrant jobb att få fallet rätt.', 'downspout'],
      ['Vilken färg får ett koppartak efter många år?', ['Grönt', 'Rött', 'Svart', 'Vitt'], 0,
        'Tänk på gamla kyrktorn.', 'Kopparn får en grön ärg med tiden. Därför är så många kyrktak gröna.', 'copper roof patina church'],
      ['Vad kallas plåten runt skorstenen som gör att det blir tätt mot taket?', ['Skorstensbeslag', 'Takfönster', 'Snörasskydd', 'Fotplåt'], 0,
        'Det är ett beslag runt skorstenen.', 'Skorstensbeslaget måste vikas och falsas precis rätt, annars läcker det in vid första regnet.', 'chimney flashing roof'],
      ['Vad sätter man på taket så att snön inte rasar ner på folk?', ['Snörasskydd', 'Hängränna', 'Takfönster', 'Väderkvarn'], 0,
        'Det är galler eller rör nere vid takfoten.', 'Snörasskydd är viktigt där folk går under taket. En plåtslagare har monterat många.', 'snow guard roof'],
      ['Vad kallas plåten som täcker brädan längs takets gavel?', ['Vindskivebeslag', 'Hängränna', 'Fönsterbleck', 'Nockplåt'], 0,
        'Brädan kallas vindskiva.', 'Vindskivebeslaget skyddar brädan mot regn och sol så att den inte ruttnar.', 'roof gable trim']
    ]
  },
  {
    titel: 'Kluriga plåtslagarfrågor', ikon: '🛠️', niva: 3, fragor: [
      ['Vad kallas den högsta linjen på taket, där takfallen möts?', ['Nock', 'Takfot', 'Gavel', 'Ränndal'], 0,
        'Där sitter nockplåten.', 'Nocken är takets topp. Nockplåten måste sitta stadigt mot vinden.', 'roof ridge'],
      ['Vad kallas vinkeln där två takfall möts inåt och vattnet samlas?', ['Ränndal', 'Nock', 'Takfot', 'Vindskiva'], 0,
        'Vattnet rinner i den som i en dal.', 'Ränndalen är ett av de svåraste ställena att få tätt. Där syns om plåtslagaren kan sitt jobb.', 'roof valley metal'],
      ['Vilken metall smälter man med lödkolven när man löder plåt?', ['Tenn', 'Järn', 'Koppar', 'Silver'], 0,
        'Det finns tennsoldater gjorda av samma metall.', 'Tennet smälter lätt och fyller skarven. Med en varm lödkolv blir det tätt.', 'soldering iron tin'],
      ['Vad strök man på plåten innan lödningen så att tennet skulle fästa?', ['Lödvatten', 'Linolja', 'Terpentin', 'Tjära'], 0,
        'Det är en vätska med "löd" i namnet.', 'Lödvattnet gör plåten ren så att tennet flyter ut fint. Det luktade speciellt i verkstaden!', 'soldering flux'],
      ['Vilken fals är tätast och används på flacka tak?', ['Dubbelfals', 'Enkelfals', 'Hakfals', 'Ingen fals'], 0,
        'Den viks två gånger.', 'Dubbelfalsen viks två varv och håller vattnet ute även när taket lutar lite.', 'double lock standing seam'],
      ['Vad kallas maskinen som bockar långa, raka kanter på plåt?', ['Kantvik', 'Valsverk', 'Svarv', 'Hyvel'], 0,
        'Den viker kanten.', 'Med kantviken får man raka, fina bockningar på långa plåtar.', 'sheet metal brake'],
      ['Vad kallas de små plåtremsorna som håller fast falsplåten utan att synas?', ['Häften', 'Spikar', 'Klämmor', 'Skruvar'], 0,
        'Ordet låter som en bok med få sidor.', 'Häftena falsas in i skarven och spikas i underlaget. Glidande häften låter plåten röra sig när det blir varmt och kallt.', 'standing seam clip']
    ]
  },
  {
    titel: 'Mer om gården', ikon: '🌾', niva: 2, fragor: [
      ['Vad kallas maskinen som både skär och tröskar säden?', ['Skördetröska', 'Slåttermaskin', 'Balpress', 'Harv'], 0,
        'Den gör två saker på en gång.', 'Skördetröskan skär, tröskar och spottar ut halmen bakom sig. En stor maskin på åkern i augusti.', 'combine harvester'],
      ['Vad gör man med en harv?', ['Smular sönder jorden efter plöjningen', 'Mjölkar korna', 'Klipper får', 'Sågar ved'], 0,
        'Den har pinnar som drar i jorden.', 'Först plöjer man, sedan harvar man så att jorden blir fin innan sådden.', 'harrow tractor field'],
      ['Vilken säd ger oss havregrynsgröt?', ['Havre', 'Vete', 'Råg', 'Korn'], 0,
        'Namnet finns i ordet havregryn.', 'Havre är också bra hästfoder. Hästarna älskar den.', 'oat field'],
      ['Vad kallas en ung ko som inte har fått någon kalv än?', ['Kviga', 'Stut', 'Tjur', 'Sto'], 0,
        'Ordet börjar på K.', 'En kviga blir ko när hon får sin första kalv.', 'heifer'],
      ['Vad finns i de vita plastbalarna på åkrarna på hösten?', ['Gräs till vinterfoder', 'Potatis', 'Sand', 'Ved'], 0,
        'Korna äter det när det är snö ute.', 'Ensilage! Gräset syras i plasten och blir godt vinterfoder åt korna.', 'silage bales field'],
      ['Vad kallas hästens unge?', ['Föl', 'Kalv', 'Kid', 'Valp'], 0,
        'Ordet är kort och börjar på F.', 'Fölet kan stå och gå bara någon timme efter att det är fött.', 'foal'],
      ['Vad kallas en kastrerad tjur som föds upp för kött?', ['Stut', 'Kviga', 'Bagge', 'Galt'], 0,
        'Ordet rimmar på slut.', 'Förr användes stutar också som dragdjur innan traktorerna kom.', 'steer cattle']
    ]
  },
  {
    titel: 'Kluriga gårdsfrågor', ikon: '🐄', niva: 3, fragor: [
      ['Vad kallas det när man låter en åker vila ett år?', ['Träda', 'Slåtter', 'Skörd', 'Dränering'], 0,
        'Åkern får ligga i träda.', 'Förr lät man åkrarna ligga i träda för att jorden skulle hämta sig.', 'fallow field'],
      ['Ungefär hur länge är en ko dräktig?', ['Nio månader', 'Tre månader', 'Sex veckor', 'Ett och ett halvt år'], 0,
        'Ungefär lika länge som en människa.', 'Runt 280 dagar, nästan som för oss människor.', 'cow and calf'],
      ['Vad kallas golvet mitt i ladan där man tröskade för hand förr?', ['Logen', 'Skullen', 'Båset', 'Fähuset'], 0,
        'Man kunde köra in med vagnen där.', 'På logen tröskade man med slagor, och där kunde man också dansa logdans!', 'old Swedish barn'],
      ['Vad tröskade man säden med för hand förr i tiden?', ['Slaga', 'Lie', 'Räfsa', 'Grep'], 0,
        'Det är två käppar som sitter ihop med en läderrem.', 'Med slagan slog man på axen så att kornen lossnade. Ett tungt arbete!', 'threshing flail'],
      ['Vad kallades högarna av sädeskärvar som ställdes på åkern för att torka?', ['Skylar', 'Hässjor', 'Stackar', 'Balar'], 0,
        'Ordet låter nästan som skyla.', 'Man ställde kärvarna lutade mot varandra i skylar. Hässjorna var för höet.', 'sheaves stooks field'],
      ['Vad heter den vanliga svenska röd-vita mjölkkorasen?', ['SRB', 'Holstein', 'Highland', 'Jersey'], 0,
        'Förkortningen står för Svensk Röd och vit Boskap.', 'SRB-kor är röda och vita och kända för god mjölk. Holstein är de svartvita.', 'red and white dairy cow'],
      ['Vilken maskin pressar halm och hö till fyrkantiga balar?', ['Balpress', 'Slåtterkross', 'Strängläggare', 'Gödselspridare'], 0,
        'Namnet säger vad den gör med balarna.', 'Småbalarna från balpressen var tunga att lyfta upp på vagnen i sommarvärmen.', 'square hay bales']
    ]
  },
  {
    titel: 'Mer om 50- och 60-talet', ikon: '🎸', niva: 2, fragor: [
      ['Vilken popgrupp från Liverpool slog igenom 1963?', ['The Beatles', 'ABBA', 'The Rolling Stones', 'Hep Stars'], 0,
        'De sjöng "She Loves You" och "Yesterday".', 'The Beatles! Hela världen drabbades av Beatlemania, och de spelade i Sverige redan hösten 1963.', 'Beatles 1963'],
      ['Vem blev den första människan i rymden 1961?', ['Jurij Gagarin', 'Neil Armstrong', 'Buzz Aldrin', 'John Glenn'], 0,
        'Han kom från Sovjetunionen.', 'Jurij Gagarin åkte ett varv runt jorden i sin rymdkapsel Vostok.', 'Vostok rocket'],
      ['Vem var först med att gå på månen 1969?', ['Neil Armstrong', 'Jurij Gagarin', 'Louis Armstrong', 'John F. Kennedy'], 0,
        'Han har samma efternamn som en känd jazztrumpetare.', '"Ett litet steg för en människa." Många satt uppe på natten och såg det på tv.', 'moon landing 1969'],
      ['Vilken amerikansk president mördades i Dallas 1963?', ['John F. Kennedy', 'Richard Nixon', 'Dwight Eisenhower', 'Ronald Reagan'], 0,
        'Han kallades ofta JFK.', 'Alla minns var de var när de hörde om Kennedy, den 22 november 1963.', 'John F Kennedy'],
      ['Vem sjöng "Flottarkärlek" och blev folkkär 1951?', ['Snoddas', 'Elvis', 'Lasse Lönndahl', 'Sven-Ingvars'], 0,
        'Han var bandyspelare från Hälsingland.', 'Gösta "Snoddas" Nordgren blev Sveriges första riktiga idol efter att ha sjungit i radion.', 'old radio 1950s'],
      ['Vilken Saab kom 1960 och vann rallyn över hela världen?', ['Saab 96', 'Saab 900', 'Saab 9-5', 'Saab 9000'], 0,
        'Det är ett tvåsiffrigt nummer.', 'Saab 96 med Erik Carlsson bakom ratten vann Monte Carlo-rallyt två gånger.', 'Saab 96 classic'],
      ['Vilken Astrid Lindgren-figur fick egen tv-serie 1969?', ['Pippi Långstrump', 'Emil i Lönneberga', 'Karlsson på taket', 'Ronja Rövardotter'], 0,
        'Hon var världens starkaste flicka.', 'Inger Nilsson spelade Pippi, med hästen Lilla Gubben och apan Herr Nilsson.', 'Villa Villekulla']
    ]
  },
  {
    titel: 'Kluriga frågor om förr', ikon: '📺', niva: 3, fragor: [
      ['Vilken pension blev det stor strid och folkomröstning om 1957?', ['ATP', 'Barnbidraget', 'Folkpensionen', 'Sjukpenningen'], 0,
        'Det är tre bokstäver.', 'Allmän tilläggspension, ATP, infördes 1960 efter en av de häftigaste politiska striderna i Sverige.', 'Swedish parliament 1950s'],
      ['I vilket 60-talsband spelade Benny Andersson innan ABBA?', ['Hep Stars', 'Hootenanny Singers', 'Tages', 'Shanes'], 0,
        'Hootenanny Singers var Björns band.', 'Hep Stars var Sveriges största popband med låtar som "Cadillac" och "Sunny Girl".', 'Swedish pop band 1960s'],
      ['Vad hette Volvos populära familjebil som kom 1956?', ['Amazon', 'Duett', 'Volvo 144', 'Volvo 240'], 0,
        'Den har samma namn som en stor flod i Sydamerika.', 'Volvo Amazon var både vacker och tålig. Många finns kvar och rullar än idag.', 'Volvo Amazon'],
      ['Vem skrev "Sjösala vals" och "Calle Schewens vals"?', ['Evert Taube', 'Cornelis Vreeswijk', 'Lasse Dahlquist', 'Povel Ramel'], 0,
        'Han var sjöman och reste jorden runt.', 'Evert Taube skrev visor om Roslagen och skärgården. "Rönnerdahl han skuttar..."', 'Swedish archipelago summer'],
      ['Vilket år byggdes Berlinmuren?', ['1961', '1949', '1968', '1975'], 0,
        'I början av 60-talet.', 'Muren delade Berlin i nästan trettio år, tills den föll 1989.', 'Berlin Wall'],
      ['Vilken svensk skådespelerska vann en Oscar för filmen "Anastasia" 1956?', ['Ingrid Bergman', 'Greta Garbo', 'Anita Ekberg', 'Bibi Andersson'], 0,
        'Hon spelade också i "Casablanca".', 'Ingrid Bergman vann tre Oscar under sin karriär.', 'Hollywood 1950s film'],
      ['Vem efterträdde Tage Erlander som statsminister 1969?', ['Olof Palme', 'Thorbjörn Fälldin', 'Ingvar Carlsson', 'Gunnar Sträng'], 0,
        'Han hade varit Erlanders närmaste man.', 'Olof Palme var bara 42 år när han blev statsminister.', 'Rosenbad Stockholm']
    ]
  },
  {
    titel: 'Mer om djuren i skogen', ikon: '🦫', niva: 2, fragor: [
      ['Vilket djur bygger dammar av pinnar i bäckarna?', ['Bävern', 'Grävlingen', 'Haren', 'Räven'], 0,
        'Den har en platt svans och stora framtänder.', 'Bävern fäller träd med tänderna och bygger både damm och hydda.', 'beaver dam'],
      ['Vilken stor grå fågel dansar vid Hornborgasjön på våren?', ['Tranan', 'Storken', 'Svanen', 'Gråhägern'], 0,
        'Den ropar med ett trumpetande "krrroo".', 'Tusentals tranor samlas och dansar där varje april.', 'common crane dance'],
      ['Vilken fågel spelar på myrarna på våren och har en stjärt som en lyra?', ['Orren', 'Skatan', 'Kråkan', 'Duvan'], 0,
        'Tuppen är svart och blank med röda ögonbryn.', 'Orrspel tidigt på morgonen är något av det vackraste man kan höra i skogen.', 'black grouse lek'],
      ['Vad kallas rävens unge?', ['Valp', 'Kalv', 'Kid', 'Föl'], 0,
        'Samma ord som för hundens unge.', 'Rävvalparna leker utanför lyan på försommaren.', 'fox cubs'],
      ['Vilken fågel bygger bo av lera inne i ladugården?', ['Ladusvalan', 'Blåmesen', 'Göken', 'Hackspetten'], 0,
        'Den har lång kluven stjärt och flyger snabbt.', 'Ladusvalan kommer tillbaka till samma ladugård år efter år.', 'barn swallow nest'],
      ['Vilket är Sveriges största rovdjur?', ['Björnen', 'Vargen', 'Lodjuret', 'Järven'], 0,
        'Den sover hela vintern i ett ide.', 'Björnen kan väga över 300 kilo. Den äter mest bär, myror och växter.', 'brown bear forest'],
      ['Vad kallas älgens hona?', ['Älgko', 'Älgsto', 'Älggumma', 'Älghöna'], 0,
        'Samma ord som för en hona hos kor.', 'Älgkon får ofta tvillingkalvar i maj eller juni.', 'moose cow calf']
    ]
  },
  {
    titel: 'Kluriga djurfrågor', ikon: '🦉', niva: 3, fragor: [
      ['Vilken är Sveriges största uggla?', ['Berguven', 'Kattugglan', 'Hornugglan', 'Sparvugglan'], 0,
        'Den bor gärna i branta berg.', 'Berguven har orange ögon och tofsar på huvudet. Den kan ta både harar och kråkor.', 'eagle owl'],
      ['Vad kallas grävlingens bo under jorden?', ['Gryt', 'Lya', 'Ide', 'Kula'], 0,
        'Ordet är kort och börjar på G.', 'Ett grävlingsgryt kan ha många gångar och användas i hundratals år.', 'badger sett'],
      ['Vad kallas älghorn med breda plattor?', ['Skovelhorn', 'Stånghorn', 'Spjuthorn', 'Kronhorn'], 0,
        'Plattorna liknar en skovel eller skyffel.', 'Skovelhorn är vanligast i norr. Stånghorn har bara spetsar.', 'moose antlers'],
      ['Ungefär hur mycket kan en stor älgtjur väga?', ['500 kilo', '100 kilo', '250 kilo', '1 500 kilo'], 0,
        'Ungefär som en liten bil.', 'En stor tjur kan väga ännu mer. Älgen är skogens konung.', 'bull moose'],
      ['Vilken fågel har blå fläckar på vingen och varnar hela skogen när någon kommer?', ['Nötskrikan', 'Skatan', 'Kajan', 'Blåmesen'], 0,
        'Den kallas ibland skogens polis.', 'Nötskrikan gömmer ekollon och hasselnötter till vintern, och hittar de flesta igen.', 'Eurasian jay'],
      ['Vilken är Sveriges största hackspett?', ['Spillkråkan', 'Större hackspett', 'Gröngölingen', 'Mindre hackspett'], 0,
        'Den är svart med röd hjässa och heter något med kråka.', 'Spillkråkan är stor som en kråka och hackar ut stora fyrkantiga hål i gamla träd.', 'black woodpecker'],
      ['Hur många kid får en rådjursget oftast?', ['Två', 'Ett', 'Fem', 'Åtta'], 0,
        'Lika många som ett par.', 'Oftast tvillingar! De ligger gömda i gräset medan mamma betar.', 'roe deer fawns']
    ]
  },
  {
    titel: 'Lätta sportfrågor', ikon: '⛸️', niva: 1, fragor: [
      ['Vad har man på fötterna när man spelar ishockey?', ['Skridskor', 'Träskor', 'Gummistövlar', 'Tofflor'], 0,
        'De har en vass skena under.', 'Skridskor! Och skenorna måste slipas ofta.', 'ice hockey skates'],
      ['Vad skjuter man in i målet i ishockey?', ['En puck', 'En fotboll', 'En tennisboll', 'En kotte'], 0,
        'Den är svart, rund och platt.', 'Pucken är gjord av hårt gummi och kan flyga över 150 km i timmen.', 'hockey puck goal'],
      ['Vad bär skidskyttarna på ryggen?', ['Ett gevär', 'En ryggsäck med mat', 'En gitarr', 'Ett paraply'], 0,
        'De stannar och skjuter på tavlor.', 'Ett litet gevär som de skjuter med vid skjutvallen, liggande och stående.', 'biathlete rifle'],
      ['Vilka färger har Sveriges landslagströjor?', ['Gult och blått', 'Rött och vitt', 'Grönt och svart', 'Rosa och lila'], 0,
        'Samma färger som flaggan.', 'Blågult! Heja Sverige!', 'Swedish flag'],
      ['Vad får den som vinner ett OS-lopp?', ['En guldmedalj', 'En silvermedalj', 'En bronsmedalj', 'En pokal i papp'], 0,
        'Den är gul och glänser.', 'Guld till ettan, silver till tvåan och brons till trean.', 'gold medal'],
      ['Vad heter skidloppet från Sälen till Mora?', ['Vasaloppet', 'Göta kanal-loppet', 'Tjejvasan i Skåne', 'Stockholm Marathon'], 0,
        'Det har fått sitt namn efter Gustav Vasa.', 'Vasaloppet åks första söndagen i mars, och tusentals åker med.', 'Vasaloppet start'],
      ['Hur ofta är det vinter-OS?', ['Vart fjärde år', 'Varje år', 'Vartannat år', 'Vart tionde år'], 0,
        'Lika ofta som det är fotbolls-VM.', 'Vart fjärde år samlas hela världen för vinter-OS.', 'Olympic rings snow'],
      ['Vilket lag från Karlstad håller du på?', ['Färjestad', 'Djurgården', 'Frölunda', 'Brynäs'], 0,
        'Laget förkortas FBK.', 'Färjestad! Heja FBK!', 'ice hockey arena crowd']
    ]
  },
  {
    titel: 'Lätta frågor om Sverige', ikon: '🏰', niva: 1, fragor: [
      ['Vad heter Sveriges huvudstad?', ['Stockholm', 'Göteborg', 'Malmö', 'Uppsala'], 0,
        'Där bor kungen och där ligger riksdagen.', 'Stockholm är byggt på fjorton öar, där Mälaren möter havet.', 'Stockholm old town'],
      ['Vilka färger har den svenska flaggan?', ['Blått och gult', 'Rött och vitt', 'Grönt och vitt', 'Svart och rött'], 0,
        'Samma som landslagströjan.', 'Ett gult kors på blå botten.', 'Swedish flag waving'],
      ['Vilken dag är Sveriges nationaldag?', ['6 juni', '24 december', '1 maj', '31 december'], 0,
        'Det är i början av sommaren.', 'Den 6 juni firar vi Sverige med flaggor och sång.', 'Swedish national day'],
      ['Vad heter Sveriges största sjö?', ['Vänern', 'Vättern', 'Mälaren', 'Siljan'], 0,
        'Den ligger vid Karlstad, där Färjestad spelar!', 'Vänern är så stor att man inte ser andra stranden.', 'lake Vänern'],
      ['Vilket djur kallas skogens konung?', ['Älgen', 'Haren', 'Ekorren', 'Grodan'], 0,
        'Den är störst i skogen och har stora horn.', 'Älgen! Stor och ståtlig.', 'moose forest'],
      ['Vad heter pengarna i Sverige?', ['Kronor', 'Euro', 'Dollar', 'Pund'], 0,
        'Det finns en krona på mynten.', 'Kronor och ören, sedan 1873.', 'Swedish krona coins'],
      ['Vad dansar man runt på midsommarafton?', ['Midsommarstången', 'Julgranen', 'Brasan', 'Flaggstången'], 0,
        'Den är klädd med löv och blommor.', 'Små grodorna, små grodorna... Och sedan sill, potatis och jordgubbar.', 'maypole Sweden'],
      ['Vad heter Sveriges kung?', ['Carl XVI Gustaf', 'Gustav Vasa', 'Karl XII', 'Oscar II'], 0,
        'Han har varit kung sedan 1973.', 'Carl XVI Gustaf är den kung som har suttit längst på tronen i Sveriges historia.', 'Stockholm Royal Palace']
    ]
  },
  {
    titel: 'Kluriga frågor om Sverige', ikon: '👑', niva: 3, fragor: [
      ['Vilket år blev Gustav Vasa kung?', ['1523', '1397', '1611', '1718'], 0,
        'Det är den 6 juni det året vi firar på nationaldagen.', 'Gustav Vasa valdes till kung i Strängnäs den 6 juni 1523.', 'Gustav Vasa'],
      ['Vilken kung stupade vid Lützen 1632?', ['Gustav II Adolf', 'Karl XII', 'Gustav III', 'Karl XI'], 0,
        'Han kallades Lejonet från Norden.', 'Gustav II Adolf föll i dimman på slagfältet i Tyskland.', 'Gustavus Adolphus'],
      ['Vilken kung sköts vid Fredriksten i Norge 1718?', ['Karl XII', 'Gustav II Adolf', 'Gustav III', 'Oscar I'], 0,
        'Han var krigarkung och var aldrig gift.', 'Karl XII dog i löpgraven, och än idag bråkar man om vem som sköt.', 'Charles XII'],
      ['Vilket år gick Sverige med i EU?', ['1995', '1972', '1986', '2002'], 0,
        'I mitten av 90-talet.', 'Efter en folkomröstning 1994 blev Sverige medlem den 1 januari 1995.', 'European Union flag'],
      ['Vilket år delades Nobelpriset ut för första gången?', ['1901', '1866', '1920', '1945'], 0,
        'Det var precis när ett nytt århundrade började.', 'Alfred Nobel, som uppfann dynamiten, gav sina pengar till priset.', 'Nobel medal'],
      ['Vilket år fick Sverige en riksdag med bara en kammare?', ['1971', '1921', '1946', '1990'], 0,
        'Det var i början av 70-talet.', 'Före 1971 hade riksdagen två kammare, första och andra kammaren.', 'Swedish parliament'],
      ['Vilket år hände Stockholms blodbad?', ['1520', '1658', '1809', '1389'], 0,
        'Det var tre år innan Gustav Vasa blev kung.', 'Kristian Tyrann lät avrätta ett åttiotal personer på Stortorget i Stockholm.', 'Stortorget Stockholm']
    ]
  },
  {
    titel: 'Gamla filmstjärnor', ikon: '🎬', niva: 2, fragor: [
      ['Vem spelade huvudrollen som Holly i Frukost på Tiffany\'s från 1961?', ['Audrey Hepburn', 'Marilyn Monroe', 'Grace Kelly', 'Doris Day'], 0,
        'Hon hade svart klänning, pärlhalsband och långt cigarettmunstycke.', 'Audrey Hepburn som Holly Golightly, som sjunger "Moon River" i fönstret. En av de mest kända filmbilderna någonsin.', 'intitle:"Audrey Hepburn" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vem spelade flickan Dorothy i Trollkarlen från Oz?', ['Judy Garland', 'Shirley Temple', 'Liza Minnelli', 'Doris Day'], 0,
        'Hon sjöng "Over the Rainbow" och hade röda skor.', 'Judy Garland var bara 16 år. Hennes dotter Liza Minnelli blev också en stor stjärna.', 'intitle:"Judy Garland" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vem spelade Rick, som äger nattklubben i filmen Casablanca?', ['Humphrey Bogart', 'Clark Gable', 'Cary Grant', 'James Stewart'], 0,
        'Han kallades "Bogie" och hade alltid en cigarett i mungipan.', '"Here\'s looking at you, kid!" sa Humphrey Bogart till Ingrid Bergman. Casablanca kom 1942.', 'intitle:"Humphrey Bogart" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vilken svensk skådespelerska spelade Ilsa mot Humphrey Bogart i Casablanca?', ['Ingrid Bergman', 'Greta Garbo', 'Anita Ekberg', 'Zarah Leander'], 0,
        'Hon kom från Stockholm och fick tre Oscar.', 'Ingrid Bergman blev en av Hollywoods största stjärnor och vann tre Oscar.', 'intitle:"Ingrid Bergman" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vem spelade Rhett Butler i Borta med vinden?', ['Clark Gable', 'Errol Flynn', 'Gregory Peck', 'Humphrey Bogart'], 0,
        'Han hade en smal mustasch och kallades "Kungen av Hollywood".', '"Frankly, my dear, I don\'t give a damn" – Clark Gables mest kända replik, från 1939.', 'intitle:"Clark Gable" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vem spelade sångerskan Sugar i komedin I hetaste laget?', ['Marilyn Monroe', 'Jayne Mansfield', 'Kim Novak', 'Doris Day'], 0,
        'Hon var blond och sjöng "I Wanna Be Loved by You".', 'Marilyn Monroe! Tony Curtis och Jack Lemmon klädde ut sig till kvinnor i samma film, 1959.', 'intitle:"Marilyn Monroe" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vilken svensk filmstjärna kallades "den gudomliga" och ville bli lämnad ifred?', ['Greta Garbo', 'Ingrid Bergman', 'Zarah Leander', 'Mai Zetterling'], 0,
        'Hon växte upp på Söder i Stockholm och jobbade på varuhuset PUB.', 'Greta Garbo slutade filma redan 1941, bara 36 år gammal, och levde sedan tillbakadraget i New York.', 'intitle:"Greta Garbo" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vem spelade den lilla luffaren med plommonstop, käpp och mustasch?', ['Charlie Chaplin', 'Buster Keaton', 'Harold Lloyd', 'Stan Laurel'], 0,
        'Han var engelsman och gjorde mest stumfilm.', 'Charlie Chaplin och luffaren – man skrattade åt honom i hela världen utan att han sa ett ord.', 'intitle:"Charlie Chaplin" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vem körde hästvagn i den stora kapplöpningen i Ben-Hur från 1959?', ['Charlton Heston', 'Kirk Douglas', 'Burt Lancaster', 'Yul Brynner'], 0,
        'Han spelade också Moses i De tio budorden.', 'Charlton Heston. Ben-Hur vann elva Oscar, ett rekord som stod sig i många år.', 'intitle:"Charlton Heston" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vem spelade slaven som gör uppror i filmen Spartacus?', ['Kirk Douglas', 'Charlton Heston', 'Tony Curtis', 'Rock Hudson'], 0,
        'Han hade en grop i hakan, och hans son heter Michael.', 'Kirk Douglas blev hela 103 år gammal. Sonen Michael Douglas blev också filmstjärna.', 'intitle:"Kirk Douglas" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vem spelade huvudrollen i Ung rebell från 1955?', ['James Dean', 'Marlon Brando', 'Elvis Presley', 'Paul Newman'], 0,
        'Han hade röd jacka och dog ung i en bilolycka.', 'James Dean var bara 24 år när han dog 1955. Han hann göra tre stora filmer.', 'intitle:"James Dean" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vem spelade Don Corleone i Gudfadern från 1972?', ['Marlon Brando', 'Al Pacino', 'Robert De Niro', 'Anthony Quinn'], 0,
        'Han pratade med hes röst och hade en katt i knät.', 'Marlon Brando fick en Oscar för rollen, men vägrade ta emot den.', 'intitle:"Marlon Brando" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vilken cowboystjärna kallades "The Duke"?', ['John Wayne', 'Gary Cooper', 'Roy Rogers', 'Clint Eastwood'], 0,
        'Han red genom otaliga westernfilmer och gick lite vaggande.', 'John Wayne gjorde över 150 filmer, de flesta med hatt och häst.', 'intitle:"John Wayne" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vem spelade sheriffen som står ensam mot banditerna i filmen Sheriffen från 1952?', ['Gary Cooper', 'John Wayne', 'James Stewart', 'Henry Fonda'], 0,
        'Han var lång, fåordig och hette något med G.', 'Gary Cooper vann en Oscar för rollen. Hans fru i filmen spelades av Grace Kelly.', 'intitle:"Gary Cooper" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vilken filmstjärna gifte sig med fursten av Monaco 1956 och blev furstinna?', ['Grace Kelly', 'Audrey Hepburn', 'Elizabeth Taylor', 'Rita Hayworth'], 0,
        'Hon var blond och spelade ofta i Hitchcocks filmer.', 'Grace Kelly slutade filma och blev furstinnan Grace av Monaco.', 'intitle:"Grace Kelly" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vem spelade drottningen Cleopatra i den stora filmen från 1963?', ['Elizabeth Taylor', 'Sophia Loren', 'Ava Gardner', 'Vivien Leigh'], 0,
        'Hon hade violetta ögon och gifte sig åtta gånger.', 'Elizabeth Taylor träffade Richard Burton under inspelningen. De gifte sig med varandra två gånger!', 'intitle:"Elizabeth Taylor" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vilken svenska badade i Fontana di Trevi i Rom i filmen Det ljuva livet?', ['Anita Ekberg', 'Sophia Loren', 'Gina Lollobrigida', 'Ingrid Bergman'], 0,
        'Hon kom från Malmö och var Fröken Sverige 1950.', 'Anita Ekberg i fontänen 1960 – en filmbild som hela världen känner igen.', 'intitle:"Anita Ekberg" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vem dansade och sjöng med paraply i regnet i filmen Singin\' in the Rain?', ['Gene Kelly', 'Fred Astaire', 'Frank Sinatra', 'Dean Martin'], 0,
        'Han var dansare, och efternamnet är samma som en furstinnas.', 'Gene Kelly dansade i regnet trots att han hade feber den dagen, sägs det.', 'intitle:"Gene Kelly" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vad kallades komikerna Stan Laurel och Oliver Hardy i Sverige?', ['Helan och Halvan', 'Pat och Patachon', 'Knoll och Tott', 'Kalle och Pelle'], 0,
        'Den ena var tjock och den andra smal.', 'Helan och Halvan! Oliver Hardy var Helan och Stan Laurel var Halvan.', 'intitle:"Laurel and Hardy" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"'],
      ['Vem spelade George Bailey i julfilmen Livet är underbart?', ['James Stewart', 'Henry Fonda', 'Cary Grant', 'Gregory Peck'], 0,
        'Han pratade lite långsamt och stammande och kallades Jimmy.', 'James Stewart. Filmen från 1946, samma år som du föddes, visas fortfarande på TV till jul.', 'intitle:"Jimmy Stewart" -rosa -rose -grave -tomb -statue -sculpture -wax -tussauds -signature -mural -graffiti -airport -stamp -"walk of fame"']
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

/** Version 5: "Gamla filmstjärnor" fick fel bilder (bl.a. en ros som heter Ingrid Bergman). Tar bort de automatiska
 *  bilderna så att autoBilder hämtar nya med de skarpare sökorden. Egna uppladdade bilder rörs inte. */
function filmBilderOm_() {
  var o = innHamta_('q_start22');
  if (!o || !o.data || !o.data.fragor) return;
  o.data.fragor.forEach(function (f) {
    if (f.bild && !f.bildAuto) return;
    f.bild = null; delete f.bildAuto; delete f.bildForsok;
  });
  innSkriv_(o);
}
