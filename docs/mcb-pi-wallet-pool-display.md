# McB — Prix / cap. vs affichage « Pool de liquidités » (Pi Wallet)

## Vérification côté McBuleli (déc. 2025)

| Source | McB testnet |
|--------|-------------|
| Horizon pool `7e161bff…d43a51` | **~3 811 Test-π** + **~338 McB** (après swaps / achats) |
| Prix implicite pool | **~11,2 Test-π / McB** (3811 ÷ 338) |
| `pi.toml` + `home_domain` | OK — [pi.toml](https://mcbuleli.com/.well-known/pi.toml) |
| Nombre de pools McB | **1** (pas de fragmentation) |

Le **marché fonctionne** : prix **11,2** et cap. **~11,2M Test-π** dans l’UI = calculs Pi à partir du **même pool AMM** (supply affichée × prix).

Commande :

```bash
npm run pi-mcb-token -- pool-audit
```

## Pourquoi « POOL DE LIQUIDITÉS » affiche 0 / 0

Deux écrans différents dans Pi Wallet :

| Écran | Ce qu’il montre |
|-------|-----------------|
| **MARCHÉ** (prix, cap., circulation) | Pool **global** — d’où **11,2** et **11,2M** |
| **POOL DE LIQUIDITÉS** (réserves McB / Test-π + « Ajouter des liquidités ») | Souvent **ta participation LP** sur ce wallet, **pas** les réserves totales du pool |

Sur le **distributor** testnet, Horizon voit **~320 parts LP** dans ce pool (dépôt initial + ajustements). Sur l’**issuer**, **0 part** → **0 / 0** normal sur ce wallet.

Si la fiche McB est ouverte avec le wallet **issuer** (ISSUED BY ME) alors que le pool a été seedé depuis le **distributor**, la section pool peut rester vide **même si le marché affiche 11,2 Test-π**.

Si tu es sur le **distributor** et que l’UI affiche encore **0 / 0** malgré des parts LP on-chain → bug / retard **UI Pi** (le marché lit déjà le bon pool).

Les tokens qui « affichent tout » : souvent le wallet consulté **a des parts LP**, ou token **Launchpad** (UI différente).

Pour voir le pool global : **Tokens → More Liquidity Pools** → chercher **McB** / **Test-π**.

## Colonne « Liquidity » = N/A (liste Manage Tokens)

Métrique officielle Pi (blog DEX déc. 2025) : **Test-π engagés dans le pool π/McB** (~3 811 chez nous).

Si **N/A** alors que le **prix** s’affiche :

1. Index serveur Pi en retard — attendre 24–48 h après changement `pi.toml` (`status=test`, `is_asset_anchored=false`).
2. Purge cache Cloudflare sur `/.well-known/pi.toml`.
3. Tokens très actifs type **PURPLE** ont **plusieurs pools** et **>25k Test-π** — McB reste plus petit mais **devrait** finir par afficher un montant, pas N/A.

Ce n’est **pas** un absence de pool on-chain.

## Renforcer l’affichage (ops)

1. **Distributor** : déposer une part LP (UI ou `npm run pi-mcb-token -- add-liquidity` avec `PI_MCB_LP_ADD_NATIVE`).
2. Sur **le wallet où tu regardes** la fiche McB : après dépôt LP, la section pool peut afficher **tes** réserves.
3. Mainnet : seed LP plus large (bucket **B**, 100 M McB) + Launchpad.

## Ce qu’on ne contrôle pas

- La vitesse d’indexation **liste tokens** Pi (serveur Pi).
- L’UI exacte testnet (évolutions DEX déc. 2025).

Réf. : [mcb-pi-launchpad-q1-2027.md](./mcb-pi-launchpad-q1-2027.md)