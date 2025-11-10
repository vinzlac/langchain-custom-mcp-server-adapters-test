import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import axios from "axios";
import { config } from "./config.js";

/**
 * Serveur MCP qui expose les outils search et weather
 * Ce serveur peut être utilisé par n'importe quel client MCP
 */
export async function createMCPServer() {
  const server = new Server(
    {
      name: "search-weather-mcp-server",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  // Liste des outils disponibles
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        {
          name: "search",
          description:
            "Recherche des informations sur le web en utilisant Brave Search API",
          inputSchema: {
            type: "object",
            properties: {
              query: {
                type: "string",
                description: "La requête de recherche",
              },
            },
            required: ["query"],
          },
        },
        {
          name: "weather",
          description:
            "Obtient la météo actuelle et les prévisions pour une ville donnée",
          inputSchema: {
            type: "object",
            properties: {
              city: {
                type: "string",
                description: "Le nom de la ville ou le code postal",
              },
            },
            required: ["city"],
          },
        },
      ],
    };
  });

  // Gestion des appels d'outils
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      switch (name) {
        case "search": {
          const query = args?.query as string;
          if (!query) {
            throw new Error("Query parameter is required");
          }

          const response = await axios.get(
            "https://api.search.brave.com/res/v1/web/search",
            {
              params: {
                q: query,
                count: 5,
              },
              headers: {
                "X-Subscription-Token": config.brave.apiKey,
              },
            }
          );

          const results = response.data.web?.results || [];
          const formattedResults = results
            .map(
              (result: any) =>
                `**${result.title}**\n${result.description}\n${result.url}`
            )
            .join("\n\n");

          return {
            content: [
              {
                type: "text",
                text: formattedResults || "Aucun résultat trouvé",
              },
            ],
          };
        }

        case "weather": {
          const city = args?.city as string;
          if (!city) {
            throw new Error("City parameter is required");
          }

          // Obtenir les coordonnées de la ville
          const geoResponse = await axios.get(
            "http://api.openweathermap.org/geo/1.0/direct",
            {
              params: {
                q: city,
                limit: 1,
                appid: config.openweather.apiKey,
              },
            }
          );

          if (!geoResponse.data || geoResponse.data.length === 0) {
            throw new Error(`Ville "${city}" non trouvée`);
          }

          const { lat, lon } = geoResponse.data[0];

          // Obtenir la météo actuelle et les prévisions
          const weatherResponse = await axios.get(
            "https://api.openweathermap.org/data/2.5/forecast",
            {
              params: {
                lat,
                lon,
                appid: config.openweather.apiKey,
                units: "metric",
                lang: "fr",
              },
            }
          );

          const current = weatherResponse.data.list[0];
          const forecasts = weatherResponse.data.list.slice(1, 9);

          const weatherText = `**Météo actuelle à ${weatherResponse.data.city.name}**

🌡️ Température: ${current.main.temp}°C (ressentie: ${current.main.feels_like}°C)
☁️ Conditions: ${current.weather[0].description}
💧 Humidité: ${current.main.humidity}%
📊 Pression: ${current.main.pressure} hPa
💨 Vent: ${current.wind.speed} m/s ${current.wind.deg}°

**Prévisions (prochaines 24h):**
${forecasts
  .map(
    (f: any) =>
      `- ${new Date(f.dt * 1000).toLocaleString("fr-FR", {
        weekday: "short",
        hour: "2-digit",
      })}: ${f.main.temp}°C, ${f.weather[0].description}`
  )
  .join("\n")}`;

          return {
            content: [
              {
                type: "text",
                text: weatherText,
              },
            ],
          };
        }

        default:
          throw new Error(`Unknown tool: ${name}`);
      }
    } catch (error: any) {
      return {
        content: [
          {
            type: "text",
            text: `Erreur lors de l'exécution de l'outil ${name}: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  });

  return server;
}

/**
 * Lance le serveur MCP en mode stdio
 */
export async function runMCPServer() {
  const server = await createMCPServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("MCP Server running on stdio");
}

