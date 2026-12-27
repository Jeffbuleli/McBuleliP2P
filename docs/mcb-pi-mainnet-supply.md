# McB mainnet — supply 1B et tokenomics ecosystem

Testnet : **1 M McB** (issuer `GA3EON…`). Mainnet : **nouvel issuer**, **1 000 000 000 McB**, mint unique + gel émission.

Références : [mcb-pi-vision.md](./mcb-pi-vision.md) · [mcb-tokenomics-reference.md](./mcb-tokenomics-reference.md) · [mcb-pi-launchpad-q1-2027.md](./mcb-pi-launchpad-q1-2027.md).

**Procédure pas à pas :** [mcb-pi-mainnet-runbook.md](./mcb-pi-mainnet-runbook.md).

---

## 1. Allocation validée (gouvernance)

| Bucket | % | McB | Circulation au TGE ? |
|--------|---|-----|----------------------|
| **Équipe** (vesting) | **20 %** | **200 000 000** | Non |
| **Fondation McBuleli** | **10 %** | **100 000 000** | Non |
| **Écosystème McBuleli.com** | **70 %** | **700 000 000** | Partiel — voir §2 |

**Total : 1 000 000 000 McB**

---

## 2. Les 70 % — répartition (seule table ecosystem)

| Sous-bucket | % 1B | McB | Rôle |
|-------------|------|-----|------|
| **A. Earn + retraits** | **40 %** | **400 000 000** | Ledger app, community, Academy, migration BP, **40 McB/mois/user** max, retraits wallet **M2** |
| **B. Launchpad + LP** | **10 %** | **100 000 000** | TGE π/McB + liquidité (circulation marché) |
| **C. Builders & pro** | **8 %** | **80 000 000** | Builders Program, partenariats payés en McB |
| **D. Sinks (dépenses)** | **7 %** | **70 000 000** | Boosts, ads, perks, jeu — raison de dépenser McB |
| **E. Ops / campagnes** | **3 %** | **30 000 000** | Hackathon, ambassadeurs |
| **F. Réserve eco** | **2 %** | **20 000 000** | Tampon gouvernance |

**Contrôle :** 40 + 10 + 8 + 7 + 3 + 2 = **70 %** ✓

### Principes inchangés

- **π** paie les prestations app ; **McB** earn → sinks → retrait / LP.
- Plafonds produit : `REWARD_MONTHLY_EARN_CAP_MCB` (40), migration BP, sinks in-app.
- `fixed_number=1000000000` au cutover mainnet (`content/pi-token/pi.mainnet.toml.example`).

---

## 3. Wallets on-chain recommandés (mint mainnet)

| Wallet | McB (% 1B) |
|--------|------------|
| Team vesting | 200 M (20 %) |
| Foundation | 100 M (10 %) |
| Treasury earn (A) | 400 M (40 %) |
| Launchpad + LP (B) | 100 M (10 %) |
| Builders (C) | 80 M (8 %) |
| Sinks (D) | 70 M (7 %) |
| Ops (E) | 30 M (3 %) |
| Réserve eco (F) | 20 M (2 %) |

Séparer au minimum **team · foundation · treasury earn · launchpad/LP**.

### Rôles issuer / distributor (testnet vs mainnet)

| Règle Stellar | Détail |
|---------------|--------|
| **Testnet actuel** | L’actif `McB` est **définitivement** lié à l’issuer `GA3EON6…`. On ne peut pas « échanger » issuer et distributor **sur le même jeton** déjà minté. |
| **Mainnet (nouveau mint)** | **Oui**, vous pouvez inverser les rôles **avant** le mint : l’ancien wallet **issuer** testnet → **distributor** mainnet ; l’autre wallet → **issuer** mainnet (signe mint + `home_domain`, quasi 0 McB après split). |

Ordre mainnet recommandé avec rôles inversés :

