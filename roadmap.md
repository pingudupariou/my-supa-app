## Catégories officielles — catalogue et Plan produit
- [x] Harmoniser avec category_mapping : 262 produits, 13 versions du Plan produit et 3 plans globaux ; anciens noms conservés en sous-catégorie, aucun autre champ ni donnée produit modifié.
- [x] Protéger les lectures/écritures futures et les brouillons locaux ; aucun ancien libellé restant dans les catégories du catalogue, zéro écart entre les catégories des groupes du plan et de leurs membres au catalogue.
- [x] Vérifier les totaux : CA produits facturé du 01/01 au 30/11/2026 = 887 955,06 € ; somme des anciennes sous-catégories = somme officielle, zéro écart de CA ou quantité. Prix, coûts, volumes et compositions des plans strictement inchangés ; 76 tests réussis.
- [ ] Contrôler l’affichage depuis le compte connecté : session Supabase externe indisponible, écran de connexion confirmé.

## Produits — associations persistantes
- [x] Réutiliser le catalogue enregistré sans relecture Erplain par défaut ; conserver les correspondances validées et les catégories lors des lectures ordinaires.
- [x] Vérifier les liens tarifs/catégories/Plan produit sans remplacer les prix ni volumes du plan : 64 tests réussis ; 774 lignes tarifaires / 258 produits rattachés, aucun lien orphelin ; 469 identifiants de variantes du plan retrouvés au catalogue (sept autres membres sont des identifiants de groupes, pas des variantes Erplain).
- [ ] Vérifier le parcours depuis le compte connecté : session Supabase externe indisponible ; l’aperçu affiche la connexion.

## Rapprochement CA Erplain–Pennylane — contrôle à 1 %
- [x] Vérifier les huit calculs partagés : une lecture partielle a renseigné les devises des factures mais pas des avoirs, cassant tous les rapprochements.
- [x] Corriger le rapprochement sur montants natifs, marquer les devises historiques non lues comme provisoires ; aucun document source modifié. 186 paires / 85 153,25 € neutralisés, CA provisoire 917 951,78 €, écart −18 506,78 €.
- [x] Actualiser ensemble tableaux, catégories, rapport, contrôle et export ; afficher le seuil mensuel de 1 %. 14 tests et 5 contrôles SQL réussis, Summit net 19 583,34 €.
- [ ] Certifier les 277 documents restants : reprendre la lecture complète depuis le compte connecté (reprise agent refusée 401, 6 980 / 7 070 factures lues, avoirs pas encore relus).
- [ ] Atteindre/vérifier 1 % chaque mois : juillet et novembre seulement passent actuellement ; attend lecture complète et export Pennylane détaillé demandé.

## Grilles tarifaires — erreur de résultat à la validation
- [x] Corriger uniquement la référence de variable mal qualifiée dans price_import_commit.
- [x] Reprendre l’import préparé à 22:32 : 314 produits, 942 lignes validées, 56 nouveautés locales, zéro anomalie ; CA inchangé à 802 489,60 €.
- [x] Vérifier le résultat persistant et les trois grilles ; ajouter un contrôle SQL de non-régression.

## Grilles tarifaires — colonnes au choix et EAN prioritaire
- [x] Ajouter choix de feuille, ligne d’en-têtes et colonnes produit/prix avant rapprochement.
- [x] Lire les EAN vérifiés d’Erplain, rapprocher EAN puis SKU et enrichir les produits trouvés ; fonction déployée.
- [x] Proposer les nouveautés locales en attente d’Erplain, conserver validation explicite et prix du Plan produit ; CA produits inchangé à 802 489,60 €.
- [x] Tester mapping, rapprochement et validation : 44 tests + 31 tests serveur ; sélecteurs vérifiés sur ordinateur/téléphone avec données de test.
- [ ] Vérifier l’affichage depuis le compte connecté : session navigateur Supabase externe indisponible ; import réel validé sous les droits du propriétaire et résultat relu en base.

## Grilles 2027 — fichier unique et aperçu avant accord
- [x] Classer les trois références confirmées en nouveautés : 56 nouveautés, six doublons toujours en anomalies.
- [x] Ajouter lecture par en-têtes, contrôle du fichier joint, délais de 30 secondes et 50 pages stables maximum.
- [x] Préparer l’enregistrement atomique des grilles, règles et correspondances ; aucune session d’import ni grille réelle créée.
- [x] Ajouter produits prévus séparés, corrections d’anomalies, export Excel, conservation des rattachements et fusion après lecture Erplain/synchro des ventes.
- [x] Contrôler le fichier réel : 314 produits, 252 SKU exacts, 56 nouveautés, six anomalies, 127 arrêtés, zéro prix HT absent, 13 PPC absents ; CA produits 802 489,60 € inchangé. 47 tests et 12 tests serveur réussis.
- [x] Valider/importer les 942 lignes sur demande explicite de l’utilisateur le 30/11 à 22:33 : 258 rattachements et 56 nouveautés par grille, zéro anomalie.
- [x] Vérifier la validation réelle sous les droits du propriétaire : résultat committed, 942 lignes et CA inchangé ; affichage navigateur connecté non vérifié.

