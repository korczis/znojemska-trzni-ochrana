---
schema: adr/v1
id: adr-0001
kind: adr
title: Street theatre for hire, performed for the customer's own stall
status: accepted
date: 2026-12-11
tags:
  - positioning
  - copy
provenance:
  origin: authored
---

# 1. Street theatre for hire, performed for the customer's own stall

## Context

The site began as an openly fictional parody price list ("Platba pouze imaginární kartou").
On 2026-12-11 pull request #1 (`business/real-offer-copy`) proposed recasting it as a real,
inquiry-only business offer, while the running work built it as satire with fifteen long
satirical service texts. Several services, read as a real offer, would disrupt other vendors
(a debate at the neighbouring stall, a fake queue). The owner was asked in Claude Code session
`74281686-b18e-4ca1-9162-8710e9611b40` on 2026-12-11 (about 16:20 UTC), via AskUserQuestion,
verbatim:

> PR #1 (from your account, 16:04) recasts Znojemská tržní ochrana as a real business offer,
> while the running streams build it as an openly fictional satire (disclaimer "Platba pouze
> imaginární kartou", 15 long satirical texts already written). Which positioning should the
> site have?
>
> Options: "Street theatre for hire (Recommended)": a real offer, but every act is a humorous
> performance a stall holder orders for their OWN stall, with consent (no disruption of
> neighbours); copy and texts rewritten in that framing, prices indicative with an inquiry
> CTA, PR #1's intent merged in that form. "Keep it satire". "Real business per PR #1".

Answer, verbatim: "Street theatre for hire (Recommended)".

## Decision

Znojemská tržní ochrana is presented as a real street-theatre troupe for the Znojmo Advent
markets. Every service is a humorous performance that a stall holder orders for their own
stall; nothing is done to another vendor, a customer or a passer-by without their consent.
Prices are indicative ("orientační cena"); the order becomes a non-binding inquiry
("nezávazná poptávka") whose link can be shared; there is no payment, booking or confirmed
availability on the site. The bordel / klid symmetry, the humour and the prices stay.

## Alternatives rejected

- Keep it satire: the owner wants the site to promote a business.
- Real business per PR #1 as written: it keeps service descriptions that, as a real offer,
  would disrupt other vendors, and leaves their legal and consent review open.

## Consequences

- `data/services.toml` (descriptions, disclaimer) and every text in `data/texty/` are rewritten
  in the performance-for-your-own-stall framing; no act targets a neighbour.
- Calls to action ask for an inquiry, not a purchase; the inquiry contact channel is the
  owner's to provide and is configured, never invented.
- Pull request #1 is superseded by the implementation of this decision and closed with a link
  to it once it lands.
