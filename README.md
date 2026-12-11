# Månadsrapporten

**Se vart företagets pengar tog vägen förra månaden, som ett flöde du kan klicka i.**

Månadsrapporten läser din bokföring i [Accounted](https://accounted.se) och visar månaden på en sida. Intäkterna rinner in från vänster och delar upp sig i kostnaderna till höger. Det som blir kvar samlas i grönt. Under flödet ser du kassan, momsen, obetalda fakturor och tre saker som är värda att veta om månaden.

Sidan bara läser. Den bokför inget och ändrar inget i Accounted.

![Översikt: pengaflödet för november i ett påhittat exempelföretag](docs/oversikt.png)

https://github.com/FamVibe/manadsrapporten/raw/main/docs/demo.mp4

[Prova med exempelföretaget](https://famvibe.github.io/manadsrapporten/) (påhittade siffror, ingen inloggning)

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

Sidan öppnas på `http://localhost:5174`. Klistra in en API-nyckel från Accounted (Inställningar, API-nycklar) längst ner på sidan. Nyckeln behöver behörigheten `reports:read`. För delen om obetalda fakturor behövs också `invoices:read` och `suppliers:read`. Nyckeln hålls bara i minnet i servern på din dator tills du stänger den. Den skickas aldrig till webbläsaren och sparas inte på disk.

Du kan också ge nyckeln när du startar:

```
# Windows PowerShell
$env:ACCOUNTED_API_KEY="gnubok_sk_..."; npm start

# macOS och Linux
ACCOUNTED_API_KEY=gnubok_sk_... npm start
```

**3. Bara titta**
Öppna `index.html` i webbläsaren, eller länken ovan. Då visas ett påhittat exempelföretag.

## Vad sidan visar

**Pengaflödet.** Resultaträkningen för månaden, grupperad som Accounted själv grupperar den (till exempel Lokalkostnader eller Reklam och PR). De största grupperna visas var för sig och resten samlas i Övrigt. Går månaden med förlust visas underskottet som ett eget flöde in. Klicka på ett flöde för att se verifikationerna bakom det.

![Verifikationerna bakom ett flöde](docs/verifikationer.png)

**Året.** En stapel per månad för pengar in och ut, och en prick för resultatet. Klicka på en månad eller tryck på Spela upp året.

**Läget.** Saldot på kassa- och bankkonton (19xx) och hur det rörde sig under månaden. Momsen enligt momskontona (26xx) vid månadens slut. Obetalda kundfakturor och leverantörsfakturor just nu.

**Värt att veta.** Tre meningar om det som sticker ut, till exempel förfallna kundfakturor, en kostnad som tar stor del av månaden, resultatet jämfört med månaden innan eller hur länge kassan räcker i samma takt.

![Kassan, momsen och obetalt](docs/laget.png)

Sidan fungerar på mobilen också.

<img src="docs/mobil.png" alt="Månadsrapporten på en mobil" width="300">

## Fungerar för alla företag

Rapporten använder grupperna i Accounteds resultaträkning i stället för en egen lista med konton. Därför fungerar den för aktiebolag och enskild firma i alla branscher, med alla kontoplaner som följer BAS. Räkenskapsår som inte följer kalenderåret, och ett första räkenskapsår som är längre eller kortare än tolv månader, hanteras också.

Siffrorna är preliminära så länge räkenskapsåret är öppet, och sidan säger det. Använder företaget kontantmetoden visas det också, eftersom en faktura då syns i resultatet först när den är betald.

## Vad sidan hämtar

| Det du ser | Källa i Accounted |
| --- | --- |
| Pengaflödet | Resultaträkningen för månaden |
| Året | Nyckeltalsrapporten (intäkter och kostnader per månad) |
| Kassan | Huvudboken för konto 1900–1999 |
| Momsen | Balansräkningen vid månadens slut |
| Obetalt | Listorna över kundfakturor och leverantörsfakturor |
| Verifikationer | Huvudboken för de konton som ingår i flödet |

I Claude används de här verktygen i Accounteds koppling, och inga andra: `accounted_list_fiscal_periods`, `accounted_get_kpi_report`, `accounted_get_income_statement`, `accounted_get_general_ledger`, `accounted_get_balance_sheet`, `accounted_list_invoices` och `accounted_list_supplier_invoices`. Alla läser.

Den lokala servern (`server.js`) har inga anrop som skriver till Accounted. Den svarar bara på anrop från din egen dator och har inga externa paket.

## Filer

- `index.html` är hela sidan, med exempelföretaget inbyggt
- `server.js` är den lokala servern som hämtar från Accounteds API med din nyckel
- `docs/` innehåller bilderna och videon ovan

## Licens

MIT
