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
  server.setRequestHandler(ListToolsRequestSchema, async (request) => {
    console.error("[MCP-SERVER] 📥 Requête ListTools reçue");
    console.error("[MCP-SERVER] 📤 Request payload:", JSON.stringify({
      method: "tools/list",
      params: request.params,
    }, null, 2));
    
    const tools = [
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
    ];
    const response = { tools };
    console.error(`[MCP-SERVER] 📤 Réponse ListTools: ${tools.length} outils disponibles`);
    console.error("[MCP-SERVER] 📥 Response payload:", JSON.stringify({
      tools: tools.map(tool => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
      })),
    }, null, 2));
    return response;
  });

  // Gestion des appels d'outils
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    
    console.error(`[MCP-SERVER] 📥 Appel d'outil reçu: "${name}"`);
    console.error("[MCP-SERVER] 📤 Request payload:", JSON.stringify({
      method: "tools/call",
      params: request.params,
    }, null, 2));
    
    const startTime = Date.now();

    try {
      switch (name) {
        case "search": {
          const query = args?.query as string;
          if (!query) {
            throw new Error("Query parameter is required");
          }

          console.error(`[TOOL:search] 🔍 Recherche Brave Search pour: "${query}"`);
          
          const apiRequest = {
            url: "https://api.search.brave.com/res/v1/web/search",
            params: {
              q: query,
              count: 5,
            },
          };
          console.error(`[TOOL:search] 📤 API Request payload:`, JSON.stringify(apiRequest, null, 2));
          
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
          console.error(`[TOOL:search] ✅ ${results.length} résultats trouvés`);
          console.error(`[TOOL:search] 📥 API Response payload:`, JSON.stringify({
            resultsCount: results.length,
            results: results.map((r: any) => ({
              title: r.title,
              description: r.description?.substring(0, 100) + "...",
              url: r.url,
            })),
          }, null, 2));
          
          const formattedResults = results
            .map(
              (result: any) =>
                `**${result.title}**\n${result.description}\n${result.url}`
            )
            .join("\n\n");

          const duration = Date.now() - startTime;
          console.error(`[TOOL:search] ⏱️  Temps d'exécution: ${duration}ms`);
          
          const mcpResponse = {
            content: [
              {
                type: "text",
                text: formattedResults || "Aucun résultat trouvé",
              },
            ],
          };
          console.error(`[MCP-SERVER] 📤 Réponse search envoyée (${formattedResults.length} caractères)`);
          console.error("[MCP-SERVER] 📥 Response payload:", JSON.stringify({
            content: [{
              type: mcpResponse.content[0].type,
              textLength: mcpResponse.content[0].text.length,
              textPreview: mcpResponse.content[0].text.substring(0, 200) + "...",
            }],
          }, null, 2));

          return mcpResponse;
        }

        case "weather": {
          const city = args?.city as string;
          if (!city) {
            throw new Error("City parameter is required");
          }

          console.error(`[TOOL:weather] 🌤️  Recherche météo pour: "${city}"`);

          // Obtenir les coordonnées de la ville
          console.error(`[TOOL:weather] 🔄 Appel API OpenWeatherMap (géocodage)...`);
          const geoApiRequest = {
            url: "http://api.openweathermap.org/geo/1.0/direct",
            params: {
              q: city,
              limit: 1,
            },
          };
          console.error(`[TOOL:weather] 📤 API Request payload (geo):`, JSON.stringify(geoApiRequest, null, 2));
          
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
          console.error(`[TOOL:weather] 📍 Coordonnées trouvées: lat=${lat}, lon=${lon}`);
          console.error(`[TOOL:weather] 📥 API Response payload (geo):`, JSON.stringify({
            city: geoResponse.data[0].name,
            country: geoResponse.data[0].country,
            lat,
            lon,
          }, null, 2));

          // Obtenir la météo actuelle et les prévisions
          console.error(`[TOOL:weather] 🔄 Appel API OpenWeatherMap (météo)...`);
          const weatherApiRequest = {
            url: "https://api.openweathermap.org/data/2.5/forecast",
            params: {
              lat,
              lon,
              units: "metric",
              lang: "fr",
            },
          };
          console.error(`[TOOL:weather] 📤 API Request payload (weather):`, JSON.stringify(weatherApiRequest, null, 2));
          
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
          
          console.error(`[TOOL:weather] 📥 API Response payload (weather):`, JSON.stringify({
            city: weatherResponse.data.city.name,
            forecastsCount: weatherResponse.data.list.length,
            currentTemp: weatherResponse.data.list[0]?.main?.temp,
            currentCondition: weatherResponse.data.list[0]?.weather[0]?.description,
          }, null, 2));

          const current = weatherResponse.data.list[0];
          const forecasts = weatherResponse.data.list.slice(1, 9);
          
          console.error(`[TOOL:weather] ✅ Météo récupérée pour ${weatherResponse.data.city.name}`);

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

          const duration = Date.now() - startTime;
          console.error(`[TOOL:weather] ⏱️  Temps d'exécution: ${duration}ms`);
          
          const mcpResponse = {
            content: [
              {
                type: "text",
                text: weatherText,
              },
            ],
          };
          console.error(`[MCP-SERVER] 📤 Réponse weather envoyée (${weatherText.length} caractères)`);
          console.error("[MCP-SERVER] 📥 Response payload:", JSON.stringify({
            content: [{
              type: mcpResponse.content[0].type,
              textLength: mcpResponse.content[0].text.length,
              textPreview: mcpResponse.content[0].text.substring(0, 200) + "...",
            }],
          }, null, 2));

          return mcpResponse;
        }

        default:
          throw new Error(`Unknown tool: ${name}`);
      }
    } catch (error: any) {
      const duration = Date.now() - startTime;
      console.error(`[TOOL:${name}] ❌ Erreur après ${duration}ms: ${error.message}`);
      
      const errorResponse = {
        content: [
          {
            type: "text",
            text: `Erreur lors de l'exécution de l'outil ${name}: ${error.message}`,
          },
        ],
        isError: true,
      };
      console.error(`[MCP-SERVER] 📤 Réponse d'erreur envoyée pour ${name}`);
      console.error("[MCP-SERVER] 📥 Response payload (error):", JSON.stringify({
        isError: errorResponse.isError,
        content: errorResponse.content,
      }, null, 2));
      
      return errorResponse;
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

