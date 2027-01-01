# Partition McBuleli × Pi Browser (VPS + mcbuleli.com)

> **Contexte :** prod sur **VPS** `153.75.235.176` ([vps-production-host.md](./vps-production-host.md)) ; **`mcbuleli.com` pas encore enregistré / vérifié** dans le Pi Developer Portal.  
> **Objectif :** faire tourner l’app dans **Pi Browser** (auth, paiements π, futur McB) avec une seule URL publique **`https://mcbuleli.com`**.  
> **Vision McB :** [mcb-pi-vision.md](./mcb-pi-vision.md)

---

## Vue d’ensemble (4 blocs)

```text
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────────┐
│  Cloudflare     │────▶│  VPS 153.75      │────▶│  Pi Developer       │
│  mcbuleli.com   │     │  Docker :3000    │     │  Portal + Pi Browser│
│  SSL / WAF      │     │  Postgres + .env │     │  validation-key + API │
└─────────────────┘     └──────────────────┘     └─────────────────────┘
         │                         │                         │
         └─────────────────────────┴─────────────────────────┘
                    NEXT_PUBLIC_APP_URL=https://mcbuleli.com
```

| Bloc | Vous gérez | Pi / McBuleli exige |
|------|------------|---------------------|
| **DNS** | Cloudflare → origin VPS | URL HTTPS exacte enregistrée dans le portail |
| **App** | GitHub → `deploy.sh` | App checklist, domaine vérifié |
| **Secrets** | `ops/vps/.env` | Clés API, validation key, cookies Pi WebView |
| **McB** | Migration BP + issuer (M2) | Token ecosystem + utilité in-app (Launchpad plus tard) |

---

## Étape 0 — Prérequis VPS (déjà en place normalement)

- [ ] `https://mcbuleli.com/login` répond **200** (via Cloudflare)
- [ ] Dépôt `/opt/mcbuleli`, deploy : `bash ops/vps/deploy.sh`
- [ ] `ops/vps/.env` : `NEXT_PUBLIC_APP_URL=https://mcbuleli.com`, `DATABASE_URL`, `JWT_SECRET`, etc. (voir `ops/vps/.env.example`)

Vérif origin :

```bash
curl -sk -o /dev/null -w "%{http_code}\n" -H "Host: mcbuleli.com" https://153.75.235.176/login
```

---

## Étape 1 — Connecter **mcbuleli.com** au Pi Developer Portal

**Situation actuelle :** le domaine sert déjà le site, mais **Pi ne connaît pas encore l’app** tant que vous n’avez pas créé l’app + vérifié le domaine.

### 1.1 Créer les apps (portail [develop.pi](https://develop.pi))

| App | URL à enregistrer | Usage |
|-----|-------------------|--------|
| **Mainnet** | `https://mcbuleli.com` | Prod Pi Browser, clé `PI_NETWORK_API_KEY` |
| **Testnet** (recommandé) | `https://mcbuleli.com` *ou* sous-domaine dédié (voir §1.3) | Sandbox, clé `PI_NETWORK_API_KEY_TEST` |

Même codebase VPS ; les clés diffèrent selon `Pi.init({ sandbox })`.

### 1.2 Domain verification (obligatoire avant prod Pi)

Pi appelle **toujours** :

```text
GET https://mcbuleli.com/validation-key.txt
```

Le **corps** = la clé du portail (une seule ligne, sans guillemets). L’app Next.js sert cette URL via `src/app/validation-key.txt/route.ts` (pas un fichier statique dans `public/`).

**Où mettre la clé :** `ops/vps/.env` sur le VPS (**pas** dans `.env` laptop sauf test local, **pas** dans `.env.example` git).

```env
PI_DOMAIN_VALIDATION_KEY=<coller depuis le portail Pi>
```

Redémarrer le web : `bash ops/vps/deploy.sh` (ou `docker compose up -d web`).

Vérifier prod :

```bash
curl -sS -o /dev/null -w "%{http_code} %{content_type}\n" https://mcbuleli.com/validation-key.txt
# attendu : 200 text/plain
curl -sS https://mcbuleli.com/validation-key.txt | wc -c
# longueur = longueur de la clé dans le portail (souvent 128 caractères hex)
```

