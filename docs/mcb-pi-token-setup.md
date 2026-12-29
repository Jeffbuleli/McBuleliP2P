# Création du jeton McB sur Pi Network

Référence Pi : [tokens.md](https://github.com/pi-apps/pi-platform-docs/blob/master/tokens.md)  
Vision produit : [mcb-pi-vision.md](./mcb-pi-vision.md)

**Code jeton prévu :** `McB` (sensible à la casse, max 12 caractères alphanumériques)  
**Domaine d’ancrage (home domain) :** `mcbuleli.com` (canonique ; `pi.toml` servi sur le site principal)  
**Icône :** logo McBuleli (`/brand/logo-mark-256.png` en HTTPS)

---

## Ce que tu fais de ton côté (obligatoire)

### 1. Deux portefeuilles Pi Wallet

Sur **Pi Testnet** d’abord (recommandé), puis mainnet quand tout est validé :

| Rôle | Usage |
|------|--------|
| **Issuer** | Compte émetteur du jeton `McB` (clé publique = `asset issuer`) |
| **Distributor** | Premier détenteur : établit la **première trustline**, reçoit le mint initial |

**Important :** les deux clés `S…` doivent être **différentes** (deux comptes `G…` différents). La même passphrase pour testnet et mainnet est OK ; **pas** la même clé pour Issuer et Distributor.

**Mainnet — inverser les rôles (autorisé) :** l’issuer testnet peut devenir **distributor** mainnet et l’autre wallet **issuer** mainnet, mais **uniquement** sur un **nouveau** mint mainnet (l’issuer du McB testnet `GA3EON…` ne change pas rétroactivement). Voir [mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md).

Pour chaque portefeuille :

1. Créer le wallet dans **Pi Wallet** (menu pour **ajouter** un second wallet si tu n’en as qu’un).
2. Passer sur **Pi Testnet** (ou Mainnet si tu choisis la prod directe).
3. **Activer** le compte (faucet Test-Pi sur testnet si besoin).
4. Exporter la **clé secrète** (paramètres du wallet) et la mettre **uniquement** dans ton `.env` local — **ne jamais** l’envoyer dans le chat, GitHub ou un ticket.

Variables à remplir (voir `.env.example`) :

- `PI_MCB_ISSUER_SECRET` — wallet **Issuer** (souvent ton wallet principal dédié émission)
- `PI_MCB_DISTRIBUTOR_SECRET` **ou** `PI_MCB_DISTRIBUTOR_SECRET_TESTNET` / `_MAINNET` selon `PI_MCB_NETWORK`

Ne mets **pas** de commentaire `# ...` sur la même ligne que le secret (le script les ignore, mais évite les erreurs de copier-coller).

### 2. Décisions métier (avant mint)

- **Réseau :** `PI_MCB_NETWORK=testnet` puis, plus tard, `mainnet` avec **nouvelles** clés issuer/distributor dédiées mainnet.
- **Montant initial minté** : `PI_MCB_MINT_AMOUNT` (ex. `1000000` testnet — chaîne décimale Stellar, 7 décimales max).
- **Mainnet** : supply cible **1 000 000 000** McB, fondation / équipe / treasury hors circulation — voir [mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md) et `content/pi-token/pi.mainnet.toml.example` (**pas** de mint 1B sur testnet).
- **Supply max / verrouillage issuer** : après mint, suivre [Token Best Practices Stellar](https://developers.stellar.org/docs/tokens/how-to-issue-an-asset) (cap supply + désactivation émission si jeton non inflationniste).

### 3. Hébergement `pi.toml` sur mcbuleli.com

Pi vérifie :

`https://mcbuleli.com/.well-known/pi.toml`  
`Content-Type: text/plain`  
HTTPS, champs obligatoires : `code`, `issuer`, `name`, `desc`, `image` (image HTTPS joignable).

Le hub Next sert cette URL via `src/app/.well-known/pi.toml/route.ts` (`Content-Type: text/plain`, source `content/pi-token/pi.toml`). Logo : `https://mcbuleli.com/brand/logo-mark-256.png` (PNG **256×256** ; nginx sert l’icône avec `Cross-Origin-Resource-Policy: cross-origin` pour Pi Wallet).

### 4. Après déploiement du `pi.toml`

1. Lancer `set-home-domain` (script) depuis une machine où les secrets sont dans `.env`.
2. Vérifier Horizon : lien `toml` non vide  
   `https://api.testnet.minepi.com/assets?asset_code=McB&asset_issuer=<G_ISSUER>`
3. Attendre le scan Pi Server : le jeton apparaît dans **Pi Wallet** → Tokens → ajout / trustline.

Les utilisateurs doivent **activer** le jeton dans Pi Wallet (trustline) avant de le recevoir.

---

## Ce que l’équipe fait dans le repo (local / VPS)

| Étape | Commande |
|-------|----------|
| Dépendance | `npm install` (inclut `@stellar/stellar-sdk`) |
| Vérifier comptes | `npm run pi-mcb-token -- status` |
| Mint testnet | `npm run pi-mcb-token -- mint` |
| Home domain | `npm run pi-mcb-token -- set-home-domain` |
| Générer TOML | `npm run pi-mcb-token -- print-toml` → copier dans `content/pi-token/pi.toml` |
| Pool Test-π / McB | `npm run pi-mcb-token -- create-pool` (distributor ; si l’UI Pi Wallet ne saisit pas les montants) |
| Audit pool / UI Pi | `npm run pi-mcb-token -- pool-audit` — [mcb-pi-wallet-pool-display.md](./mcb-pi-wallet-pool-display.md) |
| Alignement Launchpad / DEX | `npm run pi-mcb-token -- launchpad-align` — [mcb-pi-launchpad-dex-alignment.md](./mcb-pi-launchpad-dex-alignment.md) |
| Mainnet répartition 1B | `mint-split` — `content/pi-token/mainnet-split.example.json` → [mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md) |
| Gel issuer mainnet | `freeze-issuer` — après mint/split/`set-home-domain` ; `PI_MCB_ISSUER_FREEZE_CONFIRM=yes` |

Checklist VPS après mise en ligne : [mcb-pi-token-deploy-checklist.md](./mcb-pi-token-deploy-checklist.md).

Ordre Pi officiel : **trustline (distributor)** → **payment mint (issuer → distributor)** → **setOptions homeDomain (issuer)** → **`pi.toml` en ligne**.

---

## Distribution ensuite

- **Paiements directs** depuis le wallet distributor (destinataire avec trustline).
- **Pool de liquidité** Test-Pi / McB (swap dans Pi Wallet), utile pour les tests testnet.

Retraits app McBuleli → Pi Wallet : phase **M2** dans [mcb-pi-vision.md](./mcb-pi-vision.md).

---

## Avant mainnet (restant après testnet OK)

| Fait testnet | À faire mainnet |
|--------------|-----------------|
| `pi.toml`, pool, UI Marché | App Pi mainnet + multisig π |
| 1M McB, issuer `GA3EON…` | Nouvel issuer, mint **1B** réparti (foundation, team, distributor) |
| `npm run pi-mcb-token -- market` | Cutover `pi.toml` issuer G mainnet + gel émission |
| | Launchpad M3 ([mcb-pi-launchpad-q1-2027.md](./mcb-pi-launchpad-q1-2027.md)) |

Verrou deploy VPS bloqué : `bash ops/vps/recover-deploy-lock.sh` puis `deploy.sh`.

---

## Sécurité

- Issuer : compte dédié, minimum de π pour les frais ; pas de clé sur le VPS web public.
- Rotation : si une clé fuit, on ne peut pas « renommer » l’issuer — nouvel asset et migration trustlines.
- McB ledger in-app (Postgres) reste distinct du on-chain jusqu’aux retraits synchronisés.
- **Protection `.env`, GitHub, VPS, Cloudflare :** [secrets-and-keys.md](./secrets-and-keys.md).