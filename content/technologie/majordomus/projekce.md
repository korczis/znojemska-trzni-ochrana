+++
title = "Projekce: AGENTS.md, CLAUDE.md a GEMINI.md z jedné policy"
description = "Jak Majordomus generuje instrukce pro AI agenty webu Znojemské tržní ochrany z jedné policy: regiony mezi značkami, ruční text zůstává, pravidla jen v .ai/."
template = "technologie.html"

[extra]
poradi = 6
blok = "projekce"
+++

Každý AI nástroj čte jiný soubor: Codex a další `AGENTS.md`, Claude Code `CLAUDE.md`, Gemini
`GEMINI.md`. Kdyby je psal člověk, za týden by si odporovaly. Majordomus je generuje z jedné
policy (`.ai/repo/policy.yaml`) příkazem `majordomus update`.

## Region, ne celý soubor

U souboru, který už měl ruční text, zapisuje Majordomus jen region mezi značkami
`majordomus:begin` a `majordomus:end`. Text nad nimi patří projektu. Pravidla v něm ale být
nesmějí: pravidlo, které je v instrukčním souboru a není v `.ai/`, je chyba, a `majordomus
doctor` ji najde. Proto pravidla projektu žijí v `.ai/repo/rules/project/` a `AGENTS.md` na
ně jen odkazuje.
