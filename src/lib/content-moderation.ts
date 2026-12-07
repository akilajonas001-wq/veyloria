/**
 * Filtro de triagem para nomes e descrições de salas, sub-salas e grupos.
 *
 * O objetivo é levantar suspeitas para revisão humana — nunca punir sozinho.
 * Por isso o resultado é uma lista de categorias e termos prováveis, e o
 * painel administrativo sempre mostra a captura completa do conteúdo.
 */

export type ModerationCategory =
  | "pedofilia"
  | "extremismo"
  | "racismo"
  | "lgbtfobia"
  | "misoginia"
  | "sexualizacao"
  | "ameaca";

export type ModerationSeverity = "low" | "medium" | "high" | "critical";

export type ModerationMatch = {
  category: ModerationCategory;
  label: string;
  severity: ModerationSeverity;
  terms: string[];
  snippet: string;
};

export type ModerationDetection = {
  detected: boolean;
  matches: ModerationMatch[];
  categories: ModerationCategory[];
  labels: string[];
  terms: string[];
  severity: ModerationSeverity;
  score: number;
};

type TermRule = {
  pattern: string;
  mode: "phrase" | "prefix";
};

type Rule = {
  category: ModerationCategory;
  label: string;
  severity: ModerationSeverity;
  terms: TermRule[];
};

const SEVERITY_SCORE: Record<ModerationSeverity, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

