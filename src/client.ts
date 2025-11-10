import { ChatOpenAI } from "@langchain/openai";
import { AgentExecutor, createOpenAIFunctionsAgent } from "langchain/agents";
import { ChatPromptTemplate, MessagesPlaceholder } from "@langchain/core/prompts";
import { MultiServerMCPClient } from "@langchain/mcp-adapters";
import { config } from "./config.js";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Client LangChain qui utilise automatiquement les outils MCP
 * via langchain-mcp-adapters sans déclaration manuelle
 */
export class LangChainMCPClient {
  private model: ChatOpenAI;
  private mcpClient: MultiServerMCPClient;
  private agentExecutor: AgentExecutor | null = null;

  constructor() {
    this.model = new ChatOpenAI({
      modelName: config.openai.model,
      temperature: 0,
      openAIApiKey: config.openai.apiKey,
    });

    // Configuration du serveur MCP local (stdio)
    // Le serveur MCP sera lancé en tant que sous-processus via tsx
    const mcpServerConfig = {
      searchWeatherServer: {
        transport: "stdio" as const,
        command: "npx",
        args: ["-y", "tsx", join(__dirname, "mcpServerRunner.ts")],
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

      // Créer le prompt pour l'agent
      const prompt = ChatPromptTemplate.fromMessages([
        [
          "system",
          `Tu es un assistant intelligent qui peut utiliser des outils pour répondre aux questions de l'utilisateur.
          
Outils disponibles:
${tools.map((tool) => `- ${tool.name}: ${tool.description}`).join("\n")}

Utilise les outils quand c'est nécessaire pour répondre aux questions de l'utilisateur.`,
        ],
        ["human", "{input}"],
        new MessagesPlaceholder("agent_scratchpad"),
      ]);

      // Créer l'agent avec les outils chargés automatiquement
      const agent = await createOpenAIFunctionsAgent({
        llm: this.model,
        tools,
        prompt,
      });

      // Créer l'executor de l'agent
      this.agentExecutor = new AgentExecutor({
        agent,
        tools,
        verbose: true,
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
    if (!this.agentExecutor) {
      throw new Error("Agent non initialisé. Appelez initialize() d'abord.");
    }

    try {
      const result = await this.agentExecutor.invoke({
        input: question,
      });

      return result.output;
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

