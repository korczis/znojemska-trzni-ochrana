+++
title = "Hotovo znamená nasazeno: dokončovací kontrakt a brána produkce"
description = "Jak Majordomus rozhoduje, že je změna webu Znojemské tržní ochrany hotová: dokončovací kontrakt, brány CI, scripts/deployed.mjs s kódy 0, 10, 12 a ověření produkce v Playwrightu."
template = "technologie.html"

[extra]
poradi = 4
blok = "hotovo"
+++

Zelený pull request není hotová práce. Hotová práce je ta, kterou servíruje produkce a kterou
na produkci prošel prohlížeč. Tenhle web to nechává rozhodnout stroj, ne slib.

## Tři fakta, přečtená, ne předpokládaná

1. **Na trunku:** commit úkolu je předkem `origin/main` (po `git fetch`).
2. **Servírováno:** produkce v `/revision.txt` jmenuje commit, který ho obsahuje.
3. **Ověřeno:** nejnovější běh workflow Pages pro ten commit prošel joby CI, Deploy
   a Verify production. Verify production pouští celou sadu Playwright proti živému webu.

Všechny tři čte `scripts/deployed.mjs`. Vrací **0**, když platí všechny tři, **10**, když
některý ještě ne (není sloučeno, neservíruje se, neověřeno), a **12**, když to nejde zjistit
(síť, chybějící `gh`, nečitelná odpověď). V `.ai/repo/ci/gates.yaml` je zapsaný jako brána
`at-finish` a policy zapíná `publication_current` v dokončovacím kontraktu. Proto
`majordomus finish --outcome completed` tuto bránu spouští naživo a dokud nevrátí 0,
nic nezapíše.

## Proč nejnovější běh

Kdyby rozhodoval kterýkoli úspěšný běh, pozdější spuštění téhož commitu, které na produkci
selhalo, by se ztratilo. Proto se čte jen nejnovější. Stejně tak se adresa `/revision.txt`
ptá pokaždé s jiným parametrem, aby nedostala odpověď z mezipaměti CDN.
