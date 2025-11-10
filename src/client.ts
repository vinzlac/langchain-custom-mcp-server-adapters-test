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
      console.log("[MCP-CLIENT] 🔄 Chargement des outils depuis le serveur MCP...");
      console.log("[MCP-CLIENT] 📤 Request payload: getTools()");
      
      // Charger automatiquement tous les outils depuis le serveur MCP
      // getTools() charge tous les outils de tous les serveurs configurés
      const tools = await this.mcpClient.getTools();
      
      console.log(`[MCP-CLIENT] ✅ ${tools.length} outils chargés depuis le serveur MCP`);
      console.log(`[MCP-CLIENT] 📥 Response payload (tools):`, JSON.stringify(
        tools.map(tool => ({
          name: tool.name,
          description: tool.description,
          schema: tool.schema,
        })),
        null,
        2
      ));
      tools.forEach((tool) => {
        console.log(`[MCP-CLIENT]   📦 ${tool.name}: ${tool.description}`);
      });

      // Créer le prompt système pour l'agent
      const systemPrompt = `Tu es un assistant intelligent qui peut utiliser des outils pour répondre aux questions de l'utilisateur.

Outils disponibles:
${tools.map((tool) => `- ${tool.name}: ${tool.description}`).join("\n")}

Utilise les outils quand c'est nécessaire pour répondre aux questions de l'utilisateur.`;

      console.log("[LANGCHAIN-AGENT] 🔄 Création de l'agent avec les outils MCP...");
      console.log("[LANGCHAIN-AGENT] 📤 Request payload (createAgent):", JSON.stringify({
        model: config.openai.model,
        toolsCount: tools.length,
        systemPromptLength: systemPrompt.length,
      }, null, 2));
      
      // Créer l'agent avec la nouvelle API de langchain 1.0.0
      this.agent = createAgent({
        model: this.model,
        tools,
        systemPrompt,
      });

      console.log(`[LANGCHAIN-AGENT] ✅ Agent initialisé avec ${tools.length} outils MCP`);
      console.log(`[LANGCHAIN-AGENT] 📥 Response payload (agent created):`, JSON.stringify({
        agentType: this.agent.constructor.name,
        toolsCount: tools.length,
      }, null, 2));
    } catch (error) {
      console.error("[ERROR] ❌ Erreur lors de l'initialisation:", error);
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
      console.log(`[USER] 📥 Question reçue: "${question}"`);
      console.log(`[LANGCHAIN-AGENT] 🔄 Invocation de l'agent avec le message utilisateur...`);
      
      const requestPayload = {
        messages: [{
          type: "human",
          content: question,
        }],
      };
      console.log(`[LANGCHAIN-AGENT] 📤 Request payload (invoke):`, JSON.stringify(requestPayload, null, 2));
      
      const startTime = Date.now();
      const result = await this.agent.invoke({
        messages: [new HumanMessage(question)],
      });
      const duration = Date.now() - startTime;
      
      console.log(`[LANGCHAIN-AGENT] 📥 Response payload (invoke):`, JSON.stringify({
        messagesCount: result.messages.length,
        messages: result.messages.map((msg, idx) => ({
          index: idx + 1,
          type: msg.getType(),
          content: typeof msg.content === "string" 
            ? msg.content.substring(0, 200) + (msg.content.length > 200 ? "..." : "")
            : "[Complex content]",
          contentLength: typeof msg.content === "string" ? msg.content.length : JSON.stringify(msg.content).length,
        })),
      }, null, 2));

      console.log(`[LANGCHAIN-AGENT] ✅ Agent a terminé en ${duration}ms`);
      console.log(`[LANGCHAIN-AGENT] 📊 Nombre de messages dans la réponse: ${result.messages.length}`);
      
      // Log des messages intermédiaires (outils appelés, etc.)
      result.messages.forEach((msg, index) => {
        const msgType = msg.getType();
        if (msgType === "tool") {
          console.log(`[LANGCHAIN-AGENT]   🔧 Message ${index + 1}: Appel d'outil`);
        } else if (msgType === "ai") {
          console.log(`[LANGCHAIN-AGENT]   🤖 Message ${index + 1}: Réponse AI`);
        } else if (msgType === "human") {
          console.log(`[LANGCHAIN-AGENT]   👤 Message ${index + 1}: Message utilisateur`);
        } else {
          console.log(`[LANGCHAIN-AGENT]   📨 Message ${index + 1}: ${msgType}`);
        }
      });

      // Extraire le dernier message de la réponse
      const lastMessage = result.messages[result.messages.length - 1];
      const response = typeof lastMessage.content === "string" 
        ? lastMessage.content 
        : JSON.stringify(lastMessage.content);
      
      console.log(`[LANGCHAIN-AGENT] 📤 Réponse finale extraite (${response.length} caractères)`);
      
      return response;
    } catch (error: any) {
      console.error(`[ERROR] ❌ Erreur lors de l'appel à l'agent: ${error.message}`);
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