Si **503** : `PI_DOMAIN_VALIDATION_KEY` absent du conteneur → corriger `ops/vps/.env` et redeploy.

4. Portail Pi **Mainnet** → **Verify domain**.

### 1.2b Testnet (même VPS, clé différente)

Le repo expose une **deuxième URL** (clé = `PI_DOMAIN_VALIDATION_KEY_TEST`) :

```text
GET https://mcbuleli.com/validation-key-test.txt
```

Dans le portail Pi **Testnet**, enregistre l’app avec l’URL de prod `https://mcbuleli.com` et, pour la vérification domaine, utilise l’URL de clé que le portail accepte :

| Si le portail demande | URL à valider |
|------------------------|---------------|
| Fichier standard | Parfois impossible sur le **même** host que Mainnet — voir sous-domaine §1.3 |
| Chemin alternatif (McBuleli) | **`https://mcbuleli.com/validation-key-test.txt`** |

Dans `ops/vps/.env` :

```env
PI_DOMAIN_VALIDATION_KEY_TEST=<clé Testnet du portail>
```

Redeploy puis :

```bash
curl -sS -o /dev/null -w "test %{http_code}\n" https://mcbuleli.com/validation-key-test.txt
# 200 attendu ; le corps doit être **identique** à la clé Testnet (pas la clé Mainnet)
```

Implémentation : `src/app/validation-key-test.txt/route.ts`.

**État prod (vérif externe)** : Mainnet `validation-key.txt` et Testnet `validation-key-test.txt` répondent **200** avec des corps **différents** (deux clés distinctes). Tu peux lancer **Verify** sur les deux apps si le portail Testnet accepte le chemin `-test.txt`.

### 1.2c Erreur Pi « Validation Key is not correct » (fichier trouvé)

Pi appelle **toujours** `https://<app-url>/validation-key.txt` — **pas** `validation-key-test.txt`.

| Tu verifies | `validation-key.txt` doit contenir |
|-------------|--------------------------------------|
| App **Mainnet** (`mcbuleli.com`) | Clé **Mainnet** du portail → `PI_DOMAIN_VALIDATION_KEY` |
| App **Testnet** enregistrée sur `mcbuleli.com` | Clé **Testnet** du portail — **pas** la clé Mainnet déjà en ligne |

Si Testnet et Mainnet partagent `mcbuleli.com`, la vérification Testnet **échoue** tant que `validation-key.txt` sert la clé Mainnet (c’est le message Pi typique).

**Correctifs :**

1. **Testnet (recommandé)** — sous-domaine dédié :  
   - **Cloudflare DNS** : enregistrement **`pi-test2`** (`pi-test2.mcbuleli.com`) type **A** → **`153.75.235.176`** (comme `mcbuleli.com`, proxied OK). **Exception redirect** si règle wildcard envoie les sous-domaines vers Africa Insight (voir [cf-host-conflicts-playbook.md](../ops/vps/cf-host-conflicts-playbook.md)).  
   - **`pi-test.mcbuleli.com`** reste l’app **Yekola** validée dans le portail Pi — ne pas l’utiliser pour McBuleli Testnet.  
   - App **McBuleli Testnet** = **`https://pi-test2.mcbuleli.com`**.  
   - VPS `ops/vps/.env` : `PI_DOMAIN_VALIDATION_KEY_TEST=<clé Testnet>` + `bash ops/vps/pi-sync-validation-keys.sh`  
   - Nginx : activer `ops/vps/nginx-pi-test-mcbuleli.conf.snippet` → `/etc/nginx/sites-available/` + `nginx -t && systemctl reload nginx`  
   - Nginx : [`nginx-pi-test2-mcbuleli.conf.snippet`](../ops/vps/nginx-pi-test2-mcbuleli.conf.snippet) dans `sites-enabled`.  
   - Vérif : `curl -sS -o /dev/null -w "%{http_code}\n" https://pi-test2.mcbuleli.com/validation-key.txt` → **200** et `Content-Type: text/plain`.

2. **Testnet (temporaire)** — remplacer **une fois** sur le VPS `PI_DOMAIN_VALIDATION_KEY` par la clé Testnet (ligne test du portail), `deploy.sh`, Verify Testnet, puis **remettre** la clé Mainnet.

