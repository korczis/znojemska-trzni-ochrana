# Znojemská tržní ochrana

Pouliční divadlo pro váš stánek na znojemských adventních trzích: **bordel**, nebo **klid**,
vždy půl na půl. Každé vystoupení je humorná scénka, kterou si stánkař objedná pro svůj vlastní
stánek a hraje se s jeho souhlasem; nikdy nemíří na sousedy, zákazníky ani kolemjdoucí
([ADR 0001](.ai/repo/adrs/0001-street-theatre-for-hire.md)). Orientační ceny, nezávazná
poptávka, žádná platba na webu.

**Web:** https://korczis.github.io/znojemska-trzni-ochrana/ ·
**API:** [/api/](https://korczis.github.io/znojemska-trzni-ochrana/api/) ·
**Matice existence:** [/projekt/](https://korczis.github.io/znojemska-trzni-ochrana/projekt/) ·
**Technologie:** [/technologie/](https://korczis.github.io/znojemska-trzni-ochrana/technologie/)

![Přetahovaná: bordel táhne doleva, klid doprava](docs/pretahovana.svg)

## Co web umí

- **Úvodní stránka jako produktová**: zrcadlený hero (bordel vlevo, klid vpravo, linorytová
  vesta na švu), přepínač strany v adrese (`?strana=bordel`), animovaná přetahovaná 50:50,
  „Jak to funguje“ ve třech krocích, bento dlaždice všech funkcí, prohlídka služeb (karusel
  s ilustracemi, šipky, tečky, přejetí prstem, autoplay jen bez omezeného pohybu; mimo záběr
  nic nebere fokus), „Jak probíhá vystoupení“ ve čtyřech krocích, CTA „Poptat vystoupení“
  v heroi, uprostřed a před poptávkou, lišta s CTA na mobilu (nad patičkou uhne), sticky
  podnavigace se scroll spy na desktopu, FAQ a JSON-LD (PerformingGroup a orientační nabídky
  bez slibu dostupnosti).
  Všechno je proklikávací: název, cena, strana i druh služby vedou na její stránku.
- **Ceník bordel a klid**: obě strany ze stejného souboru `data/services.toml`, stejný počet
  služeb na každé straně (build odmítne ceník, který není 50:50), pořadí odvozené: klasika,
  adventní speciály podle ceny, noční prémie nakonec. Každá služba i balíček má vlastní
  dlouhou stránku a její text žije v `data/texty/<id>.md`.
- **Poptávka**: nezávazná; tlačítko + u vystoupení nebo klik na sloupec grafu. Vánoční dvojka
  se započte sama za každý pár klasik. Poptávka žije v adrese
  (`?o=vanocni-bordel:2,svaty-klid:1`). Tlačítko „Poptat vystoupení“: je-li v `zola.toml`
  vyplněné `extra.contact_email`, otevře e-mail s předvyplněnou poptávkou (`inquiryText`
  v `quote.mjs`); dokud je prázdné, vybere odkaz na poptávku a řekne, že kontakt doplníme.
- **Dorovnání 50:50**: přidá vystoupení slabší strany, až bordel tvoří 50 % ± 5 % poptávky.
- **Přetahovaná**: graf (ECharts), bordel táhne doleva, klid doprava; metrika ceník nebo
  poptávka (`?m=objednavka`), maximalizace (`?max=1`, Escape obnoví).
- **Rozsvícení s pompou**: noční prémie za 999 Kč (fanfáry, odpočítávání, stánek v plné záři)
  s vlastním linorytovým letákem k tisku; řetěz na letáku jde rozsvítit (`?svit=1`). Stará adresa
  `/zapal-stanek/` přesměruje.
- **Stránky služeb**: každá služba a balíček má vlastní stránku `/sluzby/<id>/` (rejstřík
  [/sluzby/](https://korczis.github.io/znojemska-trzni-ochrana/sluzby/), skupiny podle strany
  `/sluzby/bordel/`, `/sluzby/klid/`, `/sluzby/balicky/` a podle druhu `/sluzby/druh/<druh>/`).
  Stránku generuje prebuild z ceníku (`scripts/pages.mjs`): linorytová ilustrace z knihovny
  motivů (`motifs` v `data/services.toml`, `scripts/illustrate.mjs`), sociální karta 1200x630
  PNG vykreslená při buildu (resvg s přibaleným písmem DejaVu Sans z `fonts/`, bez systémových
  písem, takže lokálně i v CI stejně), JSON-LD Service s nabídkou v Kč, Organization
  a BreadcrumbList, protějšek z druhé strany zrcadlově vedle sebe, žebříček cen (ECharts),
  kalkulačka přes `quote.mjs`, záložky, FAQ, obsah textu a poptávka `?o=<id>:<n>`.
  Rejstřík jde hledat (`/sluzby/?q=svarak`).
- **JSON API a MCP**: statické JSON s OpenAPI na Pages (včetně `/api/v1/sluzby/<id>.json`)
  a stdio MCP server s nástroji `cenik`, `kalkulace`, `dorovnat`, `matice`, `sluzba`,
  `vitrina`, `stranky` a `technologie`.
- **Matice existence**: každá funkce proti testům, dokumentaci, gate, stránce, produkci,
  vysvětlení, interaktivitě, API a MCP; build odmítne mezeru. Každá buňka je odkaz na svůj
  důkaz (test, řádek README, gate, stránka, endpoint, nástroj MCP; mezera a důvod vedou na
  záznam funkce). Tabulka jde filtrovat podle názvu, stavu buněk a sloupce a filtr žije
  v adrese (`/projekt/?q=matice&stav=na&sloupec=api`), zpět a vpřed ho obnoví.
- **Výkladní skříň** ([/vitrina/](https://korczis.github.io/znojemska-trzni-ochrana/vitrina/)):
  jak je web postavený, odvozené při buildu z repozitáře (`scripts/vitrina.mjs`). Mapa webu
  jako strom ECharts z `content/` (aliasy jsou přesměrování, ne stránky; větev se rozbalí
  do `?uzel=`, list otevře stránku), komponenty Flowbite nalezené v šablonách s jejich řádky
  a stránkami, UX toky s předvyplněným stavem v adrese, design tokeny bordel a klid v zrcadle
  (světlý i tmavý) a každá knihovna z `package.json` plus Zola a node:test s funkcemi, které
  kód opravdu používá. Strojově `/api/v1/vitrina.json` a MCP nástroj `vitrina`.
- **Standard webu: SEO, mobil a přístupnost** (sekce
  [Standard](https://korczis.github.io/znojemska-trzni-ochrana/vitrina/#standard) výkladní skříně):
  jedna vrstva cest (`scripts/routes.mjs`, `/api/v1/routes.json`, MCP nástroj `stranky`) dává
  každé stránce titulek 10 až 65 znaků, popis 50 až 170, kanonickou adresu, OpenGraph a Twitter,
  JSON-LD s BreadcrumbList a viditelnou drobečkovou navigaci; z ní je i `/llms.txt`, vedle
  `sitemap.xml` a `robots.txt` od Zoly. Vzhled stojí na sémantických tokenech Flowbite 4
  (`text-heading`, `text-body`, `bg-neutral-*`, `border-default*`, `bg-brand`), Alpine.js
  z `node_modules` drží stav přepínače motivu (`$store.theme`) a inspektoru cest (`?stranka=`).
  Mobile first: pod šířkou 768 px je malý stupeň písma 16 px a každý ovládací prvek mimo
  běžný text má 44 × 44 px. `tests/e2e/standard.spec.mjs` projde každou stránku, na kterou web
  odkazuje, a hlídá hlavičku, jeden h1, kotvy, žádné posouvání do strany, cíle 44 px a písmo
  16 px na 390 px a axe WCAG 2.2 AA ve světlém i tmavém režimu na 390 i 1280 px.
- **Technologie**: sekce `/technologie/` s podstránkami o tom, co pro web dělají
  [Majordomus](https://majordomus.dev/) (pravidla `.ai/`, dokončovací kontrakt, brána
  `scripts/deployed.mjs`, hooky, worktree a mesh, projekce `AGENTS.md`/`CLAUDE.md`/`GEMINI.md`),
  [Algoglyph](https://korczis.github.io/algoglyph/) (dorovnání 50:50 a řazení ceníku krok za
  krokem na skutečném ceníku, `?start=&ks=&krok=`) a rodina Prismatic. Seznamy (všechna pravidla
  s filtrem `?q=&puvod=&trida=`, brány, hooky, desky, veřejné repozitáře) odvozuje
  `scripts/technologie.mjs` z `.ai/`, `.githooks/` a `data/technologie.toml` do
  `/api/v1/technologie.json`; `just links` (`yarn links`, tedy `node scripts/technologie.mjs
  --check-links`, každý dotaz s limitem 15 s) ověří každý vnější odkaz, že každá deska
  Algoglyphu je živá a každý repozitář veřejný. Běží v jobu Verify production po každém nasazení.

## Ceník

<!-- generated:begin prices -->
### Bordel (7×)

| Služba | Cena | Co je v ceně |
|---|---|---|
| **Vánoční bordel** · Klasika | 200 Kč / stánek | U vašeho stánku sehrajeme nekonečnou debatu o tom, jestli je svařák veganský. Lidé se zastaví a zůstanou. |
| **Fronta na přání** · Adventní speciál | 350 Kč / 15 min | Tři herci v kostýmech hrají před vaším stánkem frontu a ptají se, kdo je poslední. Skutečným zákazníkům vždy uhnou. |
| **Koleda na míru** · Adventní speciál | 400 Kč / sloka | Složíme a u vašeho pultu zazpíváme koledu o vašem zboží. Za druhou sloku platíte, i když už ji zpívá půl náměstí. |
| **Svařákový someliér** · Adventní speciál | 450 Kč / degustace | Divadelní degustace u vašeho pultu: vůně hřebíčku, pevná struktura a dlouhý dozvuk kelímku. |
| **Mikulášská reklamace** · Adventní speciál | 500 Kč / výstup | Čert přijde k vašemu stánku reklamovat uhlí. Účtenku samozřejmě sežral. |
| **Živý betlém bez scénáře** · Adventní speciál | 700 Kč / výstup | Tři králové se u vašeho stánku přou, kdo měl vzít myrhu. Jeden nakonec přinese bramborák. |
| **Rozsvícení s pompou** · Noční prémie | 999 Kč / stánek | Noční prémie. Fanfáry, odpočítávání a slavnostní rozsvícení vánočního řetězu na vašem stánku. Diváci tleskají. |

### Klid (7×)

| Služba | Cena | Co je v ceně |
|---|---|---|
| **Svatý klid** · Klasika | 300 Kč / stánek | Vašemu povídavému hostovi nabídneme posluchače z povolání. Od té chvíle je hrášek v salátu náš problém. |
| **Pauza na svařák** · Adventní speciál | 250 Kč / 10 min | Máte pauzu a herec u vaší cedule „Hned jsem zpátky“ hraje výklad, že hned je vánoční jednotka času. |
| **Hráškové příměří** · Adventní speciál | 390 Kč / spor | Mírová ceremonie se dvěma miskami, jednou s hráškem a druhou bez. Ochotní hosté podepíšou, že snědli svoji. |
| **Koledová karanténa** · Adventní speciál | 490 Kč / refrén | Koleda u vašeho stánku, která s každým refrénem ztichne, až skončí šepotem, úklonou a čajem. |
| **Ježíškův audit** · Adventní speciál | 550 Kč / stánek | Herec s deskami třikrát vážně přikývne a vystaví divadelní diplom „Ježíšek neshledal závady“. |
| **Tichá noc** · Adventní speciál | 650 Kč / vystoupení | Sbor nastoupí u vašeho stánku, tři minuty slavnostně mlčí a ukloní se. Přídavek je ještě tišší. |
| **Adventní zázrak** · Adventní speciál | 750 Kč / zázrak | Herec u vašeho pultu sehraje zákazníka, který ví, co chce, zaplatí přesně a poděkuje. Celý stánek je svědkem. |

**Vánoční dvojka · 450 Kč** (místo 500 Kč): Vánoční bordel + Svatý klid. Jedna vesta, dvě strany.

*Orientační ceny. Nezávazná poptávka, žádná platba na webu.*
<!-- generated:end prices -->

## Jak to funguje

```mermaid
flowchart LR
  data[data/services.toml] --> prebuild[scripts/prebuild.mjs]
  features[data/features.toml] --> matrix[scripts/matrix.mjs]
  ai[.ai/ + .githooks/ + data/technologie.toml] --> tech[scripts/technologie.mjs] --> prebuild
  prebuild --> api[static/api: cenik.json, openapi.json, matrix.json, technologie.json]
  matrix --> api
  api --> zola[Zola build]
  zola --> pages[GitHub Pages]
  data --> readme[scripts/readme.mjs] --> md[README + docs/pretahovana.svg]
  data --> mcp[mcp/server.mjs]
  pages --> verify[Verify production: Playwright]
```

Všechno je odvozené z `data/`: web, API, OpenAPI, tabulky a graf v README i MCP server.
Cenová logika je jedna (`static/js/quote.mjs`) pro prohlížeč, MCP i build.

## Vývoj

```sh
yarn install           # Node 22, Zola podle .zola-version
just dev               # zola serve na http://127.0.0.1:1111/
just verify            # build, odvozené soubory, matice, unit + e2e testy, coverage gate
just readme            # přegeneruje tabulky a graf v README
just mcp               # stdio MCP server
just deployed          # servíruje produkce origin/main?
just links             # odpovídá každý vnější odkaz /technologie/? (síť)
```

Gate (`scripts/verify.sh`, CI i lokálně):

- `yarn lint` (Prettier, šířka 100);
- `.zola-version` pinuje Zolu pro CI, deploy i pre-commit hook;
- `yarn readme:check` odmítne zastaralé README nebo graf;
- `yarn matrix` odmítne mezeru v matici existence;
- `yarn test:unit` (node:test) a `yarn test:e2e` (Playwright v Chromiu nad přesně tím
  `public/`, které se nasadí);
- `yarn coverage` odmítne každý řádek `static/js`, `scripts` a `mcp`, který žádný test nespustil
  (V8 coverage z Node i z prohlížeče).

Push na `main` spustí CI, deploy na Pages a **Verify production**: produkce musí servírovat
právě tento commit (`/revision.txt`) a celá e2e sada proběhne proti ní.

### MCP

```sh
claude mcp add znojemska-trzni-ochrana -- node "$PWD/mcp/server.mjs"
```

## Matice existence

<!-- generated:begin matrix -->
| Funkce | tests | docs | enforced | visible | deployed | explained | interactive | api | mcp |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Ceník bordel a klid | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Poptávka | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | ✓ |
| Dorovnání 50:50 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | ✓ |
| Přetahovaná | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · |
| Rozsvícení s pompou | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| JSON API a MCP | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | ✓ | ✓ |
| Matice existence | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Stránky služeb | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Výkladní skříň | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Technologie | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Standard webu: SEO, mobil a přístupnost | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

✓ důkaz · · nevztahuje se (s důvodem) · ✗ mezera. Mezer: 0.
<!-- generated:end matrix -->

## Licence

MIT. UI je postavené na Tailwindu a Flowbite.

## AI agenti

Repozitář je pod dohledem [Majordomu](https://majordomus.dev). Agent začíná v
[AGENTS.md](AGENTS.md), pravidla a policy jsou v [`.ai/`](.ai/).
