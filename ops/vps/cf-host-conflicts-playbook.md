# Cloudflare — conflits de redirection (e-avec, pi-test, mcbuleli.org)

Même famille de problème : une **Redirect Rule** (edge Cloudflare) envoie un hostname vers **le mauvais site** (souvent `africa-insight.org`) avant que nginx / McBuleli ne voient la requête.

**Symptôme :** `curl -sI https://<host>/ | grep -i location` → `africa-insight.org` (ou autre) au lieu de ton app.

---

## Précédents dans le repo

| Host | Fix documenté | Fichier |
|------|----------------|---------|
| **mcbuleli.org** → **mcbuleli.com** | Redirect **ciblée** (liste explicite de hostnames + exception WebAuthn) | [`cf-redirect-org-to-com.sh`](cf-redirect-org-to-com.sh), [`docs/cloudflare-waf.md`](../../docs/cloudflare-waf.md) |
| **e-avec.org** | DNS **A** → IP VPS McBuleli + **supprimer** la redirect Africa Insight | [`install-eavec.sh`](install-eavec.sh) étape 4, nginx [`nginx-e-avec.conf`](nginx-e-avec.conf) |
| **pi-test.mcbuleli.com** | Même logique que **e-avec** : DNS + **retirer** redirect + vhost nginx | [`pi-test-cloudflare-fix.md`](pi-test-cloudflare-fix.md), [`nginx-pi-test-mcbuleli.conf.snippet`](nginx-pi-test-mcbuleli.conf.snippet) |

Leçon commune : **ne jamais** utiliser une règle du type « tout `*.mcbuleli.com` sauf apex → africa-insight.org ». Chaque produit = **DNS explicite** + **pas de redirect edge** (ou redirect **liste blanche** de hostnames seulement).

---

## Modèle `mcbuleli.org` → `.com` (bon pattern)

Règle **étroite** (déjà en prod via script ou dashboard) :

- **If :** `http.host in {"mcbuleli.org" "www.mcbuleli.org"}`  
  **AND** path **not** `/.well-known/webauthn`  
- **Then :** redirect → `https://mcbuleli.com` + même path

```bash
CLOUDFLARE_API_TOKEN=… bash ops/vps/cf-redirect-org-to-com.sh
```

Vérif : `curl -sI https://mcbuleli.org/ | grep location` → `mcbuleli.com`.

---

## Modèle **e-avec.org** (résolution du conflit Africa Insight)

Procédure ops (extrait [`install-eavec.sh`](install-eavec.sh)) :

1. **Cloudflare** zone **`e-avec.org`** (ou zone où vit le record)  
   - **A** / **AAAA** → **`153.75.235.176`** (prod McBuleli + e-AVEC — voir [vps-production-host.md](../../docs/vps-production-host.md))  
   - Proxied orange : OK  

2. **Rules → Redirect Rules** (et **Page Rules** legacy)  
   - Trouver la règle qui envoie **`e-avec.org`** (ou un wildcard) vers **`africa-insight.org`**  
   - **Supprimer** ou **désactiver** cette règle  

3. **VPS** : activer nginx `nginx-e-avec.conf` → `proxy_pass` port **3001**  

4. Vérif :  
   `curl -sI https://e-avec.org/ | grep -iE 'HTTP|location'` → **200** ou redirect interne e-avec, **pas** africa-insight.org  

---

## Modèle **pi-test.mcbuleli.com** (à faire maintenant)

**Identique à e-avec**, zone **`mcbuleli.com`** :

### Étape 1 — DNS (zone `mcbuleli.com`)

| Type | Name | Content | Proxy |
|------|------|---------|-------|
| A | `pi-test` | `153.75.235.176` | Proxied |

(Pas de CNAME vers africa-insight ; pas de record fantôme.)

### Étape 2 — Redirect Rules (zone `mcbuleli.com`)

Ouvrir **Rules → Redirect Rules** (ordre compte : règle trop large en haut = pi-test pris avant McBuleli).

Chercher une règle du type :

- hostname contains `mcbuleli.com` **ou** wildcard `*`  
- target **Dynamic redirect** → `https://www.africa-insight.org/...`

**Actions possibles (comme pour e-avec) :**

| Action | Quand |
|--------|--------|
| **Désactiver** la règle Africa Insight globale | Si plus utilisée |
| **Resserrer** l’expression pour **exclure** les hostnames McBuleli | Si la règle sert encore autre chose |
| **Ajouter une règle prioritaire** (exécutée avant) | If `http.host eq "pi-test.mcbuleli.com"` → **Skip** / **Do not redirect** (selon UI CF) |

Expression d’**exclusion** (exemple si tu modifies une règle existante au lieu de la supprimer) :

```text
(http.host eq "pi-test.mcbuleli.com")
or (http.host eq "mcbuleli.com")
or (http.host eq "www.mcbuleli.com")
→ ne PAS appliquer la redirect vers africa-insight
```

(Syntaxe exacte selon l’éditeur CF : parfois deux règles — une « bypass » + une redirect pour le reste.)

### Étape 3 — VPS

- `PI_DOMAIN_VALIDATION_KEY_TEST` dans `/opt/mcbuleli/ops/vps/.env`  
- `bash ops/vps/pi-sync-validation-keys.sh`  
- Activer [`nginx-pi-test-mcbuleli.conf.snippet`](nginx-pi-test-mcbuleli.conf.snippet) + TLS (`certbot -d pi-test.mcbuleli.com`)  
- `bash ops/vps/deploy.sh --skip-build`  

### Étape 4 — Vérif (obligatoire avant Pi Verify)

```bash
curl -sI "https://pi-test.mcbuleli.com/" | grep -i location
# PAS africa-insight.org

curl -sS -o /dev/null -w "%{http_code} %{content_type}\n" \
  "https://pi-test.mcbuleli.com/validation-key.txt"
# 200 text/plain
```

---

## Où chercher la mauvaise règle

Vérifier **chaque zone** où tu as pu créer des redirects :

| Zone Cloudflare | Risque |
|-----------------|--------|
| **mcbuleli.com** | Redirect wildcard sous-domaines → Africa Insight (**pi-test** actuel) |
| **mcbuleli.org** | OK si limité à `.org` → `.com` (script ci-dessus) |
| **e-avec.org** | Redirect vers Africa Insight (fix e-avec) |
| **africa-insight.org** | Parfois redirect **inverse** ou marketing — rare |

---

## Checklist rapide nouveau sous-domaine McBuleli

1. DNS **A** → `153.75.235.176`  
2. Pas de redirect CF vers un autre produit  
3. Bloc **nginx** `server_name` + certbot  
4. `curl -sI` sans `location: africa-insight.org`  
5. Ensuite seulement : Pi / app / validation-key  

Voir aussi : [docs/mcb-pi-partition-vps.md](../../docs/mcb-pi-partition-vps.md).