## CA prioritaire — annulations et devises (avant étape 3)
- [x] Neutraliser les paires facture annulée/avoir dans les huit calculs commerciaux ; Summit reste à 19 583,34 €.
- [x] Importer les liens Erplain vérifiés et les devises/taux du document, exposer les paires et conversions dans le contrôle et l’export Claude ; fonction déployée.
- [x] Recalculer janvier–novembre 2026 : 184 paires / 84 304,30 €, CA provisoire 934 790,71 €, écart −35 345,71 € vs Pennylane 899 445 € ; références mensuelles intégrées.
- [x] Tester les règles : 31 tests interface/moteur, 12 tests import, 12 assertions SQL ; données enregistrées contrôlées, écran connecté non accessible.
- [ ] Certifier les devises historiques et confirmer les liens natifs : relecture complète « Relire tout » depuis le compte connecté nécessaire (session Supabase externe indisponible).
- [ ] Expliquer l’écart restant (devises/TVA/factures absentes) : nécessite la relecture et les écritures ou documents Pennylane, sans correction arbitraire.

## Statistiques commerciales — contrôle du classement et export Claude
- [x] Ajouter un contrôle des canaux et catégories, avec montants non classés et rapprochement factures/lignes/livraison.
- [x] Partager une lecture complète et actualisée entre tableaux, contrôle et export structuré pour Claude.
- [x] Tester les règles de conservation du CA.
- [ ] Vérifier avec les ventes réelles sur le compte connecté.

## Plan atelier — doublons après transfert
- [x] Préserver les affectations des OF terminés et des OF absents de la lecture filtrée, même si la sélection change.
- [x] Tester le recalcul et empêcher deux envois simultanés de la même proposition : 15 tests serveur, 15 tests écran et 3 cas réels rejoués sans écriture.
- [x] Déployer la protection.
- [ ] Vérifier sur le compte connecté : session Supabase externe indisponible ; aucun OF réel créé.

## Plan atelier — validation des OF avec stock insuffisant
- [x] Ajouter une case de sélection groupée pour les OF en manque de pièces, avec décochage groupé et confirmation du risque toujours obligatoire ; 7 tests réussis.
- [x] Ajouter une fenêtre avec les composants manquants et validation explicite par OF, depuis le produit ou l’envoi groupé.
- [x] Préserver la simulation, les contrôles serveur et l’arrêt après une actualisation incomplète : 15 tests réussis, aperçu sans erreur, aucun OF réel créé pendant les tests.
- [ ] Vérifier la fenêtre et la création sur le compte connecté : session Supabase externe indisponible ; les refus propres à Erplain ne sont pas contournés.

## Rapport d’analyse des ventes — actualisation ciblée
- [x] Ajouter le bouton de lecture de la période manquante, partagé avec les statistiques, et afficher la dernière période vérifiée.
- [x] Tester la reprise et le rafraîchissement du rapport : 11 tests réussis, dont le lancement depuis le rapport et le rechargement des deux vues.
- [ ] Vérifier sur le compte connecté : session Supabase externe indisponible.

## Statistiques commerciales — mise à jour de la période manquante
- [x] Ajouter une lecture depuis la dernière période entièrement lue jusqu’à aujourd’hui, avec reprise et historique conservé.
- [x] Afficher la période vérifiée et tester la lecture ciblée des factures et avoirs : 15 tests serveur et 18 tests statistiques réussis, fonction déployée.
- [ ] Vérifier la mise à jour sur le compte connecté : session Supabase externe indisponible, appel réel refusé (401), aucune actualisation réelle lancée.

## Statistiques commerciales — B2B global et chiffres manquants
- [x] Ajouter le B2B global au rapport RAF, à ses exports et aux statistiques, sans double comptage.
- [x] Corriger le chargement des indicateurs ; calcul réel contrôlé (3 654 documents, 924 655,94 € HT sur la période), 22 tests réussis.
- [ ] Vérifier l'écran connecté : session Supabase externe indisponible.

