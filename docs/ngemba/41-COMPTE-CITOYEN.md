# NGEMBA — compte citoyen et danger extrême

Retour Silikin : savoir chez qui on intervient, qui a émis l’alerte, et qui appeler si la personne n’est plus joignable, sans surcharger l’accueil.

## Accueil

Le sélecteur de langues est retiré. À sa place : **Compte**, ou le prénom une fois le compte rempli. La langue se change dans le compte.

## Entrée (`/compte`)

Comme McBuleli : une seule carte. Connexion = email + mot de passe, lien « Oublié ? », bouton unique. Création = les mêmes deux champs, puis l'email de confirmation. Prénom, téléphone, personnes à appeler et langue n'apparaissent qu'après connexion.

## Compte une fois connecté

Sur ce téléphone uniquement :

- prénom, téléphone, jusqu’à trois personnes à appeler, langue ;
- l'email de confirmation part à la création (`noreply@mcbuleli.org`) ;
- « Mot de passe oublié » renvoie un lien valable 30 minutes.

Une alerte emporte ce profil et ces personnes. L’ops les voit dans « Avant d’intervenir » si le rôle a le scope données personnelles.

## Danger extrême

- Triple tap / coins : envoi immédiat, sans type.
- Appui long sur le logo : cinq choix (agression, santé, incendie, enfant, autre). Le type choisi fixe la catégorie du dossier.

## Fichiers

`src/lib/citizen/profile.ts`, `src/components/account-view.tsx`, `src/components/home-shell.tsx`, `src/app/api/alerts/route.ts`.
