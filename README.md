# Logikgåtan

Logik och problemlösning för åk 7–9 – en utmaning för elever som vill mer: logikrutnät, sanningssägare och lögnare,
kombinatorik, invarianter och färgningsargument, och strategi i enkla spel. Ren HTML, CSS och JavaScript utan byggsteg;
`core.js` är Skolappars stationsmotor (oförändrad), `logic.js` skapar och kontrollerar gåtorna, `app.js` är skärmarna.

## Exakt en lösning – kontrollerat med kod
Alla gåtor skapas av appen och prövas mot alla möjligheter innan de visas:
- **Logikrutnät:** ledtrådar väljs tills precis en av alla 3!·3! = 36 eller 4!·4! = 576 lösningar är kvar, och varje
  ledtråd som inte behövs tas bort igen.
- **Sanningssägare och lögnare:** alla 2ⁿ kombinationer prövas; bara gåtor med exakt en som stämmer används.
- **Hur många sätt?:** varje formel jämförs i testerna med en uppräkning av alla fall.
- **Omöjligt?:** dominobräden avgörs med en matchning (finns en täckning?), muggar, kameleonter och springare med
  sökning över alla ställningar. Bara fall där invarianten (paritet, färg, rest vid division med 3) förklarar svaret används.
- **Vinn spelet:** vinst- och förlustställningar räknas baklänges för varje regel.

`node tests/logic.test.cjs` kör kontrollerna (hundratals gåtor per sort).

## Stationer
1. **Logikrutnätet** – ett genomgånget exempel steg för steg, sedan rutnät med 3 personer (nivå 1), 4 personer (nivå 2)
   och en kö med ”direkt före”, ”bredvid” och ”den ena …, den andra …” (Kluring). Tryck för ✗ och ✓; en bock kryssar
   resten av raden och kolumnen. Fel svar: appen säger vilken ledtråd som inte stämmer.
2. **Sanning eller lögn** – en provare där man väljer roller och ser vilka påståenden som stämmer; sedan gåtor med 2, 3
   och 4 personer, ”exakt två av oss”, ”om … så” och en som inte säger något.
3. **Hur många sätt?** – Listaren skriver upp alla fall (ordning eller inte, upprepning eller inte) och visar formeln.
   Uppgifter: multiplikationsprincipen, kö, prispall, handslag, grupper, koder, diagonaler, block, komplement, anagram,
   runt bord och vägar i ett rutnät (**Utmaning** – Pascals triangel eller val av steg). Fel svar som kommer från ett
   typiskt misstag (lade ihop, dubbelräknade, glömde att 0 inte kan stå först …) får en förklaring av just det.
4. **Omöjligt?** – ett dominobräde att lägga brickor på (dra eller tryck); förutsäg först om det går med två motsatta
   hörn borta. Uppgifter: dominobräden (visa att det går, eller välj beviset för att det inte går), muggar att vända,
   tal på tavlan (summa, skillnad, a·b + a + b), springarens färg och kameleonter. Alla med något att pröva på.
5. **Vinn spelet** – spela stickspelet mot datorn och räkna baklänges (V/F) på en tallinje; sedan vinn mot en dator
   som spelar perfekt: 1–k stickor, ”den som tar sista förlorar”, drag 1, 3 eller 4 (**Utmaning** – period 7) och två
   högar (spegelstrategi). Ett drag till en vinstställning för datorn förklaras och partiet börjar om.
6. **Blandat prov** – 8 frågor ur en bank på 26, med förklaring av varje fel svar.

## Upplägg
- Varje station börjar med en modell att utforska eller ett genomgånget exempel, sedan en omgång på 4–8 uppgifter.
- Nivåstege: Nivå 1 (åk 7–8) → Nivå 2 (åk 9) → **Kluring** (gymnasiesmak). Två rätt i rad på första försöket ger nivå
  upp, en uppgift som missas två gånger ger nivå ner. Högsta nivå visas på resultatet och på startsidan.
- Ledtrådar i tre steg (knuff → metod → ett steg på vägen), aldrig svaret direkt. Rätt på första försöket ger en
  stjärna, utan ledtråd en till. En missad uppgift kommer tillbaka (en liknande) senare i omgången. Inga klockor.
- Fyra rätt i rad på första försöket gör stationen **klar** (visas på startsidan). Svit i rad visas under omgången.
- Efter varje svar: varför. Varje resultat slutar med ”Det här kan du nu” kopplat till Lgr22.

## Lgr22 (`curriculum.json`)
- **MA.7-9.6.1** Strategier för att lösa matematiska problem i olika situationer och inom olika ämnesområden samt värdering av valda strategier och metoder.
- **MA.7-9.4.2** Kombinatoriska principer och hur de kan användas i olika situationer.
- **MA.7-9.1.1** Reella tal och deras egenskaper samt talens användning i matematiska situationer.
- **MA.7-9.2.4** Mönster i talföljder och geometriska mönster samt hur de konstrueras, beskrivs och uttrycks generellt.

Utan konto, utan reklam, inget lämnar enheten (stjärnor, nivåer och ljudval i `localStorage`). Ljud görs i webbläsaren
och appen fungerar utan ljud. Kodsnutten `kotten.js` rapporterar `round_start`, `level`, `hint`, `round_done` och `sound_off`.
