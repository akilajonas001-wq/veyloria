/**
 * Marcação leve das fichas de personagem.
 *
 * A ideia é permitir que a ficha seja um texto livre, mas com alguns comandos
 * simples que o site transforma em estilo:
 *
 *   [c]   centraliza o texto até o próximo parágrafo
 *   [i]   deixa o texto em itálico até o próximo parágrafo
 *   [ci]  centraliza e deixa em itálico
 *   [cor:#a78bfa] define a cor do texto até o próximo parágrafo
 *   [img] ou [img:/uploads/sheets/foto.png] insere uma imagem
 *
 * Um parágrafo termina em uma linha em branco. Comandos valem para a linha em
 * que aparecem e continuam nas linhas seguintes do mesmo parágrafo.
 */

export const SHEET_COLOR_PALETTE = [
  { name: "Lavanda", value: "#c4b5fd" },
  { name: "Violeta", value: "#a78bfa" },
  { name: "Céu", value: "#7dd3fc" },
  { name: "Menta", value: "#86efac" },
  { name: "Dourado", value: "#f5d489" },
  { name: "Pêssego", value: "#fdba74" },
  { name: "Rosa", value: "#f9a8d4" },
  { name: "Prata", value: "#e5e9f7" },
] as const;

const NAMED_COLORS: Record<string, string> = {
  lavanda: "#c4b5fd",
  violeta: "#a78bfa",
  roxo: "#a78bfa",
  azul: "#93c5fd",
  ceu: "#7dd3fc",
  ciano: "#67e8f9",
  verde: "#86efac",
  menta: "#86efac",
  amarelo: "#fde68a",
  dourado: "#f5d489",
  ouro: "#f5d489",
  laranja: "#fdba74",
  pessego: "#fdba74",
  vermelho: "#fca5a5",
  rosa: "#f9a8d4",
  branco: "#f8fafc",
  prata: "#e5e9f7",
  cinza: "#cbd5e1",
  lilas: "#ddd6fe",
};

const TOKEN_SOURCE = String.raw`\[(ci|c|i|c-?img(?::([^\]\s]+))?|img(?::([^\]\s]+))?|imag(?::([^\]\s]+))?|cor(?:[:=]\s*([^\]\s]+))?)\]`;

export type SheetTextPart = {
  type: "text";
  text: string;
  italic: boolean;
  color: string | null;
};

export type SheetImagePart = {
  type: "image";
  url: string | null;
  /** Índice do `[img]` sem URL, usado para o botão de envio na prévia. */
  placeholder: number | null;
};

export type SheetPart = SheetTextPart | SheetImagePart;

export type SheetMarkupLine = {
  align: "left" | "center";
  /** Alinhamento das imagens da linha; não herda o `[c]` do texto. */
  imageAlign: "left" | "center";
  parts: SheetPart[];
  blank: boolean;
};

type SheetStyleState = {
  center: boolean;
  italic: boolean;
  color: string | null;
  /** `[c-img]` centraliza as imagens até a próxima linha em branco. */
  imageCenter: boolean;
};

const EMPTY_STATE: SheetStyleState = { center: false, italic: false, color: null, imageCenter: false };

