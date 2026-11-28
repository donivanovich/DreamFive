import {
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

const MOVE_CANCEL_PX = 10;

export interface MenuPosition {
  readonly x: number;
  readonly y: number;
}

function shouldIgnoreTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return true;
  }
  return Boolean(
    target.closest(
      '[data-content-card="true"], [data-appearance-menu="true"], [role="menu"], [role="dialog"], button, a, input, select, textarea, label, table, tr',
    ),
  );
}

function clampMenuPosition(clientX: number, clientY: number): MenuPosition {
  if (typeof window === 'undefined') {
    return { x: clientX, y: clientY };
  }
  const width = 264;
  const height = 220;
  return {
    x: Math.max(12, Math.min(clientX, window.innerWidth - width - 12)),
    y: Math.max(12, Math.min(clientY, window.innerHeight - height - 12)),
  };
}

export function useAppearanceBackgroundHandlers() {
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);
  const menuOpenRef = useRef(false);
  const pointerStartRef = useRef<{
    readonly x: number;
    readonly y: number;
    readonly pointerId: number;
  } | null>(null);

  useEffect(() => {
    menuOpenRef.current = menuPos !== null;
  }, [menuPos]);

  const clearTouchTap = useCallback(() => {
    pointerStartRef.current = null;
  }, []);

  const closeMenu = useCallback(() => {
    setMenuPos(null);
  }, []);

  const onContextMenu = useCallback(
    (event: ReactMouseEvent<HTMLElement>) => {
      if (event.defaultPrevented || shouldIgnoreTarget(event.target)) {
        return;
      }
      event.preventDefault();
      clearTouchTap();
      setMenuPos(clampMenuPosition(event.clientX, event.clientY));
    },
    [clearTouchTap],
  );

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') {
      return;
    }
    if (menuOpenRef.current || shouldIgnoreTarget(event.target)) {
      return;
    }
    pointerStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
    };
  }, []);

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const start = pointerStartRef.current;
      if (start?.pointerId !== event.pointerId) {
        return;
      }
      const dx = Math.abs(event.clientX - start.x);
      const dy = Math.abs(event.clientY - start.y);
      if (dx > MOVE_CANCEL_PX || dy > MOVE_CANCEL_PX) {
        clearTouchTap();
      }
    },
    [clearTouchTap],
  );

  const onPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const start = pointerStartRef.current;
      if (start?.pointerId !== event.pointerId) {
        return;
      }
      clearTouchTap();
      const dx = Math.abs(event.clientX - start.x);
      const dy = Math.abs(event.clientY - start.y);
      if (dx <= MOVE_CANCEL_PX && dy <= MOVE_CANCEL_PX) {
        setMenuPos(clampMenuPosition(event.clientX, event.clientY));
      }
    },
    [clearTouchTap],
  );

  useEffect(() => {
    return () => {
      clearTouchTap();
    };
  }, [clearTouchTap]);

  return {
    menuPos,
    closeMenu,
    backgroundHandlers: {
      onContextMenu,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: clearTouchTap,
    },
  };
}
