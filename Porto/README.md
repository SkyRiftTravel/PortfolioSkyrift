# SkyRift Travel

## Lancer le site

Dans ce dossier, lancer `npm start`, puis ouvrir `http://localhost:3000`.
Le serveur a besoin des variables `EMAIL_USER` et `EMAIL_PASS` dans `.env`
pour envoyer les demandes de contact et les messages de la Roulette Guest.
`EMAIL_TO` peut définir une autre adresse de réception. Par défaut, les courriels
utilisent Gmail SMTP; `SMTP_HOST`, `SMTP_PORT` et `SMTP_SECURE` permettent de
configurer un autre relais SMTP.

## Roulette Guest

La date de fin est fixée à dix jours lors du premier démarrage avec le nouveau
code. Elle et les participations sont conservées dans
`../.skyrift-private/roulette-campaign.json`, en dehors des fichiers servis par
le site. Ne pas supprimer ce fichier pendant la campagne : il contient la clé
qui empêche une même adresse de participer de nouveau et la date de fermeture.

Une seule participation est permise par adresse courriel, sauf pour l’adresse
réservée aux tests internes de SkyRift Travel. Chaque gain reçoit un code unique
composé d’une lettre majuscule et de trois chiffres; il est montré sur la page
du résultat et envoyé dans les deux courriels. Le participant doit vérifier
son dossier de courriels indésirables (spams) si le courriel de résultat manque.
Une participation nécessite une confirmation d’âge (18 ans ou plus). Il n’est pas nécessaire de résider à
Québec; les séances bénéficiant des offres hebdomadaires doivent avoir lieu à
Québec ou dans ses environs. Le tirage est effectué côté serveur. Le courriel
à SkyRift Travel porte l’objet `Roulette
Guest`; le participant reçoit aussi son gain, l’adresse de contact et le lien
Instagram. Les coordonnées de la personne sont retirées du registre local
lorsque les deux courriels sont livrés; une empreinte cryptographique demeure
pour empêcher un second tirage.

Les gains doivent être réclamés dans les 14 jours suivant le tirage. Toute
réservation confirmée est ferme et non annulable. La réduction hebdomadaire de
30 % s’applique aux séances prévues la première semaine de la campagne; celle
de 15 % aux séances de la semaine suivante. Une seule réduction hebdomadaire
s’applique à une séance; elle peut se cumuler avec le gain Roulette Guest.
Les offres sont calculées à partir des dates persistées de la campagne. Le
compte à rebours commun aux pages du site utilise l’échéance persistée côté
serveur.
