import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  MouseEvent,
} from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { PlayerSession } from "@shared/schema";

// Floor background image (imported via @assets alias for proper bundling)
import floorBg from "@assets/Gemini_Generated_Image_2b313a2b313a2b31_1767386655624.png";
import splashBg from "@assets/Gemini_Generated_Image_jo5l4fjo5l4fjo5l_1767386324448.png";
import gameLogo from "@assets/Trade_Show_Hero_logo_1767387262799.png";
import bestInShowWordmark from "@assets/bestinshow-logo_1767459196700.png";
import bestInShowWordmarkButton from "@assets/bestinshow-logo_1767471143951.png";
import gameFloorScreenshot from "@assets/Screenshot_2026-01-03_at_3.02.31_PM_1767470553445.png";
import tradeShowFloorClean from "@assets/Gemini_Generated_Image_2b313a2b313a2b31_1767386655624_1767471366436.png";

// Polyfill for roundRect on older browsers (Safari < 16, older iOS)
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function(
    x: number, 
    y: number, 
    width: number, 
    height: number, 
    radii?: number | number[]
  ) {
    const r = typeof radii === 'number' ? radii : (Array.isArray(radii) ? radii[0] : 0);
    const radius = Math.min(r, width / 2, height / 2);
    this.moveTo(x + radius, y);
    this.lineTo(x + width - radius, y);
    this.arcTo(x + width, y, x + width, y + radius, radius);
    this.lineTo(x + width, y + height - radius);
    this.arcTo(x + width, y + height, x + width - radius, y + height, radius);
    this.lineTo(x + radius, y + height);
    this.arcTo(x, y + height, x, y + height - radius, radius);
    this.lineTo(x, y + radius);
    this.arcTo(x, y, x + radius, y, radius);
    this.closePath();
    return this;
  };
}

/** ---- ADMIN CONFIG INTERFACE ---- **/

interface GameConfig {
  levels: {
    1: { flashMs: number; hiddenMinMs: number; hiddenMaxMs: number; roundSeconds: number };
    2: { flashMs: number; hiddenMinMs: number; hiddenMaxMs: number; roundSeconds: number };
    3: { flashMs: number; hiddenMinMs: number; hiddenMaxMs: number; roundSeconds: number };
  };
  avatarCount: number;
  icpLabels: string[];
  nonIcpLabels: string[];
  currency: string;
  showCost: number;
}

const DEFAULT_CONFIG: GameConfig = {
  levels: {
    1: { flashMs: 250, hiddenMinMs: 1400, hiddenMaxMs: 2600, roundSeconds: 20 },
    2: { flashMs: 550, hiddenMinMs: 1200, hiddenMaxMs: 2200, roundSeconds: 20 },
    3: { flashMs: 900, hiddenMinMs: 1000, hiddenMaxMs: 2000, roundSeconds: 20 },
  },
  avatarCount: 42,
  icpLabels: [
    "Grower – 800 acres",
    "Vineyard manager – 300 acres",
    "Head of farming – 4 ranch portfolio",
    "Ops lead – 500 acres",
    "Co-op board member",
  ],
  nonIcpLabels: [
    "Student – just looking",
    "Media – writing a piece",
    "Vendor – selling sensors",
    "Consultant – no acres",
    "Investor – curious",
    "Supplier rep",
    "Friend of team",
  ],
  currency: "USD",
  showCost: 15000,
};

/** ---- GAME CONFIG ---- **/

type LevelId = 1 | 2 | 3;

interface LevelConfig {
  id: LevelId;
  name: string;
  tagline: string;
  description: string;
  flashMs: number; // how long labels stay visible
  hiddenMinMs: number;
  hiddenMaxMs: number;
  roundSeconds: number;
}

const LEVELS: Record<LevelId, LevelConfig> = {
  1: {
    id: 1,
    name: "Show up hungry",
    tagline: "Hope & handshakes.",
    description:
      "Good booth, full team, one ‘come see us’ LinkedIn post. Not much prep.",
    flashMs: 250,
    hiddenMinMs: 1400,
    hiddenMaxMs: 2600,
    roundSeconds: 20,
  },
  2: {
    id: 2,
    name: "Show up with a plan",
    tagline: "Swag & a shortlist.",
    description:
      "You’ve got a basic target list and at least one pre-show email.",
    flashMs: 550,
    hiddenMinMs: 1200,
    hiddenMaxMs: 2200,
    roundSeconds: 20,
  },
  3: {
    id: 3,
    name: "Show up with a system",
    tagline: "Primed & ready.",
    description:
      "Named ICPs, pre-booked meetings, and real CRM follow-through.",
    flashMs: 900,
    hiddenMinMs: 1000,
    hiddenMaxMs: 2000,
    roundSeconds: 20,
  },
};

// Relative coordinates so this works at any canvas size
const AISLES = [
  { key: "top", y: 0.24 },
  { key: "mid", y: 0.50 },
  { key: "bottom", y: 0.76 },
];

// Where your booth sits, relative to the canvas
const BOOTH_POS = { x: 0.5, y: 0.88 }; // Bottom center of trade show floor

interface Contact {
  id: number;
  x: number; // 0–1
  y: number; // 0–1 (always one of the AISLES, with tiny jitter)
  aisleKey: string;
  vx: number; // px per second, signed
  isICP: boolean;
  label: string; // “Grower – 800 acres”
  persona: string; // “Lisa – Grower”
  acresLabel?: string;
  color: string;
  characterType: "cowboy" | "farmer" | "vc" | "basic";
  labelVisible: boolean;
  nextToggleAt: number; // timestamp in ms
  captured: boolean;
  returning: boolean; // true when being pulled back to booth
  returnProgress: number; // 0-1 for return animation
  startReturnX?: number; // starting X when return begins
  startReturnY?: number; // starting Y when return begins
}

interface Net {
  id: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  progress: number; // 0–1
  durationMs: number;
}

interface Lasso {
  id: number;
  x: number; // normalized 0-1
  y: number;
  progress: number; // 0-1 (starts large, shrinks)
  durationMs: number;
  isICP: boolean;
}

interface Score {
  icps: number;
  nonIcps: number;
  misses: number;
}

/** ---- UTILS ---- **/

function randBetween(min: number, max: number) {
  return min + Math.random() * (max - min);
}

const ICP_LABELS = [
  "Grower – 800 acres",
  "Vineyard manager – 300 acres",
  "Head of farming – 4 ranch portfolio",
  "Ops lead – 500 acres",
  "Co-op board member",
];

const NON_ICP_LABELS = [
  "Student – just looking",
  "Media – writing a piece",
  "Vendor – selling sensors",
  "Consultant – no acres",
  "Investor – curious",
  "Supplier rep",
  "Friend of team",
];

const COLORS = ["#FFC857", "#4ECDC4", "#C792EA", "#FF6B6B"];

type Phase = "splash" | "level-select" | "company-info" | "admin" | "ready" | "playing" | "summary";

interface CompanyInfo {
  location: string;
  tradeShowsPerYear: number;
}

// Hook to detect if viewport is large enough for desktop experience
function useIsDesktop(minWidth = 900, minHeight = 600) {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === "undefined") return true; // SSR fallback
    return window.innerWidth >= minWidth && window.innerHeight >= minHeight;
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    
    const checkSize = () => {
      setIsDesktop(window.innerWidth >= minWidth && window.innerHeight >= minHeight);
    };
    
    checkSize();
    window.addEventListener("resize", checkSize);
    return () => window.removeEventListener("resize", checkSize);
  }, [minWidth, minHeight]);

  return isDesktop;
}

