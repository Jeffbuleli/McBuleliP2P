# McB testnet — checklist déploiement `pi.toml` (VPS)

Contexte : mint testnet fait, `home_domain=mcbuleli.com`, issuer `GA3EON6…`.  
Setup complet : [mcb-pi-token-setup.md](./mcb-pi-token-setup.md).

---

## Avant déploiement

- [ ] `content/pi-token/pi.toml` à jour (issuer testnet, `ORG_LOGO` + `[[CURRENCIES]].image`, voir [mcb-pi-launchpad-q1-2027.md](./mcb-pi-launchpad-q1-2027.md))
- [ ] Pas de copie dans `public/.well-known/pi.toml` (Next servirait `application/octet-stream`)
- [ ] Secrets issuer/distributor **uniquement** en local `.env` — jamais sur le VPS web

---

## Déployer le hub (obligatoire après changement TOML)

Sur le VPS **153.75.235.176** (`docs/vps-production-host.md`) :

```bash
cd /opt/mcbuleli
git fetch origin && git checkout main && git pull --ff-only origin main
bash ops/vps/deploy.sh          # pas --skip-build après pi.toml / Dockerfile
```

**Surveillance (recommandé)** — autre terminal SSH :

```bash
# pendant le build (détecte Module not found, failed to solve, affiche DEPLOY_OK)
bash /opt/mcbuleli/ops/vps/watch-deploy.sh /tmp/mcbuleli-deploy.log
# ou si deploy lancé avec nohup vers un autre fichier :
bash /opt/mcbuleli/ops/vps/watch-deploy.sh /tmp/mcbuleli-deploy-manual.log
```

Log par défaut du deploy : `/tmp/mcbuleli-deploy.log` (voir aussi `MCBULELI_DEPLOY_LOG`).

Si nginx du repo a changé :

```bash
sudo cp /opt/mcbuleli/ops/vps/nginx-mcbuleli.conf /etc/nginx/sites-available/mcbuleli.org
sudo nginx -t && sudo systemctl reload nginx
```

---

## Vérifications post-déploiement

| Check | Commande / URL | Attendu |
|--------|----------------|---------|
| TOML canonique | `curl -sSI https://mcbuleli.com/.well-known/pi.toml` | `HTTP/2 200`, **`content-type: text/plain`** (avec charset) |
| Corps TOML | `curl -sS https://mcbuleli.com/.well-known/pi.toml` | `code="McB"`, issuer `GA3EON6…` |
| Logo | `curl -sSI https://mcbuleli.com/brand/logo-mark-256.png` | `200` |
| Horizon (optionnel) | [assets McB testnet](https://api.testnet.minepi.com/assets?asset_code=McB&asset_issuer=GA3EON6CUZBO663U2CFGQLQ6XTOMZB7NQ4RHN7GSAV4SKX4LCRF7IUNC) | `home_domain` / lien `toml` non vide après `set-home-domain` |
| Launchpad / DEX (local) | `npm run pi-mcb-token -- launchpad-align` | 0 FAIL ; WARN LP depth OK à traiter |
| Commit prod | `git -C /opt/mcbuleli rev-parse --short HEAD` | = `main` GitHub |

**Pi Wallet (testnet)** : Tokens → ajouter McB / trustline sur issuer `GA3EON6…`, puis attendre le scan Pi (parfois quelques heures).

---

## Pièges connus

1. **Image Docker pas rebuildée** — l’ancien `public/.well-known/pi.toml` reste dans le conteneur → `application/octet-stream`. Toujours `deploy.sh` **sans** `--skip-build` ; nginx sert aussi le fichier depuis `content/pi-token/` en secours.
2. **Redirect HTTP** — `pi.toml` doit finir sur **`https://mcbuleli.com`**, pas `.org` (contrairement à `webauthn`).
3. **Cache Cloudflare** — purger l’URL `/.well-known/pi.toml` si le type MIME ne change pas après deploy.

---

## Mainnet (plus tard)

Nouvelles clés issuer/distributor mainnet, `PI_MCB_NETWORK=mainnet`, mint + `set-home-domain`, mettre à jour `content/pi-token/pi.toml` avec l’issuer mainnet, puis même checklist ci-dessus.