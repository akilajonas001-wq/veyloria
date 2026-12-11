import type { CSSProperties } from "react";
import { Pencil } from "lucide-react";
import { StyledTitle } from "@/components/styled-title";
import { cn } from "@/lib/utils";
import type { StyledTitle as StyledTitleType } from "@/types";

/**
 * Título principal do perfil.
 *
 * O primeiro título equipado ganha um brasão: linhas que se dissolvem nas
 * laterais, gemas com brilho na cor do título e um halo suave atrás. Os demais
 * continuam como chips compactos, para que vários títulos não dominem a
 * identidade. O lápis leva direto à seção de gerenciamento.
 */
export function ProfileTitleShowcase({
  titles,
  canEdit = false,
  primaryOnly = false,
  className,
}: {
  titles: StyledTitleType[];
  canEdit?: boolean;
  primaryOnly?: boolean;
  className?: string;
}) {
  if (!titles.length) return null;
  const [primary, ...rest] = titles;
  /* O tamanho salvo é respeitado, mas títulos longos ganham um teto
     proporcional ao texto: sem isso um título de 60 caracteres vira um cartão
     de cinco linhas e empurra a bio inteira para baixo. O texto nunca é
     cortado — só fica um pouco menor no brasão. */
  const length = primary.text.trim().length;
  const cap = length > 36 ? 20 : length > 26 ? 24 : length > 18 ? 28 : null;

  return (
    <div
      className={cn("profile-title-showcase", className)}
      style={
        {
          "--title-color": primary.style.color,
          ...(cap ? { "--title-cap": `${cap}px` } : {}),
        } as CSSProperties
      }
    >
      <span aria-hidden className="profile-title-aura" />
      <div className="profile-title-line">
        <span aria-hidden className="profile-title-rail" />
        <span aria-hidden className="profile-title-gem" />
        <span className="profile-title-primary">
          <StyledTitle title={primary} variant="hero" />
        </span>
        <span aria-hidden className="profile-title-gem profile-title-gem-end" />
        <span aria-hidden className="profile-title-rail profile-title-rail-end" />
        {canEdit && (
          <a
            href="#titles"
            className="profile-title-edit"
            aria-label="Gerenciar títulos"
            title="Gerenciar títulos"
          >
            <Pencil size={11} />
          </a>
        )}
      </div>
      {!primaryOnly && rest.length > 0 && (
        <div className="profile-title-rest">
          {rest.map((title) => (
            <StyledTitle
              key={title.user_title_id ?? title.id}
              title={title}
              variant="compact"
            />
          ))}
        </div>
      )}
    </div>
  );
}
