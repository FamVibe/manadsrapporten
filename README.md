# Månadsrapporten

**Se vart företagets pengar tog vägen förra månaden, som ett flöde du kan klicka i.**

Månadsrapporten läser din bokföring i [Accounted](https://accounted.se) och visar månaden på en sida. Intäkterna rinner in från vänster och delar upp sig i kostnaderna till höger. Det som blir kvar samlas i grönt. Under flödet ser du kassan, momsen, obetalda fakturor och tre saker som är värda att veta om månaden.

Sidan bara läser. Den bokför inget och ändrar inget i Accounted.

![Översikt: pengaflödet för november i ett påhittat exempelföretag](docs/oversikt.png)

https://github.com/FamVibe/manadsrapporten/raw/main/docs/demo.mp4

[Prova med exempelföretaget](https://famvibe.github.io/manadsrapporten/) (påhittade siffror, ingen inloggning)

## Funktioner

- **Animerat pengaflöde:** månadens resultaträkning som ett flöde från intäkter till kostnader. Det som blir kvar visas i grönt. Ett underskott visas som ett eget flöde in, i rött.
- **Verifikationerna bakom varje flöde:** klicka på ett flöde så hämtas raderna ur huvudboken med datum, verifikationsnummer, konto, text och belopp.
- **Spela upp året:** månaderna visas en i taget, och flödet växer och krymper mellan dem. Under flödet finns en stapel per månad för pengar in och ut, och en prick för resultatet.
- **Kassan:** saldot på alla kassa- och bankkonton (1900–1999) vid månadens slut, hur mycket det ändrades och en kurva dag för dag.
- **Momsen:** moms att betala eller få tillbaka enligt momskontona (26xx och 1650) vid månadens slut.
- **Obetalt just nu:** obetalda kundfakturor och leverantörsfakturor, där de som har passerat förfallodagen markeras i rött.
- **Värt att veta:** tre meningar om det som sticker ut, till exempel förfallna fakturor, en kostnad som tar stor del av månaden, resultatet jämfört med månaden innan eller hur länge kassan räcker i samma takt.
- **Alla företag:** använder grupperna i Accounteds egen resultaträkning, så den fungerar för aktiebolag och enskild firma i alla branscher. Räkenskapsår som inte följer kalenderåret, och ett första år som är kortare eller längre än tolv månader, hanteras också.
- **Ärliga siffror:** säger när siffrorna är preliminära, när banken inte har synkats på ett tag och när företaget använder kontantmetoden.
- **Mobil och tangentbord:** fungerar på telefonen. Byt månad med piltangenterna och stäng verifikationerna med Esc. Rörelserna stängs av om du har valt minskade rörelser i datorns inställningar.
- **Spara som PDF:** knappen PDF gör en A4-rapport för månaden med pengaflödet, alla grupper med belopp och andel, kassan, momsen, obetalda fakturor, de tre insikterna och året som tabell. Bra att spara, skicka till en kompanjon eller ta med till redovisningskonsulten.
- **Inbyggt exempelföretag:** visar ett påhittat företag tills du kopplar din egen bokföring.
- **Kopplingsguide med kontroll:** knappen Koppla Accounted visar stegen för att skapa och klistra in en nyckel. Sedan provar sidan varje del av Accounted och bockar av det som fungerar, eller säger vilken behörighet som saknas.

## Kom igång

Det finns tre sätt. Alla visar samma rapport.

**1. I Claude (enklast)**
Koppla Accounted i Claude och öppna sidan som en artifact där. Den läser din bokföring direkt med kopplingen. Du behöver ingen nyckel och ingen installation.

**2. På din egen dator**
Du behöver [Node.js](https://nodejs.org) 18 eller senare.

```
git clone https://github.com/FamVibe/manadsrapporten.git
cd manadsrapporten
npm start
```

Sidan öppnas på `http://localhost:5174`. Klicka på **Koppla Accounted** högst upp, så får du tre steg:

1. **Skapa en API-nyckel i Accounted.** Gå till Inställningar, API och MCP. Under Utvecklare klickar du på Skapa nyckel. Ge den ett namn och välj snabbvalet **Bara läsa** under Behörigheter. Sidan använder `reports:read` (krävs), `invoices:read` och `suppliers:read`.
2. **Klistra in nyckeln** och klicka på Koppla.
3. **Kontrollen** provar varje del av Accounted som rapporten använder och bockar av dem en i taget: nyckeln, räkenskapsåret, månadsöversikten, resultaträkningen, kassan, momsen, kundfakturorna och leverantörsfakturorna. Saknas en behörighet står det vilken.

https://github.com/FamVibe/manadsrapporten/raw/main/docs/koppla.mp4

![Steg för att koppla Accounted](docs/koppla-1.png)

![Kontrollen när allt fungerar](docs/koppla-2.png)

I Claude visar samma knapp, Kopplingen, bara kontrollen, eftersom ingen nyckel behövs där.

Du kan också ge nyckeln när du startar:

```
# Windows PowerShell
$env:ACCOUNTED_API_KEY="gnubok_sk_..."; npm start

# macOS och Linux
ACCOUNTED_API_KEY=gnubok_sk_... npm start
```

**Starta med ett dubbelklick (Windows)**
När du har hämtat koden en gång behöver du inte öppna PowerShell. Dubbelklicka på `start.cmd` i mappen `manadsrapporten`, så startar servern och webbläsaren öppnas. Stäng det svarta fönstret när du är klar. Vill du ha den på skrivbordet: högerklicka på `start.cmd`, välj Visa fler alternativ, Skicka till och Skrivbord (skapa genväg).

**Slippa klistra in nyckeln varje gång**
Spara nyckeln en gång i Windows. Kör det här i PowerShell, med din egen nyckel:

```
setx ACCOUNTED_API_KEY "gnubok_sk_..."
```

Logga ut från Windows och in igen, eller starta om datorn. Sedan hittar servern nyckeln själv varje gång du startar, och sidan visar din bokföring direkt. Använd en nyckel med bara läsbehörighet. Nyckeln ligger då sparad i ditt Windows-konto. Ta bort den när du inte vill ha den kvar:

```
reg delete HKCU\Environment /v ACCOUNTED_API_KEY /f
```

Du kan också återkalla nyckeln i Accounted under Inställningar, API och MCP.

**3. Bara titta**
Öppna `index.html` i webbläsaren, eller länken ovan. Då visas exempelföretaget.

## Säkerhet och integritet

- **Bara läsning:** koden innehåller inga anrop som skriver till Accounted. I Claude får sidan bara använda åtta verktyg, och alla läser. Den lokala servern gör bara GET-anrop mot Accounteds API.
- **Nyckeln stannar hos dig:** API-nyckeln hålls bara i minnet i servern på din dator tills du stänger den. Den skickas bara till Accounted, aldrig till webbläsaren, och sidan sparar den aldrig på disk. Vill du slippa klistra in den kan du själv välja att spara den i Windows, se Kom igång.
- **Koppla från när du vill:** knappen Koppla från högst upp gör att servern glömmer nyckeln direkt, och sidan går tillbaka till exemplet. I Claude byter Visa exemplet till det påhittade företaget, så att du kan visa sidan utan dina siffror. Själva kopplingen till Accounted tar du bort i Claudes inställningar.
- **Bara lokalt:** servern lyssnar bara på `127.0.0.1:5174` och svarar bara på anrop från den egna sidan.
- **Testnycklar fungerar:** du kan prova med en testnyckel från Accounted (`gnubok_sk_test_...`).
- **Inga extra beroenden:** servern använder inga externa paket. Sidan har ingen statistik och inga spårare. Det enda den hämtar utanför Accounted är typsnitten från Google Fonts, och PDF-verktyget jsPDF från cdnjs när du klickar på PDF. Själva PDF:en skapas i din webbläsare och skickas ingenstans.
- **Exemplet är påhittat:** exempelföretaget och alla siffror i bilderna och videon är påhittade. Utan koppling skickar sidan inget någonstans.

## Tester

```
npm test
```

Testerna behöver inga extra paket. De kontrollerar räknelogiken (flödet, underskott, momsen, kassan, månader i brutna räkenskapsår, belopp på svenska och insikterna), att exempelföretagets månader stämmer med nyckeltalen, och den lokala servern mot ett låtsas-Accounted:

- att servern bara läser
- att nyckeln aldrig skickas tillbaka
- att andra datorer och sidor nekas
- att `server.js` och `.git` inte kan hämtas
- att en saknad behörighet sägs i stället för att visas som 0 kr

Ingen riktig bokföring och ingen riktig nyckel behövs.

## Vad sidan hämtar

| Det du ser | Källa i Accounted |
| --- | --- |
| Pengaflödet | Resultaträkningen för månaden |
| Året | Nyckeltalsrapporten (intäkter och kostnader per månad) |
| Kassan | Huvudboken för konto 1900–1999 |
| Momsen | Balansräkningen vid månadens slut |
| Obetalt | Listorna över kundfakturor och leverantörsfakturor |
| Verifikationer | Huvudboken för de konton som ingår i flödet |

Verktygen i Claude: `accounted_list_fiscal_periods`, `accounted_get_kpi_report`, `accounted_get_income_statement`, `accounted_get_general_ledger`, `accounted_get_balance_sheet`, `accounted_list_invoices`, `accounted_list_supplier_invoices` och `accounted_get_agent_briefing`, som bara används för företagets namn.

## Skärmbilder

**Verifikationerna bakom ett flöde**

![Verifikationerna bakom ett flöde](docs/verifikationer.png)

**Kassan, momsen, obetalt och tre saker att veta**

![Kassan, momsen och obetalt](docs/laget.png)

**På mobilen**

<img src="docs/mobil.png" alt="Månadsrapporten på en mobil" width="300">

## Filer

- `index.html` är hela sidan, med exempelföretaget inbyggt
- `server.js` är den lokala servern som hämtar från Accounteds API med din nyckel
- `start.cmd` startar sidan med ett dubbelklick i Windows
- `test.js` innehåller testerna
- `docs/` innehåller bilderna och videorna. Allt i dem är påhittat, även företaget i kopplingsvideon.

## Licens

Månadsrapporten är öppen källkod under [MIT-licensen](LICENSE). Copyright (c) 2026 Berglin Studio.

Det betyder att du får:

- använda den, både privat och i ditt företag
- ändra den och bygga vidare på den
- dela den och sälja det du bygger med den

Det enda som krävs är att licenstexten och copyright-raden följer med när du delar koden.

Koden lämnas som den är, utan garantier. Rapporten är ett hjälpmedel för att förstå din bokföring och ersätter inte bokslut, deklaration eller råd från en redovisningskonsult. Stäm av viktiga siffror i Accounted.

Månadsrapporten är ett fristående projekt. Det är inte gjort av Accounted, men det använder Accounteds öppna API och koppling.