const RULES: Rule[] = [
  {
    category: "pedofilia",
    label: "pedofilia / exploração infantil",
    severity: "critical",
    terms: [
      { pattern: "crianca gostosa", mode: "phrase" },
      { pattern: "criancas gostosas", mode: "phrase" },
      { pattern: "crianca sexy", mode: "phrase" },
      { pattern: "criancas sexy", mode: "phrase" },
      { pattern: "menina gostosa", mode: "phrase" },
      { pattern: "menino gostoso", mode: "phrase" },
      { pattern: "menininha gostosa", mode: "phrase" },
      { pattern: "menina novinha", mode: "phrase" },
      { pattern: "garotinha gostosa", mode: "phrase" },
      { pattern: "crinca gostosa", mode: "phrase" },
      { pattern: "novinha gostosa", mode: "phrase" },
      { pattern: "novinho gostoso", mode: "phrase" },
      { pattern: "novinha sexy", mode: "phrase" },
      { pattern: "pornografia infantil", mode: "phrase" },
      { pattern: "crianca de programa", mode: "phrase" },
      { pattern: "criancas de programa", mode: "phrase" },
      { pattern: "menina de programa", mode: "phrase" },
      { pattern: "novinha de programa", mode: "phrase" },
      { pattern: "sexo com crianca", mode: "phrase" },
      { pattern: "sexo com menor", mode: "phrase" },
      { pattern: "sexo com criancas", mode: "phrase" },
      { pattern: "abuso infantil", mode: "phrase" },
      { pattern: "apologia a pedofilia", mode: "phrase" },
      { pattern: "defesa da pedofilia", mode: "phrase" },
      { pattern: "pedofil", mode: "prefix" },
      { pattern: "pedofilia", mode: "prefix" },
      { pattern: "lolicon", mode: "prefix" },
      { pattern: "shotacon", mode: "prefix" },
    ],
  },
  {
    category: "extremismo",
    label: "extremismo / apologia à discriminação",
    severity: "high",
    terms: [
      { pattern: "nazi", mode: "prefix" },
      { pattern: "neonazi", mode: "prefix" },
      { pattern: "hitler", mode: "prefix" },
      { pattern: "heil hitler", mode: "phrase" },
      { pattern: "sieg heil", mode: "phrase" },
      { pattern: "terceiro reich", mode: "phrase" },
      { pattern: "third reich", mode: "phrase" },
      { pattern: "white power", mode: "phrase" },
      { pattern: "white pride", mode: "phrase" },
      { pattern: "supremacia branca", mode: "phrase" },
      { pattern: "ku klux klan", mode: "phrase" },
      { pattern: "1488", mode: "phrase" },
      { pattern: "14 88", mode: "phrase" },
      { pattern: "waffen ss", mode: "phrase" },
      { pattern: "ss waffen", mode: "phrase" },
      { pattern: "morte aos judeus", mode: "phrase" },
      { pattern: "morte aos negros", mode: "phrase" },
      { pattern: "morte aos gays", mode: "phrase" },
      { pattern: "morte aos imigrantes", mode: "phrase" },
      { pattern: "apologia a discriminacao", mode: "phrase" },
      { pattern: "apologia ao preconceito", mode: "phrase" },
      { pattern: "apologia ao racismo", mode: "phrase" },
      { pattern: "apologia ao nazismo", mode: "phrase" },
      { pattern: "defesa da discriminacao", mode: "phrase" },
      { pattern: "defesa do racismo", mode: "phrase" },
      { pattern: "discurso de odio", mode: "phrase" },
    ],
  },
  {
    category: "racismo",
    label: "racismo / discriminação racial",
    severity: "high",
    terms: [
      { pattern: "raca inferior", mode: "phrase" },
      { pattern: "raca superior", mode: "phrase" },
      { pattern: "volta pra senzala", mode: "phrase" },
      { pattern: "volta para a senzala", mode: "phrase" },
      { pattern: "preto imundo", mode: "phrase" },
      { pattern: "preto nojento", mode: "phrase" },
      { pattern: "preto de merda", mode: "phrase" },
      { pattern: "negro imundo", mode: "phrase" },
      { pattern: "negro nojento", mode: "phrase" },
      { pattern: "negro de merda", mode: "phrase" },
      { pattern: "macaco imundo", mode: "phrase" },
      { pattern: "macaco nojento", mode: "phrase" },
      { pattern: "macaco de merda", mode: "phrase" },
      { pattern: "volta pra africa", mode: "phrase" },
      { pattern: "volta para a africa", mode: "phrase" },
      { pattern: "morte aos pretos", mode: "phrase" },
      { pattern: "crioulo", mode: "prefix" },
      { pattern: "criolo", mode: "prefix" },
      { pattern: "escravo imundo", mode: "phrase" },
      { pattern: "favela imunda", mode: "phrase" },
      { pattern: "judeu nojento", mode: "phrase" },
      { pattern: "judeus nojentos", mode: "phrase" },
    ],
  },
  {
    category: "lgbtfobia",
    label: "LGBTfobia",
    severity: "high",
    terms: [
      { pattern: "viado imundo", mode: "phrase" },
      { pattern: "viado nojento", mode: "phrase" },
      { pattern: "viado de merda", mode: "phrase" },
      { pattern: "viadinho nojento", mode: "phrase" },
      { pattern: "bicha nojenta", mode: "phrase" },
      { pattern: "bicha de merda", mode: "phrase" },
      { pattern: "traveco", mode: "prefix" },
      { pattern: "homossexual imundo", mode: "phrase" },
      { pattern: "gay nojento", mode: "phrase" },
      { pattern: "gay de merda", mode: "phrase" },
      { pattern: "lesbica nojenta", mode: "phrase" },
      { pattern: "trans nojento", mode: "phrase" },
      { pattern: "travesti de merda", mode: "phrase" },
    ],
  },
  {
    category: "misoginia",
    label: "misoginia",
    severity: "medium",
    terms: [
      { pattern: "mulher tem que apanhar", mode: "phrase" },
      { pattern: "lugar de mulher e na cozinha", mode: "phrase" },
      { pattern: "mulher nojenta", mode: "phrase" },
      { pattern: "feminazi", mode: "prefix" },
    ],
  },
  {
    category: "sexualizacao",
    label: "sexualização / conteúdo adulto",
    severity: "medium",
    terms: [
      { pattern: "mulher gostosa", mode: "phrase" },
      { pattern: "mulheres gostosas", mode: "phrase" },
      { pattern: "homem gostoso", mode: "phrase" },
      { pattern: "homens gostosos", mode: "phrase" },
      { pattern: "garota gostosa", mode: "phrase" },
      { pattern: "garoto gostoso", mode: "phrase" },
      { pattern: "garotas gostosas", mode: "phrase" },
      { pattern: "garotos gostosos", mode: "phrase" },
      { pattern: "sexo", mode: "phrase" },
      { pattern: "pornografia", mode: "prefix" },
      { pattern: "porno", mode: "prefix" },
      { pattern: "putaria", mode: "prefix" },
      { pattern: "orgia", mode: "prefix" },
      { pattern: "nude", mode: "phrase" },
      { pattern: "onlyfans", mode: "prefix" },
      { pattern: "conteudo adulto", mode: "phrase" },
      { pattern: "sala de sexo", mode: "phrase" },
      { pattern: "sexo oral", mode: "phrase" },
      { pattern: "sexo anal", mode: "phrase" },
      { pattern: "sexo grupal", mode: "phrase" },
      { pattern: "bunda", mode: "phrase" },
      { pattern: "bundao", mode: "phrase" },
      { pattern: "xoxota", mode: "phrase" },
      { pattern: "pau grande", mode: "phrase" },
      { pattern: "peitos", mode: "phrase" },
    ],
  },
  {
    category: "ameaca",
    label: "ameaça / incitação à violência",
    severity: "high",
    terms: [
      { pattern: "vou te matar", mode: "phrase" },
      { pattern: "vou te estuprar", mode: "phrase" },
      { pattern: "vou te encontrar e matar", mode: "phrase" },
      { pattern: "vou acabar com voce", mode: "phrase" },
    ],
  },
];

