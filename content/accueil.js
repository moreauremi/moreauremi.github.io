// =============================================================================
// Textes propres à ce site : accueil, réalisations mises en avant, parcours
// -----------------------------------------------------------------------------
// Le reste vient des mêmes fichiers que RémiOS :
//   - content/site.config.js       identité, contact, compétences, certifications, veille
//   - content/realisations/*.md    une fiche par réalisation (et sa traduction .en.md)
//   - content/pages/*.md           présentation, alternance, veille (et traductions)
//   - content/veille/<sujet>/      pourquoi ce sujet, synthèses, actualités
//
// Liens internes : « /realisations/<slug>/ », « /parcours/ »… (la version
// anglaise ajoute /en toute seule). Texte en **gras** et [liens](url) permis.
//
// Version anglaise (/en/) : même convention que site.config.js, un champ
// « en » qui traduit les textes de l'objet, champ par champ.
// =============================================================================

export default {
  // --- Introduction ---------------------------------------------------------
  intro: {
    // Sous le nom, en police mono
    sousTitre: 'BTS SIO SLAM · consultant ERP',
    paragraphes: [
      "Bonjour, je suis Rémi. Étudiant en BTS SIO option SLAM à MyDigitalSchool Nantes, je suis en alternance comme **consultant ERP chez 1Life**, intégrateur d'Open-Prod pour les PME industrielles, au sein du groupe Visiativ.",
      "J'y fais le lien entre les besoins des utilisateurs et les outils qui y répondent. Chez moi, sur un homelab Proxmox joignable par VPN, j'héberge Jellyfin et [Hermes Dashboard](/realisations/dashu/), mon espace de travail auto-hébergé, sauvegardé chaque nuit.",
    ],
    en: {
      sousTitre: 'BTS SIO SLAM · ERP consultant',
      paragraphes: [
        "Hi, I'm Rémi. A BTS SIO student (SLAM option, software solutions and business applications) at MyDigitalSchool Nantes, I'm on a work-study placement as an **ERP consultant at 1Life**, an Open-Prod integrator for industrial SMEs, part of the Visiativ group.",
        'There, I connect users\' needs with the tools that meet them. At home, on a Proxmox homelab reachable over a VPN, I host Jellyfin and [Hermes Dashboard](/realisations/dashu/), my self-hosted workspace, backed up every night.',
      ],
    },
  },

  // --- Thème « Atelier » ------------------------------------------------------
  // Le portfolio présenté comme l'ERP que je paramètre chez 1Life : chaque
  // réalisation est un ordre de fabrication (numéro, état, poste de charge,
  // nomenclature). Numéros et états se calculent seuls (build.mjs).
  atelier: {
    // Au-dessus du nom, en mono
    surtitre: 'Fiche employé · en poste',
    // Ajouté après les paragraphes de l'introduction
    principe: "Ce portfolio est organisé comme l'outil que je paramètre au quotidien : chaque réalisation est un **ordre de fabrication**, avec son état, son poste de charge et sa nomenclature.",
    // Indicateur « Poste actuel » de l'accueil
    posteActuel: '1Life · Open-Prod',
    // Poste de charge de chaque type de réalisation
    postes: { entreprise: '1Life · Open-Prod', formation: 'MyDigitalSchool', perso: 'Homelab' },
    // Image d'en-tête en trame de points (heros, plus bas) : masquée par ce
    // thème. true la remet au-dessus de l'introduction.
    imageEntete: false,
    en: {
      surtitre: 'Employee record · on the job',
      principe: 'This portfolio is organised like the tool I configure every day: each project is a **manufacturing order**, with its status, its work centre and its bill of materials.',
    },
  },

  // --- Image d'en-tête ------------------------------------------------------
  // Une ou plusieurs photos : à chaque visite, src/main.js en tire une au hasard
  // et la redessine en trame de points. Deux cadrages :
  //   focus : point de l'image gardé au centre, la photo couvre tout le bandeau ;
  //   repere + place : deux hauteurs de l'image (haut, bas) et un centre en x,
  //     en fractions de l'image, posés aux fractions voulues du bandeau. La photo
  //     est réduite s'il le faut, ses bords se fondent dans le fond.
  // voyants (facultatif) : zone de l'image où clignotent des voyants.
  // animation (facultatif), une dizaine de secondes après l'apparition :
  //   'soleil' : soleil teinté de jaune, ses rayons tournent de quelques degrés ;
  //   'lisere' : les points lumineux (liseré de l'atmosphère) respirent.
  // lien : page du site, ou adresse complète (ouverte dans un nouvel onglet).
  // credit : ligne des crédits dans les mentions légales.
  heros: [
    {
      // Lever de soleil vu de l'ISS le 6 août 2024 au-dessus du Pacifique, au nord
      // d'Auckland (NASA, domaine public), fichier « An orbital sunrise colorfully
      // illuminates the Earth's atmosphere (iss071e439624).jpg » de Wikimedia
      // Commons, réduit à 1600 px de large et converti en WebP.
      image: 'captures/accueil/iss-lever-de-soleil-2024.webp',
      // Liseré de l'atmosphère un peu sous le milieu du bandeau
      focus: [0.53, 0.45],
      animation: 'lisere',
      legende: "Lever de soleil vu de l'ISS, 6 août 2024 · NASA",
      lien: 'https://commons.wikimedia.org/wiki/File:An_orbital_sunrise_colorfully_illuminates_the_Earth%27s_atmosphere_(iss071e439624).jpg',
      credit: "Image d'en-tête : lever de soleil au-dessus du Pacifique photographié depuis la Station spatiale internationale le 6 août 2024, NASA, domaine public, redessiné en trame de points.",
      en: {
        legende: 'Sunrise seen from the ISS, 6 August 2024 · NASA',
        credit: 'Header image: sunrise over the Pacific photographed from the International Space Station on 6 August 2024, NASA, public domain, redrawn as a dot screen.',
      },
    },
    {
      // Lever de soleil vu de l'ISS le 13 novembre 2025 au-dessus du Pacifique
      // (NASA, domaine public), fichier « An orbital sunrise bursts above Earth's
      // horizon (iss073e1068530).jpg » de Wikimedia Commons, réduit à 1600 px de
      // large et converti en WebP.
      image: 'captures/accueil/iss-lever-de-soleil-2025.webp',
      // Le soleil est au bord gauche de la photo : recadrage calé à gauche, liseré
      // de l'atmosphère un peu sous le milieu
      focus: [0, 0.55],
      animation: 'soleil',
      legende: "Lever de soleil vu de l'ISS, 13 novembre 2025 · NASA",
      lien: 'https://commons.wikimedia.org/wiki/File:An_orbital_sunrise_bursts_above_Earth%27s_horizon_(iss073e1068530).jpg',
      credit: "Image d'en-tête : lever de soleil au-dessus du Pacifique photographié depuis la Station spatiale internationale le 13 novembre 2025, NASA, domaine public, redessiné en trame de points.",
      en: {
        legende: 'Sunrise seen from the ISS, 13 November 2025 · NASA',
        credit: 'Header image: sunrise over the Pacific photographed from the International Space Station on 13 November 2025, NASA, public domain, redrawn as a dot screen.',
      },
    },
  ],

  // --- Sélection : réalisations mises en avant (page Réalisations) ---------
  // Avec images : grand carrousel. images: [] : carte de texte (deux par ligne).
  // fit : 'cover' (photo qui remplit le cadre) ou 'contain' (capture entière)
  selection: [
    {
      slug: 'dashu',
      nom: 'Hermes Dashboard',
      accroche: "Mon espace de travail auto-hébergé : tableau de bord, notes, emploi du temps Pronote et fichiers, répartis en espaces Perso, École et Taff.",
      detail: "J'en ai écrit le cahier des charges, avec 14 critères d'acceptation, puis je l'ai déployé sur mon homelab Proxmox : joignable par un tunnel Cloudflare et par Tailscale, sauvegardé chaque nuit et vérifié par une vraie restauration. Depuis la version 1.0.0, il s'installe en une commande et Claude s'y branche comme connecteur.",
      liens: [{ texte: 'Code source', url: 'https://github.com/moreauremi/dashu', en: { texte: 'Source code' } }],
      images: [
        { src: 'captures/dashu/dashboard.webp', alt: "Tableau de bord de dashu : prochains cours, tâches du jour, notes récentes et horloge", fit: 'contain', en: { alt: 'dashu dashboard: upcoming classes, tasks for the day, recent notes and clock' } },
        { src: 'captures/dashu/agenda-vue-ensemble.webp', alt: "Agenda de la semaine : cours de l'espace École, planning de l'espace Taff et rendez-vous perso", fit: 'contain', en: { alt: 'Weekly calendar: School classes, Work schedule and personal appointments' } },
        { src: 'captures/dashu/editeur.webp', alt: "Éditeur de notes : Markdown à gauche, aperçu à droite avec un tableau des VLAN", fit: 'contain', en: { alt: 'Note editor: Markdown on the left, preview on the right with a VLAN table' } },
        { src: 'captures/dashu/telephone.webp', alt: "dashu sur iPhone, installé comme une application", fit: 'contain', en: { alt: 'dashu on an iPhone, installed as an app' } },
      ],
      en: {
        accroche: 'My self-hosted workspace: dashboard, notes, Pronote timetable and files, organised into Personal, School and Work spaces.',
        detail: 'I wrote its specification, with 14 acceptance criteria, then deployed it on my Proxmox homelab: reachable through a Cloudflare tunnel and over Tailscale, backed up every night and checked with a real restore. Since version 1.0.0, it installs with a single command, and Claude plugs into it as a connector.',
      },
    },
    {
      slug: 'depannage-serveurs-tp',
      nom: 'Serveurs de la salle de TP',
      accroche: "Trois serveurs Proxmox inaccessibles dans la baie de TP : ni écran, ni réseau, et personne ne connaissait leur adresse IP.",
      detail: "Diagnostic du switch Cisco par la console, découverte du serveur par son adresse IPv6 lien local, accès SSH rétabli, puis un script PowerShell et une documentation de 14 pages pour refaire la démarche sur les autres POD.",
      liens: [{ texte: 'Documentation (PDF)', url: '/docs/depannage-serveurs-tp/documentation-acces-serveur-pod02.pdf', en: { texte: 'Documentation (PDF, in French)' } }],
      images: [],
      en: {
        nom: 'Lab room servers',
        accroche: 'Three Proxmox servers unreachable in the lab rack: no screen, no network, and nobody knew their IP address.',
        detail: 'Diagnosed the Cisco switch from the console, found the server through its IPv6 link-local address, restored SSH access, then wrote a PowerShell script and 14 pages of documentation to repeat the process on the other PODs.',
      },
    },
    {
      slug: 'rmutils',
      nom: 'RMutils',
      accroche: "Une boîte à outils de maintenance Windows qui tient sur une clé USB : un seul fichier .bat et un menu au clavier.",
      detail: "Mettre à jour, diagnostiquer, nettoyer, réparer et sauvegarder un PC, avec un point de restauration avant chaque réparation et une trace de chaque intervention (journaux, rapports HTML). Une version Lite fonctionne sans droits administrateur.",
      liens: [{ texte: 'Code source', url: 'https://github.com/moreauremi/RMutils', en: { texte: 'Source code' } }],
      images: [],
      en: {
        accroche: 'A Windows maintenance toolbox that fits on a USB stick: a single .bat file and a keyboard menu.',
        detail: 'Update, diagnose, clean up, repair and back up a PC, with a restore point before every repair and a record of every intervention (logs, HTML reports). A Lite version works without administrator rights.',
      },
    },
  ],

  // --- Parcours (lignes dépliables) -----------------------------------------
  // ouvert : true = déplié au chargement
  experience: [
    {
      lieu: '1Life',
      poste: 'Alternant consultant ERP',
      dates: "sept. 2026 – aujourd'hui",
      ville: 'Nantes · groupe Visiativ',
      ouvert: true,
      puces: [
        "Intégrateur de l'ERP Open-Prod pour les PME industrielles : formation sur des bases de démonstration (flux achat-vente, gestion à l'affaire, flux de production) avant d'intervenir chez les clients.",
        "Administration de mon [environnement de test](/realisations/environnement-open-prod/) sous Ubuntu : mises à jour de l'ERP, duplication, restauration et import de bases PostgreSQL.",
        "16 octobre 2026 : présentation à l'équipe des consultants et à la direction d'un [flux de production complet](/realisations/flux-production-sous-traitance/), avec une étape confiée à un sous-traitant.",
        "[Reprise de données](/realisations/reprise-donnees-open-prod/) : environ 1 100 lignes préparées dans Excel avec RECHERCHEV et RECHERCHEX, puis importées dans Open-Prod.",
      ],
      technos: 'Open-Prod · Odoo · QWeb · SQL · PostgreSQL · Ubuntu · SSH',
      en: {
        poste: 'Work-study ERP consultant',
        dates: 'Sept. 2026 – present',
        ville: 'Nantes · Visiativ group',
        puces: [
          'Integrator of the Open-Prod ERP for industrial SMEs: training on demo databases (purchasing and sales, project-based management, production flows) before working with customers.',
          'Administering my [test environment](/realisations/environnement-open-prod/) on Ubuntu: ERP updates, duplicating, restoring and importing PostgreSQL databases.',
          '16 October 2026: presented a [complete production flow](/realisations/flux-production-sous-traitance/), with one step handed to a subcontractor, to the consultant team and management.',
          '[Data migration](/realisations/reprise-donnees-open-prod/): about 1,100 rows prepared in Excel with VLOOKUP and XLOOKUP, then imported into Open-Prod.',
        ],
      },
    },
    {
      lieu: 'Super U',
      poste: 'Employé commercial',
      dates: 'févr. – août 2026',
      ville: 'Couëron',
      puces: ['Mise en rayon et gestion des stocks.'],
      en: { poste: 'Sales assistant', dates: 'Feb. – Aug. 2026', puces: ['Shelf stocking and inventory management.'] },
    },
    {
      lieu: 'Château des Tourelles',
      poste: 'Runner → chef de rang → alternant commercial',
      dates: 'déc. 2024 – nov. 2025',
      ville: 'Pornichet',
      puces: [
        'Vente, prospection de nouveaux clients et gestion de la base clients.',
        'Événements commerciaux, et un rang de 90 couverts en salle.',
      ],
      en: {
        poste: 'Runner → head waiter → work-study sales assistant',
        dates: 'Dec. 2024 – Nov. 2025',
        puces: ['Sales, prospecting new customers and managing the customer database.', 'Sales events, and a 90-cover station in the dining room.'],
      },
    },
    {
      lieu: 'Carrefour',
      poste: 'Employé polyvalent',
      dates: 'étés 2022, 2023 et 2024',
      ville: 'La Baule',
      puces: [
        'Gestion des stocks, caisses automatiques et mise en rayon.',
        'Formation de quatre saisonniers.',
      ],
      en: {
        poste: 'General assistant',
        dates: 'Summers 2022, 2023 and 2024',
        puces: ['Inventory management, self-checkouts and shelf stocking.', 'Trained four seasonal workers.'],
      },
    },
  ],

  formation: [
    {
      lieu: 'MyDigitalSchool Nantes',
      poste: 'BTS SIO, option SLAM, en alternance',
      dates: '2026 – 2028',
      ville: 'Nantes',
      ouvert: true,
      puces: [
        "Option SLAM : solutions logicielles et applications métiers.",
        "En TP : [dépannage des serveurs Proxmox](/realisations/depannage-serveurs-tp/) de la baie, [GLPI sur Debian](/realisations/glpi/), [réseau de six machines virtuelles](/realisations/reseau-vm-virtualbox/).",
      ],
      en: {
        poste: 'BTS SIO, SLAM option, work-study',
        puces: [
          'SLAM option: software solutions and business applications.',
          'In lab sessions: [troubleshooting the Proxmox servers](/realisations/depannage-serveurs-tp/) in the rack, [GLPI on Debian](/realisations/glpi/), [a network of six virtual machines](/realisations/reseau-vm-virtualbox/).',
        ],
      },
    },
    {
      lieu: 'Études de commerce',
      poste: 'BBA à Audencia, puis BTS NDRC',
      dates: '2024 – 2026',
      puces: [
        "Deux ans d'études de commerce après le bac. J'en ai gardé le goût du contact client, avant de me tourner vers l'informatique.",
      ],
      en: {
        lieu: 'Business studies',
        poste: 'BBA at Audencia, then a BTS in sales',
        puces: ['Two years of business studies after the baccalaureate. I kept a taste for working with customers, then turned to IT.'],
      },
    },
    {
      lieu: 'Baccalauréat général',
      poste: '',
      dates: '2024',
      puces: [],
      en: { lieu: 'General baccalaureate' },
    },
  ],

  // --- Contact (bas de l'accueil) -------------------------------------------
  contact: {
    titre: 'Me contacter',
    texte: "Une question sur une réalisation, l'alternance, l'ERP ou l'infra ? Écrivez-moi.",
    en: {
      titre: 'Get in touch',
      texte: 'A question about a project, my work-study placement, ERP or infrastructure? Write to me.',
    },
  },
};
