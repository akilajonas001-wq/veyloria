export const TITLE_FONTS = [
  // Fantasia
  { family: "Cinzel", label: "Cinzel", stack: "'Cinzel', serif", category: "Fantasia" },
  { family: "Cinzel Decorative", label: "Cinzel Decorative", stack: "'Cinzel Decorative', serif", category: "Fantasia" },
  { family: "Almendra", label: "Almendra", stack: "'Almendra', serif", category: "Fantasia" },
  { family: "Fondamento", label: "Fondamento", stack: "'Fondamento', cursive", category: "Fantasia" },
  { family: "Sancreek", label: "Sancreek", stack: "'Sancreek', serif", category: "Fantasia" },
  { family: "Luxurious Roman", label: "Luxurious Roman", stack: "'Luxurious Roman', serif", category: "Fantasia" },
  // Épica
  { family: "Abril Fatface", label: "Abril Fatface", stack: "'Abril Fatface', serif", category: "Épica" },
  { family: "Bodoni Moda", label: "Bodoni Moda", stack: "'Bodoni Moda', serif", category: "Épica" },
  { family: "Yeseva One", label: "Yeseva One", stack: "'Yeseva One', serif", category: "Épica" },
  // Cyberpunk
  { family: "Audiowide", label: "Audiowide", stack: "'Audiowide', sans-serif", category: "Cyberpunk" },
  { family: "Chakra Petch", label: "Chakra Petch", stack: "'Chakra Petch', sans-serif", category: "Cyberpunk" },
  { family: "Michroma", label: "Michroma", stack: "'Michroma', sans-serif", category: "Cyberpunk" },
  { family: "Syncopate", label: "Syncopate", stack: "'Syncopate', sans-serif", category: "Cyberpunk" },
  { family: "Rubik Glitch", label: "Rubik Glitch", stack: "'Rubik Glitch', sans-serif", category: "Cyberpunk" },
  { family: "Orbitron", label: "Orbitron", stack: "'Orbitron', sans-serif", category: "Cyberpunk" },
  // Retrô
  { family: "Press Start 2P", label: "Press Start 2P", stack: "'Press Start 2P', cursive", category: "Retrô" },
  { family: "VT323", label: "VT323", stack: "'VT323', monospace", category: "Retrô" },
  // Gótica
  { family: "Pirata One", label: "Pirata One", stack: "'Pirata One', cursive", category: "Gótica" },
  { family: "Grenze Gotisch", label: "Grenze Gotisch", stack: "'Grenze Gotisch', serif", category: "Gótica" },
  { family: "Nosifer", label: "Nosifer", stack: "'Nosifer', cursive", category: "Gótica" },
  { family: "UnifrakturMaguntia", label: "Unifraktur", stack: "'UnifrakturMaguntia', serif", category: "Gótica" },
  { family: "Metal Mania", label: "Metal Mania", stack: "'Metal Mania', cursive", category: "Gótica" },
  // Medieval
  { family: "Uncial Antiqua", label: "Uncial Antiqua", stack: "'Uncial Antiqua', cursive", category: "Medieval" },
  { family: "MedievalSharp", label: "MedievalSharp", stack: "'MedievalSharp', cursive", category: "Medieval" },
  { family: "Metamorphous", label: "Metamorphous", stack: "'Metamorphous', cursive", category: "Medieval" },
  // Sombria
  { family: "Creepster", label: "Creepster", stack: "'Creepster', cursive", category: "Sombria" },
  { family: "Eater", label: "Eater", stack: "'Eater', cursive", category: "Sombria" },
  // Manuscrita
  { family: "Tangerine", label: "Tangerine", stack: "'Tangerine', cursive", category: "Manuscrita" },
  { family: "Great Vibes", label: "Great Vibes", stack: "'Great Vibes', cursive", category: "Manuscrita" },
  { family: "Parisienne", label: "Parisienne", stack: "'Parisienne', cursive", category: "Manuscrita" },
  { family: "Allura", label: "Allura", stack: "'Allura', cursive", category: "Manuscrita" },
  // Elegante
  { family: "Cormorant Garamond", label: "Cormorant", stack: "'Cormorant Garamond', serif", category: "Elegante" },
  { family: "Playfair Display", label: "Playfair", stack: "'Playfair Display', serif", category: "Elegante" },
  { family: "Italiana", label: "Italiana", stack: "'Italiana', serif", category: "Elegante" },
  { family: "Poiret One", label: "Poiret One", stack: "'Poiret One', cursive", category: "Elegante" },
  // Clássica
  { family: "EB Garamond", label: "EB Garamond", stack: "'EB Garamond', serif", category: "Clássica" },
  // Moderna
  { family: "Rajdhani", label: "Rajdhani", stack: "'Rajdhani', sans-serif", category: "Moderna" },
  { family: "Exo 2", label: "Exo 2", stack: "'Exo 2', sans-serif", category: "Moderna" },
  { family: "Space Grotesk", label: "Space Grotesk", stack: "'Space Grotesk', sans-serif", category: "Moderna" },
  // Minimalista
  { family: "Montserrat", label: "Montserrat", stack: "'Montserrat', sans-serif", category: "Minimalista" },
  { family: "Raleway", label: "Raleway", stack: "'Raleway', sans-serif", category: "Minimalista" },
  // Decorativa
  { family: "Bebas Neue", label: "Bebas Neue", stack: "'Bebas Neue', sans-serif", category: "Decorativa" },
  { family: "Bungee", label: "Bungee", stack: "'Bungee', cursive", category: "Decorativa" },
  { family: "Monoton", label: "Monoton", stack: "'Monoton', cursive", category: "Decorativa" },
] as const;

