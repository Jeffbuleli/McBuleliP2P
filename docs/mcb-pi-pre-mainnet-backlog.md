# McB — backlog pendant l’attente Pi Mainnet (tokens / Launchpad)

Pi Wallet mainnet : message **« THIS FEATURE IS NOT AVAILABLE ON MAINNET YET »** → pas de mint McB, pas de cutover `pi.toml` `status=live` pour l’instant.

Le **testnet** reste la preuve technique (pool, swaps, `pi.toml`, `pool-audit`).

---

## Priorité haute (produit McBuleli)

| Piste | Doc / action |
|-------|----------------|
| **M1** — UI et ledger McB in-app (earn / spend, plus BP) | [mcb-pi-m1-m2-testnet-spec.md](./mcb-pi-m1-m2-testnet-spec.md) · [mcb-pi-vision.md](./mcb-pi-vision.md) |
| **Économie in-app** — earn + achat, pas de McB gratuits bruts | [mcb-utility-economy-policy.md](./mcb-utility-economy-policy.md) |
| **Vision utilité long terme** — 5 axes + pilote 6 mois | [mcbuleli-long-term-utility-vision.md](./mcbuleli-long-term-utility-vision.md) |
| **Airdrop testnet** (campagne optionnelle, off par défaut) | [mcb-testnet-airdrop-policy.md](./mcb-testnet-airdrop-policy.md) |
| **P2P McB** — séquestre pair-à-pair (McB/USDT/PI) | [mcb-p2p-escrow-policy.md](./mcb-p2p-escrow-policy.md) |
| **Adresses Pi** — issuer ≠ team ≠ perso (décision mainnet) | [mcb-pi-wallet-address-roles.md](./mcb-pi-wallet-address-roles.md) |
| **M2** — retraits app → Pi **testnet** | [mcb-pi-m1-m2-testnet-spec.md](./mcb-pi-m1-m2-testnet-spec.md) §3 |
| **Gouvernance 1B** — valider §1–§2, vesting équipe 20 %, fondation 10 % | [mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md) |
| **Sécurité** — retirer clés mainnet du `.env` quotidien ; session ami issuer quand Pi ouvre | [secrets-and-keys.md](./secrets-and-keys.md) |

---

## Priorité moyenne (prêt pour le jour J)

| Piste | Action |
|-------|--------|
| **Wallets `G…`** | Lister les 8 adresses mainnet (même vides) dans `mainnet-split.json` quand les pionniers/comptes existent |
| **App Pi mainnet** | Checklist portail (domaine, validation keys `PI_DOMAIN_VALIDATION_KEY`) | [mcb-pi-partition-vps.md](./mcb-pi-partition-vps.md) |
| **Narrative Launchpad** | Supply story, bucket B (100 M McB + π), utilité McB | [mcb-pi-launchpad-q1-2027.md](./mcb-pi-launchpad-q1-2027.md) |
| **Runbook** | Relire [mcb-pi-mainnet-runbook.md](./mcb-pi-mainnet-runbook.md) après annonce Pi |

---

## Testnet (continuer si besoin démo)

```bash
npm run pi-mcb-token -- pool-audit
npm run pi-mcb-token -- market
```

Pas de `freeze-issuer` sur issuer testnet `GA3EON…` si vous continuez les essais LP.

---

## Ce qu’on ne fait pas maintenant

- Mint **1B** mainnet · cutover `pi.toml` issuer ami `GDFGT…`
- Retourner le compte ami : le **1 π** frais peut rester tant que mint pas fait ; enlever `PI_MCB_ISSUER_SECRET_MAINNET` du `.env` sur Mac quotidien
- Attendre que l’UI Pi Wallet testnet affiche « Liquidity » (index Pi, non bloquant)

---

## Signal de reprise

Pi ouvre tokens custom mainnet **ou** votre slot Launchpad : trustline McB possible sur distributor → reprendre runbook étape 3 (`mint`).