3. **Mainnet** — copier la clé **depuis** le portail Mainnet (Develop → domain) dans `PI_DOMAIN_VALIDATION_KEY`, sans guillemets ni retour ligne. Compare :

```bash
curl -sS https://mcbuleli.com/validation-key.txt | wc -c
# doit = longueur affichée dans le portail Mainnet (souvent 128)
```

4. **Nginx static (prod)** — après deploy, les clés sont aussi dans  
   `/opt/mcbuleli/ops/vps/pi-validation-keys/mainnet.txt`  
   servies en priorité par nginx (`nginx-mcbuleli.conf`). Recharger nginx après pull du conf.

**Ne pas** mélanger : clé Testnet dans le portail Mainnet ou l’inverse.

**Dépannage pi-test 404 :** [ops/vps/pi-test-cloudflare-fix.md](../ops/vps/pi-test-cloudflare-fix.md) · **même playbook que e-avec :** [ops/vps/cf-host-conflicts-playbook.md](../ops/vps/cf-host-conflicts-playbook.md)

Si vous voulez tester sandbox **avant** de finaliser Mainnet :

- App **Testnet** McBuleli : URL `https://pi-test2.mcbuleli.com` (DNS A → même VPS).
- `PI_DOMAIN_VALIDATION_KEY_TEST=<clé testnet>`
- Optionnel : `PI_VALIDATION_KEY_TEST_HOSTS=pi-test2.mcbuleli.com`
- Nginx : même `proxy_pass` vers `:3000` pour ce host.

Sinon : une seule URL `mcbuleli.com` + basculer client avec `NEXT_PUBLIC_PI_SANDBOX=1` le temps des tests (clé serveur = `PI_NETWORK_API_KEY_TEST`).

### 1.3a Pi Browser — deux erreurs fréquentes

| Symptôme | Cause | Action |
|----------|--------|--------|
| `net::ERR_BLOCKED_BY_RESPONSE` sur **mcbuleli.com** | PiNet charge l’app en **iframe** ; `X-Frame-Options: DENY` bloque | Headers **Pi** : `frame-ancestors` `*.pinet.com` / `*.minepi.com`, pas de `X-Frame-Options` sur `mcbuleli.com` (`security-headers.ts`). Ouvrir aussi **`https://mcbuleli8209.pinet.com`** (Mainnet) ou **`https://mcbuleli4643.pinet.com`** (Testnet). |
| Sandbox OK sur Mac mais **localhost refused** dans **Pi Browser mobile** | Le Sandbox charge **Development URL** = `http://localhost:3000` sur **l’appareil qui affiche l’iframe** (le téléphone n’a pas ton `npm run dev`) | Utiliser **Pi Browser → Frontend URL** **`https://pi-test2.mcbuleli.com`** (Testnet deploy), **ou** tunnel (`cloudflared` / ngrok) vers le Mac + mettre cette URL HTTPS dans **Development URL**. Le Sandbox ≠ `pi-test2` : `pi-test2` est le **Frontend URL**, pas l’URL du Sandbox. |
| Sandbox sur **desktop** : localhost marche en direct mais pas dans l’iframe | (1) Chrome **Private Network Access** : popup « se connecter aux appareils du réseau local » → **Autoriser** pour `sandbox.minepi.com`. (2) **Development URL** doit être exactement `http://localhost:3000` (http, bon port) — pas `https`, pas `pi-test2`. (3) En dev, headers iframe : `allowsPiIframeEmbed()` + `Access-Control-Allow-Private-Network` — relancer `npm run dev`. (4) Si ça persiste : mettre `http://127.0.0.1:3000` dans Development URL. |
| `net::ERR_NAME_NOT_RESOLVED` sur **pi-test2.mcbuleli.com** | DNS pas encore visible sur le réseau mobile | Cloudflare **A** `pi-test2` → VPS ; attendre propagation ou DNS **1.1.1.1** ; en attendant utiliser l’URL **pinet.com** du portail. |

### 1.3b Pi Developers — Development URL (Sandbox)

Dans **Settings** de chaque app (Testnet + Mainnet), **Development URL** = l’URL locale chargée par le **Sandbox** pendant le dev — **pas** l’IP du VPS ni `https://mcbuleli.com`.

