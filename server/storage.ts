import { type User, type InsertUser, type PlayerSession, type InsertPlayerSession, users, playerSessions } from "@shared/schema";
import { db } from "./db";
import { desc, eq } from "drizzle-orm";

const ANIMALS = [
  "Cheetah", "Lion", "Tiger", "Panther", "Wolf", "Fox", "Bear", "Eagle", "Hawk", "Falcon",
  "Dragon", "Phoenix", "Cobra", "Viper", "Shark", "Dolphin", "Orca", "Raven", "Owl", "Jaguar",
  "Leopard", "Lynx", "Puma", "Gazelle", "Stallion", "Mustang", "Rhino", "Bison", "Moose", "Elk"
];

const COLORS = [
  "Pink", "Crimson", "Scarlet", "Ruby", "Coral", "Tangerine", "Amber", "Gold", "Lemon", "Lime",
  "Emerald", "Jade", "Teal", "Cyan", "Azure", "Cobalt", "Sapphire", "Indigo", "Violet", "Lavender",
  "Magenta", "Fuchsia", "Silver", "Platinum", "Bronze", "Copper", "Onyx", "Pearl", "Ivory", "Neon"
];

function generateRandomAnimalName(): { color: string; animal: string } {
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  const animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
  return { color, animal };
}

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  createPlayerSession(session: Omit<InsertPlayerSession, 'animalName' | 'animalColor'>): Promise<PlayerSession>;
  getPlayerSessions(): Promise<PlayerSession[]>;
  getTopScores(limit?: number): Promise<PlayerSession[]>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async createPlayerSession(session: Omit<InsertPlayerSession, 'animalName' | 'animalColor'>): Promise<PlayerSession> {
    const { color, animal } = generateRandomAnimalName();
    const [playerSession] = await db.insert(playerSessions).values({
      ...session,
      animalName: animal,
      animalColor: color,
    }).returning();
    return playerSession;
  }

  async getPlayerSessions(): Promise<PlayerSession[]> {
    return db.select().from(playerSessions).orderBy(desc(playerSessions.createdAt));
  }

  async getTopScores(limit: number = 10): Promise<PlayerSession[]> {
    return db.select().from(playerSessions).orderBy(desc(playerSessions.icpsCaptured)).limit(limit);
  }
}

export const storage = new DatabaseStorage();
