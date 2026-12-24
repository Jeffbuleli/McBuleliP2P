# McB mainnet — supply 1B et circulation

Testnet actuel : **1 M McB** mintés (`fixed_number=1000000` dans `content/pi-token/pi.toml`).  
**Ne pas** passer le testnet à 1B — mainnet = **nouvel issuer**, nouvelles clés, nouveau mint.

Références : [mcb-pi-token-setup.md](./mcb-pi-token-setup.md), [mcb-pi-launchpad-q1-2027.md](./mcb-pi-launchpad-q1-2027.md), [mcb-pi-vision.md](./mcb-pi-vision.md).

---

## 1. Principes

| Règle | Détail |
|--------|--------|
| Supply max on-chain | **1 000 000 000** McB (7 décimales Stellar) |
| `fixed_number` dans `pi.toml` mainnet | **`1000000000`** — métadonnée de plafond documenté (alignée mint + gel émission issuer) |
| Circulation affichée (Pi Wallet) | Sous-ensemble : hors trésorerie foundation / team / vesting / treasury ops |
| Testnet | Inchangé (1M, pool Test-π, prix indicatif ~0,01 Test-π/McB validé en UI) |

Après mint mainnet : [Token best practices Stellar](https://developers.stellar.org/docs/tokens/how-to-issue-an-asset) — **désactiver nouvelle émission** sur l’issuer si supply fixe.

---

## 2. Wallets on-chain (mainnet)

Créer **4+ comptes Pi Wallet mainnet** (clés distinctes, `.env` serveur jamais pour issuer seul sur VPS web public) :

| Compte | Rôle |
|--------|------|
| **Issuer** | Émet une fois ; `home_domain=mcbuleli.com` ; quasi 0 McB après split |
| **Distributor** | Réception mint initial → paiements ops / LP seed / airdrops contrôlés |
| **Foundation McBuleli** | Réserve long terme (grants, partenariats, pas vente retail) |
| **Team / vesting** | Allocation équipe (claim lock ou paiements manuels planifiés jusqu’à outil vesting) |
| **Treasury earn** | Alimente ledger in-app M1/M2 (retraits synchronisés) |

Montants = **% de 1B** figés avant mint ; journal des `payment` issuer → chaque trésorerie.

---

## 3. Allocation indicative (à valider en gouvernance — chiffres draft)

Total **1 000 000 000 McB** :

| Bucket | % | McB | Circulation TGE ? |
|--------|---|-----|-------------------|
| Launchpad + LP seed (TGE) | 5–10 % | 50–100 M | Oui (dont LP) |
| Écosystème / earn / builders | 35–45 % | 350–450 M | Non (déblocage programme) |
| Foundation McBuleli | 15–20 % | 150–200 M | Non |
| Équipe & advisors (vesting) | 10–15 % | 100–150 M | Non |
| Trésorerie ops / partenariats | 15–25 % | 150–250 M | Non |
| Réserve stratégique | 5–10 % | 50–100 M | Non |

**Circulation « officielle » au TGE** ≈ bucket Launchpad/LP + petite partie écosystème annoncée publiquement — pas les 1B.

Ajuster les % dans un tableau signé avant mint ; mettre à jour ce doc au commit de gouvernance.

---

## 4. Checklist avant mint mainnet

- [ ] App Pi **mainnet** validée (`validation-key`, domain verify) — voir [mcb-pi-partition-vps.md](./mcb-pi-partition-vps.md)
- [ ] `content/pi-token/pi.mainnet.toml` rempli (issuer **G** mainnet, `fixed_number=1000000000`)
- [ ] `PI_MCB_NETWORK=mainnet` + secrets **issuer/distributor mainnet** (nouveaux)
- [ ] Mint : trustline → `payment` split vers foundation / team / distributor (script ou txs planifiées)
- [ ] `set-home-domain` sur issuer mainnet
- [ ] Déployer hub : `pi.toml` **mainnet** servi sur mcbuleli.com (remplace issuer G testnet dans le fichier au moment du cutover)
- [ ] Gel émission issuer + doc public utilité McB
- [ ] Communication : testnet McB ≠ mainnet McB (autre issuer)
- [ ] Launchpad M3 quand portail ouvert (π engagés → McB + LP)

---

## 5. Testnet — état validé (déc. 2026)

- Listing Pi Wallet, `pi.toml` + `ORG_*`, pool McB/Test-π, prix pool ~**0,01** Test-π/McB, cap. ~**10k** Test-π en UI.
- Section « pool réserves » parfois **0** dans la fiche jeton alors que le **Marché** est rempli : bug / délai UI Pi — le pool existe sur Horizon.

Commandes : `npm run pi-mcb-token -- market` · `create-pool` (déjà seedé).