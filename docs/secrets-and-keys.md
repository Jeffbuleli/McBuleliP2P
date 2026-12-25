# Secrets & clés sensibles (écosystème McBuleli)

Guide équipe : **où** stocker les secrets, **comment** les protéger, et **séparation** McB / Pi vs infra web.

Complète [security-hardening.md](./security-hardening.md) et [mcb-pi-token-setup.md](./mcb-pi-token-setup.md).

---

## 1. Classification (priorité en cas de fuite)

| Niveau | Exemples | Impact |
|--------|----------|--------|
| **Critique** | `PI_MCB_ISSUER_SECRET`, `PI_MCB_DISTRIBUTOR_SECRET` (clés `S…` Pi/Stellar) | Vol = émission / drainage possible selon rôle |
| **Élevé** | `DATABASE_URL`, `JWT_SECRET`, clés KYC live, clés exchange, `VPS_SSH_KEY` (GHA) | Accès données users, usurpation session, prod |
| **Moyen** | Resend, Turnstile secret, webhooks, tokens Cloudflare API | Abus facturation, contournement CAPTCHA, DNS |
| **Public / prod-safe** | `NEXT_PUBLIC_*`, issuer **public** `G…`, URLs Horizon, contenu `pi.toml` | Pas de secret |

**Règle McB Pi aujourd’hui :** les clés `S…` issuer/distributor **ne vont pas** dans `ops/vps/.env` ni dans l’image Docker web — uniquement `.env` **local** pour `scripts/pi-mcb-token.mjs`. Le code déployé (`src/`, compose) n’importe pas `PI_MCB_*`.

---

## 2. Local (Mac / laptop)

### Poste « coding only » (macOS ancien, non mis à jour)

Si le Mac ne peut pas recevoir de correctifs sécurité (navigateur, mail, OS) :

| Priorité | Mesure |
|----------|--------|
| **1** | **Ne pas ouvrir `.env` dans Cursor** quand l’agent est actif ; fichier listé dans `.cursorignore` |
| **2** | **Opérations McB Pi** (`mint`, LP, `set-home-domain`) : préférer un **autre appareil** à jour (ou session courte : monter un volume chiffré, lancer le script, démonter) |
| **3** | **Garder sur ce Mac** : code, docs, `pool-audit` **sans** secrets — possible seulement si les clés restent ailleurs ; sinon ce Mac = repo sans `PI_MCB_*_SECRET` |
| **4** | Email / Upwork / Africa Insight : navigateur **dédié** ou profil séparé ; pas de pièces jointes / liens suspects sur la machine qui a déjà eu des secrets en mémoire |
| **5** | Pas d’extensions Chrome aléatoires ; pas de « installer pour débloquer le PDF » sur ce poste |

**Compromis réaliste :** clés Pi uniquement dans **Pi Wallet mobile** + une **copie chiffrée** dans un coffre (1Password sur le téléphone) ; sur le Mac vieux, `.env` **sans** lignes `PI_MCB_*_SECRET` et variables lues depuis un fichier sur clé USB chiffrée **branchée uniquement** pour `npm run pi-mcb-token`.

| Mesure | Détail |
|--------|--------|
| **Fichier** | `.env` à la racine repo ; `chmod 600 .env` |
| **Git** | `.env` est dans `.gitignore` — ne jamais `git add -f .env` |
| **Copies** | Éviter iCloud/Dropbox non chiffrés pour le repo entier ; préférer coffre (1Password, Bitwarden, Apple Keychain pour notes **hors** git) |
| **Cursor / chat** | Ne pas coller de `S…` ni export `.env` dans l’agent ; AGENTS.md : secrets local only |
| **Backups** | dumps `*.dump` ignorés par git ; chiffrer disque (FileVault) |
| **Pi Wallet** | Exporter la clé secrète **une fois** vers le coffre + une ligne dans `.env` ; pas de screenshot |

**Scripts token :** toujours depuis le repo :

```bash
cd ~/Documents/McBuleliP2P
npm run pi-mcb-token -- status   # lit .env, n’écrit pas les secrets
```

---

## 3. GitHub

| Mesure | Détail |
|--------|--------|
| **Jamais dans le repo** | `.env`, `ops/vps/.env`, dumps, clés PEM — placeholders seulement dans `.env.example` |
| **Secrets Actions** | `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY` : périmètre minimal ; pas de `PI_MCB_ISSUER_SECRET` dans GHA sauf besoin futur **très** ciblé |
| **Secret scanning** | Activer alertes GitHub (Settings → Security) ; révoquer immédiatement toute clé exposée |
| **Branches** | PR + revue avant `main` ; deploy prod = `main` uniquement ([team-workflow.md](./team-workflow.md)) |
| **Dependabot** | `.github/dependabot.yml` — appliquer correctifs sécurité |

