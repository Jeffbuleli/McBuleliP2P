# McB — alignement Launchpad, DEX et AMM

Référence opérationnelle pour **testnet** (preuve technique) et **mainnet Q1 2027** (Launchpad ecosystem).  
Benchmark UX : jeton **SLICE** (Pi Core, Launchpad testnet) vs **McB** (ecosystem, LP manuel).

Voir aussi : [mcb-pi-launchpad-q1-2027.md](./mcb-pi-launchpad-q1-2027.md) · [mcb-pi-wallet-pool-display.md](./mcb-pi-wallet-pool-display.md) · [mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md)

---

## 1. Deux chemins Pi (ne pas les confondre)

| Voie | McB aujourd’hui | SLICE (référence) | Mainnet McB (cible) |
|------|-----------------|-------------------|---------------------|
| **Listing wallet** | `home_domain` + `pi.toml` + scan Pi | Idem + **Launchpad** | App mainnet validée + dossier **Launchpad** |
| **Marché (prix / cap.)** | Pool AMM McB/Test-π | Pool **profond** + index Launchpad | Bucket **B** : 100 M McB + π seed LP |
| **Historique prix** | Souvent indisponible | Courbe 24H/7D | Attendu après Launchpad |
| **Bloc « Pool de liquidités »** | Souvent 0/0 (LP perso) | Réserves globales visibles | Distributor / LP wallet avec parts |

**Règle :** être **aligné DEX/AMM** (métadonnées + pool on-chain) ≠ être **listé Launchpad** (slot Pi ecosystem mainnet).

---

## 2. Checklist métadonnées (Pi `tokens.md` + DEX)

Obligatoire dans `content/pi-token/pi.toml` :

- `ORG_*` + `[[CURRENCIES]]` : `code`, `issuer`, `name`, `desc`, `image` (HTTPS, 256×256)
- `display_decimals`, `fixed_number`, `is_unlimited=false`
- **`is_asset_anchored=false`** (ne pas utiliser `anchor_asset_type=native`)
- **`status=test`** (testnet) ou **`status=live`** (mainnet)
- **`PI_LIQUIDITY_POOL_TESTNET`** ou **`PI_LIQUIDITY_POOL_MAINNET`** après `create-pool`

Servi en prod : `https://mcbuleli.com/.well-known/pi.toml` (`text/plain`) — [mcb-pi-token-deploy-checklist.md](./mcb-pi-token-deploy-checklist.md).

---

## 3. Checklist on-chain (testnet)

Ordre Pi officiel :

1. Trustline distributor → **mint** → **`set-home-domain`** → **déployer pi.toml**
2. **`create-pool`** (distributor) — McB + Test-π
3. **`add-liquidity`** jusqu’à profondeur cible (testnet)
4. Optionnel testnet : ne pas **`freeze-issuer`** si essais LP continuent ([backlog](./mcb-pi-pre-mainnet-backlog.md))

---

## 4. Profondeur AMM (benchmark SLICE vs McB)

| Indicateur (testnet) | SLICE (ordre de grandeur) | McB cible progressive |
|--------------------|---------------------------|------------------------|
| Test-π dans le pool | ~25 M | **≥ 5 000** min · **≥ 25 000** confort testnet |
| McB dans le pool | ~7,7 M | proportionnel au prix cible |
| Volatilité | Faible (+0,2 % / 24 h) | Forte si pool mince (0,01 → 20+ Test-π/McB possible) |

Variables ops (`.env`) :

```bash
PI_MCB_LP_ALIGN_MIN_NATIVE=5000      # WARN sous ce seuil (launchpad-align)
PI_MCB_LP_ALIGN_TARGET_NATIVE=25000  # cible testnet « UX proche Launchpad »
PI_MCB_LP_ADD_NATIVE=500           # chaque npm run pi-mcb-token -- add-liquidity
```

