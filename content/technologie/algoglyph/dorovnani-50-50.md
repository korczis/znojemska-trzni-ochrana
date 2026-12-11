+++
title = "Dorovnání 50:50 krok za krokem: hladový algoritmus ceníku"
description = "Jak web Znojemské tržní ochrany dorovná objednávku na 50:50: hladový výběr nejdražší služby slabší strany, která se vejde do rozdílu, interaktivně na skutečném ceníku."
template = "technologie.html"

[extra]
poradi = 8
blok = "dorovnani"
+++

Trh je v rovnováze, když bordel tvoří 50 % objednávky s tolerancí ± 5 %. Tlačítko
**Dorovnat na 50:50** na [úvodní stránce](/znojemska-trzni-ochrana/#objednavka) volá funkci
`balanceOrder` ze `static/js/quote.mjs`. Ta dělá přesně tohle:

## Jeden krok

1. Spočítá součty obou stran objednávky (bez slev balíčků) a verdikt.
2. Je-li objednávka prázdná nebo v rovnováze, končí.
3. Lehčí strana je ta s menším součtem a rozdíl je absolutní hodnota rozdílu součtů.
4. Ze služeb lehčí strany, seřazených podle ceny, vezme **nejdražší, která se do rozdílu
   ještě vejde**. Když se nevejde žádná, vezme nejlevnější.
5. Přidá jednu jednotku a začne znovu, nejvýš 200 kroků.

## Proč hladově

Je to stejná myšlenka jako u first fit decreasing v úloze plnění košů: velké kusy nejdřív,
malé dorovnají zbytek. Přesnou odpověď na otázku, které služby rozdíl vyplní nejlépe, by dalo
dynamické programování batohu. Na tomto ceníku hladový krok skončí v toleranci během pár
kroků a je srozumitelný. Krokovač níže ho pouští na skutečném ceníku.
