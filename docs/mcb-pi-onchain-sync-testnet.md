# McB in-app ↔ Pi testnet — sync on-chain (testnet)

Objectif : **même actif McB** (issuer `GA3EON…`) entre solde Postgres et Pi Wallet, avec **dépôt** et **retrait** automatisés sur testnet pour valider le runbook avant mainnet.

Références : [mcb-pi-m1-m2-testnet-spec.md](./mcb-pi-m1-m2-testnet-spec.md) · `src/lib/mcb-pi-stellar-sync.ts`

---

## Modèle (pas de « bridge » magique)

| Sens | Mécanisme | Idempotence |
|------|-----------|-------------|
| **App → chain** | Débit in-app → file `pending` → worker signe `payment` distributor → `G…` user | `tx_hash` unique |
| **Chain → app** | User envoie McB **depuis** son `pi_wallet_testnet_g` **vers** trésorerie → scan Horizon → crédit ledger | `stellar_tx_hash` unique |

Earn/spend in-app reste en Postgres ; la sync ne couvre que les **mouvements volontaires** entre app et wallet.

---

## Prérequis utilisateur

1. Pi Wallet **Testnet**, trustline **McB** issuer `GA3EON…`.
2. Adresse **G…** enregistrée dans McBuleli → Wallet → McB (`users.pi_wallet_testnet_g`).
3. Dépôt : paiement Stellar **from = G… enregistré** → **to = trésorerie** (voir UI).

---

## Variables prod (VPS `ops/vps/.env`)

| Variable | Rôle |
|----------|------|
| `MCB_UTILITY_LEDGER_ENABLED=true` | Déjà requis |
| `MCB_UTILITY_WITHDRAW_ENABLED=true` | Demandes retrait |
| `MCB_UTILITY_WITHDRAW_AUTO_ENABLED=true` | Paiements auto |
| `PI_MCB_DISTRIBUTOR_PUBLIC_G` | Adresse réception dépôts (souvent G… distributor) |
| `PI_MCB_DISTRIBUTOR_SECRET_TESTNET` | Signature retraits (**testnet uniquement sur VPS**) |
| `MCB_UTILITY_DEPOSIT_ENABLED=true` | Crédit dépôts |
| `CRON_SECRET` / `MCBULELI_CRON_SECRET` | Crons internes |

Plafonds : `MCB_UTILITY_WITHDRAW_*`, `MCB_UTILITY_DEPOSIT_*` (voir `.env.example`).

---

## SQL

```bash
# VPS
bash /opt/mcbuleli/ops/vps/apply-drizzle-sql.sh drizzle/0134_mcb_utility_onchain_sync.sql
```

---

## Crons (VPS `ops/vps/crontab`)

| Schedule | Script | Endpoint |
|----------|--------|----------|
| `* * * * *` | `cron-mcb-utility-withdraw-worker.mjs` | `/api/internal/wallet/mcb-utility-withdraw-worker` |
| `*/2 * * * *` | `cron-mcb-utility-deposit-scan.mjs` | `/api/internal/wallet/mcb-utility-deposit-scan` |

Logs : `/var/log/mcbuleli/mcb-utility-withdraw.log`, `mcb-utility-deposit.log`.

**Install cron (obligatoire) :**

```bash
# 1) secrets (jamais committer)
cp ops/vps/cron.env.example ops/vps/cron.env   # ou copier CRON_SECRET depuis ops/vps/.env
# CRON_SECRET=…  MCBULELI_API_URL=https://mcbuleli.com

# 2) installer tout le fichier crontab (pas seulement 2 lignes — sinon $CRON_ENV est vide)
sudo crontab ops/vps/crontab
# ou fusionner à la main : garder SHELL, PATH, MCBULELI_REPO, CRON_ENV, LOG_DIR en tête du fichier
```

Latence attendue **≤ 1–2 min** (cron `* * * * *`, jusqu’à 5 retraits / passage). Au-delà : vérifier `tail /var/log/mcbuleli/mcb-utility-withdraw.log`.

Repli manuel : `npm run mcb-utility-withdraw -- pay --next` (Mac + `DATABASE_URL`).

---

## Trésorerie

- **Distributor** : McB pour retraits + Test-π pour frais.
- **Passif in-app** : somme des `mcb_utility_balance` + retraits `pending` ≤ McB distributor (marge pour earn).
- Dépôts **augmentent** McB sur le distributor et **augmentent** le passif in-app (équilibre).

`npm run pi-mcb-token -- status` (local) pour audit.

---

## Mainnet (plus tard)

- **Ne pas** réutiliser le secret testnet en prod publique sans hardening (HSM / signer dédié).
- Même code ; flags + issuer + secrets mainnet distincts.
- McB testnet on-chain ≠ McB mainnet (gouvernance snapshot in-app : spec §4).