/**
 * Point d'entrée pour lancer le serveur MCP en mode stdio
 * Ce fichier est utilisé par le client MCP pour lancer le serveur en sous-processus
 */
import { runMCPServer } from "./mcpServer.js";

runMCPServer().catch((error) => {
  console.error("Erreur lors du lancement du serveur MCP:", error);
  process.exit(1);
});

