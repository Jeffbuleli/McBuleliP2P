# NGEMBA — compte citoyen et danger extrême

Retour Silikin : savoir chez qui on intervient, qui a émis l’alerte, et qui appeler si la personne n’est plus joignable, sans surcharger l’accueil.

## Accueil

Le sélecteur de langues est retiré. À sa place : **Compte**, ou le prénom une fois le compte rempli. La langue se change dans le compte.

## Compte (`/compte`)

Sur ce téléphone uniquement :

- prénom, téléphone pour joindre la personne, email ;
- à la création du compte, un email de confirmation part toujours (`noreply@mcbuleli.org`). Sans ce lien, le mot de passe oublié ne peut pas aboutir ;
- « Mot de passe oublié » renvoie un lien valable 30 minutes vers `/compte/reinitialiser` ;
- code de 4 à 6 chiffres pour modifier les personnes de référence (empreinte locale, jamais envoyée) ;
- jusqu’à trois personnes de référence (nom, téléphone, lien).

Une alerte emporte ce profil et ces personnes. L’ops les voit dans « Avant d’intervenir » si le rôle a le scope données personnelles.

## Danger extrême

- Triple tap / coins : envoi immédiat, sans type.
- Appui long sur le logo : cinq choix (agression, santé, incendie, enfant, autre). Le type choisi fixe la catégorie du dossier.

## Fichiers

`src/lib/citizen/profile.ts`, `src/components/account-view.tsx`, `src/components/home-shell.tsx`, `src/app/api/alerts/route.ts`.
