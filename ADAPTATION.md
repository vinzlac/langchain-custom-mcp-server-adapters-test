# Adaptation du projet avec @langchain/mcp-adapters

Ce document explique comment le projet a été adapté pour utiliser automatiquement les serveurs MCP sans déclaration manuelle d'outils, en utilisant la librairie `@langchain/mcp-adapters` et en s'aidant de Context7 pour obtenir la documentation.

## 📚 Documentation via Context7

La documentation de `@langchain/mcp-adapters` a été récupérée via Context7 MCP en utilisant :

1. **Résolution de l'ID de la librairie** :
   ```typescript
   mcp_context7_resolve-library-id("langchain-mcp-adapters")
   ```
   Résultat : `/langchain-ai/langchain-mcp-adapters`

2. **Récupération de la documentation** :
   ```typescript
   mcp_context7_get-library-docs(
     "/langchain-ai/langchain-mcp-adapters",
     "MultiServerMCPClient getTools usage examples"
   )
   ```

## 🔄 Changements principaux

### Avant (approche manuelle)

```typescript
// ❌ Déclaration manuelle de chaque outil
import { MCPSearchTool } from "./tools/mcpSearchTool";
import { MCPWeatherTool } from "./tools/mcpWeatherTool";

const tools = [
  new MCPSearchTool(mcpClient),
  new MCPWeatherTool(mcpClient),
];
```

### Maintenant (chargement automatique)

```typescript
// ✅ Chargement automatique via @langchain/mcp-adapters
import { MultiServerMCPClient } from "@langchain/mcp-adapters";

const mcpClient = new MultiServerMCPClient({
  searchWeatherServer: {
    transport: "stdio",
    command: "npx",
    args: ["-y", "tsx", join(__dirname, "mcpServerRunner.ts")],
  },
});

// Tous les outils sont chargés automatiquement !
const tools = await mcpClient.getTools();
```

## 🏗️ Architecture finale

```
┌─────────────────────────────────────┐
│   LangChain Agent (GPT-4)           │
│   - Orchestre les outils            │
└────────┬────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────┐
│   @langchain/mcp-adapters           │
│   MultiServerMCPClient              │
│   - getTools() charge automatiquement│
│     tous les outils MCP             │
└────────┬────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────┐
│   MCP Server (stdio)                │
│   - Expose les outils               │
│   - search, weather                 │
└─────────────────────────────────────┘
```

## 📝 Points clés de l'implémentation

### 1. Configuration du MultiServerMCPClient

Basé sur la documentation Context7, la configuration utilise le transport `stdio` :

```typescript
const mcpServerConfig = {
  searchWeatherServer: {
    transport: "stdio" as const,
    command: "npx",
    args: ["-y", "tsx", join(__dirname, "mcpServerRunner.ts")],
  },
};

const mcpClient = new MultiServerMCPClient(mcpServerConfig);
```

### 2. Chargement automatique des outils

La méthode `getTools()` charge **automatiquement** tous les outils de tous les serveurs configurés :

```typescript
// Charge TOUS les outils de TOUS les serveurs MCP
const tools = await this.mcpClient.getTools();
```

**Aucune déclaration manuelle nécessaire !**

### 3. Intégration avec LangChain

Les outils chargés automatiquement sont directement utilisables dans l'agent LangChain :

```typescript
const agent = await createOpenAIFunctionsAgent({
  llm: this.model,
  tools, // Outils chargés automatiquement
  prompt,
});
```

## 🎯 Avantages de cette approche

1. **Découverte automatique** : Les outils sont découverts dynamiquement via le protocole MCP
2. **Maintenance réduite** : Ajouter un nouvel outil = modification uniquement dans `mcpServer.ts`
3. **Pas de wrappers manuels** : Plus besoin de créer des classes wrapper pour chaque outil
4. **Multi-serveurs** : Facile d'ajouter plusieurs serveurs MCP dans la configuration

## 🔍 Informations de Context7 utilisées

La documentation Context7 a fourni des exemples clés :

- Configuration du transport `stdio`
- Utilisation de `MultiServerMCPClient`
- Méthode `getTools()` pour charger automatiquement les outils
- Intégration avec LangGraph/LangChain agents

## 📦 Dépendances

```json
{
  "@langchain/mcp-adapters": "^0.1.0",
  "@langchain/core": "^0.3.0",
  "@langchain/openai": "^0.3.0",
  "@modelcontextprotocol/sdk": "^1.0.0",
  "langchain": "^0.3.0"
}
```

## 🚀 Utilisation

```bash
# Installation
npm install

# Configuration
cp env.example .env
# Éditer .env avec vos clés API

# Lancement
npm run dev
```

## 📚 Ressources

- [@langchain/mcp-adapters sur npm](https://www.npmjs.com/package/@langchain/mcp-adapters)
- [Documentation LangChain MCP](https://docs.langchain.com/oss/javascript/langchain/mcp)
- [Context7 - LangChain MCP Adapters](https://context7.com/langchain-ai/langchain-mcp-adapters)

