+++
title = "Majordomus: dohled nad tím, jak web vzniká"
description = "Jakou roli hraje Majordomus ve webu Znojemské tržní ochrany: pravidla v .ai/, rozsah úkolů, dokončovací kontrakt, brána nasazení, git hooky, worktree a mesh."
template = "technologie-section.html"

[extra]
poradi = 2
blok = "majordomus"
+++

[Majordomus](https://majordomus.dev/) je nástroj, který dohlíží na AI vrstvu repozitáře.
Agenti, kteří na webu pracují (Claude, Codex, Gemini i člověk), dostávají jedna pravidla
z jednoho místa, adresáře `.ai/`. Majordomus je čte, promítá do instrukčních souborů
a vynucuje v gitových hácích a při dokončení úkolu. Sám žádný model nevolá. Běží lokálně
a rozhoduje jen podle souborů a gitu.

## Co přesně v tomto repozitáři dělá

1. **Drží pravidla.** V `.ai/repo/rules/` je výchozí sada Majordomu, balíček pravidel
   flotily a pravidla, která si napsal tento projekt. Jejich úplný seznam, odvozený při
   buildu, je na stránce [Pravidla](/znojemska-trzni-ochrana/technologie/majordomus/pravidla/).
2. **Ohraničuje každý úkol.** Práce začíná příkazem `majordomus start` se seznamem cest,
   na které úkol smí sáhnout. `majordomus check` odmítne změnu mimo ně.
3. **Rozhoduje, kdy je hotovo.** `majordomus finish --outcome completed` projde dokončovací
   kontrakt z policy řádek po řádku a odmítne úkol, dokud produkce neservíruje jeho commit.
   Podrobně na stránce [Hotovo znamená nasazeno](/znojemska-trzni-ochrana/technologie/majordomus/hotovo-znamena-nasazeno/).
4. **Kontroluje každý commit a push.** Hook `pre-commit` spouští `majordomus doctor`, hook
   `pre-push` spouští `majordomus finish --check`.
5. **Odděluje souběžnou práci.** Každá větev má svůj worktree a každý úkol svůj nárok na
   meshi. Viz [Worktree a mesh](/znojemska-trzni-ochrana/technologie/majordomus/worktree-a-mesh/).
6. **Generuje instrukce pro agenty.** `AGENTS.md`, `CLAUDE.md` a `GEMINI.md` vznikají
   z jedné policy. Viz [Projekce](/znojemska-trzni-ochrana/technologie/majordomus/projekce/).

## Proč to web pouličního divadla potřebuje

Protože komedie funguje jen tehdy, když je řemeslo vážné. Ceník musí být vždy půl na půl,
každý řádek kódu otestovaný a produkce aktuální. Majordomus je důvod, proč nikdo nemůže
napsat „hotovo“, aniž by to platilo.
