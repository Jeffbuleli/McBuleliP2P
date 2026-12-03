# VPS partagé allégé (3 décembre 2026)

Hôte prod : **153.75.235.176**. Avant : disque **83 %** (6 Go libres), RAM **1,6 Go** avec **~2 Go de swap** utilisés.

## Ce qui reste en ligne

| Site | Process |
|------|---------|
| www.africa-insight.org | `africa-insight-web-1` |
| mcbuleli.com et mcbuleli.org | `mcbuleli-web-1` + `mcbuleli-db-1` |

Vérifié après l’opération : HTTP 200 local et via Cloudflare pour ces trois noms.

## Ce qui a été arrêté

Ngemba, Yekola (prod et Pi test), Cyber Alert et Patty. Cyber Alert et Patty étaient déjà arrêtés depuis environ deux mois. Les volumes Docker de ces quatre produits sont **toujours sur le VPS**. Les conteneurs arrêtés ont été supprimés, pas les volumes.

Sauvegarde locale (données + nginx + `.env` + units) :

`~/Documents/vps-backups/2026-12-03-shared-host/`

Les vhosts nginx retirés sont dans `/root/nginx-disabled-20261203/` sur le serveur. `yekola.service` et `yekola-pi-test.service` sont désactivés. Le code source reste sous `/opt`.

## Effet

- Disque : **57 %**, environ **16 Go** libres (cache de build Docker + journaux).
- RAM : environ **790 Mo** utilisés, **~850 Mo** disponibles. Le swap reste là, mais la pression immédiate baisse.

## Remettre un site

Voir `MANIFEST.txt` dans le dossier de sauvegarde. Ne pas supprimer les volumes tant qu’une copie n’a pas été testée (`gzip -t` a réussi le 3 décembre).