Renforcer le pool (distributor doit avoir McB + Test-π) :

```bash
npm run pi-mcb-token -- pool-audit
npm run pi-mcb-token -- launchpad-align
# si WARN depth :
export PI_MCB_LP_ADD_NATIVE=2000
npm run pi-mcb-token -- add-liquidity
```

### Approvisionner le distributor (testnet)

`add-liquidity` débite le wallet **distributor** (`npm run pi-mcb-token -- status`). Sans Test-π sur ce compte, le pool ne peut pas grossir.

1. Pi Wallet → **Testnet** → ouvrir le wallet **distributor** (clé dans `PI_MCB_DISTRIBUTOR_SECRET_TESTNET`).
2. Récupérer **Test-π** via le faucet testnet Pi (menu wallet / faucet — libellé variable selon version).
3. Cible confort testnet : **~25 000 Test-π** dans le pool global (pas seulement sur le distributor). Exemple : 20 000 Test-π sur distributor → plusieurs `add-liquidity` par tranches (`PI_MCB_LP_ADD_NATIVE=5000`, garder **≥5 Test-π** pour frais).
4. Re-vérifier : `npm run pi-mcb-token -- launchpad-align` · afficher la fiche McB depuis le **distributor** pour voir tes parts LP (évite 0/0 sur le wallet perso).

McB sur distributor : large réserve après mint (~900k) — le goulot est **Test-π**, pas McB.

Réglage seed initial (nouveau pool uniquement) :

```bash
PI_MCB_LP_MCB_AMOUNT=100000
PI_MCB_LP_NATIVE_AMOUNT=1000
npm run pi-mcb-token -- create-pool
```

---

## 5. Commande de vérification unique

```bash
npm run pi-mcb-token -- launchpad-align
```

| Code sortie | Sens |
|-------------|------|
| **0** + WARN | Métadonnées + pool OK ; approfondir LP / UI Pi |
| **1** | FAIL (issuer, toml, pool manquant, `home_domain`, etc.) |

Compléments : `market` · `pool-audit` · `status`

---

## 6. Mainnet Launchpad Q1 2027 (hors testnet)

| Étape | Référence |
|-------|-----------|
| Nouvel issuer, mint **1B**, `mint-split` buckets | [mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md) |
| `status=live`, `PI_LIQUIDITY_POOL_MAINNET` | `pi.mainnet.toml.example` |
| LP seed **bucket B** (100 M McB + π) | `create-pool` + Launchpad TGE |
| App mainnet + multisig π + dossier Pi | [Pi SDK Launch](https://pi-apps.github.io/pi-sdk-docs/Launch) |
| Gel issuer après split + LP | `freeze-issuer` |

**Ne pas** mint 1B ni `status=live` tant que Pi mainnet tokens / Launchpad ne sont pas ouverts pour McBuleli ([runbook](./mcb-pi-mainnet-runbook.md)).

---

## 7. Produit McBuleli (parallèle à la chaîne)

- **π** : paiements app (Academy, hackathon, U2A).
- **McB** : utilité ledger (Community, P2P fees, perks) — [mcb-pi-vision.md](./mcb-pi-vision.md).
- **Launchpad** : découverte + liquidité initiale ; ne remplace pas le ledger in-app.

---

## 8. État repo (déc. 2025)

| Item | Statut |
|------|--------|
| `pi.toml` testnet (ORG + McB + pool id) | OK dans `content/pi-token/pi.toml` |
| Route `/.well-known/pi.toml` | OK (`text/plain`) |
| Pool testnet `7e161bff…` | Existant ; **profondeur** à renforcer vs SLICE |
| Listing Launchpad ecosystem | **À soumettre** mainnet Q1 2027 |
| Script `launchpad-align` | `scripts/pi-mcb-token.mjs` |

Après toute modif `pi.toml` : commit → `deploy.sh` sur VPS → purge cache `/.well-known/pi.toml`.