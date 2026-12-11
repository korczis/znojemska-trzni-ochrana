+++
title = "Worktree a mesh: souběžná práce bez kolizí"
description = "Jak Majordomus odděluje souběžnou práci na webu Znojemské tržní ochrany: worktree pro každou větev, rozsah úkolu, nárok na meshi a důvěra jen zapsaným strojům."
template = "technologie.html"

[extra]
poradi = 5
blok = "mesh"
+++

Na webu najednou pracuje víc agentů: jeden píše texty služeb, druhý stránky, třetí úvodní
stránku. Kdyby sdíleli jeden pracovní adresář, přepisovali by si soubory. Majordomus jim dává
oddělená místa a viditelné nároky.

## Worktree pro každou větev

Každá větev má vlastní linked worktree, sourozence hlavního checkoutu s příponou `-wt` a se
jménem větve. Vytváří ho `majordomus worktree create <větev>`, nikdo si cestu nevymýšlí. Hlavní
checkout drží trunk.

## Rozsah úkolu

Úkol při startu vyjmenuje cesty, na které smí sáhnout. Když práce vyžaduje další soubor,
rozsah se rozšíří příkazem `majordomus scope widen` s důvodem. Jinak `check` změnu odmítne.

## Mesh

Sdílené servery Majordomu se na lokální síti najdou a vedou společný deník relací, nároků
a předávek. Mesh je zavřený, dokud se stroj nezapíše: s politikou `deny_unknown` neotevře
stroj bez zapsaného veřejného klíče ani socket. Úkol se nesmí uzavřít jako dokončený, dokud
jeho rozsah není nárokovaný na meshi. Ostatní tak vidí, na čem kdo pracuje.
