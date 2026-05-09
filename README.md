# AcademicDApp — Decentralised Academic Assistant

> Blockchain + AI + Node.js — Communication académique immuable et intelligente

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                         INTERFACES                          │
│  ┌────────────────────┐            ┌──────────────────────┐  │
│  │   Student UI        │            │   Professor Dashboard │  │
│  │  frontend/student/  │            │  frontend/professor/  │  │
│  └────────┬───────────┘            └──────────┬───────────┘  │
│           └────────────────┬────────────────────┘            │
│                            ▼                                 │
│  ┌──────────────────────────────────────────────────────┐    │
│  │              BACKEND  Node.js  (Express)             │    │
│  │                                                      │    │
│  │  ┌──────────────────┐   ┌────────────────────────┐  │    │
│  │  │  AI Agent (RAG)  │   │  Blockchain Service    │  │    │
│  │  │  rag.service.js  │   │  blockchain.service.js │  │    │
│  │  └──────┬───────────┘   └───────────┬────────────┘  │    │
│  │         │  Vector Store              │  viem          │    │
│  │         │  (TF-IDF embeddings)       │               │    │
│  └─────────┼────────────────────────────┼───────────────┘    │
│            │                            ▼                    │
│            │   ┌──────────────────────────────────────────┐  │
│            │   │     BLOCKCHAIN  (Hardhat / Besu)         │  │
│            │   │                                          │  │
│            │   │  ┌─────────────┐  ┌──────────────────┐  │  │
│            │   │  │Announcement │  │  RoleManager     │  │  │
│            │   │  │    Log      │  │  (AccessControl) │  │  │
│            │   │  └─────────────┘  └──────────────────┘  │  │
│            │   │  ┌─────────────┐  ┌──────────────────┐  │  │
│            │   │  │  Document   │  │ AcknowledgmentLog│  │  │
│            │   │  │  Registry   │  │ (non-repudiation)│  │  │
│            │   │  └─────────────┘  └──────────────────┘  │  │
│            │   └──────────────────────────────────────────┘  │
│            ▼                                                  │
│      Claude API (claude-sonnet-4-20250514)                   │
└─────────────────────────────────────────────────────────────┘
```

---

## Stack

| Couche | Technologie |
|---|---|
| Smart Contracts | Solidity 0.8.24 + OpenZeppelin v5 |
| Dev / Tests | Hardhat v2 + viem |
| Backend | Node.js + Express (ESM) |
| AI / RAG | Claude API + TF-IDF embeddings |
| Blockchain client | viem v2 |
| Frontend | HTML / CSS / JS vanilla |
| Wallet | MetaMask |

---

## Installation & Démarrage

### 1. Prérequis

- Node.js ≥ 18
- MetaMask installé dans le navigateur
- Clé API Anthropic (pour le chat IA)

### 2. Installer les dépendances

```bash
# Dépendances Hardhat (smart contracts + tests)
npm install

# Dépendances backend
cd backend && npm install && cd ..
```

### 3. Compiler les contrats

```bash
npx hardhat compile
```

### 4. Lancer le nœud local Hardhat

```bash
# Dans un terminal dédié
npx hardhat node
```

Copier les adresses privées affichées — Account #0 = admin, Account #1 = professor.

### 5. Déployer les contrats

```bash
npx hardhat ignition deploy ./ignition/modules/Deploy.ts --network localhost
```

Hardhat Ignition affiche les adresses des 4 contrats déployés.

### 6. Configurer le backend

```bash
cd backend
cp .env.example .env
```

Éditer `.env` :
```env
ANTHROPIC_API_KEY=sk-ant-...         # Clé API Anthropic
RPC_URL=http://127.0.0.1:8545
CHAIN_ID=31337
ADMIN_PRIVATE_KEY=0xac0974...        # Account #0 (affiché par hardhat node)
PROFESSOR_PRIVATE_KEY=0x59c6...      # Account #1

