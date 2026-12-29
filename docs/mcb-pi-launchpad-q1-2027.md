# McB — Pi Wallet, liquidité & Launchpad (cible Q1 2027)

Complète [mcb-pi-token-setup.md](./mcb-pi-token-setup.md) et [mcb-pi-partition-vps.md](./mcb-pi-partition-vps.md).

**Alignement Launchpad + DEX + AMM (checklist + SLICE benchmark) :** [mcb-pi-launchpad-dex-alignment.md](./mcb-pi-launchpad-dex-alignment.md) · commande `npm run pi-mcb-token -- launchpad-align`.

---

## 1. Ce que tu vois aujourd’hui (testnet)

| Écran Pi Wallet | Comportement attendu |
|-----------------|----------------------|
| **Liste McB — Price** | Prix du pool π/McB (AMM) |
| **Liste McB — Liquidity N/A** | Colonne = **Test-π dans le pool** (blog Pi DEX déc. 2025). Si N/A malgré pool : `status=test`, `is_asset_anchored=false` dans `pi.toml` (pas `anchor_asset_type=native`), CORS sur `pi.toml`, rescan Pi 24–48 h. Vérifier : `npm run pi-mcb-token -- market` (ligne réserve Test-π en LP). |
| **Liste McB** | Icône depuis `[[CURRENCIES]].image` dans `pi.toml` |
| **Fiche émetteur / détails token** | Souvent **`ORG_LOGO` / organisation** (SEP-1), pas seulement `[[CURRENCIES]].image` — d’où une icône cassée si seul le bloc currency est rempli |
| **Pièces en circulation = 0** | Fréquent **hors Launchpad** : l’UI Pi met souvent l’accent sur la supply **TGE / LP**, pas le total Stellar en treasury. On-chain testnet : ~**1 M McB** mintés, ~**999 950** sur les trustlines (Horizon `assets`), **0 pool de liquidité** → pas de “marché” officiel tant qu’il n’y a pas de LP / Launchpad |

Vérifier supply, LP, carnet et cap. indicative (testnet) :

```bash
node --env-file=.env scripts/pi-mcb-token.mjs market
```

Ou Horizon seul : `balances.authorized`, `liquidity_pools_amount`, `num_liquidity_pools` sur l’endpoint `assets`.

---

## 2. Trading testnet (avant Launchpad)

Pi ne liste pas McB sur un CEX via le portail app. Le trading **dans l’écosystème Pi** passe par :

1. **Trustlines** (déjà : utilisateurs activent McB).
2. **Pool de liquidité** Test-Pi / McB — créé on-chain : `npm run pi-mcb-token -- create-pool` (distributor). Pool testnet : `7e161bff…d43a51` — **10 000 McB + 10 Test-π** (Horizon).
3. **Swap** Test-Pi ↔ McB via **Échanger** une fois l’index Pi Wallet à jour.

Si **Marché / pool** affiche encore **0** : rafraîchir, ouvrir **Tokens → Liquidity pools** ; l’index serveur Pi peut prendre quelques heures après `pi.toml` + LP (les champs `fixed_number` / `ORG_*` aident l’émetteur et la supply documentée, pas toujours l’UI marché immédiatement).

Paiements P2P McB : `payment` Stellar depuis le distributor vers adresses avec trustline (déjà possible).

---

## 3. Launchpad Pi (modèle PiRC — pas encore “ton” listing Q1 2027)

Références : [Launching on Pi Mainnet](https://pi-apps.github.io/pi-sdk-docs/Launch), [PiRC allocation](https://github.com/PiNetwork/PiRC/blob/main/PiRC1/4-allocation/4-allocation%20design%201.md).

| Concept | Signification pour McB |
|---------|-------------------------|
| **App mainnet** | App séparée ou evolution testnet dans [Pi Developer Portal](https://develop.pi) + checklist + domain verified |
| **Incoming multisig (U2A)** | Users paient l’app en **π** (Academy, etc.) — demande portail |
| **Outgoing (A2U)** | App envoie **π** (ou actifs approuvés) aux users — demande + review |
| **Launchpad / TGE** | Engagement **π** → allocation **McB** + **seed LP** ; supply “circulating” au TGE ≈ buckets purchase + liquidity (+ ~5 % engagement PiRC) |
| **CEX** | Hors Launchpad ; McB ecosystem ≠ listing PI sur OKX |

McBuleli : **π** = paiements prestations ; **McB** = utilité / récompenses / sinks in-app ([mcb-pi-vision.md](./mcb-pi-vision.md)). Le Launchpad sert la **découverte + liquidité initiale**, pas le remplacement du ledger McB en app.

---

## 4. Feuille de route vers Q1 2027 (pragmatique)

| Horizon | Livrable |
|---------|----------|
| **T4 2026 – T1 2027 (testnet)** | `pi.toml` + `ORG_*` + icônes OK ; LP test ; issuer best practices (cap, gel émission si policy fixe) ; app Pi Browser + multisig π |
| **T2–T3 2027** | Mainnet McB **nouvel issuer** ; mint policy ; `home_domain` mainnet ; migration trustlines communiquée |
| **Q1 2027 (cible)** | Dossier Launchpad : supply narrative, allocation, engagement in-app, LP seed, KYC équipe, privacy — **soumis quand le portail ouvre Mainnet Launchpad pour projets ecosystem** (suivre annonces Pi / PiRC) |
| **Produit parallèle** | M1 McB ledger app, retraits on-chain M2, earn/spend alignés tokenomics |

Ne pas attendre “circulating” dans Pi Wallet pour valider le mint : valider **Horizon + transferts + LP test**.

---

## 5. Métadonnées émetteur (icône fiche détail)

Enrichir `content/pi-token/pi.toml` avec champs organisation (SEP-1 / Stellar), même URL logo en `ORG_LOGO` et `[[CURRENCIES]].image`, servis en HTTPS + `Cross-Origin-Resource-Policy: cross-origin` (voir nginx `logo-mark-256.png`).

Après mise à jour : redeploy / purge cache Cloudflare sur le logo ; rescan Pi (quelques heures).

---

## 6. Checklist issuer sérieux (avant mainnet)

- [ ] Supply max + **désactiver émission** issuer si supply fixe ([Stellar token best practices](https://developers.stellar.org/docs/tokens/how-to-issue-an-asset))
- [ ] Séparer **Issuer** (minimal π) / **Distributor** / **Treasury** / **LP seed**
- [ ] Document public : utilité McB, pas titre financier, lien app
- [ ] App mainnet validée + wallets multisig π
- [ ] Plan communication TGE distinct du mint testnet technique