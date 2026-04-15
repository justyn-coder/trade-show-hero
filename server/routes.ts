import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertPlayerSessionSchema } from "@shared/schema";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Save player session with score
  app.post("/api/player-sessions", async (req, res) => {
    try {
      const body = req.body;
      
      // Validate the incoming data (without animalName and animalColor which are generated)
      const sessionData = {
        companyLocation: body.companyLocation,
        tradeShowsPerYear: body.tradeShowsPerYear,
        levelPlayed: body.levelPlayed,
        icpsCaptured: body.icpsCaptured,
        nonIcpsCaptured: body.nonIcpsCaptured,
      };

      const session = await storage.createPlayerSession(sessionData);
      res.json(session);
    } catch (error) {
      console.error("Error creating player session:", error);
      res.status(500).json({ error: "Failed to save player session" });
    }
  });

  // Get all player sessions (for admin)
  app.get("/api/player-sessions", async (_req, res) => {
    try {
      const sessions = await storage.getPlayerSessions();
      res.json(sessions);
    } catch (error) {
      console.error("Error fetching player sessions:", error);
      res.status(500).json({ error: "Failed to fetch player sessions" });
    }
  });

  // Get top scores for leaderboard
  app.get("/api/leaderboard", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 10;
      const topScores = await storage.getTopScores(limit);
      res.json(topScores);
    } catch (error) {
      console.error("Error fetching leaderboard:", error);
      res.status(500).json({ error: "Failed to fetch leaderboard" });
    }
  });

  return httpServer;
}
