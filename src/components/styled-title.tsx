import { cn } from "@/lib/utils";
import { titleChipStyle, titleEffectClass, titleInlineStyle } from "@/lib/title-style";
import type { StyledTitle as StyledTitleType } from "@/types";

export function StyledTitle({
  title,
  className,
  as: Tag = "span",
  variant = "inline",
}: {
  title: StyledTitleType;
  className?: string;
  as?: "span" | "div" | "h1" | "h2";
  /** "hero" é o título principal do perfil; "compact" são os secundários. */
  variant?: "inline" | "hero" | "compact";
}) {
  return (
    <Tag
      className={cn(
        "title-chip",
        variant === "hero" && "title-chip-hero",
        variant === "compact" && "title-chip-compact",
        className
      )}
      style={titleChipStyle(title.style)}
    >
      <span
        className={cn("styled-title", titleEffectClass(title.style.effect))}
        style={titleInlineStyle(title.style)}
      >
        {title.text}
      </span>
    </Tag>
  );
}

export function TitleRow({
  titles,
  className,
  max = 5,
  size = "sm",
}: {
  titles: StyledTitleType[];
  className?: string;
  max?: number;
  /** "sm" compacta os chips para listas/cards; "md" respeita o tamanho escolhido no título. */
  size?: "sm" | "md";
}) {
  if (!titles?.length) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-2", size === "sm" && "title-row-sm", className)}>
      {titles.slice(0, max).map((title) => (
        <StyledTitle key={title.user_title_id ?? title.id} title={title} />
      ))}
    </div>
  );
}
