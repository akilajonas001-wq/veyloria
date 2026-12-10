"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { UIEvent } from "react";

/** Quanto tempo as animações ficam pausadas depois do último evento de rolagem. */
const SCROLL_IDLE_MS = 180;
const SCROLLING_CLASS = "chat-scrolling";

/**
 * Rolagem de listas de mensagens.
 *
 * O estado de "perto do fim" só muda quando o usuário cruza o limite — antes,
 * cada evento de scroll disparava um render do chat inteiro. Enquanto a lista
 * desliza, as animações das molduras são pausadas por CSS: várias camadas com
 * máscara e filtro animando durante o scroll derrubavam a rolagem para 30fps.
 */
export function useChatScroll(threshold = 160) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const idleTimer = useRef<number | null>(null);
  const [nearBottom, setNearBottom] = useState(true);

  const onScroll = useCallback(
    (event: UIEvent<HTMLDivElement>) => {
      const element = event.currentTarget;
      const nextNearBottom =
        element.scrollHeight - element.scrollTop - element.clientHeight < threshold;

      if (nextNearBottom !== nearBottomRef.current) {
        nearBottomRef.current = nextNearBottom;
        setNearBottom(nextNearBottom);
      }

      const root = document.documentElement;
      if (!root.classList.contains(SCROLLING_CLASS)) {
        root.classList.add(SCROLLING_CLASS);
      }
      if (idleTimer.current !== null) window.clearTimeout(idleTimer.current);
      idleTimer.current = window.setTimeout(() => {
        root.classList.remove(SCROLLING_CLASS);
        idleTimer.current = null;
      }, SCROLL_IDLE_MS);
    },
    [threshold]
  );

  useEffect(() => {
    return () => {
      if (idleTimer.current !== null) window.clearTimeout(idleTimer.current);
      document.documentElement.classList.remove(SCROLLING_CLASS);
    };
  }, []);

  return { scrollRef, nearBottom, onScroll };
}