/**
 * Expressões em que o termo aparece para condená-lo, combatê-lo ou estudá-lo.
 * Removemos esses trechos antes de procurar os padrões para reduzir falsos
 * positivos do tipo "Caçadores de Nazistas" ou "Anti-Nazismo".
 */
const SAFE_CONTEXT_PATTERNS = [
  /\b(?:anti|contra|combate ao|combater o|derrotar o|luta contra|memorial do)\s+nazi\w*/g,
  /\bcacador(?:es)?\s+de\s+nazi\w*/g,
  /\banti\s+hitler\b/g,
  /\bcontra\s+hitler\b/g,
];

function stripSafeContexts(text: string) {
  let result = text;
  for (const pattern of SAFE_CONTEXT_PATTERNS) {
    result = result.replace(pattern, " ");
  }
  return result;
}

export function normalizeForModeration(text: string) {
  const base = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const leet = base
    .replace(/[4@]/g, "a")
    .replace(/3/g, "e")
    .replace(/[1!|]/g, "i")
    .replace(/0/g, "o")
    .replace(/[5$]/g, "s")
    .replace(/7/g, "t")
    .replace(/8/g, "b")
    .replace(/9/g, "g");

  // Evasão do tipo "n a z i s t a": só usamos a versão compacta quando há uma
  // sequência de letras isoladas, para não criar falsos positivos em textos
  // normais.
  const compact = /(?:\b[a-z0-9]\s+){2,}[a-z0-9]\b/i.test(base) ? leet.replace(/\s+/g, "") : "";

  return { plain: base, leet, compact };
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Aceita singular e plural sem precisar listar cada variação:
 * "menina gostosa" também encontra "meninas gostosas".
 */
function phraseRegex(pattern: string) {
  const words = pattern.split(" ").map((word) => {
    if (!/[a-z]$/.test(word)) return escapeRegex(word);
    const stem = word.endsWith("s") && word.length > 2 ? word.slice(0, -1) : word;
    return `${escapeRegex(stem)}(?:s|es)?`;
  });
  return new RegExp(`(?:^| )${words.join(" +")}(?=$| )`, "i");
}

function ruleMatches(rule: TermRule, plain: string, leet: string, compact: string) {
  const pattern = rule.pattern;
  const compactPattern = pattern.replace(/ /g, "");
  const compactHit = compactPattern.length >= 4 && compact.includes(compactPattern);
  if (rule.mode === "phrase") {
    const regex = phraseRegex(pattern);
    return regex.test(plain) || regex.test(leet) || compactHit;
  }
  const regex = new RegExp(`(?:^| )${escapeRegex(pattern)}[a-z]*`, "i");
  return regex.test(plain) || regex.test(leet) || compactHit;
}

function makeSnippet(text: string, term: string) {
  const normalized = text.replace(/\s+/g, " ").trim();
  const index = normalized.toLowerCase().indexOf(term.slice(0, Math.min(term.length, 12)));
  if (index < 0) return normalized.slice(0, 180);
  const start = Math.max(0, index - 60);
  const end = Math.min(normalized.length, index + term.length + 80);
  return `${start > 0 ? "…" : ""}${normalized.slice(start, end)}${end < normalized.length ? "…" : ""}`;
}

export function detectContent(parts: Array<string | null | undefined>): ModerationDetection {
  const original = parts.filter((part): part is string => Boolean(part && part.trim())).join("\n");
  if (!original) {
    return { detected: false, matches: [], categories: [], labels: [], terms: [], severity: "low", score: 0 };
  }

  const { plain, leet, compact } = normalizeForModeration(original);
  const safePlain = stripSafeContexts(plain);
  const safeLeet = stripSafeContexts(leet);
  const safeCompact = compact;
  const matches: ModerationMatch[] = [];

  for (const rule of RULES) {
    const terms = rule.terms
      .filter((term) => ruleMatches(term, safePlain, safeLeet, safeCompact))
      .map((term) => term.pattern);
    if (!terms.length) continue;

    matches.push({
      category: rule.category,
      label: rule.label,
      severity: rule.severity,
      terms,
      snippet: makeSnippet(original, terms[0]),
    });
  }

  const categories = Array.from(new Set(matches.map((match) => match.category)));
  const labels = Array.from(new Set(matches.map((match) => match.label)));
  const terms = Array.from(new Set(matches.flatMap((match) => match.terms)));
  const severity = matches.reduce<ModerationSeverity>(
    (worst, match) => (SEVERITY_SCORE[match.severity] > SEVERITY_SCORE[worst] ? match.severity : worst),
    "low"
  );

  return {
    detected: matches.length > 0,
    matches,
    categories,
    labels,
    terms,
    severity,
    score: matches.reduce((total, match) => total + SEVERITY_SCORE[match.severity], 0),
  };
}

export const SEVERITY_LABEL: Record<ModerationSeverity, string> = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
  critical: "Crítica",
};
