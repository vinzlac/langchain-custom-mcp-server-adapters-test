# LangChain MCP Adapters Test

Ce projet démontre l'utilisation de [`@langchain/mcp-adapters`](https://github.com/langchain-ai/langchainjs/tree/main/libs/langchain-mcp-adapters) pour charger **automatiquement** les outils depuis un serveur MCP sans avoir à les déclarer manuellement dans LangChain.

## 🎯 Différences avec l'approche précédente

### ❌ Approche précédente (déclaration manuelle)
- Création manuelle de wrappers LangChain pour chaque outil MCP
- Déclaration explicite de chaque outil dans le code LangChain
- Maintenance nécessaire lors de l'ajout de nouveaux outils

### ✅ Nouvelle approche (chargement automatique)
- **Chargement automatique** de tous les outils depuis le serveur MCP
- Aucune déclaration manuelle nécessaire
- Les outils sont découverts dynamiquement via le protocole MCP
- Ajout de nouveaux outils = aucune modification du code LangChain nécessaire

## 🏗️ Architecture

```
┌─────────────────┐
│   User Query    │
└────────┬────────┘
         │
         ▼
┌─────────────────────────────────────┐
│   LangChain Agent (GPT-4)           │
│   - Orchestre les outils            │
│   - Sélection intelligente          │
└────────┬────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────┐
│   @langchain/mcp-adapters           │
│   MultiServerMCPClient              │
│   - Charge automatiquement          │
│     tous les outils MCP             │
└────────┬────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────┐
│   MCP Server (stdio)                │
│   - Expose les outils               │
│   - search, weather                 │
└────────┬────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────┐
│   External APIs                     │
│   - Brave Search                    │
│   - OpenWeatherMap                  │
└─────────────────────────────────────┘
```

## 📋 Prérequis

- Node.js 18+
- Clés API pour :
  - OpenAI (GPT-4)
  - Brave Search
  - OpenWeatherMap

## 🚀 Installation

1. Cloner le repository :

```bash
git clone <votre-repo>
cd langchain-mcp-adapters-test
```

2. Installer les dépendances :

```bash
npm install
```

3. Créer le fichier `.env` à partir de `env.example` :

```bash
cp env.example .env
```

4. Éditer le fichier `.env` et ajouter vos clés API :

```env
OPENAI_API_KEY=votre_cle_openai
BRAVE_API_KEY=votre_cle_brave
OPENWEATHER_API_KEY=votre_cle_openweather
OPENAI_MODEL=gpt-4
```

## 💻 Utilisation

### Mode développement (avec auto-reload)

```bash
npm run dev
```

### Lancer le client directement (sans compilation)

```bash
npm run client
```

### Lancer le serveur MCP seul (pour tests)

```bash
npm run mcp-server
```

### Compiler le projet

```bash
npm run build
```

### Exécuter le projet compilé

```bash
npm start
```

> **Note** : Les scripts `client` et `mcp-server` utilisent `tsx` pour exécuter directement les fichiers TypeScript sans compilation, ce qui est plus rapide pour le développement.

Une fois lancé, vous pouvez poser des questions dans le terminal. Tapez `exit` ou `quit` pour quitter.

## 📁 Structure du projet

```
langchain-mcp-adapters-test/
├── src/
│   ├── index.ts              # Point d'entrée principal
│   ├── client.ts             # Client LangChain avec chargement automatique des outils MCP
│   ├── mcpServer.ts          # Serveur MCP (expose les outils search et weather)
│   ├── mcpServerRunner.ts    # Runner pour le serveur MCP en mode stdio
│   └── config.ts             # Gestion de la configuration
├── dist/                     # Fichiers compilés
├── .env                      # Variables d'environnement (à créer)
├── env.example               # Exemple de configuration
├── package.json
├── tsconfig.json
└── README.md
```

## 🔧 Comment ça fonctionne

### 1. Configuration du serveur MCP

Le serveur MCP est configuré dans `client.ts` :