| Champ portail | Valeur McBuleli |
|---------------|-----------------|
| **Development URL** | `http://localhost:3000` (`npm run dev`, voir [team-workflow.md](./team-workflow.md)) |
| **Frontend URL** (deploy) | Mainnet : `https://mcbuleli.com` · Testnet McBuleli : `https://pi-test2.mcbuleli.com` |

Logo listing **Mainnet** (écosystème Pi) : fichier repo **`public/brand/pi-listing-logo-1024.png`** — **1024×1024** exact (upscale depuis `logo-mark-256.png`). Pi exige carré PNG/JPG 1024 px ; upload via portail ou MCP `prepare_app_logo_upload` + `set_app_logo` (Mainnet uniquement).

### 1.4 Clés API serveur

Dans `ops/vps/.env` :

```env
PI_NETWORK_API_KEY=           # Mainnet app → Develop → API Key (copier aussi depuis PI_PORTAIL_DEV_KEY si nom local)
PI_NETWORK_API_KEY_TEST=      # Testnet app → Develop → API Key
```

Redéployer. Sans ces clés : `/api/payments/pi/approve` et auth plateforme échouent.

---

## Étape 2 — Environnement **Pi Browser** (cookies + SDK)

Pi WebView exige des sessions cross-site :

```env
NEXT_PUBLIC_APP_URL=https://mcbuleli.com
SESSION_COOKIE_SAMESITE=none
# Secure implicite en HTTPS prod
```

Client SDK (déjà dans le repo) :

```env
# Tests sandbox APIs depuis mcbuleli.com :
# NEXT_PUBLIC_PI_SANDBOX=1
```

- Script : `https://sdk.minepi.com/pi-sdk.js` (CSP déjà autorisée dans `security-headers.ts`).
- Pages ouvertes via `https://sandbox.minepi.com/...` forcent sandbox côté client (`pi-browser.ts`).

**Ne pas** réactiver `NEXT_PUBLIC_PI_AUTO_LOGIN` (déprécié, hangs hors Pi Browser).

---

## Étape 3 — Parcours utilisateur dans Pi Browser

1. Utilisateur ouvre **Pi Browser** → Developer / Apps → votre app **ou** URL directe `https://mcbuleli.com/app/...`
2. **Login Pi** : `Pi.authenticate` → `POST /api/auth/pi` ou link compte email existant (`/api/auth/pi/link`)
3. **Paiements π** : scope `payments` → `Pi.createPayment` → serveur `approve` / `complete` (`src/lib/pi-platform-payments.ts`)
4. **McB** (après M1) : solde affiché **McB** ; earn/spend in-app ; retrait Pi Wallet (M2)

Checklist manuelle :

- [ ] Connexion Pi crée ou lie `pi_uid` / `pi_username` en DB
- [ ] Un paiement test π (montant minimal) complete côté serveur
- [ ] Session persiste après reload dans Pi Browser

---

## Étape 4 — Wallets app Pi (U2A / A2U) — avant gros volume

