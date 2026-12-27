# Ronnys Hub

En lugn och glad startsida för Ronny på hans surfplatta: quiz och bildspel från familjen, med rådjur, kaniner och fåglar som rör sig i ett Roslagslandskap i bakgrunden.

## Hur det hänger ihop

- **Sidan** är en Google Apps Script-webbapp, kopplad till kalkylarket *Ronnys Hub – data* i `Min enhet/AI/Ronnyhub`. Koden ligger i mappen [`appscript/`](appscript).
- **Synk med Drive** fungerar som i Service 2027:
  - `Ronnyhub/Kod` får en kopia av koden var 5:e minut.
  - Nya filer läggs i `Ronnyhub/Import` och importeras under *Admin → Skriptfiler*.
  - `Ronnyhub/Backup` sparar de 5 senaste säkerhetskopiorna.
  - Bilder hamnar i `Ronnyhub/Media`.
- **Beta och live:** import och publicering går först till beta. "Skicka beta till live" lägger samma version på live.
- **Den här GitHub-sidan** (`index.html`) visar live-sidan i helskärm, utan Googles varningsrad. Live-adressen står i `config.js`.

## Ronnys launcher (Android)

En app som gör Ronnys sida till hemskärm på plattan, med en app-låda som styrs från familjesidan. Se [`android/README.md`](android/README.md).

## Länkar

- Ronnys platta: `https://grutek.github.io/Ronnyhub/?r=<Ronnys nyckel>`. Den färdiga länken finns under *Admin → Användare*. Sidan kommer ihåg nyckeln, så appen på hemskärmen fortsätter att fungera.
- Familjen: `https://grutek.github.io/Ronnyhub/?familj=1`

## Filer i `appscript/`

| Fil | Vad den gör |
| --- | --- |
| `Kod.gs` | Sidorna, inloggning, quiz/bildspel, ordningen på Ronnys sida, användare |
| `Koppla.gs` | Kopplar Ronnys platta med en kod som godkänns i Savidden Hub |
| `export.gs` | Export/import mot Drive, beta → live, Skriptfiler-panelen, `installera()` |
| `Bilder.gs` | Uppladdning, bildförslag från Wikimedia Commons/Openverse |
| `Startquiz.gs` | Fem startquiz (Väddö, plåtslageri, gården, 50-/60-talet, djuren) |
| `Ronny.html` | Ronnys sida: klocka, kort som rullar sakta, quiz och bildspel med uppläsning |
| `Bakgrund.html` | Det animerade landskapet. Himlen följer tiden på dygnet |
| `Familj.html` | Familjens sida: inloggning, quizbyggare, bildspel, admin |
| `Gemensam.html` | Små hjälpfunktioner som båda sidorna använder |