// Small screen overlay component
function SmallScreenOverlay() {
  return (
    <div className="fixed inset-0 z-[9999] bg-[#050816] flex items-center justify-center p-6 overflow-hidden">
      {/* Trade Show Hero logo as faded background */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <img 
          src={gameLogo} 
          alt="" 
          className="w-[150%] max-w-none opacity-10 blur-[2px]"
        />
      </div>
      
      {/* Subtle glow effects */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/3 left-1/4 w-48 h-48 rounded-full bg-cyan-500/20 blur-[80px]" />
        <div className="absolute bottom-1/3 right-1/4 w-48 h-48 rounded-full bg-amber-500/15 blur-[80px]" />
      </div>
      
      <div 
        className="relative max-w-sm w-full bg-gradient-to-b from-[#0a1628]/95 to-[#0d1a2d]/95 border border-cyan-500/40 p-8 shadow-[0_0_60px_rgba(6,182,212,0.2)]"
        style={{ clipPath: 'polygon(16px 0, calc(100% - 16px) 0, 100% 16px, 100% calc(100% - 16px), calc(100% - 16px) 100%, 16px 100%, 0 calc(100% - 16px), 0 16px)' }}
      >
        {/* Top accent line */}
        <div className="absolute top-0 left-6 right-6 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        <div className="absolute bottom-0 left-6 right-6 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        
        <div className="text-center space-y-6">
          {/* Desktop icon */}
          <div className="mx-auto w-16 h-16 rounded-xl bg-cyan-500/10 border border-cyan-500/40 flex items-center justify-center shadow-[0_0_20px_rgba(6,182,212,0.2)]">
            <svg className="w-8 h-8 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          
          {/* Title */}
          <h1 className="text-xl font-semibold text-white">
            Best experienced on a laptop or desktop.
          </h1>
          
          {/* Body text */}
          <p className="text-sm text-slate-400 leading-relaxed">
            Trade Show Hero needs a wider screen so you can actually see the floor.
            Open this link on a laptop or desktop browser to play the game.
          </p>
          
          {/* Divider */}
          <div className="h-px bg-gradient-to-r from-transparent via-slate-600/50 to-transparent" />
          
          {/* BestinShow wordmark button */}
          <a 
            href="https://bestinshow.ag/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-emerald-500/90 hover:bg-emerald-400 transition-colors shadow-[0_0_20px_rgba(16,185,129,0.4)]"
          >
            <span className="text-sm font-medium text-slate-900">Powered by</span>
            <img src={bestInShowWordmarkButton} alt="Best in Show" className="h-4" />
          </a>
        </div>
      </div>
    </div>
  );
}

export default function TradeShowHero() {
  const isDesktop = useIsDesktop();
  const [phase, setPhase] = useState<Phase>("splash");
  const [selectedLevel, setSelectedLevel] = useState<LevelConfig | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [nets, setNets] = useState<Net[]>([]);
  const [lassos, setLassos] = useState<Lasso[]>([]);
  const [score, setScore] = useState<Score>({
    icps: 0,
    nonIcps: 0,
    misses: 0,
  });
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [gameConfig, setGameConfig] = useState<GameConfig>(DEFAULT_CONFIG);
  const [penaltyUntil, setPenaltyUntil] = useState<number>(0); // timestamp when penalty ends
  const [showTimeWaster, setShowTimeWaster] = useState(false);
  const [hasCompletedRound, setHasCompletedRound] = useState<boolean>(() => {
    return localStorage.getItem("tradeShowHero_completedRound") === "true";
  });
  const [postGameStep, setPostGameStep] = useState<0 | 1 | 2>(0); // 0=closed, 1=reflection, 2=pitch
  const [companyInfo, setCompanyInfo] = useState<CompanyInfo>({
    location: "",
    tradeShowsPerYear: 0,
  });
  const [currentSession, setCurrentSession] = useState<PlayerSession | null>(null);

  // Mutation to save player session
  const saveSessionMutation = useMutation({
    mutationFn: async (data: {
      companyLocation: string;
      tradeShowsPerYear: number;
      levelPlayed: number;
      icpsCaptured: number;
      nonIcpsCaptured: number;
    }) => {
      const res = await apiRequest("POST", "/api/player-sessions", data);
      return res.json() as Promise<PlayerSession>;
    },
    onSuccess: (session) => {
      setCurrentSession(session);
      queryClient.invalidateQueries({ queryKey: ["/api/player-sessions"] });
    },
  });

  // Query to get player sessions for admin
  const { data: playerSessions = [] } = useQuery<PlayerSession[]>({
    queryKey: ["/api/player-sessions"],
    enabled: phase === "admin",
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);
  const runningRef = useRef<boolean>(false);
  const contactsRef = useRef<Contact[]>([]);
  const netsRef = useRef<Net[]>([]);
  const lassosRef = useRef<Lasso[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const penaltyUntilRef = useRef<number>(0);
  const selectedLevelRef = useRef<LevelConfig | null>(null);
  const gameConfigRef = useRef<GameConfig>(gameConfig);
  const companyInfoRef = useRef<CompanyInfo>(companyInfo);
  const scoreRef = useRef<{ icps: number; nonIcps: number; misses: number }>(score);
  const sessionSavedRef = useRef<boolean>(false);

  // Keep refs in sync
  useEffect(() => {
    companyInfoRef.current = companyInfo;
  }, [companyInfo]);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  // Save session when game ends
  useEffect(() => {
    if (phase === "summary" && !sessionSavedRef.current && selectedLevel && companyInfo.location) {
      sessionSavedRef.current = true;
      saveSessionMutation.mutate({
        companyLocation: companyInfo.location,
        tradeShowsPerYear: companyInfo.tradeShowsPerYear,
        levelPlayed: selectedLevel.id,
        icpsCaptured: score.icps,
        nonIcpsCaptured: score.nonIcps,
      });
    }
  }, [phase, selectedLevel, companyInfo, score, saveSessionMutation]);

  // Reset session saved flag when starting a new game
  useEffect(() => {
    if (phase === "company-info") {
      sessionSavedRef.current = false;
      setCurrentSession(null);
    }
  }, [phase]);

  // Keep gameConfigRef in sync
  useEffect(() => {
    gameConfigRef.current = gameConfig;
  }, [gameConfig]);

  // Play a pleasant chime sound for ICP captures
  const playIcpSound = useCallback(() => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      }
      const ctx = audioContextRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      
      const now = ctx.currentTime;
      
      // Create a pleasant two-tone chime
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      const gain2 = ctx.createGain();
      
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.value = 880; // A5
      osc2.frequency.value = 1318.5; // E6
      
      gain1.gain.setValueAtTime(0.15, now);
      gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      gain2.gain.setValueAtTime(0.1, now + 0.05);
      gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
      
      osc1.connect(gain1);
      osc2.connect(gain2);
      gain1.connect(ctx.destination);
      gain2.connect(ctx.destination);
      
      osc1.start(now);
      osc2.start(now + 0.05);
      osc1.stop(now + 0.3);
      osc2.stop(now + 0.35);
    } catch {
      // Audio not supported, silently fail
    }
  }, []);

  // Play error buzzer sound for non-ICP captures
  const playErrorSound = useCallback(() => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      }
      const ctx = audioContextRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      
      const now = ctx.currentTime;
      
      // Create a buzzer/error tone
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'square';
      osc.frequency.value = 180; // Low buzzer tone
      
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start(now);
      osc.stop(now + 0.25);
    } catch {
      // Audio not supported, silently fail
    }
  }, []);

  // Play sad trombone sound for end of round
  const playSadTrombone = useCallback(() => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      }
      const ctx = audioContextRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      
      const now = ctx.currentTime;
      
      // Classic "wah wah wah waaah" descending trombone
      const notes = [
        { freq: 311.13, start: 0, dur: 0.25 },     // Eb4
        { freq: 293.66, start: 0.28, dur: 0.25 },  // D4
        { freq: 277.18, start: 0.56, dur: 0.25 },  // C#4
        { freq: 261.63, start: 0.84, dur: 0.5 },   // C4 (longer)
      ];
      
      notes.forEach(({ freq, start, dur }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        
        osc.type = 'triangle'; // Brass-like timbre
        osc.frequency.value = freq;
        
        // Add vibrato for trombone effect
        const vibrato = ctx.createOscillator();
        const vibratoGain = ctx.createGain();
        vibrato.frequency.value = 5;
        vibratoGain.gain.value = 3;
        vibrato.connect(vibratoGain);
        vibratoGain.connect(osc.frequency);
        
        gain.gain.setValueAtTime(0.15, now + start);
        gain.gain.exponentialRampToValueAtTime(0.01, now + start + dur);
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        
        vibrato.start(now + start);
        osc.start(now + start);
        vibrato.stop(now + start + dur + 0.1);
        osc.stop(now + start + dur + 0.1);
      });
    } catch {
      // Audio not supported, silently fail
    }
  }, []);

  // Play sad trombone when post-game modal opens (step 1)
  const sadTrombonePlayedRef = useRef<boolean>(false);
  useEffect(() => {
    if (postGameStep === 1 && !sadTrombonePlayedRef.current) {
      sadTrombonePlayedRef.current = true;
      playSadTrombone();
    }
    if (postGameStep === 0) {
      sadTrombonePlayedRef.current = false;
    }
  }, [postGameStep, playSadTrombone]);

  /** ---- INITIALISE ROUND ---- **/

  // Step 1: Select level and show company info popup
  const selectLevel = useCallback((level: LevelConfig) => {
    setSelectedLevel(level);
    selectedLevelRef.current = level;
    setPhase("company-info");
  }, []);

  // Step 2: After company info, initialize and start the game
  const startLevel = useCallback(() => {
    if (!selectedLevel) return;
    
    const now = performance.now();
    const newContacts: Contact[] = [];

    // Use configurable avatar count
    const total = gameConfig.avatarCount;

    // Use level timing from config
    const levelConfig = gameConfig.levels[selectedLevel.id];

    for (let i = 0; i < total; i++) {
      const aisle = AISLES[i % AISLES.length];
      const isICP = Math.random() < 0.4; // ~40% ICPs
      const baseLabel = isICP
        ? gameConfig.icpLabels[Math.floor(Math.random() * gameConfig.icpLabels.length)]
        : gameConfig.nonIcpLabels[Math.floor(Math.random() * gameConfig.nonIcpLabels.length)];

      const personaName = [
        "Lisa",
        "Chris",
        "Maria",
        "Jake",
        "Emily",
        "John",
        "Anna",
        "Dave",
        "Kate",
        "Ben",
        "Rachel",
        "Tom",
      ][Math.floor(Math.random() * 12)];

      const characterTypes: Array<"cowboy" | "farmer" | "vc" | "basic"> = ["cowboy", "farmer", "vc", "basic"];
      const characterType = characterTypes[Math.floor(Math.random() * characterTypes.length)];
      
      newContacts.push({
        id: i,
        x: randBetween(0.08, 0.92),
        y: aisle.y + randBetween(-0.01, 0.01),
        aisleKey: aisle.key,
        vx: randBetween(35, 70) * (Math.random() < 0.5 ? -1 : 1), // px/sec, set later using canvas width
        isICP,
        label: baseLabel,
        persona: personaName,
        acresLabel: undefined,
        color: COLORS[i % COLORS.length],
        characterType,
        labelVisible: false,
        nextToggleAt:
          now + randBetween(levelConfig.hiddenMinMs, levelConfig.hiddenMaxMs), // labels start hidden
        captured: false,
        returning: false,
        returnProgress: 0,
      });
    }

    setContacts(newContacts);
    contactsRef.current = newContacts;
    setNets([]);
    netsRef.current = [];
    setLassos([]);
    lassosRef.current = [];
    setScore({ icps: 0, nonIcps: 0, misses: 0 });
    setPenaltyUntil(0);
    penaltyUntilRef.current = 0;
    setShowTimeWaster(false);
    setTimeLeft(levelConfig.roundSeconds);
    setPhase("ready"); // Show floor with overlay, wait for "Start Selling"
    runningRef.current = false; // Don't start until they click Start Selling
    lastFrameRef.current = null;
  }, [gameConfig, selectedLevel]);

  const startPlaying = useCallback(() => {
    setPhase("playing");
    runningRef.current = true;
    lastFrameRef.current = null;
  }, []);

  /** ---- MAIN ANIMATION LOOP ---- **/

  useEffect(() => {
    if ((phase !== "playing" && phase !== "ready") || !selectedLevel) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * window.devicePixelRatio;
      canvas.height = rect.height * window.devicePixelRatio;
      ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
    };
    resize();

    const onResize = () => resize();
    window.addEventListener("resize", onResize);

    const loop = (timestamp: number) => {
      if (lastFrameRef.current == null) {
        lastFrameRef.current = timestamp;
      }
      const dt = (timestamp - lastFrameRef.current) / 1000; // seconds
      lastFrameRef.current = timestamp;

      const w = canvas.width / window.devicePixelRatio;
      const h = canvas.height / window.devicePixelRatio;
      const level = selectedLevelRef.current;

      // Only update game state when actually playing
      if (runningRef.current) {
        // Update timer
        setTimeLeft((prev) => {
          const next = Math.max(0, prev - dt);
          if (next <= 0 && runningRef.current) {
            runningRef.current = false;
            setPhase("summary");
            setPostGameStep(1);
            setHasCompletedRound(true);
            localStorage.setItem("tradeShowHero_completedRound", "true");
          }
          return next;
        });

        // Update contacts + flashing
        const now = performance.now();
      
        const updatedContacts = contactsRef.current.map((c) => {
          if (c.captured) return c;
          
          // Handle returning contacts - animate them back to booth
          if (c.returning) {
            const newProgress = Math.min(1, c.returnProgress + dt * 2.5); // ~400ms to return
            
            if (newProgress >= 1) {
              // Arrived at booth - mark as captured
              return { ...c, captured: true, returning: false, returnProgress: 1 };
            }
            
            // Lerp position toward booth
            const startX = c.startReturnX ?? c.x;
            const startY = c.startReturnY ?? c.y;
            const newX = startX + (BOOTH_POS.x - startX) * newProgress;
            const newY = startY + (BOOTH_POS.y - startY) * newProgress;
            
            return { ...c, x: newX, y: newY, returnProgress: newProgress };
          }

          let xPx = c.x * w;
          xPx += c.vx * dt;

          const leftPx = w * 0.06;
          const rightPx = w * 0.94;

          if (xPx < leftPx) {
            xPx = leftPx;
            c.vx = Math.abs(c.vx);
          } else if (xPx > rightPx) {
            xPx = rightPx;
            c.vx = -Math.abs(c.vx);
          }

          const newX = xPx / w;

          let labelVisible = c.labelVisible;
          let nextToggleAt = c.nextToggleAt;

          if (now >= c.nextToggleAt && level) {
            // toggle visibility using gameConfig values
            const levelTiming = gameConfigRef.current.levels[level.id];
            labelVisible = !labelVisible;
            nextToggleAt =
              now +
              (labelVisible
                ? levelTiming.flashMs
                : randBetween(levelTiming.hiddenMinMs, levelTiming.hiddenMaxMs));
          }

          return {
            ...c,
            x: newX,
            labelVisible,
            nextToggleAt,
          };
        });
        
        contactsRef.current = updatedContacts;
        setContacts(updatedContacts);

        // Update nets
        const updatedNets = netsRef.current
          .map((net) => ({
            ...net,
            progress: Math.min(1, net.progress + (dt * 1000) / net.durationMs),
          }))
          .filter((n) => n.progress < 1);
        
        netsRef.current = updatedNets;
        setNets(updatedNets);

        // Update lassos
        const updatedLassos = lassosRef.current
          .map((lasso) => ({
            ...lasso,
            progress: Math.min(1, lasso.progress + (dt * 1000) / lasso.durationMs),
          }))
          .filter((l) => l.progress < 1);
        
        lassosRef.current = updatedLassos;
        setLassos(updatedLassos);
      }

      // Draw (always, even during "ready" phase)
      ctx.clearRect(0, 0, w, h);

      const paddingX = w * 0.04;

      // Draw booth highlight
      const boothX = BOOTH_POS.x * w;
      const boothY = BOOTH_POS.y * h;

      ctx.save();
      ctx.beginPath();
      ctx.arc(boothX, boothY, 26, 0, Math.PI * 2);
      const grd = ctx.createRadialGradient(
        boothX,
        boothY,
        0,
        boothX,
        boothY,
        60
      );
      grd.addColorStop(0, "rgba(255, 215, 128, 0.95)");
      grd.addColorStop(1, "rgba(255, 215, 128, 0)");
      ctx.fillStyle = grd;
      ctx.fill();
      ctx.restore();

      // Draw contacts (use ref for latest state)
      contactsRef.current.forEach((c) => {
        if (c.captured) return;
        const x = c.x * w;
        const y = c.y * h;

        // Draw human silhouette instead of circle
        ctx.save();
        
        // Scale down returning contacts as they approach booth
        if (c.returning) {
          const scale = 1 - c.returnProgress * 0.7; // Shrink to 30% size
          ctx.translate(x, y);
          ctx.scale(scale, scale);
          ctx.translate(-x, -y);
          ctx.globalAlpha = 1 - c.returnProgress * 0.3; // Slight fade
        }
        
        ctx.shadowColor = "rgba(0,0,0,0.5)";
        ctx.shadowBlur = 4;
        ctx.fillStyle = c.color;
        
        // Head (circle)
        ctx.beginPath();
        ctx.arc(x, y - 12, 6, 0, Math.PI * 2);
        ctx.fill();
        
        // Body (rounded rectangle/pill shape)
        ctx.beginPath();
        ctx.roundRect(x - 5, y - 5, 10, 14, 3);
        ctx.fill();
        
        // Arms (small lines)
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x - 8, y);
        ctx.lineTo(x - 5, y + 2);
        ctx.moveTo(x + 8, y);
        ctx.lineTo(x + 5, y + 2);
        ctx.stroke();
        
        // Character type accessories
        ctx.shadowBlur = 0;
        if (c.characterType === "cowboy") {
          // Cowboy hat
          ctx.fillStyle = "#8B4513";
          ctx.beginPath();
          ctx.ellipse(x, y - 18, 10, 3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.roundRect(x - 5, y - 24, 10, 6, 2);
          ctx.fill();
        } else if (c.characterType === "farmer") {
          // Farmer cap + overalls straps
          ctx.fillStyle = "#228B22";
          ctx.beginPath();
          ctx.arc(x, y - 18, 5, Math.PI, 0);
          ctx.fill();
          ctx.beginPath();
          ctx.roundRect(x - 6, y - 19, 12, 3, 1);
          ctx.fill();
          // Overalls straps
          ctx.strokeStyle = "#1E90FF";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x - 3, y - 5);
          ctx.lineTo(x - 4, y + 4);
          ctx.moveTo(x + 3, y - 5);
          ctx.lineTo(x + 4, y + 4);
          ctx.stroke();
        } else if (c.characterType === "vc") {
          // Suit tie
          ctx.fillStyle = "#DC143C";
          ctx.beginPath();
          ctx.moveTo(x, y - 4);
          ctx.lineTo(x - 2, y + 2);
          ctx.lineTo(x, y + 6);
          ctx.lineTo(x + 2, y + 2);
          ctx.closePath();
          ctx.fill();
          // Collar points
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath();
          ctx.moveTo(x - 3, y - 5);
          ctx.lineTo(x - 5, y - 2);
          ctx.lineTo(x - 2, y - 2);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(x + 3, y - 5);
          ctx.lineTo(x + 5, y - 2);
          ctx.lineTo(x + 2, y - 2);
          ctx.closePath();
          ctx.fill();
        }
        
        ctx.restore();

        // Flashing stacked label
        if (c.labelVisible) {
          ctx.save();
          
          // Parse label to extract customer type and details
          const labelParts = c.label.split(" – ");
          const typeLine = labelParts[0] || c.label;
          const detailLine = labelParts[1] || "";
          
          const lineHeight = 16;
          const padding = 10;
          const boxWidth = 150;
          const boxHeight = detailLine ? lineHeight * 2 + padding * 2 : lineHeight + padding * 2;
          const boxX = x - boxWidth / 2;
          const boxY = y - 32 - boxHeight;

          // Box background
          ctx.fillStyle = "rgba(6, 17, 34, 0.92)";
          ctx.strokeStyle = c.isICP ? "rgba(77, 230, 192, 0.6)" : "rgba(255,255,255,0.25)";
          ctx.lineWidth = c.isICP ? 2 : 1;
          ctx.beginPath();
          ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 8);
          ctx.fill();
          ctx.stroke();

          // Customer type (bold, prominent)
          ctx.fillStyle = c.isICP ? "#4de6c0" : "#f5c86a";
          ctx.font = "bold 13px system-ui, -apple-system, sans-serif";
          ctx.textBaseline = "top";
          ctx.textAlign = "center";
          ctx.fillText(typeLine, x, boxY + padding);
          
          // Details (larger, clearer)
          if (detailLine) {
            ctx.fillStyle = "rgba(255,255,255,0.8)";
            ctx.font = "12px system-ui, -apple-system, sans-serif";
            ctx.fillText(detailLine, x, boxY + padding + lineHeight);
          }
          
          ctx.restore();
        }
      });

      // Draw nets
      netsRef.current.forEach((net) => {
        const sx = net.startX * w;
        const sy = net.startY * h;
        const ex = net.endX * w;
        const ey = net.endY * h;

        const px = sx + (ex - sx) * net.progress;
        const py = sy + (ey - sy) * net.progress;

        ctx.save();
        ctx.strokeStyle = "rgba(226, 196, 93, 0.9)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(px, py);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, py, 14 * (1 - net.progress * 0.5), 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255,255,255,0.8)";
        ctx.stroke();
        ctx.restore();
      });

      // Draw lassos (rope capturing animation)
      lassosRef.current.forEach((lasso) => {
        const lx = lasso.x * w;
        const ly = lasso.y * h;
        
        // Lasso shrinks from large radius to small, with rope coil effect
        const maxRadius = 45;
        const minRadius = 8;
        const currentRadius = maxRadius - (maxRadius - minRadius) * lasso.progress;
        const opacity = 1 - lasso.progress * 0.6;
        
        ctx.save();
        
        if (lasso.isICP) {
          // Draw spinning rope coil effect for ICPs
          const coils = 3;
          const rotationOffset = lasso.progress * Math.PI * 4; // Spin as it tightens
          
          ctx.strokeStyle = `rgba(77, 230, 192, ${opacity})`;
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          
          // Draw spiral lasso
          ctx.beginPath();
          for (let i = 0; i <= 60; i++) {
            const angle = (i / 60) * Math.PI * 2 * coils + rotationOffset;
            const radiusAtPoint = currentRadius * (1 - (i / 60) * 0.3);
            const px = lx + Math.cos(angle) * radiusAtPoint;
            const py = ly + Math.sin(angle) * radiusAtPoint;
            if (i === 0) {
              ctx.moveTo(px, py);
            } else {
              ctx.lineTo(px, py);
            }
          }
          ctx.stroke();
          
          // Draw outer ring
          ctx.beginPath();
          ctx.arc(lx, ly, currentRadius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(77, 230, 192, ${opacity * 0.7})`;
          ctx.lineWidth = 2;
          ctx.stroke();
          
          // Add glow effect for ICPs
          ctx.shadowColor = 'rgba(77, 230, 192, 0.6)';
          ctx.shadowBlur = 15;
          ctx.beginPath();
          ctx.arc(lx, ly, currentRadius * 0.5, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(77, 230, 192, ${opacity * 0.5})`;
          ctx.stroke();
        } else {
          // Draw red X for non-ICPs
          const xSize = currentRadius * 0.8;
          
          // Red glow
          ctx.shadowColor = 'rgba(255, 80, 80, 0.8)';
          ctx.shadowBlur = 20;
          
          // Draw the X
          ctx.strokeStyle = `rgba(255, 80, 80, ${opacity})`;
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          
          // First stroke of X
          ctx.beginPath();
          ctx.moveTo(lx - xSize, ly - xSize);
          ctx.lineTo(lx + xSize, ly + xSize);
          ctx.stroke();
          
          // Second stroke of X
          ctx.beginPath();
          ctx.moveTo(lx + xSize, ly - xSize);
          ctx.lineTo(lx - xSize, ly + xSize);
          ctx.stroke();
          
          // Outer circle
          ctx.beginPath();
          ctx.arc(lx, ly, currentRadius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255, 80, 80, ${opacity * 0.5})`;
          ctx.lineWidth = 3;
          ctx.stroke();
        }
        
        ctx.restore();
      });

      animationRef.current = requestAnimationFrame(loop);
    };

    animationRef.current = requestAnimationFrame(loop);

    return () => {
      // Don't reset runningRef here - it's managed by startPlaying/endRound
      if (animationRef.current != null) cancelAnimationFrame(animationRef.current);
      window.removeEventListener("resize", onResize);
    };
  }, [phase, selectedLevel]);

  /** ---- HANDLE CLICKS (CAST NET) ---- **/

  const handleCanvasClick = useCallback(
    (ev: MouseEvent<HTMLCanvasElement>) => {
      if (!selectedLevel || phase !== "playing") return;
      
      // Block clicks during penalty period
      if (Date.now() < penaltyUntilRef.current) return;

      const canvas = canvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      const clickX = ev.clientX - rect.left;
      const clickY = ev.clientY - rect.top;

      const w = rect.width;
      const h = rect.height;

      const normX = clickX / w;
      const normY = clickY / h;

      const boothX = BOOTH_POS.x;
      const boothY = BOOTH_POS.y;

      // Find closest contact within radius
      const radiusNorm = 0.06; // ~= hit radius
      let closest: Contact | null = null;
      let closestDist = Infinity;

      contacts.forEach((c) => {
        if (c.captured || c.returning) return; // Skip captured and already-returning contacts
        const dx = c.x - normX;
        const dy = c.y - normY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < radiusNorm && dist < closestDist) {
          closestDist = dist;
          closest = c;
        }
      });

      // Add a net visual
      setNets((prev) => [
        ...prev,
        {
          id: Date.now(),
          startX: boothX,
          startY: boothY,
          endX: normX,
          endY: normY,
          progress: 0,
          durationMs: 420,
        },
      ]);

      if (!closest) {
        setScore((prev) => ({ ...prev, misses: prev.misses + 1 }));
        return;
      }

      // Start return animation - contact will fly back to booth
      const capturedContact: Contact = closest;
      
      // Add lasso animation at the contact's position
      const newLasso: Lasso = {
        id: Date.now(),
        x: capturedContact.x,
        y: capturedContact.y,
        progress: 0,
        durationMs: capturedContact.isICP ? 400 : 800, // Longer for non-ICP to show X
        isICP: capturedContact.isICP,
      };
      setLassos((prev) => [...prev, newLasso]);
      lassosRef.current = [...lassosRef.current, newLasso];
      
      // Play sounds and handle differently for ICPs vs non-ICPs
      if (capturedContact.isICP) {
        playIcpSound();
        
        // Only ICPs get captured and moved to booth
        setContacts((prev) => {
          const updated = prev.map((c) =>
            c.id === capturedContact.id 
              ? { 
                  ...c, 
                  returning: true, 
                  returnProgress: 0,
                  startReturnX: c.x,
                  startReturnY: c.y,
                  labelVisible: true // Show label during return
                } 
              : c
          );
          contactsRef.current = updated;
          return updated;
        });
        
        setScore((prev) => ({ ...prev, icps: prev.icps + 1 }));
      } else {
        // Non-ICPs trigger penalty but are NOT captured
        playErrorSound();
        // Trigger 3 second penalty
        const penaltyEnd = Date.now() + 3000;
        setPenaltyUntil(penaltyEnd);
        penaltyUntilRef.current = penaltyEnd;
        setShowTimeWaster(true);
        // Hide the popup after 3 seconds
        setTimeout(() => {
          setShowTimeWaster(false);
        }, 3000);
        
        setScore((prev) => ({ ...prev, nonIcps: prev.nonIcps + 1 }));
      }
    },
    [contacts, phase, selectedLevel, playIcpSound, playErrorSound]
  );

  const endRoundEarly = () => {
    runningRef.current = false;
    setPhase("summary");
    setPostGameStep(1);
    setHasCompletedRound(true);
    localStorage.setItem("tradeShowHero_completedRound", "true");
  };
  
  const playAgain = () => {
    setPostGameStep(0);
    setPhase("level-select");
  };
  
  const openBestInShowContact = () => {
    window.open("https://meetings-na3.hubspot.com/justyn-e", "_blank");
  };

  /** ---- RENDER ---- **/

  // Show small screen overlay for mobile/tablet devices
  if (!isDesktop) {
    return <SmallScreenOverlay />;
  }

  // Splash screen - click anywhere to proceed
  if (phase === "splash") {
    return (
      <div 
        className="min-h-screen bg-[#050816] flex items-center justify-center cursor-pointer"
        onClick={() => setPhase("level-select")}
        data-testid="splash-screen"
      >
        <img 
          src={splashBg} 
          alt="Trade Show Hero - Start Mission" 
          className="max-w-full max-h-screen object-contain"
        />
      </div>
    );
  }

  if (phase === "level-select") {
    return (
      <div className="min-h-screen bg-[#050816] text-slate-50 flex items-center justify-center px-4 py-10">
        <div className="max-w-4xl w-full space-y-8">
          <header className="space-y-4">
            <img 
              src={gameLogo} 
              alt="Trade Show Hero" 
              className="h-20 md:h-28 w-auto object-contain"
            />
            <p className="text-slate-300 max-w-xl">
              A quick game that shows how far your current trade show strategy really reaches.
            </p>
          </header>

          <section className="space-y-4">
            <p className="text-sm text-slate-400">
              Which best describes your current trade show preparation?
            </p>
            <div className={`grid gap-4 ${hasCompletedRound ? "md:grid-cols-4" : "md:grid-cols-3"}`}>
              {Object.values(LEVELS).map((lvl) => {
                const tierLabel = lvl.id === 1 ? "Acceptable" : lvl.id === 2 ? "Good" : "Better";
                const tierColor = lvl.id === 1 ? "text-red-400" : lvl.id === 2 ? "text-amber-400" : "text-emerald-400";
                const borderGlow = lvl.id === 1 
                  ? "border-red-500/40 hover:border-red-400/60 hover:shadow-[0_0_20px_rgba(239,68,68,0.3)]" 
                  : lvl.id === 2 
                    ? "border-amber-500/40 hover:border-amber-400/60 hover:shadow-[0_0_20px_rgba(245,158,11,0.3)]"
                    : "border-emerald-500/40 hover:border-emerald-400/60 hover:shadow-[0_0_20px_rgba(16,185,129,0.3)]";
                return (
                  <button
                    key={lvl.id}
                    onClick={() => selectLevel(lvl)}
                    className={`group flex flex-col items-start text-left border px-5 py-5 transition-all bg-gradient-to-b from-[#0a1525] to-[#0d1a2d] ${borderGlow}`}
                    style={{ clipPath: 'polygon(12px 0, calc(100% - 12px) 0, 100% 12px, 100% calc(100% - 12px), calc(100% - 12px) 100%, 12px 100%, 0 calc(100% - 12px), 0 12px)' }}
                    data-testid={`button-level-${lvl.id}`}
                  >
                    <span className={`text-xs uppercase tracking-[0.22em] font-bold ${tierColor}`}>
                      {tierLabel}
                    </span>
                    <div className="mt-2 text-base font-semibold">
                      {lvl.name.toUpperCase()}
                    </div>
                    <div className="mt-1 text-xs text-amber-200/90">
                      {lvl.tagline}
                    </div>
                    <p className="mt-3 text-sm text-slate-300">{lvl.description}</p>
                  </button>
                );
              })}
              
              {/* Ghost "Best in Show" level - only shown after completing a round */}
              {hasCompletedRound && (
                <div
                  className="flex flex-col items-start text-left rounded-2xl border px-4 py-5 bg-emerald-950/20 border-emerald-500/40 opacity-50 cursor-not-allowed pointer-events-none"
                  data-testid="card-ghost-level"
                >
                  <span className="text-xs uppercase tracking-[0.22em] text-emerald-400/80">
                    Best
                  </span>
                  <div className="mt-2">
                    <img src={bestInShowWordmark} alt="Best in Show" className="h-5 w-auto opacity-80" />
                  </div>
                  <div className="mt-1 text-xs text-emerald-300/70">
                    Strategy + Hook Engine + CRM backbone.
                  </div>
                  <p className="mt-3 text-sm text-slate-400/80">
                    Your team just shows up and runs the play.
                  </p>
                  <p className="mt-4 text-[10px] text-slate-500/70 italic">
                    Want this level? Talk to Best in Show after you play.
                  </p>
                </div>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Don&apos;t overthink it. Pick the one that feels closest to what your
              team does today.
            </p>
          </section>

          {/* Hidden admin access - triple-click to reveal */}
          <div className="absolute bottom-2 right-2">
            <button
              onClick={() => setPhase("admin")}
              className="text-[9px] px-2 py-1 text-slate-700 hover:text-slate-500 transition-colors opacity-30 hover:opacity-60"
              data-testid="button-admin"
            >
              ...
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Company info popup - after level selection, before game
  if (phase === "company-info") {
    const canProceed = companyInfo.location !== "" && companyInfo.tradeShowsPerYear > 0;
    return (
      <div className="min-h-screen bg-[#050816] text-slate-50 flex items-center justify-center px-4 py-10">
        <div className="bg-gradient-to-b from-[#0a1628] to-[#0d1a2d] border border-cyan-500/40 p-8 max-w-md w-full shadow-[0_0_50px_rgba(6,182,212,0.2),inset_0_1px_0_rgba(6,182,212,0.1)] relative"
             style={{ clipPath: 'polygon(20px 0, calc(100% - 20px) 0, 100% 20px, 100% calc(100% - 20px), calc(100% - 20px) 100%, 20px 100%, 0 calc(100% - 20px), 0 20px)' }}>
          {/* Corner accents */}
          <div className="absolute top-0 left-5 right-5 h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent" />
          <div className="absolute bottom-0 left-5 right-5 h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent" />
          
          <div className="text-center mb-8">
            <h2 className="text-xl font-bold text-white mb-2">Before You Start</h2>
            <p className="text-sm text-slate-400">Tell us a bit about your trade show activity</p>
          </div>

          <div className="space-y-6">
            {/* Company Location Dropdown */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Where is your company based?
              </label>
              <select
                value={companyInfo.location}
                onChange={(e) => setCompanyInfo(prev => ({ ...prev, location: e.target.value }))}
                className="w-full px-4 py-3 bg-[#0d1a2d] border border-cyan-500/30 text-slate-50 text-sm focus:outline-none focus:border-cyan-400/60 transition-colors"
                style={{ clipPath: 'polygon(8px 0, calc(100% - 8px) 0, 100% 8px, 100% calc(100% - 8px), calc(100% - 8px) 100%, 8px 100%, 0 calc(100% - 8px), 0 8px)' }}
                data-testid="select-company-location"
              >
                <option value="">Select region...</option>
                <option value="N. America">N. America</option>
                <option value="Europe">Europe</option>
                <option value="ASIA/Pacific">ASIA/Pacific</option>
                <option value="S. America">S. America</option>
              </select>
            </div>

            {/* Trade Shows Per Year */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                How many trade shows do you exhibit at per year?
              </label>
              <input
                type="number"
                min="0"
                value={companyInfo.tradeShowsPerYear || ""}
                onChange={(e) => setCompanyInfo(prev => ({ ...prev, tradeShowsPerYear: parseInt(e.target.value) || 0 }))}
                placeholder="Enter number..."
                className="w-full px-4 py-3 bg-[#0d1a2d] border border-cyan-500/30 text-slate-50 text-sm focus:outline-none focus:border-cyan-400/60 transition-colors placeholder:text-slate-500"
                style={{ clipPath: 'polygon(8px 0, calc(100% - 8px) 0, 100% 8px, 100% calc(100% - 8px), calc(100% - 8px) 100%, 8px 100%, 0 calc(100% - 8px), 0 8px)' }}
                data-testid="input-trade-shows-per-year"
              />
            </div>
          </div>

          {/* Proceed Button */}
          <div className="mt-8 text-center">
            <button
              onClick={startLevel}
              disabled={!canProceed}
              className={`px-8 py-3 font-bold text-base border transition-all ${
                canProceed 
                  ? "bg-gradient-to-r from-cyan-600 to-teal-500 text-white border-cyan-400/50 shadow-[0_0_20px_rgba(6,182,212,0.4)] hover:shadow-[0_0_30px_rgba(6,182,212,0.6)]"
                  : "bg-slate-800/50 text-slate-500 border-slate-700/50 cursor-not-allowed"
              }`}
              style={{ clipPath: 'polygon(12px 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 12px 100%, 0 50%)' }}
              data-testid="button-start-hero"
            >
              I want to be a Tradeshow Hero
            </button>
          </div>

          {/* Back link */}
          <div className="mt-4 text-center">
            <button
              onClick={() => setPhase("level-select")}
              className="text-xs text-slate-500 hover:text-slate-300 transition-colors"
              data-testid="button-back-to-levels"
            >
              Back to level selection
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Admin panel for game configuration
  if (phase === "admin") {
    return (
      <div className="min-h-screen bg-[#050816] text-slate-50 px-4 py-10 overflow-auto">
        <div className="max-w-4xl mx-auto space-y-8">
          <header className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold">Admin Settings</h1>
              <p className="text-sm text-slate-400 mt-1">
                Configure game parameters, avatar details, and ROI calculator settings.
              </p>
            </div>
            <button
              onClick={() => setPhase("level-select")}
              className="text-xs px-4 py-2 rounded-full bg-emerald-500/90 text-slate-900 font-semibold hover:bg-emerald-400 transition-colors"
              data-testid="button-save-admin"
            >
              Save & Back
            </button>
          </header>

          {/* Level Timing Settings */}
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-amber-300">Level Timing Settings</h2>
            <div className="grid md:grid-cols-3 gap-4">
              {([1, 2, 3] as const).map((lvlId) => (
                <div key={lvlId} className="rounded-2xl bg-slate-950/60 border border-slate-800/80 px-4 py-4 space-y-3">
                  <p className="text-sm font-semibold">{LEVELS[lvlId].name}</p>
                  
                  <div>
                    <label className="text-[11px] uppercase tracking-[0.18em] text-slate-400">
                      Flash Duration (ms)
                    </label>
                    <input
                      type="number"
                      value={gameConfig.levels[lvlId].flashMs}
                      onChange={(e) => setGameConfig(prev => ({
                        ...prev,
                        levels: {
                          ...prev.levels,
                          [lvlId]: { ...prev.levels[lvlId], flashMs: Number(e.target.value) || 0 }
                        }
                      }))}
                      className="w-full mt-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-sm text-slate-50 focus:outline-none focus:ring-1 focus:ring-emerald-400"
                      data-testid={`input-flash-ms-${lvlId}`}
                    />
                  </div>
                  
                  <div>
                    <label className="text-[11px] uppercase tracking-[0.18em] text-slate-400">
                      Round Duration (seconds)
                    </label>
                    <input
                      type="number"
                      value={gameConfig.levels[lvlId].roundSeconds}
                      onChange={(e) => setGameConfig(prev => ({
                        ...prev,
                        levels: {
                          ...prev.levels,
                          [lvlId]: { ...prev.levels[lvlId], roundSeconds: Number(e.target.value) || 0 }
                        }
                      }))}
                      className="w-full mt-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-sm text-slate-50 focus:outline-none focus:ring-1 focus:ring-emerald-400"
                      data-testid={`input-round-seconds-${lvlId}`}
                    />
                  </div>
                  
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] uppercase tracking-[0.15em] text-slate-400">
                        Hidden Min (ms)
                      </label>
                      <input
                        type="number"
                        value={gameConfig.levels[lvlId].hiddenMinMs}
                        onChange={(e) => setGameConfig(prev => ({
                          ...prev,
                          levels: {
                            ...prev.levels,
                            [lvlId]: { ...prev.levels[lvlId], hiddenMinMs: Number(e.target.value) || 0 }
                          }
                        }))}
                        className="w-full mt-1 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-50 focus:outline-none focus:ring-1 focus:ring-emerald-400"
                        data-testid={`input-hidden-min-${lvlId}`}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] uppercase tracking-[0.15em] text-slate-400">
                        Hidden Max (ms)
                      </label>
                      <input
                        type="number"
                        value={gameConfig.levels[lvlId].hiddenMaxMs}
                        onChange={(e) => setGameConfig(prev => ({
                          ...prev,
                          levels: {
                            ...prev.levels,
                            [lvlId]: { ...prev.levels[lvlId], hiddenMaxMs: Number(e.target.value) || 0 }
                          }
                        }))}
                        className="w-full mt-1 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-50 focus:outline-none focus:ring-1 focus:ring-emerald-400"
                        data-testid={`input-hidden-max-${lvlId}`}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Avatar Settings */}
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-amber-300">Avatar Settings</h2>
            <div className="rounded-2xl bg-slate-950/60 border border-slate-800/80 px-4 py-4 space-y-4">
              <div>
                <label className="text-[11px] uppercase tracking-[0.18em] text-slate-400">
                  Number of Avatars
                </label>
                <input
                  type="number"
                  value={gameConfig.avatarCount}
                  onChange={(e) => setGameConfig(prev => ({ ...prev, avatarCount: Number(e.target.value) || 1 }))}
                  className="w-32 mt-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-sm text-slate-50 focus:outline-none focus:ring-1 focus:ring-emerald-400"
                  min={1}
                  max={100}
                  data-testid="input-avatar-count"
                />
              </div>
              
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] uppercase tracking-[0.18em] text-emerald-400">
                    ICP Labels (one per line)
                  </label>
                  <textarea
                    value={gameConfig.icpLabels.join("\n")}
                    onChange={(e) => setGameConfig(prev => ({ 
                      ...prev, 
                      icpLabels: e.target.value.split("\n").filter(l => l.trim()) 
                    }))}
                    className="w-full mt-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-slate-50 focus:outline-none focus:ring-1 focus:ring-emerald-400 h-32 resize-none"
                    placeholder="Grower – 800 acres"
                    data-testid="input-icp-labels"
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-[0.18em] text-amber-400">
                    Non-ICP Labels (one per line)
                  </label>
                  <textarea
                    value={gameConfig.nonIcpLabels.join("\n")}
                    onChange={(e) => setGameConfig(prev => ({ 
                      ...prev, 
                      nonIcpLabels: e.target.value.split("\n").filter(l => l.trim()) 
                    }))}
                    className="w-full mt-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-slate-50 focus:outline-none focus:ring-1 focus:ring-emerald-400 h-32 resize-none"
                    placeholder="Student – just looking"
                    data-testid="input-non-icp-labels"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* ROI Calculator Settings */}
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-amber-300">ROI Calculator Settings</h2>
            <div className="rounded-2xl bg-slate-950/60 border border-slate-800/80 px-4 py-4 space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] uppercase tracking-[0.18em] text-slate-400">
                    Currency
                  </label>
                  <select
                    value={gameConfig.currency}
                    onChange={(e) => setGameConfig(prev => ({ ...prev, currency: e.target.value }))}
                    className="w-full mt-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-sm text-slate-50 focus:outline-none focus:ring-1 focus:ring-emerald-400"
                    data-testid="select-currency"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                    <option value="CAD">CAD (C$)</option>
                    <option value="AUD">AUD (A$)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-[0.18em] text-slate-400">
                    Assumed Show Cost
                  </label>
                  <input
                    type="number"
                    value={gameConfig.showCost}
                    onChange={(e) => setGameConfig(prev => ({ ...prev, showCost: Number(e.target.value) || 0 }))}
                    className="w-full mt-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-sm text-slate-50 focus:outline-none focus:ring-1 focus:ring-emerald-400"
                    data-testid="input-show-cost"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Player Sessions Database */}
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-cyan-400">Player Sessions</h2>
            <div className="rounded-2xl bg-slate-950/60 border border-slate-800/80 px-4 py-4 space-y-4">
              <p className="text-sm text-slate-400">
                All player game sessions are recorded with randomly assigned animal identifiers.
              </p>
              {playerSessions.length === 0 ? (
                <p className="text-sm text-slate-500 italic">No sessions recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-700">
                        <th className="text-left py-2 px-2 text-slate-400 font-medium">Player</th>
                        <th className="text-left py-2 px-2 text-slate-400 font-medium">Location</th>
                        <th className="text-center py-2 px-2 text-slate-400 font-medium">Shows/Yr</th>
                        <th className="text-center py-2 px-2 text-slate-400 font-medium">Level</th>
                        <th className="text-center py-2 px-2 text-emerald-400 font-medium">ICPs</th>
                        <th className="text-center py-2 px-2 text-amber-400 font-medium">Non-ICPs</th>
                        <th className="text-left py-2 px-2 text-slate-400 font-medium">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {playerSessions.map((session) => (
                        <tr key={session.id} className="border-b border-slate-800/50">
                          <td className="py-2 px-2">
                            <span className="font-medium text-cyan-300">
                              {session.animalColor} {session.animalName}
                            </span>
                          </td>
                          <td className="py-2 px-2 text-slate-300">{session.companyLocation}</td>
                          <td className="py-2 px-2 text-center text-slate-300">{session.tradeShowsPerYear}</td>
                          <td className="py-2 px-2 text-center text-slate-300">{session.levelPlayed}</td>
                          <td className="py-2 px-2 text-center text-emerald-400 font-semibold">{session.icpsCaptured}</td>
                          <td className="py-2 px-2 text-center text-amber-400">{session.nonIcpsCaptured}</td>
                          <td className="py-2 px-2 text-slate-500 text-xs">
                            {new Date(session.createdAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          <div className="flex justify-between items-center pt-4">
            <button
              onClick={() => setGameConfig(DEFAULT_CONFIG)}
              className="text-xs px-3 py-1.5 rounded-lg bg-red-950/40 border border-red-800/60 text-red-400 hover:bg-red-900/50 transition-colors"
              data-testid="button-reset-defaults"
            >
              Reset to Defaults
            </button>
            <button
              onClick={() => setPhase("level-select")}
              className="text-xs px-4 py-2 rounded-full bg-emerald-500/90 text-slate-900 font-semibold hover:bg-emerald-400 transition-colors"
              data-testid="button-done-admin"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    );
  }

  const roundDone = phase === "summary" || timeLeft <= 0;

  return (
    <div className="min-h-screen bg-[#050816] text-slate-50 flex items-center justify-center px-4 py-8">
      <div className="max-w-5xl w-full space-y-4">
        {selectedLevel && (() => {
          const tierLabel = selectedLevel.id === 1 ? "Acceptable" : selectedLevel.id === 2 ? "Good" : "Better";
          const tierColor = selectedLevel.id === 1 
            ? "text-red-400" 
            : selectedLevel.id === 2 
              ? "text-yellow-400"
              : "text-emerald-400";
          const bgClass = selectedLevel.id === 1 
            ? "bg-gradient-to-b from-red-950/60 to-red-950/30 border-red-700/50 shadow-red-900/30" 
            : selectedLevel.id === 2 
              ? "bg-gradient-to-b from-yellow-950/60 to-yellow-950/30 border-yellow-700/50 shadow-yellow-900/30"
              : "bg-gradient-to-b from-emerald-950/60 to-emerald-950/30 border-emerald-700/50 shadow-emerald-900/30";
          const glowClass = selectedLevel.id === 1 
            ? "shadow-[0_0_20px_rgba(220,38,38,0.3)]" 
            : selectedLevel.id === 2 
              ? "shadow-[0_0_20px_rgba(234,179,8,0.3)]"
              : "shadow-[0_0_20px_rgba(16,185,129,0.3)]";
          return (
            <header className="relative">
              {/* Video game style header bar - cyberpunk aesthetic */}
              <div className="flex items-center justify-between gap-4 px-5 py-3 bg-gradient-to-r from-[#0a1525] via-[#0d1a2d] to-[#0a1525] border border-cyan-500/30 shadow-[0_0_20px_rgba(6,182,212,0.15),inset_0_1px_0_rgba(6,182,212,0.1)] relative overflow-visible"
                   style={{ clipPath: 'polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 12px 100%, 0 calc(100% - 12px))' }}>
                {/* Corner accents */}
                <div className="absolute top-0 right-0 w-3 h-3 border-t border-r border-cyan-400/60" />
                <div className="absolute bottom-0 left-0 w-3 h-3 border-b border-l border-cyan-400/60" />
                {/* Left - Logo */}
                <div className="flex-shrink-0">
                  <img 
                    src={gameLogo} 
                    alt="Trade Show Hero" 
                    className="h-14 md:h-16 w-auto object-contain"
                  />
                </div>
                
                {/* Center - Level of Play section */}
                <div className="flex flex-col items-center gap-1">
                  {/* "Your Level of Play" label */}
                  <div className="flex items-center gap-2">
                    <div className="h-px w-8 bg-gradient-to-r from-transparent via-amber-500/60 to-amber-500/80" />
                    <span className="text-[9px] uppercase tracking-[0.25em] text-amber-400/90 font-bold">
                      Your Level of Play
                    </span>
                    <div className="h-px w-8 bg-gradient-to-l from-transparent via-amber-500/60 to-amber-500/80" />
                  </div>
                  
                  {/* Level card */}
                  <div className={`flex flex-col items-center text-center rounded-xl border px-5 py-2 ${bgClass} ${glowClass}`}>
                    <span className={`text-[10px] uppercase tracking-[0.22em] font-bold ${tierColor}`}>
                      {tierLabel}
                    </span>
                    <div className="text-sm font-bold text-white tracking-wide">
                      {selectedLevel.name.toUpperCase()}
                    </div>
                    <div className="text-[11px] text-amber-200/80 italic">
                      {selectedLevel.tagline}
                    </div>
                  </div>
                </div>
                
                {/* Right - Timer with video game styling */}
                <div className="flex-shrink-0">
                  <div className="flex flex-col items-center px-5 py-2 bg-gradient-to-b from-[#0d1a2d] to-[#0a1525] border border-cyan-500/40 shadow-[0_0_15px_rgba(6,182,212,0.25),inset_0_1px_0_rgba(6,182,212,0.15)]"
                       style={{ clipPath: 'polygon(8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%, 0 8px)' }}>
                    <span className="text-[9px] uppercase tracking-[0.2em] text-cyan-400 font-bold">
                      Time Left
                    </span>
                    <span className={`text-2xl font-bold tabular-nums ${timeLeft <= 10 ? 'text-red-400 animate-pulse' : 'text-cyan-300'}`}>
                      {Math.ceil(timeLeft)}s
                    </span>
                  </div>
                </div>
              </div>
            </header>
          );
        })()}

        <div className="relative bg-gradient-to-b from-[#0a1525] to-[#050d18] border border-cyan-500/25 shadow-[0_0_40px_rgba(6,182,212,0.15),0_40px_120px_rgba(0,0,0,0.75)] overflow-hidden"
             style={{ clipPath: 'polygon(0 0, calc(100% - 20px) 0, 100% 20px, 100% 100%, 20px 100%, 0 calc(100% - 20px))' }}>
          {/* Floor background image */}
          <div className="relative w-full pt-[52%]">
            <img
              src={floorBg}
              alt="Trade show floor"
              className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
            />
            <canvas
              ref={canvasRef}
              className="absolute inset-0 w-full h-full cursor-crosshair"
              onClick={handleCanvasClick}
            />
            {/* Start Selling overlay - shown before game begins */}
            {phase === "ready" && selectedLevel && (() => {
              const prepLabel = selectedLevel.id === 1 ? "Adequately" : selectedLevel.id === 2 ? "Decently" : "Better";
              const italicLine = selectedLevel.id === 1 
                ? "Hold on, this is going to be a rough ride." 
                : selectedLevel.id === 2 
                  ? "Head down, better grind this out to get some ROI."
                  : "Well, well, well, not your first rodeo is it?";
              return (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm z-10">
                  <div className="bg-gradient-to-b from-[#0a1628] to-[#0d1a2d] border border-cyan-500/40 p-8 max-w-md text-center shadow-[0_0_40px_rgba(6,182,212,0.2),inset_0_1px_0_rgba(6,182,212,0.1)] relative"
                       style={{ clipPath: 'polygon(16px 0, calc(100% - 16px) 0, 100% 16px, 100% calc(100% - 16px), calc(100% - 16px) 100%, 16px 100%, 0 calc(100% - 16px), 0 16px)' }}>
                    {/* Corner accents */}
                    <div className="absolute top-0 left-4 right-4 h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent" />
                    <div className="absolute bottom-0 left-4 right-4 h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent" />
                    {/* Level commentary */}
                    <div className="mb-6">
                      <p className="text-base text-slate-200 leading-relaxed">
                        You&apos;ve prepared <span className="font-bold text-amber-300">&quot;{prepLabel}&quot;</span> compared to others.
                      </p>
                      <p className="text-sm text-teal-300/90 italic mt-2">
                        {italicLine}
                      </p>
                    </div>
                    
                    {/* Divider */}
                    <div className="flex items-center gap-3 mb-5">
                      <div className="flex-1 h-px bg-gradient-to-r from-transparent to-slate-600/60" />
                      <span className="text-xs uppercase tracking-[0.2em] text-slate-500 font-semibold">How to Play</span>
                      <div className="flex-1 h-px bg-gradient-to-l from-transparent to-slate-600/60" />
                    </div>
                    
                    {/* Instructions */}
                    <h3 className="text-xl font-bold text-white mb-3">Ready to Work the Floor?</h3>
                    <p className="text-sm text-slate-300 mb-6 leading-relaxed">
                      Your booth is highlighted below. Your mission is to identify &amp; capture your Ideal Customer Profiles (ICPs) by clicking on their avatar. Don&apos;t miss, it will cost you precious time!
                    </p>
                    
                    <button
                      onClick={startPlaying}
                      className="px-10 py-3 bg-gradient-to-r from-cyan-600 to-teal-500 text-white font-bold text-lg border border-cyan-400/50 hover:from-cyan-500 hover:to-teal-400 transition-all shadow-[0_0_20px_rgba(6,182,212,0.4)] hover:shadow-[0_0_30px_rgba(6,182,212,0.6)]"
                      style={{ clipPath: 'polygon(12px 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 12px 100%, 0 50%)' }}
                      data-testid="button-start-selling"
                    >
                      Show Time!
                    </button>
                  </div>
                </div>
              );
            })()}
            
            {/* Time Waster penalty popup - flashing overlay */}
            {showTimeWaster && (
              <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
                <div 
                  className="bg-red-900/90 border-4 border-red-500 rounded-2xl px-10 py-6 text-center shadow-2xl shadow-red-900/60 animate-pulse"
                  data-testid="popup-time-waster"
                >
                  <div className="text-5xl font-bold text-red-400 mb-2">TIME WASTER</div>
                  <div className="text-lg text-red-200">3 second penalty</div>
                </div>
              </div>
            )}
          </div>

          {/* Captured ICPs section - below the trade show floor */}
          <div className="px-4 py-3 bg-[#050d18]/95 border-t border-cyan-500/20">
            <div className="flex items-center gap-3 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">
                Captured
              </span>
              <span className="text-xs text-slate-500">
                {contacts.filter(c => c.captured).length} ICPs
              </span>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-2" data-testid="captured-shelf">
              {contacts.filter(c => c.captured).length === 0 ? (
                <div className="text-xs text-slate-500 italic py-4">
                  No ICPs captured yet. Click on avatars with ICP labels to capture them.
                </div>
              ) : (
                contacts.filter(c => c.captured).map((c) => {
                  const labelParts = c.label.split(" – ");
                  const typeLine = labelParts[0] || "";
                  const detailLine = labelParts[1] || "";
                  
                  return (
                    <div
                      key={c.id}
                      className="flex-shrink-0 flex items-center gap-3 px-3 py-3 bg-[#0a1525]/90 border border-cyan-500/40 shadow-[0_0_10px_rgba(6,182,212,0.15)] min-w-[140px]"
                      style={{ clipPath: 'polygon(6px 0, calc(100% - 6px) 0, 100% 6px, 100% calc(100% - 6px), calc(100% - 6px) 100%, 6px 100%, 0 calc(100% - 6px), 0 6px)' }}
                      data-testid={`captured-card-${c.id}`}
                    >
                      {/* Mini avatar */}
                      <div className="flex flex-col items-center">
                        <div 
                          className="w-3 h-3 rounded-full" 
                          style={{ backgroundColor: c.color }}
                        />
                        <div 
                          className="w-2 h-4 rounded-sm mt-0.5" 
                          style={{ backgroundColor: c.color }}
                        />
                      </div>
                      {/* Text content */}
                      <div className="flex flex-col min-w-0">
                        <span className="text-sm font-semibold text-cyan-300 truncate">
                          {typeLine}
                        </span>
                        {detailLine && (
                          <span className="text-xs text-slate-300 truncate">
                            {detailLine}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="flex items-center justify-between px-5 py-4 border-t border-slate-800/80">
            <button
              onClick={endRoundEarly}
              className="text-xs px-3 py-1.5 rounded-full border border-slate-700 text-slate-200 hover:border-rose-400 hover:text-rose-200 transition-colors"
            >
              End round early
            </button>
            {roundDone && (
              <div className="text-xs text-slate-300">
                Round over. ICPs:{" "}
                <span className="text-emerald-300 font-medium">
                  {score.icps}
                </span>
                , Non-ICPs:{" "}
                <span className="text-amber-200 font-medium">
                  {score.nonIcps}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 2-Step Post-Game Modal */}
        <Dialog open={postGameStep > 0} onOpenChange={(open) => !open && playAgain()}>
          <DialogContent className="max-w-2xl bg-slate-950 border-slate-800 text-slate-50">
            {postGameStep === 1 && (
              <>
                <DialogHeader>
                  <DialogTitle className="text-xl md:text-2xl font-semibold text-slate-100">
                    You performed, well.... adequately.
                  </DialogTitle>
                  <p className="text-sm text-slate-400 mt-1">
                    Which is how most teams walk out of a trade show.
                  </p>
                </DialogHeader>
                
                <div className="space-y-4 mt-2">
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Busy floor, a few good conversations, a bunch of time-wasters, and that nagging feeling on the flight home that you <em className="text-slate-200">could have prepared better</em> and probably won&apos;t follow up on everything the way you meant to.
                  </p>
                  
                  <p className="text-sm text-amber-300/90 font-medium">
                    Does this feel uncomfortably close to your real shows?
                  </p>
                  
                  {/* Stats strip */}
                  <div className="flex flex-wrap gap-3 py-2 border-y border-slate-800/60" data-testid="postgame-stats">
                    <div className="px-3 py-2 rounded-xl bg-slate-900/80 border border-emerald-500/40">
                      <div className="text-[10px] uppercase tracking-[0.18em] text-emerald-400">ICPs netted</div>
                      <div className="text-lg font-bold text-emerald-300">{score.icps}</div>
                    </div>
                    <div className="px-3 py-2 rounded-xl bg-slate-900/80 border border-amber-500/40">
                      <div className="text-[10px] uppercase tracking-[0.18em] text-amber-400">Time-wasters chased</div>
                      <div className="text-lg font-bold text-amber-300">{score.nonIcps}</div>
                    </div>
                  </div>
                  
                  <p className="text-xs text-slate-500 italic">
                    &quot;Adequate&quot; is expensive when every show costs five figures.
                  </p>
                  
                  <div className="flex flex-col-reverse sm:flex-row justify-between items-center gap-3 pt-2">
                    <button
                      onClick={playAgain}
                      className="text-xs px-3 py-1.5 rounded-full border border-slate-600 text-slate-400 hover:bg-slate-800 transition-colors"
                      data-testid="button-play-again"
                    >
                      Play again
                    </button>
                    <button
                      onClick={() => setPostGameStep(2)}
                      className="text-sm px-5 py-2.5 rounded-full bg-emerald-500 text-slate-900 font-semibold hover:bg-emerald-400 transition-colors shadow-[0_0_15px_rgba(16,185,129,0.3)]"
                      data-testid="button-best-in-show"
                    >
                      Trade Show Better
                    </button>
                  </div>
                </div>
              </>
            )}
            
            {postGameStep === 2 && (
              <>
                <DialogHeader>
                  <DialogTitle className="text-xl md:text-2xl font-semibold text-emerald-300">
                    Level up your trade show game.
                  </DialogTitle>
                  <p className="text-sm text-slate-300 mt-1">
                    Best in Show is what happens when your ICPs line up at your booth instead of you fishing for them in the aisle.
                  </p>
                </DialogHeader>
                
                <div className="space-y-4 mt-2">
                  {/* Visual comparison - actual game floor screenshots */}
                  <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-900/60 border border-slate-800/80">
                    {/* Left - Chaotic floor (actual game screenshot) */}
                    <div className="flex flex-col items-center">
                      <div className="w-full aspect-video rounded-lg border border-slate-700/60 relative overflow-hidden">
                        <img 
                          src={gameFloorScreenshot} 
                          alt="Chaotic trade show floor" 
                          className="w-full h-full object-cover opacity-70"
                        />
                        {/* Dark overlay for "chaos" feel */}
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 to-transparent" />
                      </div>
                      <span className="text-xs text-slate-400 mt-2 text-center">How most teams play the game.</span>
                    </div>
                    {/* Right - Clean floor with avatars huddled at player booth */}
                    <div className="flex flex-col items-center">
                      <div className="w-full aspect-video rounded-lg border border-emerald-500/40 relative overflow-hidden shadow-[0_0_15px_rgba(16,185,129,0.15)]">
                        <img 
                          src={tradeShowFloorClean} 
                          alt="Trade show floor with ICPs at booth" 
                          className="w-full h-full object-cover"
                        />
                        {/* Subtle overlay to help avatars pop */}
                        <div className="absolute inset-0 bg-slate-900/20" />
                        {/* Glowing player booth highlight at bottom center (matching game booth position) */}
                        <div className="absolute bottom-[8%] left-1/2 -translate-x-1/2 w-12 h-6 rounded bg-amber-400/90 shadow-[0_0_25px_rgba(251,191,36,0.9),0_0_50px_rgba(251,191,36,0.5)]" />
                        {/* Avatars huddled around player booth - crowd formation with character shapes */}
                        {[
                          { x: 50, y: 22, color: '#4ECDC4', hat: 'cowboy' },
                          { x: 42, y: 24, color: '#FFC857', hat: 'farmer' },
                          { x: 58, y: 24, color: '#FF6B6B', hat: 'none' },
                          { x: 35, y: 28, color: '#C792EA', hat: 'cowboy' },
                          { x: 65, y: 28, color: '#4ECDC4', hat: 'none' },
                          { x: 48, y: 30, color: '#FFC857', hat: 'farmer' },
                          { x: 52, y: 32, color: '#FF6B6B', hat: 'cowboy' },
                          { x: 30, y: 35, color: '#C792EA', hat: 'none' },
                          { x: 70, y: 35, color: '#4ECDC4', hat: 'farmer' },
                          { x: 40, y: 38, color: '#FFC857', hat: 'none' },
                          { x: 60, y: 38, color: '#FF6B6B', hat: 'cowboy' },
                        ].map((avatar, i) => (
                          <div
                            key={i}
                            className="absolute flex flex-col items-center"
                            style={{
                              left: `${avatar.x}%`,
                              bottom: `${avatar.y}%`,
                              transform: 'translate(-50%, 50%)',
                            }}
                          >
                            {/* Hat */}
                            {avatar.hat === 'cowboy' && (
                              <div 
                                className="rounded-sm mb-[-1px]" 
                                style={{ 
                                  width: '10px', 
                                  height: '4px', 
                                  backgroundColor: avatar.color,
                                  boxShadow: `0 0 4px ${avatar.color}`,
                                }} 
                              />
                            )}
                            {avatar.hat === 'farmer' && (
                              <div 
                                className="rounded-full mb-[-1px]" 
                                style={{ 
                                  width: '8px', 
                                  height: '5px', 
                                  backgroundColor: avatar.color,
                                  boxShadow: `0 0 4px ${avatar.color}`,
                                }} 
                              />
                            )}
                            {/* Head */}
                            <div 
                              className="rounded-full" 
                              style={{ 
                                width: '6px', 
                                height: '6px', 
                                backgroundColor: avatar.color,
                                boxShadow: `0 0 4px ${avatar.color}`,
                              }} 
                            />
                            {/* Body */}
                            <div 
                              className="rounded-md mt-[-1px]" 
                              style={{ 
                                width: '8px', 
                                height: '10px', 
                                backgroundColor: avatar.color,
                                boxShadow: `0 0 4px ${avatar.color}`,
                              }} 
                            />
                          </div>
                        ))}
                        {/* Emerald glow overlay */}
                        <div className="absolute inset-0 bg-gradient-to-t from-emerald-500/15 to-transparent pointer-events-none" />
                      </div>
                      <span className="text-xs text-emerald-400 mt-2 text-center">What a Best in Show system feels like.</span>
                    </div>
                  </div>
                  
                  {/* Numbered list */}
                  <ol className="space-y-3 text-sm text-slate-200">
                    <li className="flex gap-3">
                      <span className="flex-shrink-0 w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold text-xs">1</span>
                      <span><strong className="text-emerald-300">Show strategy & ICP hit list</strong> — we help you decide <em>who</em> you&apos;re really there to meet and how you&apos;ll find them.</span>
                    </li>
                    <li className="flex gap-3">
                      <span className="flex-shrink-0 w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold text-xs">2</span>
                      <span><strong className="text-emerald-300">Hook Engine</strong> — we build a simple, on-brand booth game that pulls the right people in (and filters the swag-chasing time-wasters).</span>
                    </li>
                    <li className="flex gap-3">
                      <span className="flex-shrink-0 w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold text-xs">3</span>
                      <span><strong className="text-emerald-300">CRM backbone</strong> — every useful conversation becomes a tagged, followable record instead of a stack of cards and good intentions.</span>
                    </li>
                  </ol>
                  
                  <p className="text-sm font-semibold text-white bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-4 py-3">
                    The result: shows feel less like a gamble and more like a repeatable engine for pipeline.
                  </p>
                  
                  <div className="flex flex-col items-center gap-3 pt-2">
                    <button
                      onClick={openBestInShowContact}
                      className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-emerald-500 hover:bg-emerald-400 transition-colors shadow-[0_0_20px_rgba(16,185,129,0.4)]"
                      data-testid="button-talk-best-in-show"
                    >
                      <span className="text-sm font-semibold text-slate-900">Talk to</span>
                      <img src={bestInShowWordmarkButton} alt="Best in Show" className="h-5" />
                    </button>
                    <button
                      onClick={() => setPostGameStep(0)}
                      className="text-xs text-slate-500 hover:text-slate-400 transition-colors underline underline-offset-2"
                      data-testid="button-dismiss-modal"
                    >
                      No thanks, I&apos;ll keep rolling the dice
                    </button>
                  </div>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}

function StatPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-3 py-2 rounded-2xl bg-slate-950/70 border border-slate-700/70 min-w-[80px]">
      <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
        {label}
      </div>
      <div className="mt-1 text-sm font-semibold">{value}</div>
    </div>
  );
}