## Pipe commercial — périodes et règles
## Harmonisation des classements clients
- [x] Remplacer l'application d'une seule règle par un classement commun avec toutes les règles prioritaires, lecture des commandes indépendante de l'onglet et saisie manuelle B2C/B2B/OEM.
- [x] Centraliser le paramétrage et harmoniser les sources B2C/B2B/OEM de tous les onglets concernés.
- [x] Préserver les affectations existantes ; règles converties en aide à une affectation client confirmée, liens CRM explicites.
- [x] Tester la cohérence des consommateurs et les droits de modification ; RPC commerciales vérifiées et erplain-sync déployée.
- [ ] Vérifier une affectation avec les données réelles entre onglets : session Supabase externe indisponible.

- [x] Ajouter mois précédent, mois au choix et plage personnalisée.
- [x] Enregistrer et gérer les règles B2C/B2B/OEM avec priorité et aperçu, sans modifier Erplain ni Statistiques commerciales.
- [x] Tester les périodes et la catégorisation : 18 tests interface/logique et 4 tests serveur réussis ; fonction déployée.
- [ ] Vérifier avec les commandes réelles : Supabase externe sans session disponible, page de connexion confirmée.

## Dossier bancaire basé sur la synthèse actuelle
- [x] Réutiliser la présentation actuelle, conserver les explications générales et les commentaires modifiables ; PDF testé sur le plan de démonstration (données connectées indisponibles).

## Personnalisation PDF Synthèse
- [x] Choisir séparément les sections, graphiques et indicateurs des exports actuel et bancaire, sans changer les calculs (9 tests réussis).
- [ ] Vérifier sur le plan réel connecté : Supabase externe sans session disponible.

