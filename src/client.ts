import { ChatOpenAI } from "@langchain/openai";
import { createAgent, ReactAgent } from "langchain";
import { HumanMessage } from "@langchain/core/messages";
import { MultiServerMCPClient } from "@langchain/mcp-adapters";
import { config } from "./config.js";
import { fileURLToPath } from "url";
import { dirname, resolve } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Client LangChain qui utilise automatiquement les outils MCP
 * via langchain-mcp-adapters sans déclaration manuelle
 */
export class LangChainMCPClient {
  private model: ChatOpenAI;
  private mcpClient: MultiServerMCPClient;
  private agent: ReactAgent | null = null;

  constructor() {
    this.model = new ChatOpenAI({
      modelName: config.openai.model,
      temperature: 0,
      openAIApiKey: config.openai.apiKey,
    });

    // Configuration du serveur MCP local (stdio)
    // Le serveur MCP sera lancé en tant que sous-processus via tsx
    // Utilise un chemin absolu pour fonctionner aussi bien avec tsx qu'après compilation
    const mcpServerPath = resolve(__dirname, "mcpServerRunner.ts");
    
    const mcpServerConfig = {
      searchWeatherServer: {
        transport: "stdio" as const,
        command: "npx",
        args: ["-y", "tsx", mcpServerPath],
      },
    };

    this.mcpClient = new MultiServerMCPClient(mcpServerConfig);
  }

  /**
   * Initialise l'agent avec les outils MCP chargés automatiquement
   */
  async initialize() {
    try {
      // Charger automatiquement tous les outils depuis le serveur MCP
      // getTools() charge tous les outils de tous les serveurs configurés
      const tools = await this.mcpClient.getTools();

      // Créer le prompt système pour l'agent
      const systemPrompt = `Tu es un assistant intelligent qui peut utiliser des outils pour répondre aux questions de l'utilisateur.

Outils disponibles:
${tools.map((tool) => `- ${tool.name}: ${tool.description}`).join("\n")}

Utilise les outils quand c'est nécessaire pour répondre aux questions de l'utilisateur.`;

      // Créer l'agent avec la nouvelle API de langchain 1.0.0
      this.agent = createAgent({
        model: this.model,
        tools,
        systemPrompt,
      });

      console.log(`✅ Agent initialisé avec ${tools.length} outils MCP chargés automatiquement`);
      tools.forEach((tool) => {
        console.log(`   - ${tool.name}: ${tool.description}`);
      });
    } catch (error) {
      console.error("Erreur lors de l'initialisation:", error);
      throw error;
    }
  }

  /**
   * Pose une question à l'agent
   */
  async ask(question: string): Promise<string> {
    if (!this.agent) {
      throw new Error("Agent non initialisé. Appelez initialize() d'abord.");
    }

    try {
      const result = await this.agent.invoke({
        messages: [new HumanMessage(question)],
      });

      // Extraire le dernier message de la réponse
      const lastMessage = result.messages[result.messages.length - 1];
      return typeof lastMessage.content === "string" 
        ? lastMessage.content 
        : JSON.stringify(lastMessage.content);
    } catch (error: any) {
      return `Erreur: ${error.message}`;
    }
  }

  /**
   * Nettoie les ressources
   */
  async cleanup() {
    // Fermer les connexions MCP si nécessaire
    if (this.mcpClient && typeof this.mcpClient.close === "function") {
      await this.mcpClient.close();
    }
  }
}