ROLE_MANAGER_ADDRESS=0x...           # Adresses copiées depuis Ignition
ANNOUNCEMENT_LOG_ADDRESS=0x...
DOCUMENT_REGISTRY_ADDRESS=0x...
ACKNOWLEDGMENT_LOG_ADDRESS=0x...
```

### 7. Lancer le backend

```bash
cd backend && node server.js
# Serveur sur http://localhost:3001
```

### 8. Ouvrir les interfaces

```
frontend/student/index.html    → Ouvrir dans le navigateur
frontend/professor/index.html  → Ouvrir dans le navigateur
```

---

## Lancer les tests

```bash
npx hardhat test
```

### Scénarios couverts

| Contrat | Scénario | Résultat attendu |
|---|---|---|
| RoleManager | Admin assigne un professeur | ✅ |
| RoleManager | Non-admin assigne un rôle | ❌ Revert |
| RoleManager | Assigner + lire un groupe | ✅ |
| AnnouncementLog | Professeur publie | ✅ |
| AnnouncementLog | Étudiant publie | ❌ Revert |
| AnnouncementLog | Vérifier hash correct | ✅ isValid = true |
| AnnouncementLog | Vérifier hash altéré | ❌ isValid = false |
| DocumentRegistry | Professeur enregistre | ✅ |
| DocumentRegistry | Hash dupliqué | ❌ Revert |
| DocumentRegistry | Vérifier hash correct | ✅ |
| DocumentRegistry | Vérifier hash altéré | ❌ isValid = false |
| AcknowledgmentLog | Étudiant accuse réception | ✅ |
| AcknowledgmentLog | Sans rôle STUDENT | ❌ Revert |
| AcknowledgmentLog | Double accusé | ❌ Revert |
| AcknowledgmentLog | Timestamp enregistré | ✅ > 0 |

---

## API Endpoints

```
POST /api/announcement              Publier une annonce (professeur)
GET  /api/announcements?group=MF1   Lister les annonces (filtrées)
GET  /api/announcement/verify/:id   Vérifier intégrité on-chain
POST /api/document                  Uploader + enregistrer document
POST /api/document/verify           Vérifier un document (drag & drop)
GET  /api/documents?group=MF1       Lister les documents
POST /api/chat                      Chat RAG (étudiant)
GET  /api/chat/stats                Stats du vector store
POST /api/acknowledge/:id           Accusé de réception on-chain
GET  /api/acknowledge/:id/count     Nombre d'accusés
GET  /api/acknowledge/:id/list      Liste des étudiants ayant accusé
GET  /api/health                    Santé du backend
```

---

## Structure des fichiers

```
academic-dapp/
├── contracts/
│   ├── RoleManager.sol          # C4 — Rôles et groupes on-chain
│   ├── AnnouncementLog.sol      # C1 — Annonces immuables
│   ├── DocumentRegistry.sol     # C2 — Hash de documents
│   └── AcknowledgmentLog.sol    # C3 — Accusés de réception
├── test/
│   └── AcademicDApp.test.ts     # Suite complète viem
├── ignition/modules/
│   └── Deploy.ts                # Script de déploiement Hardhat Ignition
├── backend/
│   ├── server.js                # Serveur Express
│   ├── services/
│   │   ├── blockchain.service.js  # Interactions viem
│   │   └── rag.service.js         # Pipeline RAG + Claude API
│   └── routes/
│       ├── announcements.js       # Routes annonces
│       └── other.js               # Routes documents, chat, acks
├── frontend/
│   ├── student/index.html       # Interface étudiant (chat + verify)
│   └── professor/index.html     # Dashboard professeur
├── hardhat.config.ts
├── tsconfig.json
└── README.md
```

---

## Pipeline RAG

```
1. INDEX (à chaque publication)
   Texte de l'annonce/document
        ↓
   Chunking (400 chars, 80 overlap)
        ↓
   Embedding TF-IDF (float32, L2-normalisé)
        ↓
   Vector Store en mémoire (filtré par groupe)

2. QUERY (à chaque question étudiant)
   Question de l'étudiant
        ↓
   Embedding de la question
        ↓
   Cosine similarity → Top-K chunks
   (filtrés: groupe étudiant ou "ALL")
        ↓
   Contexte + question → Claude API
        ↓
   Réponse permission-aware
```

---

## Extensions optionnelles implémentables

| Extension | Instructions |
|---|---|
| 🐳 Besu QBFT | `docker-compose.yml` avec 4 nœuds + déploiement même Solidity |
| 🤖 Telegram Bot | `npm i telegraf` → handler `/ask` → POST `/api/chat` |
| 🎙️ Voice | Whisper API → transcription → POST `/api/announcement` |
| 📄 PDF parsing | `npm i pdf-parse` → extraction texte → indexDocument() |
| 📊 Analytics | Chart.js + getLogs() viem → taux d'acknowledgment |
| 🔬 Slither | `pip install slither-analyzer && slither contracts/` |

---

## Concepts du cours appliqués

| Module | Concept | Application |
|---|---|---|
| M2 | SHA-256, signatures ECDSA | Hash documents, TX signées |
| M3 | Problème Scrooge | Motivation principale du projet |
| M7–M8 | Solidity fondamentaux | 4 smart contracts |
| M9 | OpenZeppelin AccessControl | Rôles dans tous les contrats |
| M10 | Hardhat v3 | Compilation, déploiement Ignition |
| M11 | Tests avec viem | Suite complète TypeScript |
| M12 | DApp + MetaMask | Interfaces étudiant et professeur |
