# McB sur Pi Network — vision & conversion BP

> **Statut :** vision produit validée (nov. 2026)  
> **Prod :** VPS uniquement ([vps-production-host.md](./vps-production-host.md)) — pas Render  
> **Chaîne cible :** actif **McB** sur Pi (issuer Stellar) ; **π** = monnaie native des paiements app  
> **Instrument in-app :** **McB** (fin du BP)  
> **Partition Pi Browser :** [mcb-pi-partition-vps.md](./mcb-pi-partition-vps.md)  
> **Liens :** [mcb-tokenomics-reference.md](./mcb-tokenomics-reference.md) · [mcb-voie-a-runbook.md](./mcb-voie-a-runbook.md) (legacy BSC) · `src/lib/mcb-utility-config.ts` · `scripts/migrate-bp-to-mcb-utility.mjs`

---

## 1. Vision en une phrase

**π** paie les services McBuleli dans Pi Browser ; **McB** récompense, débloque et consomme l’utilité (community, builders, ads, boosts) ; les anciens **BP** sont convertis **une fois** en McB au ratio **100 BP = 1 McB**, sans double création de valeur.

McB est le **jeton ecosystem secondaire à π**, aligné Launchpad Pi — pas CEX, pas banque, pas MoMo custodial dans l’app Pi.

---

## 2. Rôles π vs McB

| Instrument | Rôle | Exemples |
|------------|------|----------|
| **π (Pi)** | Cash app, frais réseau, engagement Launchpad | Academy, hackathon, `Pi.createPayment` |
| **McB** | Jeton McBuleli in-app | Earn, tips, boosts, Builders, ads, retrait vers Pi Wallet |

Les **30 %** plateforme sur paiements **π** ne sont pas contournés par McB.

---

## 3. Conversion BP → McB (one-shot)

### 3.1 Ratio (stabilité économique)

| Règle | Valeur |
|-------|--------|
| Ratio fixe migration | **100 BP = 1 McB** (`LEGACY_BP_PER_MCB`) |
| Arrondi | **Plancher** à 7 décimales (Stellar) |
| Double comptage | Interdit après `bp_to_mcb_migrated_at` |

### 3.2 Cas particuliers

| Situation | Traitement |
|-----------|------------|
| Solde BP > 0 | Crédit solde McB (`mcb_utility_balance` en DB) += bp÷100, BP → 0 |
| Claim **pending** (BP déjà débités) | Crédit `mcb_claims.mcb_amount` en solde McB, claim rejeté (migration) |
| Perks BP actifs | Jusqu’à expiry ou phase produit suivante |

### 3.3 Avant `--apply` en prod (VPS)

1. Backup Postgres : `bash ops/vps/backup-db.sh`
2. SQL : `0132` + `0133` sur prod
3. Cutover unique : `bash ops/vps/migrate-bp-to-mcb.sh --apply` puis `MCB_UTILITY_LEDGER_ENABLED=true` — plus de double jeton BP/McB in-app
4. Dry-run : voir §6
5. Trésorerie issuer Pi ≥ **Σ McB** crédités

---

**Politique earn / achat / sinks (pas de McB gratuits bruts) :** [mcb-utility-economy-policy.md](./mcb-utility-economy-policy.md).  
**Vision utilité long terme (Afrique, IA, jeunesse) :** [mcbuleli-long-term-utility-vision.md](./mcbuleli-long-term-utility-vision.md).

---

## 4. Économie après migration (McB-only)

| Ancien | Nouveau |
|--------|---------|
| 4 000 BP / mois | **40 McB / mois** (`REWARD_MONTHLY_EARN_CAP_MCB`) |
| Sinks BP | **÷100** en McB (boost 80 BP → **0,8 McB**, etc.) |

Retrait : solde McB app → Pi Wallet (G…/M…), KYC, multisig (phase M2).

Legacy BSC : gel public ([mcb-voie-a-runbook.md](./mcb-voie-a-runbook.md)).

---

## 5. Phasage produit

| Phase | Contenu |
|-------|---------|
| **M0** | Migration SQL + script BP→McB + partition Pi |
| **M1** | UI **McB** (plus BP) ; earn/spend en McB — [mcb-pi-m1-m2-testnet-spec.md](./mcb-pi-m1-m2-testnet-spec.md) |
| **M2** | Retrait Pi **testnet** puis mainnet — spec ci-dessus + [mcb-pi-token-setup.md](./mcb-pi-token-setup.md) |
| **M3** | Launchpad + gel BP |

---

## 6. Ops VPS (pas Render)

Sur le VPS prod (`ssh root@153.75.235.176`, `/opt/mcbuleli`) :

```bash
cd /opt/mcbuleli
git pull origin main

# Migration colonnes McB
bash ops/vps/apply-drizzle-sql.sh drizzle/0132_mcb_utility_balance.sql

# Charger secrets (DATABASE_URL, etc.)
set -a && source ops/vps/.env && set +a

npm run db:migrate-bp-to-mcb -- --dry-run
# backup OK + comms users
npm run db:migrate-bp-to-mcb -- --apply
```

Local (dev) : `.env` avec `DATABASE_URL`, mêmes commandes `npm run db:migrate-bp-to-mcb`.

Optionnel : `MCB_BP_MIGRATION_MAX_TOTAL_MCB=50000` dans `ops/vps/.env`.

---

## 7. Communication utilisateur (modèle)

> Vos récompenses sont unifiées en **McB** sur Pi Network. Vos **Buleli Points** sont convertis **100 BP = 1 McB**. Aucune action requise. Retrait vers Pi Wallet : prochaine mise à jour.

---

## 8. Nom affiché

Partout UI / comms : **McB** uniquement (pas « McB Utility »). Colonne Postgres `mcb_utility_balance` = solde McB interne (nom technique).