export function normalizeSheetColor(value: string | null | undefined): string | null {
  if (!value) return null;
  const raw = value.trim().toLowerCase().replace(/^["']|["']$/g, "");
  if (!raw) return null;
  if (NAMED_COLORS[raw]) return NAMED_COLORS[raw];
  if (/^#[0-9a-f]{3}$/.test(raw)) {
    return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`;
  }
  if (/^#[0-9a-f]{6}$/.test(raw)) return raw;
  if (/^#[0-9a-f]{8}$/.test(raw)) return raw.slice(0, 7);
  return null;
}

export function isSheetImageUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  return value.startsWith("/uploads/") || /^https:\/\/[^\s]+$/i.test(value);
}

export function parseSheetMarkup(content: string | null | undefined): SheetMarkupLine[] {
  if (!content) return [];
  const lines: SheetMarkupLine[] = [];
  let state: SheetStyleState = { ...EMPTY_STATE };
  let placeholder = 0;

  const rawLines = content.replace(/\r\n?/g, "\n").split("\n");
  // Um `[c-img]` sozinho vira o botão de enviar imagem apenas quando o
  // parágrafo não tem outra imagem; se tiver, ele só centraliza essa imagem.
  const paragraphHasImage = rawLines.map(() => false);
  let paragraphStart = 0;
  for (let index = 0; index <= rawLines.length; index += 1) {
    const boundary = index === rawLines.length || !rawLines[index].trim();
    if (!boundary) continue;
    const hasImage = rawLines
      .slice(paragraphStart, index)
      .some((line) => /\[(?:img|imag)(?::[^\]\s]+)?\]/i.test(line));
    for (let line = paragraphStart; line < index; line += 1) paragraphHasImage[line] = hasImage;
    paragraphStart = index + 1;
  }

  for (let lineIndex = 0; lineIndex < rawLines.length; lineIndex += 1) {
    const rawLine = rawLines[lineIndex];
    if (!rawLine.trim()) {
      lines.push({ align: "left", imageAlign: "left", parts: [], blank: true });
      state = { ...EMPTY_STATE };
      continue;
    }

    const parts: SheetPart[] = [];
    const matcher = new RegExp(TOKEN_SOURCE, "gi");
    let lineAlign: "left" | "center" = state.center ? "center" : "left";
    let lineImageCenter = state.imageCenter;
    let cursor = 0;
    let match: RegExpExecArray | null;

    while ((match = matcher.exec(rawLine))) {
      const before = rawLine.slice(cursor, match.index);
      if (before) {
        parts.push({ type: "text", text: before, italic: state.italic, color: state.color });
      }

      const token = match[1].toLowerCase();
      if (token === "c") {
        state.center = true;
        lineAlign = "center";
        // `[c][img]` na mesma linha centraliza a imagem; o `[c]` sozinho não
        // deve centralizar imagens das linhas seguintes.
        lineImageCenter = true;
      } else if (token === "i") {
        state.italic = true;
      } else if (token === "ci") {
        state.center = true;
        state.italic = true;
        lineAlign = "center";
        lineImageCenter = true;
      } else if (token.startsWith("c-img") || token.startsWith("cimg")) {
        state.imageCenter = true;
        lineImageCenter = true;
        const centeredUrl = match[2] || null;
        if (centeredUrl) {
          // `[c-img:URL]` insere a imagem já centralizada.
          const url = isSheetImageUrl(centeredUrl) ? centeredUrl : null;
          parts.push({ type: "image", url, placeholder: url ? null : placeholder });
          if (!url) placeholder += 1;
        } else if (!paragraphHasImage[lineIndex]) {
          // `[c-img]` sozinho vira o botão de envio da imagem centralizada.
          parts.push({ type: "image", url: null, placeholder });
          placeholder += 1;
        }
      } else if (token.startsWith("cor")) {
        state.color = normalizeSheetColor(match[5]) ?? "#f5d489";
      } else if (token.startsWith("img")) {
        const rawUrl = match[3] || match[4] || null;
        const url = rawUrl && isSheetImageUrl(rawUrl) ? rawUrl : null;
        parts.push({ type: "image", url, placeholder: url ? null : placeholder });
        if (!url) placeholder += 1;
      }

      cursor = match.index + match[0].length;
    }

    const rest = rawLine.slice(cursor);
    if (rest) {
      parts.push({ type: "text", text: rest, italic: state.italic, color: state.color });
    }

    lines.push({
      align: lineAlign,
      imageAlign: lineImageCenter ? "center" : "left",
      parts,
      blank: parts.length === 0,
    });
  }

  return lines;
}

export function stripSheetMarkup(content: string | null | undefined): string {
  if (!content) return "";
  return content.replace(new RegExp(TOKEN_SOURCE, "gi"), " ").replace(/\s+/g, " ").trim();
}

export function sheetFirstLine(content: string | null | undefined): string {
  if (!content) return "";
  for (const line of content.replace(/\r\n?/g, "\n").split("\n")) {
    const clean = stripSheetMarkup(line);
    if (clean) return clean;
  }
  return "";
}

/** Mantém o botão de imagem correto quando uma imagem é enviada pela prévia. */
export function replaceSheetImageToken(content: string, placeholderIndex: number, url: string): string {
  let seen = -1;
  return content.replace(/\[(?:c-?img|img|imag)\]/gi, (token) => {
    seen += 1;
    if (seen !== placeholderIndex) return token;
    return /^\[c/i.test(token) ? `[c-img:${url}]` : `[img:${url}]`;
  });
}

/** Converte fichas antigas (campos separados) para o novo formato de anotações. */
export function legacySheetContent(data: Record<string, string> | null | undefined): string {
  if (!data) return "";
  const get = (key: string) => (data[key] ?? "").trim();
  const paragraphs: string[] = [];
  const name = get("character_name");
  if (name) paragraphs.push(`[c]${name}`);

  const meta = [get("race"), get("class"), get("age")].filter(Boolean).join(" · ");
  if (meta) paragraphs.push(`[ci]${meta}`);

  const sections: [string, string][] = [
    ["Aparência", "appearance"],
    ["Personalidade", "personality"],
    ["História", "history"],
    ["Habilidades", "abilities"],
    ["Equipamentos", "equipment"],
    ["Anotações", "notes"],
  ];
  for (const [label, key] of sections) {
    const value = get(key);
    if (value) paragraphs.push(`${label}\n${value}`);
  }

  return paragraphs.join("\n\n");
}
