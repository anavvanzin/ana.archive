import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "10mb" }));

  // API health check
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Server-side Gemini API Proxy
  app.post("/api/gemini/generate", async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error: "GEMINI_API_KEY is not configured on server",
        });
      }

      const {
        model,
        contents,
        systemInstruction,
        useSearchGrounding,
        thinkingLevel,
        responseMimeType,
        responseSchema,
        config: customConfig,
      } = req.body;

      const ai = new GoogleGenAI({ apiKey });

      // Model selection logic:
      // Use gemini-3.5-flash for Search Grounding (with googleSearch tool)
      // Use gemini-3.8-flash for general and deep thinking tasks
      let selectedModel = "gemini-3.8-flash";
      if (useSearchGrounding || model === "gemini-3.5-flash") {
        selectedModel = "gemini-3.5-flash";
      } else if (model === "gemini-3.1-pro-preview" || model === "gemini-3-flash-preview") {
        selectedModel = "gemini-3.8-flash";
      } else if (model) {
        selectedModel = model;
      }

      const callConfig: any = { ...(customConfig || {}) };

      if (systemInstruction) {
        callConfig.systemInstruction = systemInstruction;
      }

      if (responseMimeType) {
        callConfig.responseMimeType = responseMimeType;
      }

      if (responseSchema) {
        callConfig.responseSchema = responseSchema;
      }

      if (useSearchGrounding) {
        callConfig.tools = [{ googleSearch: {} }];
      }

      if (thinkingLevel && !useSearchGrounding) {
        if (thinkingLevel === "HIGH") {
          callConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
        } else if (thinkingLevel === "LOW") {
          callConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        } else if (thinkingLevel === "MINIMAL") {
          callConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
        }
      }

      const response = await ai.models.generateContent({
        model: selectedModel,
        contents,
        config: callConfig,
      });

      const text = response.text || "";

      // Extract grounding sources if available
      const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      const webSources = (groundingChunks || [])
        .map((chunk: any) => chunk.web)
        .filter((web: any) => web && web.uri)
        .map((web: any) => ({
          title: web.title || web.uri,
          uri: web.uri,
        }));

      return res.json({
        text,
        modelUsed: selectedModel,
        sources: webSources,
      });
    } catch (error: any) {
      console.error("Server Gemini API error:", error);
      return res.status(500).json({
        error: error?.message || "Failed to generate content with Gemini",
      });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
