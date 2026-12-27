# Ronnys launcher

En Android-app som gör Ronnys sida till hemskärm på hans platta. Appen är bara en ram: allt innehåll kommer från sidan som vanligt,
och vilka appar som syns styrs från familjesidan (Inställningar → Launcher, bara superadmin).

## Ladda ner

- Senaste versionen: https://github.com/GruteK/Ronnyhub/releases/latest/download/RonnysLauncher.apk
- Testversion (byggd från en gren innan den är klar): https://github.com/GruteK/Ronnyhub/releases/download/launcher-test/RonnysLauncher.apk

## Installera på plattan

1. Öppna länken ovan i Chrome på plattan och ladda ner `RonnysLauncher.apk`.
2. Tryck på filen när den laddats ner. Första gången frågar Android om Chrome får installera okända appar: tryck **Inställningar**, slå på **Tillåt från den här källan**, gå tillbaka och tryck **Installera**.
   (Play Protect kan säga att appen är okänd: tryck **Installera ändå**.)
3. Öppna appen. Den visar en kod. Godkänn samma kod i Savidden Hub, under Mobilkontroll och Nya enheter, så hämtar plattan Ronnys sida själv
   inom en minut. Kryssa i **Testplatta** först på en testplatta: den kör betasidan med egna data, så Ronnys statistik och hans launcher påverkas inte.
   Godkännandet gäller i en timme. Det går också att koppla med länken: **Använd Ronnys länk i stället**, klistra in den (Admin → Användare
   på familjesidan, den som börjar med `https://grutek.github.io/Ronnyhub/?r=`) och tryck **Ronnys platta – starta**.
   Har du kopierat länken innan fylls den i av sig själv.
4. Gör den till hemskärm: tryck på Hem-knappen och välj **Ronnys Hub** → **Alltid**. Eller: Inställningar → Appar → Standardappar → Hemapp → **Ronnys Hub**.
5. Tillåt mikrofonen första gången Ronny spelar in eller säger ett svar.

## Använda

- **Appar-knappen** i Ronnys docka öppnar app-lådan med bara de appar och genvägar du har valt. Knappen syns bara i launchern, och bara när något är valt.
- **Hem-knappen** tar alltid tillbaka till Ronnys startsida. **Tillbaka** stänger bara app-lådan eller det som är öppet.
- **Hemlig meny:** tryck 5 gånger snabbt i övre vänstra hörnet och skriv PIN-koden (standard 0050, ändras under Inställningar → Launcher). Där finns Ladda om, Alla appar, Androids inställningar, Välj hemskärm och Ändra Ronnys länk.
- Utan internet visar appen de valda apparna som stora knappar och försöker igen var 20:e sekund.

## Koppla med kod

Plattan (`Koppling.java`) slumpar en hemlighet och anmäler sig till Savidden Hub. Koden räknas fram ur hemlighetens SHA-256 på båda ställena.
När koden är godkänd skickar plattan hemligheten till Ronnys backend (`appscript/Koppla.gs`), som frågar hubben om den är godkänd och då svarar
med Ronnys nyckel. Hubben får aldrig nyckeln. En platta som redan är kopplad behåller sin länk tills en ny nyckel har kommit.

## Fjärrstyrning

Ronnys sida frågar servern efter launcherns inställningar var 2:a minut och skickar samtidigt plattans lista över installerade appar.
Under Inställningar → Launcher ser du när plattan senast hörde av sig, vilken version den kör, och kan välja appar, ordning, namn,
genvägar till webbsidor, skärmen alltid på, helskärm och "Ladda om Ronnys sida på plattan".

## Stopp för nya appar (enhetsägare)

När launchern är enhetsägare kan inga appar installeras på plattan, varken från Play Butik, webbläsare eller med adb, även när
kioskläget är av. Launchern uppdaterar sig själv ändå. Andra appar uppdateras bara medan spärren är öppen. Koden finns i `Appstopp.java`.

- **På plattan:** PIN-menyn → **Installera appar** öppnar Play Butik i 30 minuter. Tryck på rutan igen för att stänga direkt.
- **På håll:** Fjärrhjälp, eller adb: `adb shell am broadcast --user 0 -n se.ronnyhub.launcher/.Appstopp -a se.ronnyhub.launcher.APPSTOPP --ei min 10 --ez play true`.
  `min` är högst 60 och ersätter tiden som är kvar, 0 stänger. `play true` öppnar Play Butik även i kioskläget. Svaret är `result=1`, eller 0 om launchern inte är enhetsägare.
- Spärren stängs när tiden går ut och när plattan startas om. Då försvinner även Play Butik. Play Butik går aldrig att öppna från Ronnys sida, även om den är vald som app.
- En ny app syns för Ronny först när den väljs under Inställningar → Launcher.

## Bygga

GitHub Actions (`.github/workflows/launcher.yml`) bygger APK:n när något under `android/` ändras. På `main` blir det en ny release.
På `dev` blir det en betaversion (förhandsrelease med samma nummerserie), som bara enheter på Beta i hubben hämtar. Slå ihop `dev` till `main` när felet är löst.
För att nya versioner ska kunna installeras över den gamla måste de signeras med samma nyckel: lägg en keystore (alias `ronny`) som
hemligheterna `RH_KEYSTORE_B64` och `RH_KEYSTORE_LOSEN` under Settings → Secrets and variables → Actions. Utan dem används en
tillfällig nyckel, och då måste den gamla appen avinstalleras före varje uppdatering.
Hemligheterna lades in 2026-12-12; alla byggen från och med då signeras med samma nyckel (en gång till: avinstallera en app byggd före dess).
