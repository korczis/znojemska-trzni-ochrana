+++
title = "Pravidla v .ai/: co platí pro každou změnu webu"
description = "Úplný seznam pravidel, která Majordomus vynucuje ve webu Znojemské tržní ochrany: výchozí sada, flotila a pravidla projektu, s třídou, příkazy a odkazem na zdroj."
template = "technologie.html"

[extra]
poradi = 3
blok = "pravidla"
+++

Pravidlo je soubor Markdownu s hlavičkou YAML v `.ai/repo/rules/`. Hlavička říká, co pravidlo
je (identita, verze, třída) a který příkaz ho vynucuje. Tělo vysvětluje proč. Sada se jen
sčítá: výchozí pravidla Majordomu, k nim balíček flotily a nakonec pravidla tohoto projektu.
Nic se nepřepisuje a nic se nevypíná.

## Třídy

- **Blokující** pravidlo zastaví příkaz, který ho vynucuje (`doctor`, `check`, `finish`).
- **Doporučující** pravidlo se nahlásí a práce pokračuje.

Tabulka níže se při každém buildu čte z `.ai/repo/rules/`. Když přibude pravidlo, přibude
i řádek, aniž by ho kdo psal ručně.
