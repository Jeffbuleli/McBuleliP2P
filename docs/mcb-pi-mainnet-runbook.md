# McB mainnet — runbook (commencer ici)

## ⏸ Bloqué par Pi (déc. 2025 — vérifier avant reprise)

Pi Wallet **Mainnet** affiche souvent **« THIS FEATURE IS NOT AVAILABLE ON MAINNET YET »** sur l’onglet Tokens (trustlines, ajout de jetons, parfois LP). Sans cela :

- pas de trustline distributor via l’UI ;
- Horizon **mainnet** peut refuser `changeTrust` en CLI (déjà observé).

**Ne pas mint 1B** tant que Pi n’a pas ouvert les tokens custom mainnet (souvent aligné **Launchpad / TGE**). Garder **`PI_MCB_NETWORK=testnet`** dans `.env` pour les scripts.

**Préparation déjà faite** : `PI_MCB_ISSUER_SECRET_MAINNET`, `PI_MCB_DISTRIBUTOR_SECRET_MAINNET`, scripts `mint-split` / `freeze-issuer`, `pi.mainnet.toml.example` — reprendre [étape 1](#étape-1--wallets-pi-mainnet-toi-pi-wallet) quand Pi annonce la dispo.

En attendant : [mcb-pi-pre-mainnet-backlog.md](./mcb-pi-pre-mainnet-backlog.md).

---

État **référence on-chain** : Pi **Testnet** McB (`GA3EON…` issuer testnet, pool actif, marché ~11 Test-π). **`pi.toml` prod reste testnet** (`status=test`).

Références : [mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md) · [mcb-pi-token-setup.md](./mcb-pi-token-setup.md)

---

## Étape 0 — Répétition testnet (sans mainnet)

Valider `mint-split` avant de toucher au réseau prod Pi :

```bash
cd ~/Documents/McBuleliP2P
PI_MCB_SPLIT_FILE=content/pi-token/testnet-split.rehearsal.json \
  npm run pi-mcb-token -- mint-split --dry-run --allow-testnet
```

Optionnel (1 McB déplacé sur testnet) :

```bash
PI_MCB_SPLIT_FILE=content/pi-token/testnet-split.rehearsal.json \
  npm run pi-mcb-token -- mint-split --allow-testnet
```

---

## Étape 1 — Wallets Pi **Mainnet** (toi, Pi Wallet)

### Même clé `G…`, deux réseaux

Le **même** secret `S…` donne la **même** adresse `G…` en testnet et en mainnet, mais ce sont **deux comptes distincts** sur Horizon :

- Testnet : `GCOGFX…` peut être actif avec Test-π.
- Mainnet : le **même** `GCOGFX…` n’existe on-chain **que si** le compte a été **activé** sur Pi Mainnet (KYC / migration pionnier, première réception de π, etc.).

Si Pi Wallet affiche ce wallet seulement en testnet : **normal** — tu ne peux pas encore `mint` ni `set-home-domain` avec ce `G…` en mainnet.

### π native = frais (obligatoire)

| Rôle | Besoin de π mainnet |
|------|---------------------|
| **Issuer** | Oui — faible mais non nul : `changeTrust` chez le distributor, `payment` mint depuis l’issuer, `setOptions` `home_domain`, `freeze-issuer` |
| **Distributor** | Oui — trustline, `mint-split`, `create-pool`, LP |
| Buckets (split) | Oui — activer trustline McB + recevoir paiements |

Sans π sur le compte qui signe, la transaction échoue (ce n’est pas un problème de McB).

### Pionnier = souvent un wallet mainnet « primaire »

Si la règle produit Pi est **un pionnier → un wallet mainnet déjà migré**, tu peux te retrouver avec :

- **Un seul** `G…` mainnet actif (celui du pionnier),
- Les autres clés (`GCOGFX…`, etc.) **prêtes en testnet** mais **pas encore activées** en mainnet.

**Conséquence :** le plan « inverser issuer/distributor » reste valide **cryptographiquement**, mais **reporté** jusqu’à ce que **chaque** `G…` utilisé en mainnet soit activé et ait un peu de π. En attendant, seul le testnet McB (`GA3EON…`) continue de servir de référence technique.

### Rôles cibles (quand les comptes mainnet existent)

| Rôle mainnet | Wallet testnet actuel | Action |
|--------------|----------------------|--------|
| **Issuer** (technique) | Ancien **distributor** testnet `GCOGFX…` | Activer **sur mainnet** + déposer un peu de π frais |
| **Distributor** (trésorerie) | Ancien **issuer** testnet `GA3EON…` | Idem |

**Plan B temporaire :** utiliser le **wallet pionnier mainnet déjà actif** comme **distributor** (ops) au TGE, et créer/activer l’**issuer** technique dès qu’un second wallet mainnet est possible — ou l’inverse selon gouvernance, tant que issuer ≠ distributor.

Créer **6 à 8 wallets** supplémentaires (ou regrouper des buckets) seulement quand chaque compte peut être activé en mainnet.

Pour chaque destinataire du split : compte **actif** mainnet + **trustline McB** **après** mint, **avant** `mint-split`.

Fichier à remplir (local, ne pas committer les `S…`) : copier [mainnet-split.example.json](../content/pi-token/mainnet-split.example.json) → `content/pi-token/mainnet-split.json`.

---

## Étape 2 — `.env` (machine sûre, pas dans Cursor/chat)

```bash
PI_MCB_NETWORK=mainnet
PI_MCB_MINT_AMOUNT=1000000000
PI_MCB_FIXED_SUPPLY=1000000000
PI_MCB_ISSUER_SECRET=...          # ex-distributor testnet
PI_MCB_DISTRIBUTOR_SECRET_MAINNET=...  # ex-issuer testnet
# PI_MCB_DISTRIBUTOR_SECRET=        # laisser vide si _MAINNET utilisé
```

Vérifier les **clés publiques** sans afficher les secrets :

```bash
npm run pi-mcb-token -- status
```

Attendu : `Network: Pi Mainnet`, nouvel issuer `G…`, distributor = ex-issuer testnet (ou l’inverse selon votre choix documenté).

---

## Étape 3 — Mint 1B

**Pi Mainnet :** la trustline distributor se fait souvent **dans Pi Wallet** (Tokens → ajouter McB, issuer = `G…` de l’émetteur ami). L’API Horizon peut refuser `changeTrust` en CLI.

```bash
npm run pi-mcb-token -- mint
npm run pi-mcb-token -- status
```

Tout le McB doit être sur le **distributor** mainnet.

---

## Étape 4 — Trustlines puis split

1. Sur chaque wallet destinataire : Pi Wallet mainnet → activer McB (issuer = **nouvel** `G…` de l’étape 3).
2. Remplir `mainnet-split.json` (somme = **1 000 000 000**).

```bash
npm run pi-mcb-token -- mint-split --dry-run
npm run pi-mcb-token -- mint-split
npm run pi-mcb-token -- status
```

---

## Étape 5 — Métadonnées on-chain + site

```bash
npm run pi-mcb-token -- set-home-domain
npm run pi-mcb-token -- print-toml > /tmp/pi.mainnet.toml
# Relire /tmp/pi.mainnet.toml puis remplacer content/pi-token/pi.toml
```

Deploy VPS ([mcb-pi-token-deploy-checklist.md](./mcb-pi-token-deploy-checklist.md)) · purge Cloudflare `/.well-known/pi.toml`.

---

## Étape 6 — Pool mainnet (bucket B)

Ajuster si besoin `PI_MCB_LP_MCB_AMOUNT` / `PI_MCB_LP_NATIVE_AMOUNT` (budget π gouvernance).

```bash
npm run pi-mcb-token -- create-pool
npm run pi-mcb-token -- pool-audit
```

Ajouter dans `pi.toml` : `PI_LIQUIDITY_POOL_MAINNET="<id pool>"` · redeploy.

---

## Étape 7 — Gel issuer (dernier)

**Irréversible.**

```bash
# une fois seulement, dans .env :
# PI_MCB_ISSUER_FREEZE_CONFIRM=yes
npm run pi-mcb-token -- freeze-issuer --dry-run
npm run pi-mcb-token -- freeze-issuer
```

### Supprimer `PI_MCB_ISSUER_SECRET` du `.env` ?

**Oui, après l’étape 7** (et seulement si `set-home-domain` + `freeze-issuer` ont réussi). Avant ça, il faut encore l’issuer pour `home_domain`.

| Phase | Garder `PI_MCB_ISSUER_SECRET` ? |
|-------|--------------------------------|
| mint + `set-home-domain` + `freeze-issuer` | Oui (session courte, machine sûre) |
| Après `freeze-issuer` | **Non** — supprimer du `.env`, coffre, exports ; la clé ne peut plus signer on-chain |

`freeze-issuer` = `masterWeight 0` : même quelqu’un qui vole le `S…` **après** le gel ne peut plus mint ni modifier l’issuer.

**Limite confidentialité :** l’adresse issuer `G…` reste **publique à vie** dans chaque McB et sur Horizon (transactions mint visibles). Effacer le `.env` protège contre **futures** utilisations, pas l’historique blockchain.

### Deux pionniers (issuer vs distributor)

Si un seul wallet mainnet est activé par personne : associer un **2ᵉ pionnier** est cohérent — par ex. pionnier A = issuer technique (mint + home + freeze, puis **efface sa clé**), pionnier B = distributor (trésorerie, split, LP). Ce n’est pas le « multisig π » du portail app (U2A/A2U) : c’est une **répartition de rôles Stellar** entre deux comptes activés.

Multisig **sur le compte issuer** (2 signatures pour chaque tx) est possible en Stellar mais **hors** scripts actuels ; le pattern repo = **mint unique + `freeze-issuer`** plutôt que multisig issuer.

Carte complète issuer / distributor / team / wallets perso (décisions reportées) : [mcb-pi-wallet-address-roles.md](./mcb-pi-wallet-address-roles.md).

---

## Après la chaîne — Launchpad

App Pi mainnet validée, multisig π, dossier TGE : [mcb-pi-launchpad-q1-2027.md](./mcb-pi-launchpad-q1-2027.md).

---

## Suivi (cocher)

- [ ] Étape 0 rehearsal testnet OK
- [ ] Étape 1 wallets mainnet + `mainnet-split.json` rempli
- [ ] Étape 2 `.env` mainnet sur machine sûre
- [ ] Étape 3 mint
- [ ] Étape 4 split
- [ ] Étape 5 `pi.toml` live + deploy
- [ ] Étape 6 pool
- [ ] Étape 7 freeze issuer