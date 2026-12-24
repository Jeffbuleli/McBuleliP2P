# Formation en ligne Nov 2026 (`/nov26`)

## URLs

- **Canonique (affiche, SEO)** : `https://mcbuleli.com/nov26` et `/nov26/espace`
- **Alias hackathon** : `/hackathon/nov26` et `/hackathon/nov26/espace` (même contenu, même seed slug `nov26`)

Inscription + Mobile Money : même tunnel que le hackathon (`hackathon_editions` slug `nov26`, 50 USD).

**Campagne leads (e-mail)** : voir **[nov26-lead-campaign.md](./nov26-lead-campaign.md)** (80/j, Gmail puis pro, test `send-nov26-formation-lead-test-email.ts`).

## Activation prod

1. Déployer le code (`main` → VPS prod **153.75.235.176**, voir [docs/vps-production-host.md](../vps-production-host.md)).
2. Sur le VPS (ou avec `DATABASE_URL` prod en local) :
   ```bash
   npx tsx scripts/seed-nov26-formation.ts
   ```
3. Ajouter dans `ops/vps/.env` (server-only, ne pas committer) :
   ```bash
   NOV26_GOOGLE_MEET_URL=https://meet.google.com/xxx-xxxx-xxx
   ```
   Puis redémarrer le conteneur web (`docker compose restart web` dans `ops/vps`).
4. Seed édition :
   ```bash
   bash ops/vps/seed-nov26-formation.sh
   ```
5. Redémarrer l’app Docker si besoin (deploy le fait).

## Emails

Pour l’édition `nov26`, les e-mails réservation / rappel / confirmation utilisent le copy **formation** (Google Meet, `/nov26/espace`) — pas Silikin Village.

**Après paiement** (`sendHackathonTicketEmail`) :

- Objet : *Inscription confirmée - Formation IA · Nov 2026*
- Bloc pro **Google Meet** (27–29 nov, 19h30 GMT+1) + bouton + QR pass
- Envoyé **uniquement** à l’e-mail d’inscription (`reg.email`)

Renvoyer aux déjà payés (après avoir défini `NOV26_GOOGLE_MEET_URL`) :

```bash
npx tsx scripts/resend-nov26-paid-confirmation-emails.ts --dry-run
npx tsx scripts/resend-nov26-paid-confirmation-emails.ts
```

## Sécurité d’accès

| Couche | Comportement |
|--------|----------------|
| **Espace** `/nov26/espace` | Connexion McBuleli obligatoire ; inscription liée au `userId` |
| **Google Meet** | Affiché seulement si `paymentStatus = paid` **et** e-mail du compte = e-mail d’inscription |
| **E-mail confirmation** | Meet + QR ; texte « accès nominatif », ne pas transférer |
| **Pass QR** | Ouverture réservée au titulaire du compte / e-mail (comme hackathon) |

Google Meet lui-même ne vérifie pas McBuleli : configurer la salle (ex. accès Google connecté / salle restreinte) côté Google si besoin renforcé.

## Programme (public)

Objectif : une démo montrable et une méthode pour continuer seul. Le livrable dépend du participant.

### Outils à avoir avant le 27 novembre

- Ordinateur et connexion stable. Le téléphone sert à suivre, pas à construire.
- Navigateur à jour et compte Google pour Meet.
- Compte McBuleli de l'inscription, même e-mail.
- Cursor installé, avec Claude ou Codex. Le compte gratuit suffit pour commencer.

### Conducteur enseignant

Même méthode, cas différents. Les techniques (voix, webhook, API) se montrent seulement si un cas les demande.

**Avant d'ouvrir**

1. Ouvrir Meet. Noter qui est là et qui n'a pas Cursor.
2. Rappeler en une phrase : chacun repart avec son projet, pas avec le même exercice.

**27 nov. · Votre cas**

1. Vérifier les outils. Débloquer Cursor et le compte avant le contenu.
2. Montrer une fois la méthode : demander, lire la réponse, corriger, avancer.
3. Chaque personne dit en une phrase pour qui c'est, et ce qui doit exister au soir 3.
4. Chacun choisit la forme : écran, texte, voix ou API.
5. Premier pas lancé avant de quitter. Dire quoi finir avant le lendemain.

**28 nov. · Construire le vôtre**

1. Tour de table court : où chacun en est.
2. Temps de travail. Passer de cas en cas. N'introduire une technique que pour le cas qui en a besoin.
3. Au milieu : un blocage montré à tout le monde, réglé en direct.
4. À la fin, chaque projet s'ouvre.

**29 nov. · Démo**

1. Démos courtes, même incomplètes.
2. Chacun dit la prochaine étape.
3. Expliquer les avantages apprenants (orientation, selon éligibilité).
4. Vérifier le nom sur le dossier avant le certificat de participation.

### Après participation

- Le projet, ouvrable sur l'ordinateur du participant.
- Une démo courte.
- La méthode : besoin, outil, prochaine étape.
- Certificat de participation au nom du dossier, pour les présents.

Source affichée : `src/lib/nov26/content.ts`. Le seed édition reprend les titres des trois soirées : `scripts/seed-nov26-formation.ts`.

## Parcours participant

1. `/nov26#register` → **Pré-inscrire (gratuit)** → redirection `/nov26/espace` + rappels e-mail 24 h, **ou** **S'inscrire et payer** → MoMo → `/hackathon/payment/[ref]` → espace.
2. Compte existant : **Se connecter** (`/login?next=/nov26/espace`) puis espace si déjà inscrit.
3. Espace **réservé** : programme visible + bouton payer ; Meet après paiement.

## Ops

- Admin inscriptions hackathon : `/admin/hackathon` (filtrer édition `nov26` si UI le permet ; sinon SQL sur `edition_id`).
- Affiche source : `public/events/nov26/affiche.png` (copie de `599561.png`).