export const TITLE_FONT_CATEGORIES = [
  "Fantasia", "Épica", "Cyberpunk", "Retrô", "Gótica", "Medieval",
  "Sombria", "Manuscrita", "Elegante", "Clássica", "Moderna", "Minimalista", "Decorativa",
] as const;

export const TITLE_EFFECTS = [
  { value: "solid", label: "Sólido", group: "Clássicos" },
  { value: "gradient", label: "Gradiente", group: "Clássicos" },
  { value: "glow", label: "Brilhante", group: "Clássicos" },
  { value: "sparkle", label: "Cintilante", group: "Clássicos" },
  { value: "pulse", label: "Pulsante", group: "Clássicos" },
  { value: "blink", label: "Pisca-pisca", group: "Clássicos" },
  { value: "rainbow", label: "Arco-íris", group: "Luz" },
  { value: "aurora", label: "Aurora", group: "Luz" },
  { value: "holographic", label: "Holográfico", group: "Luz" },
  { value: "neon", label: "Neon", group: "Luz" },
  { value: "magic", label: "Brilho mágico", group: "Luz" },
  { value: "celestial", label: "Celestial", group: "Luz" },
  { value: "gold", label: "Ouro", group: "Metais" },
  { value: "silver", label: "Prata", group: "Metais" },
  { value: "chrome", label: "Cromado", group: "Metais" },
  { value: "fire", label: "Fogo", group: "Elementos" },
  { value: "ice", label: "Gelo", group: "Elementos" },
  { value: "shock", label: "Elétrico", group: "Elementos" },
  { value: "toxic", label: "Tóxico", group: "Elementos" },
  { value: "blood", label: "Sangue", group: "Elementos" },
  { value: "rune", label: "Rúnico", group: "Sombrio" },
  { value: "glitch", label: "Glitch", group: "Cyber" },
] as const;

export const TITLE_EFFECT_GROUPS = ["Clássicos", "Luz", "Metais", "Elementos", "Sombrio", "Cyber"] as const;

export const TITLE_PRESETS = [
  { id: "cyber-neon", name: "Cyber Neon", font: "Chakra Petch", effect: "neon", color: "#22d3ee" },
  { id: "glitch", name: "Glitch 2077", font: "Rubik Glitch", effect: "glitch", color: "#f0abfc" },
  { id: "holo", name: "Holográfico", font: "Michroma", effect: "holographic", color: "#7dd3fc" },
  { id: "arcade", name: "Arcade", font: "Press Start 2P", effect: "shock", color: "#fcd34d" },
  { id: "fantasy-gold", name: "Fantasia Dourada", font: "Cinzel Decorative", effect: "gold", color: "#d8b56a" },
  { id: "arcane", name: "Arcano", font: "Uncial Antiqua", effect: "magic", color: "#a78bfa" },
  { id: "blood", name: "Sangue Antigo", font: "Grenze Gotisch", effect: "blood", color: "#fb7185" },
  { id: "celestial", name: "Celestial", font: "Cormorant Garamond", effect: "celestial", color: "#e2e8f0" },
  { id: "toxic", name: "Tóxico", font: "Nosifer", effect: "toxic", color: "#86efac" },
  { id: "ice", name: "Gélido", font: "Playfair Display", effect: "ice", color: "#67e8f9" },
] as const;

export const TITLE_COLORS = [
  "#d7dcf0", "#a78bfa", "#7dd3fc", "#d8b56a", "#f0abfc", "#67e8f9",
  "#fda4af", "#86efac", "#fcd34d", "#c4b5fd", "#e2e8f0", "#fb7185",
];

export type TitleStyle = {
  color: string;
  font: string;
  effect: string;
  size: number;
};

export const DEFAULT_TITLE_STYLE: TitleStyle = {
  color: "#d7dcf0",
  font: "Cinzel",
  effect: "solid",
  size: 18,
};

export function sanitizeTitleStyle(input: unknown): TitleStyle {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const font = TITLE_FONTS.find((f) => f.family === raw.font)?.family ?? DEFAULT_TITLE_STYLE.font;
  const effect = TITLE_EFFECTS.find((e) => e.value === raw.effect)?.value ?? DEFAULT_TITLE_STYLE.effect;
  const color = typeof raw.color === "string" && /^#[0-9a-fA-F]{6}$/.test(raw.color)
    ? raw.color
    : DEFAULT_TITLE_STYLE.color;
  const size = Math.min(32, Math.max(12, Number(raw.size) || DEFAULT_TITLE_STYLE.size));
  return { color, font, effect, size };
}

export function titleFontStack(font: string) {
  return TITLE_FONTS.find((f) => f.family === font)?.stack ?? "serif";
}

export function titleEffectLabel(effect: string) {
  return TITLE_EFFECTS.find((e) => e.value === effect)?.label ?? "Sólido";
}

export const FRAME_CATEGORIES = [
  "Celestiais", "Demoníacas", "Místicas", "Reais", "Mágicas", "Elementais", "Sombrias", "Lendárias", "Exclusivas", "Dominus",
] as const;
