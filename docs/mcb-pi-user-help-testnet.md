# McB + Pi Testnet — user one-pager (source)

**Public URL:** [https://mcbuleli.com/help/mcb-pi](https://mcbuleli.com/help/mcb-pi)  
**In-app:** link from Wallet → McB banner.

## Token (testnet)

| Field | Value |
|-------|--------|
| Network | Pi **Testnet** |
| Code | `McB` |
| Issuer | `GA3EON6CUZBO663U2CFGQLQ6XTOMZB7NQ4RHN7GSAV4SKX4LCRF7IUNC` |
| Metadata | `https://mcbuleli.com/.well-known/pi.toml` |

## Message clé (FR)

- **McB in-app** : earn/spend sur mcbuleli.com ; BP convertis 100:1.
- **Pi Wallet** : ajouter McB (issuer ci-dessus) → swap Test-π ↔ McB dans Pi Wallet.
- **Pas BSC** : claim BEP-20 gelé ; référence = Pi uniquement.
- **Testnet** : pas de valeur fiat ; marché ~démo.

## Support / comms

- Annoncer la conversion BP → McB (déjà faite en prod).
- Pointer vers `/help/mcb-pi` dans emails, communauté, et Support macros.
- Retraits : mentionner enregistrement G… + file manuelle tant que `MCB_UTILITY_WITHDRAW_ENABLED` est off.

## i18n

Copy lives in `src/i18n/messages.ts` keys `mcb_pi_help_*` and `points_mcb_help_link`.