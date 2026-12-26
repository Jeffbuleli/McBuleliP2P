# McB App — M1 (ledger) + M2 (retrait Pi Testnet)

**Objectif :** les utilisateurs **gagnent et dépensent McB dans l’écosystème McBuleli**, puis **optionnellement** retirent vers **McB on-chain Pi Testnet** (même actif que `pi.toml` issuer `GA3EON…`). Achat / swap reste dans **Pi Wallet testnet** ; l’app ne duplique pas le DEX.

**Pause mainnet Pi :** pas de retrait mainnet tant que Tokens mainnet fermé — voir [mcb-pi-pre-mainnet-backlog.md](./mcb-pi-pre-mainnet-backlog.md).

Références : [mcb-pi-vision.md](./mcb-pi-vision.md) · [mcb-utility-config.ts](../src/lib/mcb-utility-config.ts) · [mcb-pi-token-setup.md](./mcb-pi-token-setup.md)

---

## 1. Deux couches (ne pas fusionner)

```mermaid
flowchart LR
  subgraph app [McBuleli App]
    Ledger[mcb_utility_balance]
    Earn[Earn actions]
    Spend[Sinks boosts tips]
    Ledger --> Earn
    Spend --> Ledger
  end
  subgraph pi [Pi Testnet]
    Pool[AMM pool Test-π/McB]
    Wallet[Pi Wallet G…]
    Pool --> Wallet
  end
  Ledger -->|M2 retrait payment| Wallet
  Wallet -->|swap achat hors app| Pool
```

| Couche | Stockage | Règle |
|--------|----------|--------|
| **McB in-app** | Postgres `users.mcb_utility_balance` + `mcb_utility_ledger` | Plafond **40 McB/mois** earn ; sinks en McB (ex. 0,8 McB = ancien 80 BP) |
| **McB on-chain** | Pi Stellar testnet | Trustline user ; trésorerie = **distributor testnet** ; issuer `GA3EON…` |

**M2b (testnet) :** dépôt on-chain → crédit app (Horizon + adresse émettrice = `pi_wallet_testnet_g`). Voir [mcb-pi-onchain-sync-testnet.md](./mcb-pi-onchain-sync-testnet.md).

---

## 2. M1 — Livrables

### 2.1 Données (fait / à appliquer VPS)

| Artefact | Rôle |
|----------|------|
| `drizzle/0132_mcb_utility_balance.sql` | Colonne solde + migration BP |
| `drizzle/0133_mcb_pi_testnet_withdrawals.sql` | `pi_wallet_testnet_g` + ledger McB + file retraits |
| `npm run db:migrate` / `apply-drizzle-sql.sh` | Prod |

### 2.2 Logique

| Composant | Rôle |
|-----------|------|
| `mcb-utility-config.ts` | Caps, format, ratio migration 100 BP = 1 McB |
| `mcb-utility-service.ts` | `tryGrantMcbUtility`, `trySpendMcbUtility`, soldes, cap mensuel |
| `MCB_UTILITY_LEDGER_ENABLED=true` | Les **nouveaux** grants passent en McB (après migration BP user) |
| `mcb-bp-migration-service.ts` | One-shot BP → McB |

**Transition BP → McB (ops) :**

1. Migrer utilisateurs actifs (`mcb-bp-migration` script existant).
2. Activer `MCB_UTILITY_LEDGER_ENABLED` sur VPS.
3. UI : `/app/wallet/points` affiche **McB** (solde `mcb_utility_balance`) — phase UI à brancher sur `GET /api/wallet/mcb-utility`.

**Grants :** mêmes `grant_type` qu’aujourd’hui ; montant McB = `REWARD_POINTS[type] / 100` (7 décimales).

**Sinks :** `REWARD_SPEND.*.costBp / 100` McB (boost 0,8 McB, etc.) — basculer `boost-service`, `tip-service`, `reward-points-service` spend vers `trySpendMcbUtility` quand flag actif.

**Airdrop playground testnet (limité) :** grant one-shot `community_testnet_starter` (défaut **1 000 McB** / user, pool global **500 000 McB**). Contrôle circulation + anti-inflation : [mcb-testnet-airdrop-policy.md](./mcb-testnet-airdrop-policy.md). Code : `mcb-community-airdrop-budget.ts`.

### 2.3 UX / comms

- Libellé : **McB** (pas « points » ni « BP » après migration).
- Badge bêta : *« Retraits vers Pi **Testnet** — pas de valeur fiat »*.
- Lien aide : ajouter McB dans Pi Wallet testnet (issuer `GA3EON…`), swap via **Échanger**.

---

## 3. M2 — Retrait Pi Testnet

### 3.1 Prérequis user

1. Pi Wallet en **Testnet**.
2. Trustline **McB** issuer `GA3EON6CUZBO663U2CFGQLQ6XTOMZB7NQ4RHN7GSAV4SKX4LCRF7IUNC`.
3. KYC app approuvé (même gate que ancien claim BSC).
4. Enregistrer `G…` dans le profil → `users.pi_wallet_testnet_g`.

