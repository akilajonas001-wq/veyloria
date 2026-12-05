import { titleFontStack, type TitleStyle } from "@/lib/titles";

export function titleEffectClass(effect: string) {
  if (effect === "solid") return "";
  return `title-effect-${effect}`;
}

/** Variáveis usadas pela "caixinha" do título. */
export function titleChipStyle(style: TitleStyle): React.CSSProperties {
  return {
    ["--title-color" as string]: style.color,
    ["--title-size" as string]: `${style.size}px`,
  };
}

/** Estilo aplicado ao texto (fonte, cor e efeito). */
export function titleInlineStyle(style: Pick<TitleStyle, "color" | "font">): React.CSSProperties {
  return {
    color: style.color,
    fontFamily: titleFontStack(style.font),
    ["--title-color" as string]: style.color,
  };
}
