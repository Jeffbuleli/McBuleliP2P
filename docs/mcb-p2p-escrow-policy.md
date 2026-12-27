# McB — P2P escrow (testnet → mainnet)

Référence pour les échanges **pair-à-pair** où **McB** (utility in-app) est l’actif central, aux côtés de **USDT** et **PI**.

## Modèle

| Élément | Comportement |
|---------|----------------|
| **Actifs séquestre** | `MCB`, `USDT`, `PI` — soldes portefeuille McBuleli (`users.mcb_utility_balance`, `balance`, `pi_balance`) |
| **Cotation fiat** | USD, CDF, etc. — paiement **hors plateforme** (MoMo, banque) + preuves dans l’ordre |
| **Cotation crypto** | McB/USDT/PI en quote (si `P2P_CRYPTO_QUOTE_PAIRS` activé) — débit/crédit wallet atomique |
| **Confiance** | Ordre obligatoire, chat modéré, preuves, litiges, journal `wallet_ledger` |
| **Disponibilité McB** | `MCB_UTILITY_LEDGER_ENABLED` — sinon annonces/ordres McB refusés (`p2p_mcb_not_available`) |

Implémentation : `src/lib/p2p-service.ts`, `src/lib/wallet-move-assets.ts` (branche `MCB`), `src/lib/p2p-config.ts`.

## Variables

| Variable | Défaut | Rôle |
|----------|--------|------|
| `P2P_MIN_CRYPTO_MCB` | `1` | Minimum McB par ordre (même logique que USDT/PI) |
| `MCB_UTILITY_LEDGER_ENABLED` | *(voir env)* | Prérequis pour P2P McB |
| `P2P_CRYPTO_QUOTE_PAIRS` | *(voir p2p-config)* | Paires crypto/crypto (McB↔USDT, etc.) |

## Alignement supply

Les McB bloqués en séquestre P2P restent dans la **circulation in-app** (pas de mint). Voir [mcb-testnet-airdrop-policy.md](./mcb-testnet-airdrop-policy.md) et [mcb-pi-mainnet-supply.md](./mcb-pi-mainnet-supply.md) pour plafonds campagne et mainnet.

## Checklist mainnet

- [ ] KYC / limites par corridor avant gros volumes McB P2P
- [ ] Frais listing/boost en McB optionnels (aujourd’hui listing fee USDT)
- [ ] Monitoring admin : volume escrow McB ouvert, litiges, velocity (`p2p_max_orders_per_user_per_day`)
- [ ] Communication utilisateur : McB P2P ≠ retrait on-chain tant que mainnet Pi en pause