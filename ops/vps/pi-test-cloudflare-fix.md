# pi-test.mcbuleli.com — Cloudflare (fix 404 / redirect Africa Insight)

**Même résolution que e-avec.org :** voir **[cf-host-conflicts-playbook.md](cf-host-conflicts-playbook.md)** (DNS VPS + supprimer / contourner la Redirect Rule Africa Insight).

## Symptôme

```bash
curl -sS -I "https://pi-test.mcbuleli.com/"
# location: https://www.africa-insight.org/   ← mauvais

curl -sS "https://pi-test.mcbuleli.com/validation-key.txt"
# 301 ou 404 HTML — Pi ne peut pas valider
```

Ce n’est **pas** un bug Next.js tant que Cloudflare **redirige** le hostname hors McBuleli.

## Correctif Cloudflare (zone `mcbuleli.com`)

1. **DNS** → **Records**
   - Name : **`pi-test`**
   - Type : **A** → **`153.75.235.176`** (même origin que prod McBuleli — voir [vps-production-host.md](../../docs/vps-production-host.md))
   - Proxy : **Proxied** (orange) OK, comme `mcbuleli.com`

2. **Rules** → **Redirect Rules** (et anciennes **Page Rules**)
   - Chercher une règle qui matche `*pi-test*` ou `*.mcbuleli.com*` et redirige vers **africa-insight.org**
   - **Désactiver** ou ajouter une **exception** : si hostname equals `pi-test.mcbuleli.com` → **Skip** / ne pas rediriger

3. **Rules** → **Configuration Rules** (si présent) — même vérification

4. Attendre 1–2 minutes, puis :

```bash
curl -sS -I "https://pi-test.mcbuleli.com/" | grep -iE '^(HTTP|location)'
# attendu : HTTP/2 200 ou 302 vers /login — PAS africa-insight.org

curl -sS -o /dev/null -w "%{http_code} %{content_type}\n" \
  "https://pi-test.mcbuleli.com/validation-key.txt"
# attendu : 200 text/plain
```

## VPS (après DNS OK)

```bash
# /opt/mcbuleli/ops/vps/.env
PI_DOMAIN_VALIDATION_KEY_TEST=<clé Testnet portail>

bash /opt/mcbuleli/ops/vps/pi-sync-validation-keys.sh
# Installe nginx snippet pi-test (voir nginx-pi-test-mcbuleli.conf.snippet) + certbot pi-test.mcbuleli.com
nginx -t && systemctl reload nginx
bash /opt/mcbuleli/ops/vps/deploy.sh --skip-build
```

Pi Developer Portal **Testnet** : app URL = **`https://pi-test.mcbuleli.com`**.
