# McB — politique utilité in-app (earn · achat · dépense)

**Statut :** décision produit (déc. 2026)  
**Public :** équipe, gouvernance, dossier Launchpad  
**Complète :** [mcb-pi-vision.md](./mcb-pi-vision.md) · [mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md) · [mcb-pi-m1-m2-testnet-spec.md](./mcb-pi-m1-m2-testnet-spec.md)

---

## 1. Principe

Les utilisateurs obtiennent du McB par **earn** (activité mesurée dans l’app) ou **achat / dépôt** depuis Pi Wallet — **pas** par largage brut de McB in-app.

**Objectif :** utilité réelle, rétention, sinks attractifs → une majorité **achète et garde** (ou dépense) plutôt que **retire → vend sur l’AMM → vide π du pool**.

Le **π** reste la monnaie des **paiements de services** app ; le **McB** est l’instrument d’**utilité ecosystem** (community, boosts, perks, builders, futurs modules).

---

## 2. Pourquoi pas de « 1 000 McB gratuits »

| Risque (mainnet) | Mécanisme |
|------------------|-----------|
| Passif in-app gonflé | Grants = promesse de paiement depuis la trésorerie |
| Retraits M2 | `payment` distributor → wallet user (McB on-chain) |
| Dump π | User vend McB sur l’AMM → pool **perd du π**, prix McB chute, réserve LP affaiblie |

**Testnet** sert d’**école** (AMM mince, swaps, retraits) — **sans valeur fiat** et **sans conversion 1:1** vers mainnet.

**Décision :** le starter « playground » **1 000 McB / user** est **désactivé par défaut** (`MCB_COMMUNITY_STARTER_PER_USER_MCB=0`). Réactivation réservée à une campagne testnet **limitée** et **documentée** (voir [mcb-testnet-airdrop-policy.md](./mcb-testnet-airdrop-policy.md)).

---

## 3. Comment les users obtiennent du McB

| Voie | Règle |
|------|--------|
| **Earn** | Academy, community, P2P, staking, builders — cap mensuel (ex. **40 McB/mois**) |
| **Achat / dépôt** | Achat McB sur Pi Wallet + envoi vers trésorerie McBuleli → crédit in-app (M2b) |
| **Migration historique** | BP → McB one-shot (100 BP = 1 McB), pas de double comptage |
| **Campagne ponctuelle** | Uniquement avec pool cap + KYC + idempotency — **pas** la norme |

---

## 4. Où les McB se dépensent (sinks) — priorité produit

Multiplier les **services et features** qui **consomment** ou **récompensent** du McB in-app :

- Perks wallet, boosts listings P2P, engagement community (likes, boosts de visibilité)
- Academy, hackathon, builders, ads ecosystem
- Transferts internes McB, frais plateforme en McB (1 McB là où c’est déjà policy)
- **Roadmap détaillée :** [mcbuleli-long-term-utility-vision.md](./mcbuleli-long-term-utility-vision.md) (5 axes + pilote 6 mois)

Règle économique cible mainnet : **emit ≤ sinks** sur la fenêtre glissante ; retraits **budgétés** depuis le **bucket A** ([mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md)), LP seed **bucket B** séparé au TGE.

Garde-fous ops :

- Plafonds retrait (min / max / jour / tx)
- Passif in-app + `pending` ≤ McB **liquides** distributor (hors LP si besoin)
- `MCB_UTILITY_IN_APP_SUPPLY_CEILING_MCB` optionnel
- KYC avant retrait

---

## 5. Testnet vs mainnet

**Règle d’or :** **ne pas distribuer de McB in-app sur mainnet** tant que la gouvernance n’ouvre pas explicitement la phase Launchpad / TGE. Earn, grants, dépôts/retraits ledger ↔ Pi restent **`PI_MCB_NETWORK=testnet`** (issuer `GA3EON…`). Sur **mainnet**, l’app continue avec **π** (paiements) ; pas de crédit McB automatique côté serveur.

| | Testnet | Mainnet (aujourd’hui et jusqu’à décision TGE) |
|--|---------|-----------------------------------------------|
| Earn / grants in-app | **Oui** (cap mensuel, pas de starter brut) | **Non** — code : `isMcbUtilityInAppGrantsEnabled()` |
| Dépôt / retrait app ↔ Pi | **Test-π / McB testnet** | **Désactivé** sauf flags explicites `*_MAINNET_ENABLED` (déconseillé) |
| Starter 1 000 McB | **Off** par défaut | **Non** |
| AMM | Laboratoire prix / profondeur | Seed LP **planifié** au Launchpad |
| Jeton | Issuer `GA3EON…` | Nouvel issuer, **1B**, buckets — **pas** de mint/distribution in-app avant ouverture Pi |

Garde-fous : `PI_MCB_NETWORK=testnet` sur VPS ; ne pas activer `MCB_UTILITY_IN_APP_GRANTS_MAINNET_ENABLED` sans comité + runbook.

---

## 6. Le vrai défi produit

Rendre **McBuleli utile dans le monde** au-delà du jeton — **north star**, 5 axes (Skills OS, P2P sécurisé, eAVEC, Africa Insight × Community, discipline π/McB) et pilote **Hub Talent & Confiance** :

→ **[mcbuleli-long-term-utility-vision.md](./mcbuleli-long-term-utility-vision.md)**

**Contrainte McB (ce doc) :** toute feature **earn** doit idéalement avoir un **sink** ou une **rétention** associée.

---

## 7. Configuration

| Variable | Défaut (repo) | Effet |
|----------|---------------|--------|
| `PI_MCB_NETWORK` | **`testnet`** | `mainnet` coupe earn/grants in-app (sauf override) |
| `MCB_UTILITY_IN_APP_GRANTS_MAINNET_ENABLED` | *(absent = false)* | **Ne pas** activer sans gouvernance |
| `MCB_COMMUNITY_STARTER_PER_USER_MCB` | **`0`** | `> 0` seulement si campagne testnet explicite |
| `MCB_COMMUNITY_STARTER_AIRDROP_CAP_MCB` | `500000` si starter actif | Plafond global campagne |
| `MCB_UTILITY_IN_APP_SUPPLY_CEILING_MCB` | *(vide)* | Plafond circulation in-app |

Code : `mcb-community-airdrop-budget.ts` · `mcb-community-bootstrap.ts`

---

## 8. Liens

- [mcbuleli-long-term-utility-vision.md](./mcbuleli-long-term-utility-vision.md) — utilité globale long terme (Afrique, IA, jeunesse)
- [mcb-testnet-airdrop-policy.md](./mcb-testnet-airdrop-policy.md) — historique starter + template campagne
- [mcb-pi-onchain-sync-testnet.md](./mcb-pi-onchain-sync-testnet.md) — dépôt / retrait / trésorerie
- [mcb-pi-launchpad-dex-alignment.md](./mcb-pi-launchpad-dex-alignment.md) — DEX/AMM vs Launchpad