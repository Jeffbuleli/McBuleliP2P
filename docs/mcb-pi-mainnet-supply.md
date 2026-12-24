# McB mainnet — supply 1B et tokenomics ecosystem

Testnet : **1 M McB** (issuer `GA3EON…`). Mainnet : **nouvel issuer**, **1 000 000 000 McB**, mint unique + gel émission.

Références : [mcb-pi-vision.md](./mcb-pi-vision.md) · [mcb-tokenomics-reference.md](./mcb-tokenomics-reference.md) · [mcb-pi-launchpad-q1-2027.md](./mcb-pi-launchpad-q1-2027.md).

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

---

## 4. Checklist avant mint

- [ ] Gouvernance : OK sur §1–§2
- [ ] App Pi mainnet + `pi.toml` cutover issuer mainnet
- [ ] Wallets mainnet + mint réparti documenté
- [ ] M1 earn/spend · M2 retraits · M3 Launchpad (bucket B)

---

## 5. Ce que vous apportez pour avancer

| Priorité | Livrable |
|----------|----------|
| 1 | Validation écrite §1–§2 |
| 2 | Vesting équipe (cliff, durée) ; règles fondation 10 % |
| 3 | App Pi mainnet, domain verified, multisig π quand prêt |
| 4 | Wallets mainnet (**G…** publics pour le script ; **S…** uniquement dans votre `.env`) |
| 5 | Budget **π** pour LP (partie du bucket **B**, 100 M McB) au TGE |
| 6 | BP→McB prod + UI earn (bucket **A**, 400 M) |

---

## 6. Testnet

Réf. technique uniquement (1 M McB) — `npm run pi-mcb-token -- market`.