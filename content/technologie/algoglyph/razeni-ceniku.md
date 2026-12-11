+++
title = "Řazení ceníku krok za krokem: odvozené pořadí služeb"
description = "Jak web Znojemské tržní ochrany řadí ceník: klasika, adventní speciály podle ceny, noční prémie nakonec, shoda podle id. Řazení vkládáním krok za krokem na skutečném ceníku."
template = "technologie.html"

[extra]
poradi = 9
blok = "razeni"
+++

Pořadí služeb se nepíše ručně. V `data/services.toml` stojí služby v libovolném pořadí
a funkce `sortServices` ze `static/js/quote.mjs` je seřadí porovnáním `compareServices`:

## Klíče porovnání

1. **Druh:** klasika před adventním speciálem a speciál před noční prémií.
2. **Cena:** levnější dřív.
3. **Id:** při shodě rozhodne abecední pořadí id, aby bylo pořadí vždy stejné.

`sortServices` volá `Array.prototype.sort`, které je ve V8 (Chrome, Node) implementováno jako
Timsort, stabilní a adaptivní řazení. Krokovač níže používá totéž porovnání v řazení
vkládáním, protože to se dá sledovat po jednotlivých přesunech. Výsledek musí být a je stejný
jako pořadí, které web vypisuje.
