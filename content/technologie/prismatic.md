+++
title = "Prismatic: rodina projektů, ze které web čerpá"
description = "Jakou roli hraje Prismatic ve webu Znojemské tržní ochrany: Majordomus vzešel z rodiny Prismatic, pravidla flotily platí pro všechny její weby. Veřejné repozitáře a odkazy."
template = "technologie.html"

[extra]
poradi = 10
blok = "prismatic"
+++

Prismatic je rodina projektů téhož autora. Jejím jádrem je platforma, která se vyvíjí
v soukromém repozitáři, a kolem ní vznikají nástroje a weby, které veřejné jsou.

## Role pro tento web

- **Majordomus pochází z rodiny Prismatic.** Jeho repozitář se jmenuje
  `prismatic-majordomus` a vše, co dělá pro tento web, popisuje sekce
  [Majordomus](/znojemska-trzni-ochrana/technologie/majordomus/).
- **Pravidla flotily.** `majordomus init` do repozitáře nainstaloval výchozí pravidla
  Majordomu; balíček pravidel flotily (`.ai/repo/rules/vendor/fleet/`) přidal
  `majordomus rules vendor update` a jeho `MANIFEST` drží otisk každého souboru. Ten samý balíček platí pro všechny weby rodiny:
  hotovo znamená nasazeno a ověřeno, každá funkce existuje na všech plochách (testy, docs,
  UI, API, MCP), UI stojí na Flowbite Pro.
- **Sesterské weby.** Matice existence, statické JSON API a stdio MCP server jsou vzory,
  které flotila sdílí.
