import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// Player sessions for Trade Show Hero game
export const playerSessions = pgTable("player_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  animalName: text("animal_name").notNull(),
  animalColor: text("animal_color").notNull(),
  companyLocation: text("company_location").notNull(),
  tradeShowsPerYear: integer("trade_shows_per_year").notNull(),
  levelPlayed: integer("level_played").notNull(),
  icpsCaptured: integer("icps_captured").notNull().default(0),
  nonIcpsCaptured: integer("non_icps_captured").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertPlayerSessionSchema = createInsertSchema(playerSessions).omit({
  id: true,
  createdAt: true,
});

export type InsertPlayerSession = z.infer<typeof insertPlayerSessionSchema>;
export type PlayerSession = typeof playerSessions.$inferSelect;
