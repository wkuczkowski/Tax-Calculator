## RULES

- Run `pnpm test` and `pnpm lint` yourself before every push. A push to `main` publishes the site at once (GitHub Pages).
- Run `pnpm test:update` only when a snapshot change is intended, and review the diff before committing it.
- For larger changes, open http://localhost:5500/app/ in your browser to manually verify that everything works as expected. Minor edits do not require verification.

## DOCS AND CALCULATION CHECKS

- Any change that affects calculation results, how they are presented, or how the law is interpreted needs an entry in the decision log `docs/decyzje/decyzje-implementacyjne.md`. The entry gives the rule, the legal basis and the reason, and goes in the same commit as the change. The other files in `docs/` are historical reports; do not edit their content (index: `docs/README.md`).
- Tax-year constants live in `app/taxConstants.js` (`TAX_CONSTANTS_BY_YEAR`, metadata with status/source/finalBy in `TAX_CONSTANTS_META_BY_YEAR`, scenarios in `TAX_SCENARIOS`). When a forecast value becomes final, update the value and its metadata and log it in the decision log.
- After any calculation change (`app/script.js`, `app/taxConstants.js`), run `pnpm verify:refmodel`. Expected result: `OK: no unexpected differences`; the only known difference is L-385 (RC2). For larger changes, also run `pnpm verify:breakdown` and `pnpm verify:fuzz`. These scripts are not part of `pnpm test`, so you may run them. Details: `tools/refmodel/README.md`.
- Keep the reference model `tools/refmodel/refModel.mjs` independent of the app. Change it only from the law and the decision log. Never copy code from `app/` into it, and never adjust it to match app output.
