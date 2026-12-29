# McB — politique d’airdrop testnet (modèle mainnet)

Document de référence pour les crédits **one-shot** (playground Community / Testnet) et la gestion de l’**offre in-app**, en vue du **mainnet Pi**.

**Politique produit actuelle (déc. 2026) :** pas de McB gratuits bruts — users **earn** ou **achètent / déposent** ; voir [mcb-utility-economy-policy.md](./mcb-utility-economy-policy.md). Le starter 1 000 McB est **off par défaut** (`MCB_COMMUNITY_STARTER_PER_USER_MCB=0`).

## Principes

| Principe | Testnet (aujourd’hui) | Mainnet (cible) |
|----------|----------------------|-----------------|
| **Bucket dédié** | Pool `COMMUNITY_TESTNET_STARTER` séparé des gains activity | Buckets gouvernés (treasury, marketing, ecosystem) dans [mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md) |
| **Par utilisateur** | 1 × grant idempotent (`community_testnet_starter_1000_v1`) | Même pattern : 1 clé idempotency / campagne |
| **Plafond global** | `MCB_COMMUNITY_STARTER_AIRDROP_CAP_MCB` (défaut **500 000** McB) | Plafond par campagne + validation comité ; **pas** de mint illimité |
| **Circulation in-app** | Option `MCB_UTILITY_IN_APP_SUPPLY_CEILING_MCB` | Aligner plafond in-app avec réserves on-chain + politique de retrait |
| **Inflation** | Si le pool starter est épuisé → **pas** de nouveau crédit playground ; earns mensuels et dépôts Pi restent régis ailleurs | Mint on-chain seulement selon supply chart ; in-app = miroir + garde-fous |

Le **1 000 McB** par utilisateur n’est **pas** une promesse illimitée : c’est une **aide testnet** tirée d’un **pool fini**. Les métriques suivies :

- **Émis starter** : `SUM(amount_mcb)` sur `mcb_utility_grants` où `grant_type = community_testnet_starter`
- **Circulation in-app** : `SUM(users.mcb_utility_balance)` (dépôts Pi + grants − retraits/transferts)

## Variables d’environnement

| Variable | Défaut testnet | Rôle |
|----------|----------------|------|
| `MCB_COMMUNITY_STARTER_PER_USER_MCB` | **`0`** (désactivé) | `> 0` uniquement pour campagne testnet explicite |
| `MCB_COMMUNITY_STARTER_AIRDROP_CAP_MCB` | `500000` | Plafond total McB pour **tous** les starters (`none` = illimité — déconseillé) |
| `MCB_UTILITY_IN_APP_SUPPLY_CEILING_MCB` | *(vide)* | Si défini, refuse un nouveau starter si `circulation + per_user` dépasserait le plafond |

Implémentation : `src/lib/community/mcb-community-airdrop-budget.ts`, déclenché depuis `ensureMcBCommunityBootstrap()` (ex. `/api/rewards/me`).

## Opérations

1. Avant d’augmenter `PER_USER` ou le cap, estimer : `utilisateurs_éligibles × per_user ≤ pool_cap`.
2. Sur VPS, surveiller le pool restant (requête SQL ou futur endpoint admin).
3. Épuisement du pool : les utilisateurs peuvent encore **gagner** McB (cap mensuel earn), **déposer** depuis Pi Wallet, **s’envoyer** des McB — mais **plus** le bonus playground automatique.

## Checklist reprise mainnet

- [ ] Définir pool on-chain + pool in-app miroir pour la campagne de lancement.
- [ ] Exiger **KYC / email vérifié** avant tout airdrop (aujourd’hui : cutover ledger seulement).
- [ ] Remplacer les montants testnet par des valeurs validées governance.
- [ ] Journaliser chaque campagne (`grant_type`, `idempotency_key`, `meta.airdropPool`).
- [ ] Réviser [mcb-pi-mainnet-runbook.md](./mcb-pi-mainnet-runbook.md) avec les caps réels.

## Liens

- [mcb-pi-m1-m2-testnet-spec.md](./mcb-pi-m1-m2-testnet-spec.md) — ledger M1 / retraits M2  
- [mcb-pi-pre-mainnet-backlog.md](./mcb-pi-pre-mainnet-backlog.md) — backlog avant Pi mainnet  
- [mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md) — supply 1B et buckets  