1. `.env` mainnet : `PI_MCB_ISSUER_SECRET` = clé de l’**ex-autre** wallet ; `PI_MCB_DISTRIBUTOR_SECRET_MAINNET` = clé de l’**ex-issuer** testnet (souvent le wallet KYC / ops).
2. `PI_MCB_MINT_AMOUNT=1000000000` → `npm run pi-mcb-token -- mint` (tout au distributor).
3. Copier `content/pi-token/mainnet-split.example.json` → `mainnet-split.json` (gitignored), remplir les `G…` ; chaque wallet doit avoir **trustline McB** active avant split.
4. `npm run pi-mcb-token -- mint-split --dry-run` puis `mint-split`.
5. `set-home-domain` sur le **nouvel issuer** uniquement.
6. `print-toml` → `content/pi-token/pi.toml`, deploy VPS, `create-pool` (bucket B), renseigner `PI_LIQUIDITY_POOL_MAINNET`.
7. `PI_MCB_ISSUER_FREEZE_CONFIRM=yes` → `npm run pi-mcb-token -- freeze-issuer` (**irréversible**).

Le wallet KYC peut donc être **distributor** (trésorerie, LP, paiements) ; l’issuer reste un compte **technique** (peu de π, mint unique).

**Ne jamais envoyer McB dépensable vers l’issuer** (rédemption / sortie de circulation) — choix des `G…` perso vs équipe vs issuer : [mcb-pi-wallet-address-roles.md](./mcb-pi-wallet-address-roles.md).

---

## 4. Alignement testnet → mainnet (metadata & scripts)

| Élément | Testnet (actuel) | Mainnet (cutover) | Prêt ? |
|---------|------------------|-------------------|--------|
| `pi.toml` champs Pi DEX | `status=test`, `is_asset_anchored=false`, pas `anchor_asset_type` | `status=live`, mêmes champs — `pi.mainnet.toml.example` | Modèle corrigé ; issuer `G…` à remplacer |
| `fixed_number` | `1000000` | `1000000000` | Oui (template + `PI_MCB_MINT_AMOUNT`) |
| Pool index Pi | `PI_LIQUIDITY_POOL_TESTNET` | `PI_LIQUIDITY_POOL_MAINNET` (après `create-pool`) | À remplir post-LP mainnet |
| `ORG_*` + `image` | OK en prod | Identiques | Oui |
| Script `print-toml` | `PI_MCB_NETWORK=testnet` | `mainnet` + `PI_MCB_FIXED_SUPPLY=1000000000` | Oui |
| Script `mint` | 1 paiement → distributor | Même flux puis `mint-split` | **Oui** |
| `mint-split` | — | `mainnet-split.json` ou `PI_MCB_SPLIT_*_G` | **Oui** |
| Gel émission issuer | Non fait (test) | `freeze-issuer` (`masterWeight=0`) | **Oui** (commande repo) |
| Rôles wallets | Issuer `GA3EON…` / distributor séparé | Inversion documentée §3 | **À faire** dans `.env` mainnet au moment du mint |
| Hébergement | `home_domain=mcbuleli.com`, nginx `pi.toml` | Inchangé | Oui |

**Launchpad Pi** (hors `pi.toml`) : app **mainnet** validée, domaine, multisig π, dossier TGE (bucket **B** 100 M McB + π engagement) — voir [mcb-pi-launchpad-q1-2027.md](./mcb-pi-launchpad-q1-2027.md). Le testnet prouve LP/swap ; le Launchpad ne démarre pas tant que le portail Pi / mainnet app n’est pas ouvert pour le projet.

## 5. Checklist avant mint

- [ ] Gouvernance : OK sur §1–§2
- [ ] App Pi mainnet + `pi.toml` cutover issuer mainnet
- [ ] Wallets mainnet + mint réparti documenté
- [ ] M1 earn/spend · M2 retraits · M3 Launchpad (bucket B)

---

## 6. Ce que vous apportez pour avancer

| Priorité | Livrable |
|----------|----------|
| 1 | Validation écrite §1–§2 |
| 2 | Vesting équipe (cliff, durée) ; règles fondation 10 % |
| 3 | App Pi mainnet, domain verified, multisig π quand prêt |
| 4 | Wallets mainnet (**G…** publics pour le script ; **S…** uniquement dans votre `.env`) |
| 5 | Budget **π** pour LP (partie du bucket **B**, 100 M McB) au TGE |
| 6 | BP→McB prod + UI earn (bucket **A**, 400 M) |

---

## 7. Testnet

Réf. technique uniquement (1 M McB) — `npm run pi-mcb-token -- market`.