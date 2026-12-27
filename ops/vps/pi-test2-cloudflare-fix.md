# pi-test2.mcbuleli.com — McBuleli Pi Testnet

**Portail** : app McBuleli Testnet (`659ed67fbbaa07865e3b9948`) → **Frontend URL** = `https://pi-test2.mcbuleli.com`  
(`pi-test.mcbuleli.com` = app **Yekola**, ne pas réutiliser.)

## Cloudflare (zone `mcbuleli.com`)

1. **DNS** → **A** `pi-test2` → `153.75.235.176` (Proxied OK).
2. **Redirect Rules** : exception pour `pi-test2.mcbuleli.com` (pas de redirect vers africa-insight). Voir [cf-host-conflicts-playbook.md](cf-host-conflicts-playbook.md).

## VPS

```bash
cp /opt/mcbuleli/ops/vps/nginx-pi-test2-mcbuleli.conf.snippet /etc/nginx/sites-available/mcbuleli-pi-test2.conf
ln -sf /etc/nginx/sites-available/mcbuleli-pi-test2.conf /etc/nginx/sites-enabled/
# Si TLS erreur : étendre le cert (certbot) pour pi-test2.mcbuleli.com
nginx -t && systemctl reload nginx
```

Vérif :

```bash
curl -sS -o /dev/null -w "%{http_code} %{size_download}\n" https://pi-test2.mcbuleli.com/validation-key.txt
# 200 128
```

Puis Pi Developers → McBuleli Testnet → **Verify domain** (ou MCP `verify_app_url_ownership`).