- [x] Simplifier le Plan atelier avec couleurs Erplain et détails dépliables, sans changer les calculs ou les protections d’envoi.
- [x] Afficher CA total HT (base MER inchangée), livraison importée et ventes hors livraison estimées ; moyenne glissante quotidienne optionnelle et ratio Shopify / GA4 renommé ; 4 tests réussis.
- [ ] Obtenir la ventilation HT exacte hors livraison : taxes et remboursements de livraison absents des données actuellement importées.
- [ ] Vérifier ces ajustements avec les données réelles : accès connecté indisponible pour ce Supabase externe.
- [x] Vérifier le parcours opérateur simplifié et la sélection précise : 7 tests réussis et contrôle visuel sur données de test, sans envoi réel.
- [x] Afficher le client et la date de création dans la sélection des commandes.
- [x] Ajouter un choix visible des colonnes, mémorisé sur cet appareil.
- [x] Vérifier les colonnes et leurs cases de visibilité (3 tests réussis).
- [ ] Vérifier sur les commandes réelles : session administrateur externe indisponible ; les noms clients seront chargés à la prochaine synchronisation des commandes.
- [x] Corriger le rafraîchissement du rôle et des permissions pour activer les boutons du Plan atelier en écriture.
- [x] Tester les actions du Plan atelier avec un rôle non administrateur autorisé (tests automatisés).
- [ ] Vérifier Actualiser et Calculer avec un vrai compte Bureau d'étude : session externe non disponible pour les vérifications connectées.
- [x] Replier la liste « OF envoyés à Erplain » (choix mémorisé sur l'appareil) et limiter à 5 OF affichés avec bouton pour les suivants.
- [x] Ajouter « Tout cocher » dans la vue classique des commandes à fabriquer (case à trois états : tout cocher, partiel, tout décocher) — 9 tests réussis, build OK.

## Phase 2 IA
- [x] Croissance : taux par produit/canal et année de départ, application individuelle ou groupée (5 tests réussis, build OK ; vérification sur plan connecté indisponible avec Supabase externe).
- [ ] Simplifier visuellement la saisie des volumes du Plan produit sans changer les calculs ni les sauvegardes.
- [x] Plan produit : B2B détaillé par client sur les lignes Erplain (historique, croissance, ajustement) — 5 tests et contrôle visuel sur données de test.
- [ ] Vérifier l'import clients B2B avec les vraies ventes Erplain (session Supabase externe indisponible).
- [x] Afficher la sauvegarde active par onglet, sauvegarder sur place et inclure données et noms courants dans les sauvegardes globales (8 tests ciblés et 7 tests de non-régression).
- [ ] Vérifier sauvegarde, ouverture et restauration globale avec un compte réel : Supabase externe sans session de test disponible.
- [x] Plan produit : noms sauvegardés dans les catégories, ajout aux catégories existantes, création manuelle et retrait visibles ; 4 tests réussis et contrôle visuel sur données de test.
- [x] Simplifier la gestion visuelle des catégories du Plan produit et empêcher les nouveaux doublons (3 tests réussis et contrôle visuel sur ventes de test).
- [ ] Vérifier la gestion des catégories sur un plan réel sauvegardé : session Supabase externe indisponible.
- [x] Étape A : diagnostic IA + cache
- [x] Étape B : tâches marketing
- [ ] Étape C : plans par pays
- [ ] Étape D : assistant conversationnel (attend choix historique)

## Merchant Center
- [x] Étape 1 : test de connexion lecture seule
- [ ] Étape 1 : lancer le test (attend MERCHANT_CENTER_ID et accès du compte de service)
- [x] Synchro complète + rapprochement Shopify (2 048 offres, 95,8 % rapprochées)
- [x] Onglet Catalogue publicitaire : regroupement famille/modèle/couleur/variante, filtres, sélections fixes/dynamiques, non identifiées + correction manuelle, analyse des refus par pays

## Copilote Google Ads
- [x] Ajouter au Pilotage les tendances, comparaisons de campagnes et historiques de budget/ROAS issus des données importées, sans appel IA ni écriture Google (5 tests et contrôle visuel sur données de test).
- [ ] Vérifier les graphiques Pilotage avec les propositions et données réelles (session Supabase externe indisponible).
- [x] Étape 1 : audit de structure en lecture seule (lecture nocturne + onglet Audit)
- [x] Étape 2 : Copilote stratégique IA (onglet Stratégie IA)
- [ ] Tester une analyse stratégique réelle (attend un lancement depuis un compte connecté)
- [x] Étape 3 : constructeur de campagnes (projets Shopping/PMax/Search, conflits, validation — aucune écriture Google Ads)
- [ ] Vérifier le constructeur avec un compte Marketing réel (session externe indisponible)
- [x] Étape 4 : publication supervisée préparée (écriture désactivée côté serveur ; Search et Shopping ; PMax en attente des images)
- [x] Audit des 16 alertes Supabase : rôles/approbation limités à soi-même ; autres alertes justifiées
- [ ] Activer la protection des mots de passe divulgués (réglage Supabase Auth, à faire par l'utilisateur)
- [x] Étape 5 : boucle de pilotage (onglet Pilotage : propositions chiffrées issues de Stratégie IA, approbation, modification budget/ROAS/pause supervisée, suivi avant/après)
- [ ] Relancer une analyse Stratégie IA et l'audit de structure pour obtenir les premières propositions (compte connecté requis)
- [ ] Première publication réelle (attend l'accord explicite et GOOGLE_ADS_ALLOW_WRITE=true)
- [x] B2B par client aussi pour les nouveaux produits manuels sans historique (test réussi ; plan réel non vérifié).

## CRM — agenda des actions
- [x] Rendre l'agenda des actions visible en haut de page sur tous les onglets, avec repli mémorisé sur l'appareil (3 tests réussis).
- [ ] Vérifier l'affichage sur le CRM connecté (session Supabase externe indisponible).

## Scénarios — croissance des produits détaillés par client
- [x] Ajouter des taux annuels par client mémorisés dans le scénario, avec volumes B2B calculés par somme des clients.
- [x] Tester la saisie, la mémorisation, les calculs, l'application au plan et l'export Excel (30 tests réussis).
- [ ] Vérifier sur le plan réel connecté : session Supabase externe indisponible.

## Complément Outlook — créer une commande Erplain depuis un e-mail
- [x] Fonction serveur `outlook-order` : analyse IA, rapprochement exact client/références, simulation, création en brouillon sous interrupteur serveur et verrou par e-mail (9 tests).
- [x] Panneau latéral /outlook (connexion, récapitulatif modifiable, validation) ; accès ouvert à tout compte validé (17/12).
- [x] Fichier d'installation public/outlook/manifest.xml (web / nouvel Outlook, classique Windows, mobile), validé par l'outil Microsoft.
- [x] Prix : tarif Erplain du client — références et quantités seulement.
- [x] Publier l'app, installer le complément et faire une simulation depuis un vrai e-mail (compte connecté requis) : c'est là que les champs de commande d'Erplain sont lus pour la première fois.
- [x] Création réelle activée (ERPLAIN_ALLOW_ORDER_WRITE=true) sur accord de l'utilisateur après simulation réussie ; `unpublished` présent dans OrderStatus.
- [x] Première création réelle : SO2600168 créée en brouillon (introuvable dans Erplain pour l'utilisateur) ; devise, tarif et date du client ajoutés à la commande.
- [x] Commandes créées « en attente de validation » (plus en brouillon), plusieurs commandes possibles par e-mail, relecture dans Erplain après chaque création.
- [x] Commande « en attente de validation » visible dans Erplain (SO2600168, 146 unités) mais lignes à 0 € : Erplain ne chiffre pas les commandes envoyées par l'app.
- [x] Prix : lecture dans Erplain du prix de chaque produit pour le client (Variant.price) et envoi dans la commande ; produits sans prix signalés ; total relu après création.
- [ ] Confirmer avec l'utilisateur que les prix de la prochaine commande sont justes (journaux outlook-order : « prix » et « créée »).
