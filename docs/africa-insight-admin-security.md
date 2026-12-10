# Africa Insight — sécurité rédaction (référence hub)

Doc détaillée et procédures VPS : dépôt **Afrika** → [`docs/admin-security.md`](../../Afrika/docs/admin-security.md) et [`ops/vps/cloudflare-admin-waf.md`](../../Afrika/ops/vps/cloudflare-admin-waf.md).

**Déc. 2026** : durcissement login (domaine `ADMIN_LOGIN_EMAIL_DOMAIN`, honeypot, logs sanitisés), nginx login 2 req/min, cookie session `SameSite=Strict`, heuristiques contact anti-phishing.

**Action manuelle recommandée** : règles Cloudflare Managed Challenge sur `/admin` + rate limit `/api/admin/login` ; ajouter `ADMIN_LOGIN_EMAIL_DOMAIN=africa.mcbuleli.org` dans `ops/vps/.env` prod puis redeploy ; reload nginx si config modifiée.