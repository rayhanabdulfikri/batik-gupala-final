import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icons.jsx';

const POPOVER_WIDTH = 250;

/*
 * Tombol (i) kecil dengan tooltip singkat.
 * Tooltip memakai portal agar tidak terpotong container yang scroll/overflow.
 */
export default function InfoTip({
  text,
  label = 'Panduan',
  align = 'start',
  className = '',
}) {
  const buttonRef = useRef(null);
  const [position, setPosition] = useState(null);

  const show = useCallback(() => {
    const button = buttonRef.current;
    if (!button || !text) {
      return;
    }
    const rect = button.getBoundingClientRect();
    const width = Math.min(POPOVER_WIDTH, window.innerWidth - 24);
    const preferredLeft = align === 'end' ? rect.right - width : rect.left;
    const left = Math.max(12, Math.min(preferredLeft, window.innerWidth - width - 12));
    const below = rect.bottom + 8;
    const hasRoomBelow = below + 96 <= window.innerHeight;
    setPosition({
      left,
      width,
      top: hasRoomBelow ? below : rect.top - 8,
      placement: hasRoomBelow ? 'below' : 'above',
    });
  }, [align, text]);

  const hide = useCallback(() => setPosition(null), []);

  useEffect(() => {
    if (!position) {
      return undefined;
    }
    const close = () => setPosition(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [position]);

  if (!text) {
    return null;
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`gh-infotip ${className}`.trim()}
        aria-label={`${label}: ${text}`}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (position) {
            hide();
          } else {
            show();
          }
        }}
      >
        <Icon name="info" size={12} strokeWidth={2.2} />
      </button>
      {position &&
        createPortal(
          <span
            role="tooltip"
            className={`gh-infotip-popover is-${position.placement}`}
            style={{
              left: `${position.left}px`,
              top: `${position.top}px`,
              width: `${position.width}px`,
            }}
          >
            {text}
          </span>,
          document.body,
        )}
    </>
  );
}
