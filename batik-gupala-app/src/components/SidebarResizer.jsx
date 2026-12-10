import { useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext.jsx';

const KEYBOARD_STEP = 16;
const COLLAPSE_MARGIN = 48;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/*
 * Pegangan tarik untuk mengubah lebar sidebar (desktop dan tablet).
 * Tarik ke kiri melewati batas minimum untuk menciutkan menjadi rail ikon.
 * Dukungan keyboard: panah kiri/kanan, Home untuk reset.
 */
export default function SidebarResizer({
  width,
  min,
  max,
  defaultWidth,
  onResize,
  onCollapse,
  onDragChange,
}) {
  const { t } = useLanguage();
  const [isDragging, setIsDragging] = useState(false);

  const startDrag = (event) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    onDragChange(true);
  };

  const moveDrag = (event) => {
    if (isDragging) {
      onResize(clamp(event.clientX, min, max));
    }
  };

  const endDrag = (event) => {
    if (!isDragging) {
      return;
    }
    setIsDragging(false);
    onDragChange(false);
    if (event.clientX < min - COLLAPSE_MARGIN) {
      onCollapse();
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      onResize(clamp(width - KEYBOARD_STEP, min, max));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      onResize(clamp(width + KEYBOARD_STEP, min, max));
    } else if (event.key === 'Home') {
      event.preventDefault();
      onResize(defaultWidth);
    }
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t('Ubah lebar sidebar')}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(width)}
      tabIndex={0}
      className={`gh-sidebar-resizer ${isDragging ? 'is-dragging' : ''}`}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={() => onResize(defaultWidth)}
      onKeyDown={handleKeyDown}
    />
  );
}