### 3.2 Prérequis ops

| Env | Exemple |
|-----|---------|
| `PI_MCB_NETWORK` | `testnet` (scripts ops machine locale) |
| Trésorerie | Distributor testnet avec McB + Test-π frais |
| `MCB_UTILITY_WITHDRAW_ENABLED` | `true` quand prêt |
| Plafonds | `MCB_UTILITY_WITHDRAW_MIN`, `MCB_UTILITY_WITHDRAW_MAX_PER_DAY`, `MCB_UTILITY_WITHDRAW_MAX_PER_TX` |

### 3.3 Flux

1. `POST /api/wallet/mcb-utility/withdraw` — montant ≤ solde, debits ledger, ligne `mcb_utility_withdrawals` `pending`.
2. Worker / admin : script ou cron signe `payment` Stellar depuis **distributor** → `pi_wallet_testnet_g` (vérif trustline Horizon).
3. Status `completed` + `tx_hash` ; en cas d’échec `failed` + recrédit.

**Phase 2a (repli) :** admin `/admin/mcb-utility-withdrawals` + CLI local si auto coupé :

```bash
npm run mcb-utility-withdraw -- list
npm run mcb-utility-withdraw -- pay <uuid>        # ou pay --next
npm run mcb-utility-withdraw -- pay <uuid> --dry-run
npm run mcb-utility-withdraw -- reject <uuid> "reason"
```

Secrets `PI_MCB_DISTRIBUTOR_SECRET_TESTNET` **uniquement sur machine ops** (pas le VPS web).

**Phase 2b (testnet prod) :** cron VPS `cron-mcb-utility-*` → endpoints internes ; secret **distributor testnet** dans `ops/vps/.env` **uniquement** quand `MCB_UTILITY_WITHDRAW_AUTO_ENABLED=true` (mainnet : machine ops dédiée — voir sync doc).

### 3.4 API (implémenté / prévu)

| Méthode | Route | Statut |
|---------|-------|--------|
| GET | `/api/wallet/mcb-utility` | Solde + cap mensuel + `piWalletTestnetG` |
| PATCH | `/api/wallet/mcb-utility` | Enregistrer `G…` testnet (validation Stellar) |
| POST | `/api/wallet/mcb-utility/withdraw` | Implémenté (flag `MCB_UTILITY_WITHDRAW_ENABLED`) |
| GET | `/api/wallet/mcb-utility/withdraw` | Config plafonds + retrait `pending` |

---

## 4. Récompense participants testnet au mainnet (gouvernance)

**Ne pas** convertir 1:1 les McB testnet on-chain en McB mainnet (issuers différents).

**Réaliste :**

| Mécanisme | Source supply |
|-----------|----------------|
| Snapshot **solde in-app** + activité (date TBD) | Bucket A ou réserve eco |
| Bonus **in-app** au cutover mainnet | Trésorerie earn |
| Petit **airdrop on-chain** post-trustline mainnet | Ops / Launchpad |
| Plafond / anti-sybil | KYC + 1 compte |

Annoncer critères **avant** snapshot. Documenter dans [mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md) quand validé.

---

## 5. Valeur utilitaire (rappel)

- **Court terme :** sinks in-app, Academy, community, builders — le McB **sert** avant le cours.
- **Testnet :** marché ~11 Test-π/McB = **démo**, pas promesse de prix mainnet.
- **Long terme :** emit ≤ sinks, bucket A 400 M, LP Launchpad bucket B, π pour paiements services.

---

## 6. Checklist déploiement

- [x] SQL `0132` + `0133` sur prod
- [ ] Migration BP → McB **tous** les comptes : `bash ops/vps/migrate-bp-to-mcb.sh --apply`
- [ ] `MCB_UTILITY_LEDGER_ENABLED=true` (ferme claim BSC + earn/spend McB seul)
- [x] API `GET/PATCH /api/wallet/mcb-utility` + `/api/rewards/me` mode McB
- [x] UI `/app/wallet/points` (solde McB, Pi Wallet G…, masque claim BSC en mode McB)
- [x] Spend paths (boost, tip, perks) sur McB si migré + `MCB_UTILITY_LEDGER_ENABLED`
- [x] M2 ops : `npm run mcb-utility-withdraw` + admin `/admin/mcb-utility-withdrawals`
- [x] M2 prod : `MCB_UTILITY_WITHDRAW_ENABLED=true` après SQL + trésorerie distributor
- [ ] SQL `0134` + sync auto testnet : voir [mcb-pi-onchain-sync-testnet.md](./mcb-pi-onchain-sync-testnet.md)
- [x] One-pager user `/help/mcb-pi` + `docs/mcb-pi-user-help-testnet.md`
- [ ] Comms email / community post pointing to help URL