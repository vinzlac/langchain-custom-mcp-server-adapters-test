import * as readline from "readline";
import { LangChainMCPClient } from "./client.js";
import "./config.js"; // Charge les variables d'environnement

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

async function main() {
  console.log("🚀 Initialisation du client LangChain avec MCP...\n");

  const client = new LangChainMCPClient();

  try {
    await client.initialize();

    console.log("\n✅ Prêt ! Posez vos questions (tapez 'exit' ou 'quit' pour quitter)\n");

    const askQuestion = () => {
      rl.question("> ", async (input) => {
        const question = input.trim();

        if (question.toLowerCase() === "exit" || question.toLowerCase() === "quit") {
          console.log("\n👋 Au revoir !");
          await client.cleanup();
          rl.close();
          process.exit(0);
        }

        if (!question) {
          askQuestion();
          return;
        }

        console.log("\n🤔 Traitement en cours...\n");
        console.log("─".repeat(60));

        try {
          const response = await client.ask(question);
          
          console.log("─".repeat(60));
          console.log("\n💬 Réponse:");
          console.log(response);
          console.log("\n");
        } catch (error: any) {
          console.log("─".repeat(60));
          console.error("\n❌ Erreur:", error.message);
        }

        askQuestion();
      });
    };

    askQuestion();
  } catch (error: any) {
    console.error("❌ Erreur lors de l'initialisation:", error.message);
    process.exit(1);
  }
}

main();

