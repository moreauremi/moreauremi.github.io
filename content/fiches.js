// =============================================================================
// Pages des réalisations, version courte
// -----------------------------------------------------------------------------
// Chaque page de réalisation se limite à trois parties :
//   projet        le projet dans l'ensemble (2 ou 3 phrases)
//   architecture  comment c'est construit (puces), et un schéma s'il existe
//   stack         chaque brique, et pourquoi elle a été choisie
//   liens         documents ou code à ouvrir (facultatif)
//
// Rédigé d'après les fiches complètes de RémiOS (content/realisations/*.md),
// qui restent la référence et servent toujours aux titres, dates et résumés.
// Une réalisation absente d'ici affiche sa fiche complète.
// Texte en **gras** et [liens](url) permis. Version anglaise : champ « en ».
// =============================================================================

export default {
  dashu: {
    // En-tête : Salle de contrôle de la NASA pendant Apollo 14, 1971 (NASA, domaine public) : un mur d'écrans de suivi, comme un tableau de bord. Vignette 960 px de Wikimedia Commons convertie en WebP (contraste relevé pour les deux photos sombres : atelier, soudure).
    entete: {
      image: 'captures/dashu/entete-salle-de-controle.webp',
      focus: [0.5, 0.4],
      legende: 'Salle de contrôle, Apollo 14, 1971 · NASA',
      lien: 'https://commons.wikimedia.org/wiki/File:Overall_view_of_Mission_Control_Center_during_Apollo_14_(S71-16879).jpg',
      credit: 'Image d’en-tête : salle de contrôle de la NASA pendant Apollo 14 (1971), NASA, domaine public, redessinée en trame de points.',
      en: { legende: 'Mission Control, Apollo 14, 1971 · NASA', credit: 'Header image: NASA Mission Control during Apollo 14 (1971), NASA, public domain, redrawn as a dot screen.' },
    },
    projet: "Mon espace de travail auto-hébergé : tableau de bord, notes, tâches, emploi du temps Pronote et fichiers, répartis en espaces (Perso, École, Entreprise). J'ai écrit le cahier des charges (14 critères d'acceptation), Claude Code l'a réalisé, et je l'ai déployé et je l'exploite sur mon homelab. Version 1.0.0 publiée : installation en une commande, et connecteur Claude.",
    architecture: [
      'Un seul programme **Rust** qui génère les pages côté serveur, **htmx** pour naviguer sans recharger, et les données dans **SQLite**.',
      'Un conteneur **LXC Debian** sur **Proxmox**, avec un service **systemd** durci : utilisateur sans droits, écoute sur 127.0.0.1, système de fichiers en lecture seule.',
      "Aucun port ouvert sur la box : **tunnel Cloudflare** (app.dashu.dev en HTTPS) et **Tailscale** en second accès.",
      'Les conversions (photos HEIC, vidéos, PDF) tournent dans un service isolé : autre utilisateur, sans réseau, mémoire limitée.',
      "Deux disques : la base est sauvegardée chaque nuit sur l'un, les fichiers copiés sur l'autre.",
      'Une API JSON et un connecteur **MCP** (OAuth) : mon agent Hermès et Claude passent par les mêmes fonctions que le site.',
    ],
    schema: { src: 'schemas/dashu-architecture.svg', alt: "Architecture de dashu : accès par le tunnel Cloudflare ou Tailscale, conteneur LXC Debian sur Proxmox avec le binaire Rust, la base SQLite sauvegardée chaque nuit et les scripts d'exploitation" },
    stack: [
      ['Rust', 'Un seul binaire léger et rapide (7,6 Mo de mémoire, réponse en 0,5 ms), compilé en statique : il tourne sur toute distribution, en x86_64 comme en ARM.'],
      ['htmx', 'Une navigation fluide sans framework JavaScript : les pages restent rendues par le serveur (Lighthouse mobile 99 à 100).'],
      ['SQLite', 'Une base dans un seul fichier, sans serveur à administrer, simple à sauvegarder à chaud et à restaurer, avec la recherche plein texte intégrée.'],
      ['Proxmox, LXC, systemd', 'Le homelab existant ; systemd gère le service, la sauvegarde nocturne et le bac à sable de sécurité.'],
      ['Cloudflare, Tailscale', 'Joignable de partout sans exposer la box, avec deux accès indépendants si l’un tombe.'],
      ['OpenID Connect, Argon2id', 'Connexion Google ou mot de passe haché ; inscription fermée aux seules adresses autorisées.'],
      ['GitHub Actions', 'À chaque fusion : 390 tests, binaires x86_64 et ARM, image Docker, et installation rejouée sur les deux architectures.'],
    ],
    liens: [{ texte: 'Code source', url: 'https://github.com/moreauremi/dashu', en: { texte: 'Source code' } }],
    en: {
      projet: 'My self-hosted workspace: dashboard, notes, tasks, Pronote timetable and files, organised into spaces (Personal, School, Work). I wrote the specification (14 acceptance criteria), Claude Code built it, and I deployed it and run it on my homelab. Version 1.0.0 is out: one-command install, and a Claude connector.',
      architecture: [
        'A single **Rust** program that renders pages on the server, **htmx** to navigate without reloading, and the data in **SQLite**.',
        'An **LXC Debian** container on **Proxmox**, with a hardened **systemd** service: unprivileged user, listening on 127.0.0.1, read-only file system.',
        'No port opened on the router: a **Cloudflare tunnel** (app.dashu.dev over HTTPS) and **Tailscale** as a second way in.',
        'Conversions (HEIC photos, videos, PDF) run in an isolated service: another user, no network, limited memory.',
        'Two disks: the database is backed up every night on one, the files copied to the other.',
        'A JSON API and an **MCP** connector (OAuth): my agent Hermès and Claude go through the same functions as the website.',
      ],
      schema: { alt: 'dashu architecture: access through the Cloudflare tunnel or Tailscale, an LXC Debian container on Proxmox with the Rust binary, the SQLite database backed up every night and the operations scripts' },
      stack: [
        ['Rust', 'One light, fast binary (7.6 MB of memory, 0.5 ms responses), statically compiled: it runs on any distribution, on x86_64 and ARM.'],
        ['htmx', 'Smooth navigation without a JavaScript framework: pages stay server-rendered (Lighthouse mobile 99 to 100).'],
        ['SQLite', 'A database in a single file, no server to administer, easy to back up live and restore, with built-in full-text search.'],
        ['Proxmox, LXC, systemd', 'The existing homelab; systemd runs the service, the nightly backup and the security sandbox.'],
        ['Cloudflare, Tailscale', 'Reachable from anywhere without exposing the router, with two independent ways in if one fails.'],
        ['OpenID Connect, Argon2id', 'Google sign-in or a hashed password; sign-up limited to allowed addresses.'],
        ['GitHub Actions', 'On every merge: 390 tests, x86_64 and ARM binaries, a Docker image, and the install replayed on both architectures.'],
      ],
    },
  },

  'environnement-open-prod': {
    // En-tête : Atelier d'usinage des ateliers ferroviaires de Petone, Nouvelle-Zélande, vers 1925 (domaine public) : l'atelier que l'ERP pilote. Vignette 960 px de Wikimedia Commons convertie en WebP (contraste relevé pour les deux photos sombres : atelier, soudure).
    entete: {
      image: 'captures/environnement-open-prod/entete-atelier-usinage.webp',
      focus: [0.5, 0.62],
      legende: 'Atelier d\'usinage, Petone, vers 1925 · A. P. Godber',
      lien: 'https://commons.wikimedia.org/wiki/File:Wheel_lathe_in_the_machine_shop_of_Petone_Railway_Workshops_ATLIB_274047.png',
      credit: 'Image d’en-tête : tour à roues de l\'atelier d\'usinage de Petone (Nouvelle-Zélande), Albert Percy Godber, domaine public, redessinée en trame de points.',
      en: { legende: 'Machine shop, Petone, c. 1925 · A. P. Godber', credit: 'Header image: wheel lathe in the Petone machine shop (New Zealand), Albert Percy Godber, public domain, redrawn as a dot screen.' },
    },
    projet: "La machine virtuelle sur laquelle je me forme à l'ERP Open-Prod chez 1Life. Je la maintiens : mise à jour de l'ERP et des modules de 1Life, remise en cohérence des bases avec le code, duplication et restauration des bases de démonstration.",
    architecture: [
      'Une VM **Ubuntu 24.04**, administrée en **SSH** depuis mon poste Windows ; l’ERP s’utilise dans le navigateur.',
      'Le serveur **Open-Prod 10.2** (Python, construit sur **Odoo**) tourne comme service systemd.',
      '**PostgreSQL** garde une base par société de démonstration ou de formation ; **JasperReports** produit les documents PDF.',
      "L'outillage MyFab (scripts **PHP** de 1Life : app-manager, sql-update) installe et met à jour quatre dépôts **Git** : Open-Prod, modules MyFab, rapports Jasper et scripts.",
    ],
    schema: { src: 'schemas/openprod-architecture.svg', alt: "Architecture de l'environnement Open-Prod : poste Windows en SSH et navigateur, VM Ubuntu avec le serveur Open-Prod, PostgreSQL, JasperReports et l'outillage MyFab relié à quatre dépôts Git" },
    stack: [
      ['Open-Prod, Odoo', "L'ERP que 1Life intègre pour les PME industrielles. Odoo traduit les changements du code en modifications de la base : c'est ce que lance sql-update."],
      ['PostgreSQL', 'La base d’Odoo ; une base par société permet de travailler sur une copie et de revenir à un état connu.'],
      ['Ubuntu, systemd, SSH', "Un serveur Linux administré à distance, avec l'ERP en service que l'on démarre, arrête ou interroge."],
      ['Git, Git LFS', 'Chaque composant a sa version : on sait avec quel code chaque base a été mise à jour. LFS pour les fichiers volumineux.'],
      ['JasperReports', 'Le moteur des documents imprimables d’Open-Prod : factures, bons de livraison.'],
    ],
    en: {
      projet: 'The virtual machine on which I am learning the Open-Prod ERP at 1Life. I maintain it: updating the ERP and 1Life’s modules, bringing the databases back in line with the code, duplicating and restoring the demo databases.',
      architecture: [
        'An **Ubuntu 24.04** VM, administered over **SSH** from my Windows workstation; the ERP is used in the browser.',
        'The **Open-Prod 10.2** server (Python, built on **Odoo**) runs as a systemd service.',
        '**PostgreSQL** holds one database per demo or training company; **JasperReports** produces the PDF documents.',
        '1Life’s MyFab tooling (**PHP** scripts: app-manager, sql-update) installs and updates four **Git** repositories: Open-Prod, MyFab modules, Jasper reports and scripts.',
      ],
      schema: { alt: 'Open-Prod environment architecture: Windows workstation over SSH and browser, Ubuntu VM with the Open-Prod server, PostgreSQL, JasperReports and the MyFab tooling linked to four Git repositories' },
      stack: [
        ['Open-Prod, Odoo', 'The ERP 1Life integrates for industrial SMEs. Odoo turns code changes into database changes: that is what sql-update runs.'],
        ['PostgreSQL', 'Odoo’s database; one database per company lets me work on a copy and go back to a known state.'],
        ['Ubuntu, systemd, SSH', 'A Linux server administered remotely, with the ERP as a service that can be started, stopped or queried.'],
        ['Git, Git LFS', 'Each component has its own version: we know which code each database was updated with. LFS for large files.'],
        ['JasperReports', 'Open-Prod’s engine for printable documents: invoices, delivery notes.'],
      ],
    },
  },

  'flux-production-sous-traitance': {
    // En-tête : Portiques à conteneurs du port d'Anvers au crépuscule (Trougnouf, CC BY 4.0) : les pièces qui partent chez le sous-traitant et reviennent. Vignette 960 px de Wikimedia Commons convertie en WebP (contraste relevé pour les deux photos sombres : atelier, soudure).
    entete: {
      image: 'captures/flux-production-sous-traitance/entete-port.webp',
      // Ciel et portiques seulement : la friche du premier plan est coupée
      repere: [0.25, 0.68, 0.5],
      place: [0.2, 0.95, 0.5],
      legende: 'Portiques à conteneurs, port d\'Anvers · Trougnouf, CC BY 4.0',
      lien: 'https://commons.wikimedia.org/wiki/File:Container_cranes_at_the_MPET-_MSC_PSA_European_Terminal_in_Port_of_Antwerp_(Kieldrecht,_Belgium)_during_the_sunset_civil_twilight_(DSCF3901).jpg',
      credit: 'Image d’en-tête : portiques à conteneurs du terminal MPET, port d\'Anvers, photo de Trougnouf (Benoit Brummer), licence CC BY 4.0, redessinée en trame de points.',
      en: { legende: 'Container cranes, Port of Antwerp · Trougnouf, CC BY 4.0', credit: 'Header image: container cranes at the MPET terminal, Port of Antwerp, photo by Trougnouf (Benoit Brummer), CC BY 4.0 licence, redrawn as a dot screen.' },
    },
    projet: "Le 16 octobre 2026, j'ai présenté à l'équipe des consultants et à la direction de 1Life un flux complet dans Open-Prod : de la vente d'un sac en cuir jusqu'aux factures, avec le conditionnement confié à un sous-traitant.",
    architecture: [
      'Données de base : la **nomenclature** (cuir, boutons) et la **gamme** (micro-perçage, montage, puis conditionnement sous-traité).',
      'Vente → **ordre de fabrication** → trois **ordres de travail** ; le premier crée l’achat des matières, le troisième l’achat de sous-traitance.',
      'Aller-retour chez le sous-traitant : un bon de livraison, puis un bon de réception.',
      'Livraison au client, puis trois factures : fournisseur, sous-traitant et client.',
    ],
    stack: [
      ['Open-Prod', "L'ERP que 1Life intègre pour les PME industrielles : vente, achats, production, stock et facturation au même endroit."],
      ['MES', "La vue atelier, simplifiée pour tablette, pour déclarer la production comme le ferait un opérateur."],
      ['Lecteur de codes-barres', "La douchette de l'atelier : on scanne au lieu de saisir."],
      ['QWeb', "Met en page le rapport PDF de l'ordre de travail, avec ses QR codes."],
    ],
    en: {
      projet: 'On 16 October 2026, I presented a complete flow in Open-Prod to 1Life’s consultant team and management: from the sale of a leather bag to the invoices, with packaging handed to a subcontractor.',
      architecture: [
        'Master data: the **bill of materials** (leather, buttons) and the **routing** (micro-drilling, assembly, then subcontracted packaging).',
        'Sale → **manufacturing order** → three **work orders**; the first creates the raw-material purchase, the third the subcontracting purchase.',
        'Round trip to the subcontractor: a delivery note, then a goods receipt.',
        'Delivery to the customer, then three invoices: supplier, subcontractor and customer.',
      ],
      stack: [
        ['Open-Prod', 'The ERP 1Life integrates for industrial SMEs: sales, purchasing, production, stock and invoicing in one place.'],
        ['MES', 'The shop-floor view, simplified for tablets, to declare production the way an operator would.'],
        ['Barcode scanner', 'The shop-floor scanner: scan instead of typing.'],
        ['QWeb', 'Lays out the work order’s PDF report, with its QR codes.'],
      ],
    },
  },

  'reprise-donnees-open-prod': {
    // En-tête : Lecteur de bandes magnétiques IBM du système HARVEST (domaine public) : des données à reprendre d'un ancien système. Vignette 960 px de Wikimedia Commons convertie en WebP (contraste relevé pour les deux photos sombres : atelier, soudure).
    entete: {
      image: 'captures/reprise-donnees-open-prod/entete-bandes.webp',
      focus: [0.5, 0.6],
      legende: 'Lecteur de bandes du système HARVEST · domaine public',
      lien: 'https://commons.wikimedia.org/wiki/File:HARVEST-tape.jpg',
      credit: 'Image d’en-tête : lecteur de bandes magnétiques du système IBM HARVEST, gouvernement des États-Unis, domaine public, redessinée en trame de points.',
      en: { legende: 'HARVEST tape drive · public domain', credit: 'Header image: magnetic tape drive of the IBM HARVEST system, United States Government, public domain, redrawn as a dot screen.' },
    },
    projet: "La reprise des données de base d'une entreprise industrielle (base école fictive) dans ma base de test Open-Prod : catégories, articles, gammes, nomenclatures, clients, prospects et fournisseurs, soit environ 1 100 lignes importées sans erreur.",
    architecture: [
      "Le **MCD** d'Open-Prod fixe l'ordre d'import : catégories, articles (sans les obsolètes), gammes, nomenclatures, puis clients, prospects et fournisseurs.",
      'Les données réparties sur plusieurs feuilles sont rassemblées dans une **feuille finale** : une ligne complète par article.',
      "Import avec l'outil d'Open-Prod, colonne par colonne (**mappage**), puis vérification dans l'ERP.",
    ],
    stack: [
      ['MCD', "Savoir où va chaque donnée et dans quel ordre l'importer : un article ne peut référencer qu'une catégorie déjà créée."],
      ['Excel (RECHERCHEV, RECHERCHEX)', 'Relier les feuilles par une référence commune, sans recopier une seule donnée à la main.'],
      ["Outil d'import d'Open-Prod", "L'import natif de l'ERP, qui associe chaque colonne du fichier à un champ."],
    ],
    en: {
      projet: 'Migrating the master data of an industrial company (fictional training database) into my Open-Prod test database: categories, items, routings, bills of materials, customers, prospects and suppliers, about 1,100 rows imported without errors.',
      architecture: [
        'Open-Prod’s **data model** sets the import order: categories, items (without obsolete ones), routings, bills of materials, then customers, prospects and suppliers.',
        'Data spread over several sheets is gathered into a **final sheet**: one complete row per item.',
        'Import with Open-Prod’s tool, column by column (**mapping**), then a check in the ERP.',
      ],
      stack: [
        ['Data model (MCD)', 'Know where each piece of data goes and in what order to import it: an item can only reference a category that already exists.'],
        ['Excel (VLOOKUP, XLOOKUP)', 'Link the sheets through a shared reference, without copying a single value by hand.'],
        ['Open-Prod import tool', 'The ERP’s native import, which maps each column of the file to a field.'],
      ],
    },
  },

  'depannage-serveurs-tp': {
    // En-tête : ma photo de la baie du POD 02 (déjà publiée plus bas dans la fiche)
    entete: {
      image: 'captures/depannage-serveurs-tp/baie-pod02.webp',
      focus: [0.5, 0.45],
      legende: 'Baie du POD 02, salle de TP · photo personnelle',
      en: { legende: 'POD 02 rack, lab room · my own photo' },
    },
    projet: "Les serveurs Proxmox de la baie de TP étaient inaccessibles : ni écran, ni réseau, adresse IP inconnue. Je les ai rendus joignables en SSH, puis j'ai écrit un script PowerShell et une documentation de 14 pages pour refaire la démarche sur les autres POD.",
    architecture: [
      "Un POD : un **switch Cisco Catalyst 2960-XR**, un serveur **Dell Precision 5810 sous Proxmox VE**, et un poste d'administration branché sur le switch.",
      "Réseau isolé, sans box ni DHCP : le poste doit être dans le même sous-réseau que le serveur, avec une IP fixe.",
      'Le switch, bloqué au démarrage, est relancé par le **câble console** ; **PortFast** sur les ports du serveur et du poste.',
      "Le serveur est trouvé par son **adresse IPv6 lien local**, calculée depuis sa MAC (EUI-64), puis interrogé en **SSH** pour lire son IPv4.",
    ],
    stack: [
      ['Cisco IOS, console', "Le seul accès au switch quand aucun port ne s'allume : voir où il bloque et lancer IOS."],
      ['IPv6 lien local', "Présente sur toute carte Linux, même sans configuration : le moyen de joindre un serveur dont on ignore l'IP."],
      ['Wireshark', "Voir ce que le serveur émet (aucune requête ARP), avant de chercher ailleurs."],
      ['SSH', 'Administrer le serveur sans écran ni clavier.'],
      ['PowerShell', 'Le poste est sous Windows : le script refait toute la démarche et écrit un rapport, pour POD01 et POD03.'],
      ['Claude', "Aide au diagnostic, au script et à la mise en forme de la documentation ; les manipulations et les choix sont les miens."],
    ],
    liens: [
      { texte: 'Documentation (PDF)', url: 'docs/depannage-serveurs-tp/documentation-acces-serveur-pod02.pdf', en: { texte: 'Documentation (PDF, in French)' } },
      { texte: 'Get-InfosPod.ps1', url: 'docs/depannage-serveurs-tp/Get-InfosPod.ps1' },
    ],
    en: {
      projet: 'The Proxmox servers in the lab rack were unreachable: no screen, no network, unknown IP address. I made them reachable over SSH, then wrote a PowerShell script and 14 pages of documentation to repeat the process on the other PODs.',
      architecture: [
        'One POD: a **Cisco Catalyst 2960-XR switch**, a **Dell Precision 5810 server running Proxmox VE**, and an admin workstation plugged into the switch.',
        'An isolated network, no router, no DHCP: the workstation must be in the server’s subnet, with a static IP.',
        'The switch, stuck at boot, is restarted through the **console cable**; **PortFast** on the server and workstation ports.',
        'The server is found through its **IPv6 link-local address**, computed from its MAC (EUI-64), then queried over **SSH** to read its IPv4.',
      ],
      stack: [
        ['Cisco IOS, console', 'The only way into the switch when no port lights up: see where it hangs and boot IOS.'],
        ['IPv6 link-local', 'Present on every Linux interface, even unconfigured: the way to reach a server whose IP is unknown.'],
        ['Wireshark', 'See what the server sends (no ARP requests) before looking elsewhere.'],
        ['SSH', 'Administer the server without a screen or keyboard.'],
        ['PowerShell', 'The workstation runs Windows: the script repeats the whole process and writes a report, for POD01 and POD03.'],
        ['Claude', 'Help with the diagnosis, the script and the documentation layout; the hands-on work and the decisions are mine.'],
      ],
    },
  },

  'reseau-vm-virtualbox': {
    // En-tête : Ma photo de la façade du switch Cisco de la salle de TP (déjà publiée dans la fiche du dépannage).
    entete: {
      image: 'captures/depannage-serveurs-tp/facade-switch.webp',
      focus: [0.5, 0.5],
      legende: 'Façade d\'un switch Cisco, salle de TP · photo personnelle',
      en: { legende: 'Cisco switch front panel, lab room · my own photo' },
    },
    projet: "TP de BTS SIO : six machines virtuelles (deux postes Windows 11, un Windows Server 2025, Ubuntu, Linux Mint et Kali) installées à la main sur un même réseau, testées et sauvegardées. J'en ai tiré un guide pas à pas de 48 pages.",
    architecture: [
      'Un **réseau NAT** VirtualBox dédié, RN-TPOS (192.168.50.0/24) : les VM se voient entre elles et accèdent à Internet.',
      'Le serveur a une adresse fixe (192.168.50.10) ; les postes sont en DHCP.',
      'Le second poste Windows est un clone du premier, généralisé avec **Sysprep**, avec de nouvelles adresses MAC.',
      'Chaque VM a son instantané « 01-Installation-OK ».',
    ],
    stack: [
      ['VirtualBox', 'Le lab du TP, sur mon PC, avec le réseau NAT et les instantanés intégrés.'],
      ['Réseau NAT', 'Et non le NAT simple, où chaque VM a son propre réseau et ne voit pas les autres.'],
      ['Sysprep', "Un clone brut garderait l'identité (SID) du premier poste."],
      ['EFI, Secure Boot, TPM 2.0', 'Exigés par Windows 11.'],
      ['Kali, Nmap', 'Tester le réseau depuis une autre machine : pings, puis scan des hôtes actifs.'],
    ],
    liens: [{ texte: 'Guide pas à pas (PDF)', url: 'docs/reseau-vm-virtualbox/tp-virtualbox-guide-pas-a-pas.pdf', en: { texte: 'Step-by-step guide (PDF, in French)' } }],
    en: {
      projet: 'BTS SIO lab: six virtual machines (two Windows 11 workstations, a Windows Server 2025, Ubuntu, Linux Mint and Kali) installed by hand on one network, tested and backed up. I turned it into a 48-page step-by-step guide.',
      architecture: [
        'A dedicated VirtualBox **NAT network**, RN-TPOS (192.168.50.0/24): the VMs see each other and reach the Internet.',
        'The server has a static address (192.168.50.10); the workstations use DHCP.',
        'The second Windows workstation is a clone of the first, generalised with **Sysprep**, with new MAC addresses.',
        'Each VM has its “01-Installation-OK” snapshot.',
      ],
      stack: [
        ['VirtualBox', 'The lab, on my PC, with built-in NAT networks and snapshots.'],
        ['NAT network', 'Not plain NAT, where each VM has its own network and cannot see the others.'],
        ['Sysprep', 'A raw clone would keep the first workstation’s identity (SID).'],
        ['EFI, Secure Boot, TPM 2.0', 'Required by Windows 11.'],
        ['Kali, Nmap', 'Test the network from another machine: pings, then a scan of active hosts.'],
      ],
    },
  },

  glpi: {
    // En-tête : Salle informatique (Vkmandhar, domaine public) : le parc de postes que GLPI inventorie. Vignette 960 px de Wikimedia Commons convertie en WebP (contraste relevé pour les deux photos sombres : atelier, soudure).
    entete: {
      image: 'captures/glpi/entete-salle-informatique.webp',
      focus: [0.5, 0.55],
      legende: 'Salle informatique · Vkmandhar, domaine public',
      lien: 'https://commons.wikimedia.org/wiki/File:Computer_Lab_at_GGI_3.JPG',
      credit: 'Image d’en-tête : salle informatique, photo de Vkmandhar, domaine public, redessinée en trame de points.',
      en: { legende: 'Computer lab · Vkmandhar, public domain', credit: 'Header image: computer lab, photo by Vkmandhar, public domain, redrawn as a dot screen.' },
    },
    projet: 'TP de BTS SIO : monter un serveur Debian dans une machine virtuelle, y installer GLPI 11, puis traiter des tickets de bout en bout comme un support informatique (demandeur, technicien, administrateur), jusqu’aux statistiques.',
    architecture: [
      'Une VM **Debian 13** sous VirtualBox, sur mon PC, avec un instantané avant chaque étape sensible.',
      'Pile LAMP : **Apache** (un hôte virtuel dédié) confie le PHP à **PHP-FPM** par son socket ; les données sont dans **MariaDB**.',
      'La VM reste en NAT ; une **redirection de port** (8080 sur le PC → 80 sur la VM) ouvre GLPI dans le navigateur du PC.',
    ],
    stack: [
      ['GLPI', "Logiciel libre très utilisé en entreprise pour l'inventaire du parc et le suivi des tickets."],
      ['Debian 13', 'Un serveur stable, qui fournit PHP 8.4, au-dessus du minimum de GLPI 11 (8.2).'],
      ['Apache, PHP-FPM', 'Apache sert GLPI par un hôte virtuel dédié ; PHP-FPM exécute le PHP dans un service à part, réglé et redémarré séparément.'],
      ['MariaDB', 'La base demandée par GLPI (10.6 au minimum), sécurisée avec mariadb-secure-installation.'],
      ['VirtualBox', 'Un lab sur mon PC, et les instantanés pour revenir en arrière en quelques secondes.'],
    ],
    liens: [
      { texte: 'Installation de Debian (PDF)', url: 'docs/glpi/installation-debian-virtualbox.pdf', en: { texte: 'Installing Debian (PDF, in French)' } },
      { texte: 'Installation de GLPI (PDF)', url: 'docs/glpi/installation-glpi-debian.pdf', en: { texte: 'Installing GLPI (PDF, in French)' } },
      { texte: 'Tickets (PDF)', url: 'docs/glpi/tp-glpi-tickets.pdf', en: { texte: 'Tickets (PDF, in French)' } },
    ],
    en: {
      projet: 'BTS SIO lab: set up a Debian server in a virtual machine, install GLPI 11 on it, then handle tickets end to end like an IT help desk (requester, technician, administrator), all the way to the statistics.',
      architecture: [
        'A **Debian 13** VM in VirtualBox, on my PC, with a snapshot before each sensitive step.',
        'LAMP stack: **Apache** (a dedicated virtual host) hands PHP to **PHP-FPM** through its socket; the data lives in **MariaDB**.',
        'The VM stays on NAT; **port forwarding** (8080 on the PC → 80 on the VM) opens GLPI in the PC’s browser.',
      ],
      stack: [
        ['GLPI', 'Free software widely used in companies for IT asset inventory and ticket tracking.'],
        ['Debian 13', 'A stable server that ships PHP 8.4, above GLPI 11’s minimum (8.2).'],
        ['Apache, PHP-FPM', 'Apache serves GLPI through a dedicated virtual host; PHP-FPM runs PHP as a separate service, configured and restarted on its own.'],
        ['MariaDB', 'The database GLPI requires (10.6 minimum), secured with mariadb-secure-installation.'],
        ['VirtualBox', 'A lab on my PC, with snapshots to roll back in seconds.'],
      ],
    },
  },

  rmutils: {
    // En-tête : Soudure en atelier (US Air Force, domaine public) : réparer sur place, avec les outils qu'on a apportés. Vignette 960 px de Wikimedia Commons convertie en WebP (contraste relevé pour les deux photos sombres : atelier, soudure).
    entete: {
      image: 'captures/rmutils/entete-soudure.webp',
      focus: [0.55, 0.6],
      legende: 'Réparation en atelier · US Air Force',
      lien: 'https://commons.wikimedia.org/wiki/File:Let_the_sparks_fly_(13313009905).jpg',
      credit: 'Image d’en-tête : soudure en atelier, US Air Force, domaine public, redessinée en trame de points.',
      en: { legende: 'Workshop repair · US Air Force', credit: 'Header image: welding in a workshop, US Air Force, public domain, redrawn as a dot screen.' },
    },
    projet: "Une boîte à outils de maintenance Windows qui tient sur une clé USB : un menu au clavier pour mettre à jour, diagnostiquer, nettoyer, réparer et sauvegarder un PC, sans rien installer, avec une trace de chaque intervention.",
    architecture: [
      'Un seul fichier par version : **RMutils.bat** (administrateur) et **RMutils_Lite.bat** (sans droits).',
      "Le début du fichier est en **batch** : cmd.exe vérifie les droits, se relance en administrateur, puis lance **PowerShell**, qui exécute le code placé après #PSBEGIN.",
      'Le menu pilote les outils de Windows : Windows Update, winget, DISM, SFC, netsh, pnputil.',
      'Journaux, rapports HTML et sauvegardes sont écrits sur la clé, dans un dossier par PC.',
    ],
    schema: { src: 'schemas/rmutils-fonctionnement.svg', alt: 'Fonctionnement de RMutils : la clé USB, cmd.exe qui se relance en administrateur, PowerShell qui affiche le menu et pilote les outils de Windows, et les rapports écrits sur la clé' },
    stack: [
      ['Batch + PowerShell', 'Un seul fichier à copier, sans script .ps1 à côté que la stratégie d’exécution de PowerShell pourrait bloquer.'],
      ['Windows Update (API COM)', 'Installer les mises à jour une par une, avec un statut pour chacune.'],
      ['winget', 'Installer et mettre à jour les applications en silencieux, depuis une liste modifiable.'],
      ['DISM, SFC', 'Les outils officiels de réparation de Windows, précédés d’un point de restauration.'],
      ['C# compilé à la volée', 'Un petit encodeur de QR code pour afficher un mot de passe Wi-Fi dans le terminal, sans dépendance.'],
    ],
    liens: [{ texte: 'Code source', url: 'https://github.com/moreauremi/RMutils', en: { texte: 'Source code' } }],
    en: {
      projet: 'A Windows maintenance toolbox that fits on a USB stick: a keyboard menu to update, diagnose, clean up, repair and back up a PC, with nothing to install and a record of every intervention.',
      architecture: [
        'One file per version: **RMutils.bat** (administrator) and **RMutils_Lite.bat** (no admin rights).',
        'The start of the file is **batch**: cmd.exe checks the rights, restarts itself as administrator, then launches **PowerShell**, which runs the code after #PSBEGIN.',
        'The menu drives Windows’ own tools: Windows Update, winget, DISM, SFC, netsh, pnputil.',
        'Logs, HTML reports and backups are written to the stick, in one folder per PC.',
      ],
      schema: { alt: 'How RMutils works: the USB stick, cmd.exe restarting as administrator, PowerShell showing the menu and driving Windows tools, and the reports written to the stick' },
      stack: [
        ['Batch + PowerShell', 'One file to copy, with no .ps1 script beside it that PowerShell’s execution policy could block.'],
        ['Windows Update (COM API)', 'Install updates one by one, with a status for each.'],
        ['winget', 'Install and update applications silently, from an editable list.'],
        ['DISM, SFC', 'Windows’ official repair tools, preceded by a restore point.'],
        ['C# compiled on the fly', 'A small QR code encoder to show a Wi-Fi password in the terminal, with no dependency.'],
      ],
    },
  },

  'portfolio-remios': {
    // En-tête : Terminal DEC VT100 (Wolfgang Stief, CC0) : l'écran texte dont RémiOS reprend l'esprit. Vignette 960 px de Wikimedia Commons convertie en WebP (contraste relevé pour les deux photos sombres : atelier, soudure).
    entete: {
      image: 'captures/portfolio-remios/entete-vt100.webp',
      focus: [0.4, 0.55],
      legende: 'Terminal DEC VT100 · Wolfgang Stief, CC0',
      lien: 'https://commons.wikimedia.org/wiki/File:DEC_VT100_(15272092560).jpg',
      credit: 'Image d’en-tête : terminal DEC VT100, photo de Wolfgang Stief, CC0, redessinée en trame de points.',
      en: { legende: 'DEC VT100 terminal · Wolfgang Stief, CC0', credit: 'Header image: DEC VT100 terminal, photo by Wolfgang Stief, CC0, redrawn as a dot screen.' },
    },
    projet: 'Mon portfolio BTS SIO, pensé comme un système Linux (démarrage GRUB, menu whiptail, terminal caché), publié sur mon nom de domaine remim.me, avec une veille technologique automatisée et un tableau de bord pour écrire mes synthèses.',
    architecture: [
      'Un site statique construit avec **Vite** : un plugin convertit et vérifie les fiches **Markdown** au build ; le navigateur ne reçoit que du HTML, du CSS et un peu de JavaScript.',
      '**GitHub Pages** sert le site en HTTPS ; le domaine remim.me (Namecheap) y pointe par des enregistrements A et CNAME.',
      '**GitHub Actions** publie à chaque envoi (vérification, build, tests) et collecte la veille chaque lundi : 31 flux RSS, triés et résumés par **GitHub Copilot**.',
      "Un second site, dashboard.remim.me, écrit dans le dépôt par l'API GitHub ; **Google Apps Script** relaie les synthèses que j'envoie par e-mail.",
    ],
    schema: { src: 'schemas/portfolio-architecture.svg', alt: 'Architecture du portfolio : remim.me chez Namecheap vers GitHub Pages, GoatCounter, VS Code ou le tableau de bord qui écrivent dans le dépôt, GitHub Actions qui teste, publie et lance la veille du lundi' },
    stack: [
      ['Vite, Markdown', 'Chaque page est un fichier Markdown, vérifié au build : une fiche mal remplie bloque la publication.'],
      ['GitHub Pages', 'Hébergement en HTTPS sans serveur à administrer.'],
      ['GitHub Actions', 'Publication continue et veille hebdomadaire sans serveur ; le secret de l’IA reste côté GitHub.'],
      ['GitHub Copilot', "Trie et résume les articles de la veille, avec l'abonnement Copilot du compte GitHub."],
      ['GoatCounter', "Statistiques open source sans cookie ; l'envoi des pages vues est réécrit pour ne charger aucun script extérieur."],
      ['Docker, Nginx', 'Une version prête à héberger sur mon homelab, avec des en-têtes de sécurité.'],
    ],
    liens: [
      { texte: 'Code du site', url: 'https://github.com/moreauremi/moreauremi.github.io', en: { texte: 'Website code' } },
      { texte: 'Code du tableau de bord', url: 'https://github.com/moreauremi/veille-syntheses', en: { texte: 'Dashboard code' } },
    ],
    en: {
      projet: 'My BTS SIO portfolio, designed like a Linux system (GRUB boot, whiptail menu, hidden terminal), published on my own domain remim.me, with an automated technology watch and a dashboard to write my syntheses.',
      architecture: [
        'A static site built with **Vite**: a plugin converts and checks the **Markdown** project pages at build time; the browser only gets HTML, CSS and a little JavaScript.',
        '**GitHub Pages** serves the site over HTTPS; the remim.me domain (Namecheap) points to it through A and CNAME records.',
        '**GitHub Actions** publishes on every push (checks, build, tests) and collects the watch every Monday: 31 RSS feeds, sorted and summarised by **GitHub Copilot**.',
        'A second site, dashboard.remim.me, writes to the repository through the GitHub API; **Google Apps Script** relays the syntheses I send by e-mail.',
      ],
      schema: { alt: 'Portfolio architecture: remim.me at Namecheap pointing to GitHub Pages, GoatCounter, VS Code or the dashboard writing to the repository, GitHub Actions testing, publishing and running the Monday watch' },
      stack: [
        ['Vite, Markdown', 'Each page is a Markdown file, checked at build time: a badly filled page blocks publishing.'],
        ['GitHub Pages', 'HTTPS hosting with no server to administer.'],
        ['GitHub Actions', 'Continuous publishing and a weekly watch without a server; the AI secret stays on GitHub.'],
        ['GitHub Copilot', 'Sorts and summarises the watch articles, with the GitHub account’s Copilot subscription.'],
        ['GoatCounter', 'Open-source, cookie-free analytics; page-view sending is rewritten so no external script is loaded.'],
        ['Docker, Nginx', 'A version ready to host on my homelab, with security headers.'],
      ],
    },
  },

  'crypto-dashboard-pro': {
    // En-tête : Parquet de la Bourse de New York, 1963 (Thomas J. O'Halloran, Library of Congress, domaine public). Vignette 960 px de Wikimedia Commons convertie en WebP (contraste relevé pour les deux photos sombres : atelier, soudure).
    entete: {
      image: 'captures/crypto-dashboard-pro/entete-bourse.webp',
      focus: [0.5, 0.45],
      legende: 'Parquet de la Bourse de New York, 1963 · T. J. O\'Halloran',
      lien: 'https://commons.wikimedia.org/wiki/File:NY_stock_exchange_traders_floor_LC-U9-10548-6.jpg',
      credit: 'Image d’en-tête : parquet de la Bourse de New York, Thomas J. O\'Halloran (Library of Congress), domaine public, redessinée en trame de points.',
      en: { legende: 'New York Stock Exchange floor, 1963 · T. J. O\'Halloran', credit: 'Header image: New York Stock Exchange trading floor, Thomas J. O\'Halloran (Library of Congress), public domain, redrawn as a dot screen.' },
    },
    projet: 'Un tableau de bord web pour suivre en temps réel le cours de six cryptomonnaies, le résumer en indicateurs clés et alerter dès que le prix dépasse un seuil choisi.',
    architecture: [
      'Une seule application **Python**, servie par **Streamlit**.',
      "Les prix viennent de l'**API CoinGecko** ; chaque réponse est gardée 30 s en cache, avec une actualisation manuelle ou toutes les 60 s.",
      "L'historique de la session est traité avec **Pandas**, puis tracé avec **Plotly**, avec la ligne du seuil d'alerte.",
    ],
    stack: [
      ['Python, Streamlit', 'Transforme un script Python en application web, sans écrire de front-end.'],
      ['API CoinGecko', 'Gratuite et sans clé ; le cache de 30 s respecte sa limite d’environ 50 requêtes par minute.'],
      ['Pandas', 'Historique et indicateurs : variation, plus haut, plus bas.'],
      ['Plotly', 'Une courbe interactive, avec le seuil en pointillés.'],
      ['Requests', 'Les appels à l’API, avec un message clair en cas de délai dépassé ou d’erreur réseau.'],
    ],
    liens: [{ texte: 'Code source', url: 'https://github.com/moreauremi/crypto-dashboard-pro', en: { texte: 'Source code' } }],
    en: {
      projet: 'A web dashboard to follow the price of six cryptocurrencies in real time, sum it up in key indicators and alert as soon as the price crosses a chosen threshold.',
      architecture: [
        'A single **Python** application, served by **Streamlit**.',
        'Prices come from the **CoinGecko API**; each response is cached for 30 s, with a manual refresh or one every 60 s.',
        'The session history is processed with **Pandas**, then plotted with **Plotly**, with the alert threshold line.',
      ],
      stack: [
        ['Python, Streamlit', 'Turns a Python script into a web application, with no front-end to write.'],
        ['CoinGecko API', 'Free and keyless; the 30 s cache keeps within its limit of about 50 requests per minute.'],
        ['Pandas', 'History and indicators: change, high, low.'],
        ['Plotly', 'An interactive chart, with the threshold as a dotted line.'],
        ['Requests', 'The API calls, with a clear message on timeouts or network errors.'],
      ],
    },
  },
};
