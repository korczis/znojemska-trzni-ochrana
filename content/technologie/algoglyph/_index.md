+++
title = "Algoglyph: algoritmy webu nakreslené tak, aby se daly číst"
description = "Jakou roli hraje Algoglyph ve webu Znojemské tržní ochrany: vysvětluje dorovnání 50:50 a řazení ceníku, krok za krokem na skutečném ceníku, s odkazy na živé desky Algoglyphu."
template = "technologie-section.html"

[extra]
poradi = 7
blok = "algoglyph"
+++

[Algoglyph](https://korczis.github.io/algoglyph/) je galerie desek. Na každé běží jeden
algoritmus nebo fyzikální systém živě v prohlížeči a každé číslo na ní se měří z běžícího
stavu. Tento web jeho kód nenačítá a neimportuje. Jeho role je výkladová: dva algoritmy, na
kterých ceník stojí, tu ukazujeme stejným způsobem, krok za krokem na skutečných datech.

## Algoritmy tohoto webu

- [Dorovnání 50:50](/znojemska-trzni-ochrana/technologie/algoglyph/dorovnani-50-50/):
  hladové doplňování slabší strany objednávky, dokud trh není v rovnováze.
- [Řazení ceníku](/znojemska-trzni-ochrana/technologie/algoglyph/razeni-ceniku/):
  odvozené pořadí služeb, nejdřív klasika, pak adventní speciály podle ceny, noční prémie
  nakonec.

Oba krokovače počítají přes `static/js/quote.mjs`, tedy přes stejnou cenovou logiku, kterou
používá objednávka na úvodní stránce i MCP server. Ukázka tedy nemůže ukazovat něco jiného,
než co web dělá.