```typescript
const mcpServerConfig = {
  searchWeatherServer: {
    transport: {
      type: "stdio" as const,
      command: "npx",
      args: ["-y", "tsx", join(__dirname, "mcpServerRunner.ts")],
    },
  },
};

const mcpClient = new MultiServerMCPClient(mcpServerConfig);
```

### 2. Chargement automatique des outils

Les outils sont chargés automatiquement via `getTools()` :

```typescript
// Charge TOUS les outils de TOUS les serveurs MCP configurés
const tools = await this.mcpClient.getTools();
```

**Aucune déclaration manuelle nécessaire !** Les outils sont découverts automatiquement via le protocole MCP.

### 3. Utilisation dans LangChain

Les outils chargés automatiquement sont directement utilisables dans l'agent LangChain :

```typescript
const agent = await createOpenAIFunctionsAgent({
  llm: this.model,
  tools, // Outils chargés automatiquement
  prompt,
});
```

## 🎯 Fonctionnalités

### Recherche Web (Brave Search)

L'agent peut rechercher des informations sur le web :

- "Qu'est-ce que TypeScript?"
- "Recherche des nouvelles sur l'IA en 2024"

### Météo

L'agent peut obtenir la météo actuelle et les prévisions :

- "Météo à Paris"
- "Quel temps fait-il à Lyon?"
- "Météo 75001"

### Requêtes complexes

L'agent peut combiner plusieurs outils pour répondre à des questions complexes :

- "Compare React et Vue.js en 2024" (utilisera la recherche)
- "Météo à Paris et recherche des événements météo cette semaine" (utilisera météo + recherche)

## 🔄 Ajouter de nouveaux outils

Pour ajouter un nouvel outil au serveur MCP :

1. Ajoutez l'outil dans `mcpServer.ts` :
   - Ajoutez la définition dans `ListToolsRequestSchema`
   - Ajoutez le handler dans `CallToolRequestSchema`

2. **C'est tout !** L'outil sera automatiquement chargé et disponible dans LangChain sans modification du code client.

## 📝 Exemples d'utilisation

```
> Météo à Paris
🤔 Traitement en cours...

💬 Réponse:
**Météo actuelle à Paris**

🌡️ Température: 15°C (ressentie: 14°C)
☁️ Conditions: nuageux
💧 Humidité: 65%
📊 Pression: 1013 hPa
💨 Vent: 12.5 km/h NE

**Prévisions (prochaines 24h):**
- lun. 14:00: 16°C, nuageux
- lun. 17:00: 17°C, partiellement nuageux
...

> Qu'est-ce que LangChain?
🤔 Traitement en cours...

💬 Réponse:
LangChain est un framework open-source pour développer des applications...
```

## 🐛 Dépannage

### Erreur "Missing required environment variable"

Vérifiez que votre fichier `.env` contient toutes les clés API requises.

### Erreur "Model not found"

Assurez-vous que votre clé OpenAI a accès à GPT-4. Vous pouvez utiliser `gpt-4-turbo-preview` ou `gpt-3.5-turbo` comme alternative.

### Erreur de compilation TypeScript

Vérifiez que vous avez installé toutes les dépendances avec `npm install`.

### Le serveur MCP ne démarre pas

Assurez-vous que `tsx` est disponible. Le projet utilise `npx -y tsx` pour lancer le serveur, ce qui devrait fonctionner automatiquement.

## 📚 Ressources

- [LangChain MCP Adapters Documentation](https://docs.langchain.com/oss/javascript/langchain/mcp)
- [Model Context Protocol (MCP) Specification](https://modelcontextprotocol.io/)
- [LangChain.js Documentation](https://js.langchain.com/)

## 📄 License

ISC

## 🤝 Contribution

Les contributions sont les bienvenues ! N'hésitez pas à :

1. Fork le projet
2. Créer une branche pour votre fonctionnalité
3. Commiter vos changements
4. Pousser vers la branche
5. Ouvrir une Pull Request