Doc Pi : [Launching on Pi Mainnet](https://pi-apps.github.io/pi-sdk-docs/Launch).

| Étape portail | McBuleli |
|---------------|----------|
| App checklist complété | KYC équipe, privacy, URL prod |
| Domain verified | §1.2 |
| **Connect App Wallet** | Générer keypair ; demander **Incoming Multisig** (U2A : users paient l’app en π) |
| Outgoing (A2U) | Demande séparée si l’app **envoie** π ou McB aux users |

**Testnet A2U (checklist / 5 wallets)** : ouvrir `https://pi-test2.mcbuleli.com` dans **Pi Browser**, se connecter avec Pi, puis **Claim** sur `/app/wallet`. Le SDK demande le wallet comme le username : `Pi.authenticate(["username","payments","wallet_address"])` ouvre la fenêtre de consentement. `GET /v2/me` confirme le consentement dans `credentials.scopes` (pas une adresse `G…`). L’envoi A2U utilise seulement le `uid`. Chaque Claim = 1 wallet Pi unique. Clé serveur = `PI_NETWORK_API_KEY_TEST`. Seed A2U = wallet outgoing de l’app Testnet (`PI_TESTNET_APP_WALLET_SEED`, sinon fallback distributor seulement si l’adresse G correspond).

Sans multisig approuvé : paiements π limités / bloqués selon règles Pi.

**McB issuer (M2)** : wallets Issuer + Distributor Pi séparés de l’app wallet π — stocker secrets **uniquement** dans `ops/vps/.env` ou coffre ops, jamais git.

---

## Étape 5 — Données McB (BP → McB) sur VPS

Ordre recommandé **après** §1–2 stables :

```bash
ssh root@153.75.235.176
cd /opt/mcbuleli && git pull
bash ops/vps/backup-db.sh
bash ops/vps/apply-drizzle-sql.sh drizzle/0132_mcb_utility_balance.sql
set -a && source ops/vps/.env && set +a
npm run db:migrate-bp-to-mcb -- --dry-run
npm run db:migrate-bp-to-mcb -- --apply   # fenêtre maintenance
```

Puis deploy app M1 (UI McB, `reward-points-service` → crédit McB).

---

## Étape 6 — Ce que Pi **ne** fera pas pour vous

| Sujet | Action McBuleli |
|-------|-----------------|
| mcbuleli.com non listé dans le portail | §1 — créer app + validation-key |
| CEX / Bank / MoMo dans l’app | Retirer du scope Pi Browser ; π + McB prestations only |
| Frais 30 % sur `createPayment` | Accepter ou facturer hors π (hors app) |
| Launchpad McB | Après app live + token utilité + review (M3) |
| Render | **Non utilisé** — tout `ops/vps/.env` |

---

## Étape 7 — Ordre d’exécution recommandé (ta partition)

| # | Tâche | Bloquant pour Pi Browser |
|---|--------|---------------------------|
| 1 | VPS + `mcbuleli.com` OK | Oui |
| 2 | App Mainnet portail + `PI_DOMAIN_VALIDATION_KEY` + verify | **Oui** |
| 3 | `PI_NETWORK_API_KEY` (+ TEST si sandbox) + redeploy | Oui |
| 4 | `SESSION_COOKIE_SAMESITE=none` + `NEXT_PUBLIC_APP_URL` | Oui (session) |
| 5 | Test login Pi + 1 paiement π | Oui |
| 6 | Multisig Incoming (U2A) approuvé | Oui (paiements prod) |
| 7 | Migration BP → McB (SQL + script) | Non (McB solde) |
| 8 | UI + earn McB (M1) | McB produit |
| 9 | Issuer McB + retrait wallet (M2) | McB on-chain |
| 10 | Launchpad (M3) | Croissance token |

---

## Dépannage rapide

| Symptôme | Cause probable |
|----------|----------------|
| Domain verify échoue | Mauvaise clé, cache Cloudflare, conteneur sans env |
| `Pi.authenticate` hang | `sandbox: false` sur page sandbox.minepi.com → `NEXT_PUBLIC_PI_SANDBOX=1` |
| 503 approve payment | `PI_NETWORK_API_KEY` manquante ou mauvaise paire mainnet/testnet |
| Pi Wallet « développeur n'a pas approuvé » / *Annulé* ; DB `pi_platform_payments` = `INITIATED` | Clé **serveur** invalide pour l'app (portail → API Key). Testnet **pi-test2** = `PI_NETWORK_API_KEY_TEST` de l'app Staging liée à `https://pi-test2.mcbuleli.com`. Après rotation : `ops/vps/.env` puis `docker compose up -d web` (pas de rebuild). Vérif : `GET https://api.minepi.com/v2/payments/<id>` avec la clé ne doit pas renvoyer `Invalid/missing API key`. |
| Session perdue dans Pi Browser | `SameSite=Lax` → passer à `none` |
| App invisible dans Pi | App pas publiée / pas vérifiée dans le portail |

---

## Fichiers repo utiles

| Fichier | Rôle |
|---------|------|
| `src/lib/pi-browser.ts` | SDK load + sandbox |
| `src/lib/pi-network-env.ts` | Clés API |
| `src/lib/pi-domain-validation-key-host.ts` | Choix clé mainnet/testnet par Host |
| `ops/vps/.env.example` | Modèle secrets VPS |
| `docs/team-workflow.md` | Deploy GitHub → VPS |
