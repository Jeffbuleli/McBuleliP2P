# McB Pi — choix des adresses `G…` (issuer, trésorerie, équipe, perso)

Document de **référence gouvernance** — les décisions finales (qui signe issuer mainnet, quels `G…` dans le split) sont prises au moment opportun (ouverture tokens Pi mainnet / Launchpad). Voir aussi [mcb-pi-mainnet-runbook.md](./mcb-pi-mainnet-runbook.md), [mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md).

---

## Leçon testnet (déc. 2025)

Des retraits in-app ont payé du McB vers l’**issuer** `GA3EON…` parce que cette adresse était enregistrée comme `pi_wallet_testnet_g`.

Sur Stellar / Pi :

- Paiement **vers le compte issuer** du jeton = **rédemption** (le McB **sort de la circulation dépensable**), pas un crédit « Tokens » classique.
- L’UI Pi Wallet sur le wallet **« Issued by me »** masque souvent l’interrupteur d’activation et affiche **0 McB** même si l’historique montre un paiement.
- Horizon enregistre bien la tx ; block explorer Pi peut être en retard.

**Ce n’est pas un freeze** : c’est le **rôle issuer** + mauvaise adresse de destination.

Réf. txs testnet (distributor → issuer) : paiements depuis `GCOGFX…` vers `GA3EON…` — voir analyse interne / Horizon `api.testnet.minepi.com`.

---

## Règle d’or

| Interdit | Pourquoi |
|----------|----------|
| Enregistrer l’**issuer `G…`** comme adresse utilisateur (retraits app, `pi_wallet_testnet_g`) | Rédemption / burn de facto |
| Envoyer le **split équipe 20 %** ou la trésorerie earn vers l’**issuer** | Même effet — McB hors circulation utilisable |
| Utiliser le **même `G…`** comme issuer **et** distributor | Stellar : deux comptes distincts obligatoires pour le mint standard |

**L’issuer ne est pas un wallet du quotidien** — ni pour le fondateur, ni pour un ami issuer technique.

---

## Cartographie des rôles (cible mainnet)

| Rôle | Compte `G…` | McB perso / paiements / vesting ? | Clé `S…` dans `.env` quotidien ? |
|------|-------------|-----------------------------------|----------------------------------|
| **Issuer** | Wallet **dédié** (souvent 2ᵉ wallet d’un pionnier, ou ami — **session mint**) | **Non** | **Non** après `freeze-issuer` (session courte avant) |
| **Distributor** | Trésorerie ops (ex. **multisig** `PI_MCB_DISTRIBUTOR_SECRET_MAINNET`) | Comme **trésorerie**, pas compte perso | Oui sur machine ops **isolée** (pas VPS web) |
| **Team 20 %** | `PI_MCB_SPLIT_TEAM_G` (ou entrée `mainnet-split.json`) | **Oui** — vesting vers wallets perso membres | Non sur laptop dev |
| **Foundation 10 %** | Bucket foundation | Oui (gouvernance) | Idem |
| **Earn / LP / sinks…** | Autres buckets § [mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md) | Selon politique | Idem |
| **Perso** (fondateur, ami, user) | **Autre** wallet Pi que issuer | **Oui** — trustline + swap Pi Wallet | Clé dans Pi Wallet mobile uniquement |

Une **même personne** peut avoir **plusieurs wallets** : wallet A = issuer (technique) ; wallet B = vie normale + McB perso + ligne du bucket team si son `G…` y figure.

---

## Ami « issuer » et usage personnel

L’ami **ne perd pas** la possibilité de détenir du McB :

- Son **wallet perso** (autre `G…`) reçoit McB comme n’importe quel pionnier.
- Sa part **équipe** arrive sur le **`G…` team** du split, pas sur l’issuer.
- Le wallet **issuer** sert uniquement à : `mint` → tout au distributor → `set-home-domain` → `freeze-issuer` → fin.

Le piège n’est pas « ami ou pas », c’est **confondre issuer et adresse de détention**.

---

## Décisions reportées (checklist)

À trancher avant mint mainnet 1B :

- [ ] **`G…` issuer mainnet** : quel pionnier / quel wallet **dédié** (pas distributor, pas team, pas perso principal).
- [ ] **`G…` distributor mainnet** : multisig documenté (qui signe retraits / LP).
- [ ] **`mainnet-split.json`** : 8 buckets dont **team 200 M** sur wallet(s) **≠ issuer**.
- [ ] Produit : refuser `pi_wallet_*` = issuer public ; refuser retrait vers issuer (garde-fou code — backlog).
- [ ] Communication interne : carte « qui tient quelle clé » ([secrets-and-keys.md](./secrets-and-keys.md)).

---

## Testnet (aujourd’hui)

- Issuer fixe : `GA3EON…` (McB testnet existant).
- Trésorerie retraits / LP : **`GCOGFX…`** (distributor testnet).
- Corriger les profils users : `pi_wallet_testnet_g` = wallet **holder**, jamais `GA3EON…`.

---

## Liens

- [mcb-pi-m1-m2-testnet-spec.md](./mcb-pi-m1-m2-testnet-spec.md) — retraits in-app
- [mcb-pi-wallet-pool-display.md](./mcb-pi-wallet-pool-display.md) — UI Pi issuer vs distributor
- [mcb-pi-pre-mainnet-backlog.md](./mcb-pi-pre-mainnet-backlog.md)