Si une clé a été commitée (même supprimée après) : **rotation obligatoire** (nouvelle clé Pi wallet ou nouvel asset mainnet — on ne « réécrit » pas l’historique git pour les secrets).

---

## 4. VPS (`153.75.235.176`, `/opt/mcbuleli`)

| Mesure | Détail |
|--------|--------|
| **`ops/vps/.env`** | Secrets **app prod** (DB Docker, JWT, KYC live, email…) — `chmod 600`, propriétaire root ou deploy user |
| **Pas d’issuer McB** | Checklist : [mcb-pi-token-deploy-checklist.md](./mcb-pi-token-deploy-checklist.md) — mint/LP = machine ops locale |
| **SSH** | Clés ed25519, `PasswordAuthentication no`, fail2ban si installé ; pas de partage de clé personnelle |
| **Logs deploy** | `/tmp/mcbuleli-deploy.log` ne doit pas contenir de secrets (deploy.sh n’imprime pas `.env`) |
| **Sauvegardes VPS** | Scripts backup : chiffrer archives hors serveur ; ne pas publier `.env` dans un tarball sur S3 public |

**M2 (retraits McB depuis l’app) — design futur :** wallet **paiement** (distributor / treasury) avec plafonds + multisig ou service de signature **isolé** ; l’**issuer** (mint) reste hors serveur web, compte gelé après émission mainnet.

---

## 5. Cloudflare

| Mesure | Détail |
|--------|--------|
| **Tokens API** | Créer des tokens **par tâche** (DNS seul, Redirect Rules seul) — pas le Global API Key |
| **Stockage** | Token dans `.env` local ou Variables GitHub, **pas** dans le repo ; renouveler si expiré ([cloudflare-waf.md](./cloudflare-waf.md)) |
| **WAF / rules** | Bloquer chemins sensibles : `/.env`, `/wp-admin`, scans — voir [cloudflare-waf.md](./cloudflare-waf.md) |
| **SSL** | Full (strict), Always HTTPS, HSTS |
| **`pi.toml`** | Fichier **public** par design ; ne pas y mettre de clés (uniquement `G…` issuer public) |

Purges cache : ne pas mettre de secrets dans les URLs de purge ; purge ciblée `/.well-known/pi.toml` seulement.

---

## 6. McB / Pi — modèle « chaud / froid » (recommandé)

```
Issuer (S…)     → mainnet : session unique (mint → set-home-domain → freeze-issuer) puis **effacer** du .env
Distributor (S…) → souvent 2ᵉ pionnier mainnet ; split, LP, trésorerie — garder protégé, jamais VPS web
App π / users    → clés dans Pi Wallet mobile uniquement
```

| Action | Où exécuter |
|--------|-------------|
| `mint`, `set-home-domain`, `create-pool` | Local + `.env` |
| `pool-audit`, `market`, `status` | Local (lecture Horizon + clés pour soldes LP) |
| Servir metadata | VPS nginx + `content/pi-token/pi.toml` (**sans** `S…`) |

**Testnet vs mainnet :** wallets et secrets **séparés** ; inversion issuer/distributor mainnet documentée dans [mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md).

---

## 7. En cas de suspicion de fuite

1. **Couper** : révoquer token Cloudflare / API, rotation `JWT_SECRET` (déconnecte sessions), changer mots de passe admin.
2. **Pi McB** : déplacer fonds depuis wallets compromis si possible ; issuer compromis sur mainnet = **nouvel asset** + communication migration (pas de « reset » issuer Stellar).
3. **GitHub** : révoquer PAT, régénérer `VPS_SSH_KEY` sur le serveur `authorized_keys`.
4. **Post-mortem** : une page dans `docs/`, pas dans le chat seul.

---

## 8. Checklist rapide (équipe)

- [ ] `.env` local : `600`, jamais commité, pas dans le cloud non chiffré
- [ ] `PI_MCB_*_SECRET` : **local only**, pas dans `ops/vps/.env` ni GHA aujourd’hui
- [ ] GitHub : secret scanning ON ; GHA = SSH deploy uniquement
- [ ] VPS : `ops/vps/.env` `600` ; SSH par clé ; pas de secrets dans les logs
- [ ] Cloudflare : tokens à périmètre minimal ; blocage `/.env` en edge
- [ ] Mainnet : issuer dédié, gel émission après mint, distributor hot avec limites

---

## Références

- [mcb-pi-token-deploy-checklist.md](./mcb-pi-token-deploy-checklist.md)
- [team-workflow.md](./team-workflow.md)
- [cloudflare-waf.md](./cloudflare-waf.md)
- Stellar : [Token best practices](https://developers.stellar.org/docs/tokens/how-to-issue-an-asset)