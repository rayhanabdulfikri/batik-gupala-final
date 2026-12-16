import { useCallback, useEffect, useRef, useState } from 'react';

const EDGE_REPEAT_MS = 650;

const orderPair = (first, second) =>
  first <= second ? [first, second] : [second, first];

const readIso = (element) => element?.closest?.('[data-iso]')?.dataset.iso || '';

const readEdge = (element) => element?.closest?.('[data-edge]')?.dataset.edge || '';

/*
 * Pilihan rentang tanggal (awal dan akhir) untuk kalender.
 * Cara memilih: ketuk satu hari (rentang 1 hari), ketuk hari kedua (rentang tanpa putus),
 * geser pointer melintasi hari, atau ketik tanggal awal dan akhir.
 * Pratinjau: hover mouse setelah hari awal dipilih, dan pratinjau langsung saat menggeser
 * (mouse, pena, atau sentuh). Saat geser mencapai tepi kalender (di luar grid atau tombol
 * bulan dengan data-edge), onEdge(arah) dipanggil berulang untuk pindah bulan.
 * onEdge mengembalikan tanggal ISO tujuan perpanjangan rentang, atau string kosong.
 */
export default function useRangeSelection({ onEdge } = {}) {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [isPending, setIsPending] = useState(false);
  const [hoverIso, setHoverIso] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const gridRef = useRef(null);
  const dragRef = useRef({ anchor: '', moved: false });
  const edgeRef = useRef({ direction: 0, timer: null });
  const onEdgeRef = useRef(onEdge);

  useEffect(() => {
    onEdgeRef.current = onEdge;
  }, [onEdge]);

  const setPair = (first, second) => {
    const [from, to] = orderPair(first, second);
    setStart(from);
    setEnd(to);
  };

  const reset = (from = '', to = '') => {
    setStart(from);
    setEnd(to);
    setIsPending(false);
    setHoverIso('');
  };

  const changeStart = (value) => {
    setStart(value);
    if (value && (!end || value > end)) {
      setEnd(value);
    }
    setIsPending(false);
  };

  const changeEnd = (value) => {
    setEnd(value);
    if (value && (!start || value < start)) {
      setStart(value);
    }
    setIsPending(false);
  };

  const clearEdge = useCallback(() => {
    window.clearInterval(edgeRef.current.timer);
    edgeRef.current = { direction: 0, timer: null };
  }, []);

  const extendToEdge = useCallback((direction) => {
    const target = onEdgeRef.current?.(direction);
    const { anchor } = dragRef.current;
    if (target && anchor) {
      dragRef.current.moved = true;
      setStart(anchor <= target ? anchor : target);
      setEnd(anchor <= target ? target : anchor);
    }
  }, []);

  const updateEdge = useCallback(
    (event, target) => {
      const rect = gridRef.current?.getBoundingClientRect();
      let direction = 0;
      const buttonEdge = readEdge(target);
      if (buttonEdge) {
        direction = buttonEdge === 'next' ? 1 : -1;
      } else if (rect) {
        if (event.clientY < rect.top || event.clientX < rect.left) {
          direction = -1;
        } else if (event.clientY > rect.bottom || event.clientX > rect.right) {
          direction = 1;
        }
      }
      if (direction === edgeRef.current.direction) {
        return;
      }
      clearEdge();
      if (direction === 0) {
        return;
      }
      extendToEdge(direction);
      edgeRef.current = {
        direction,
        timer: window.setInterval(() => extendToEdge(direction), EDGE_REPEAT_MS),
      };
    },
    [clearEdge, extendToEdge],
  );

  useEffect(() => {
    if (!isDragging) {
      return undefined;
    }
    const stopDragging = () => {
      clearEdge();
      dragRef.current.anchor = '';
      setIsDragging(false);
    };
    const handleMove = (event) => {
      const drag = dragRef.current;
      if (!drag.anchor) {
        return;
      }
      if (event.buttons === 0) {
        stopDragging();
        return;
      }
      const target = document.elementFromPoint(event.clientX, event.clientY);
      updateEdge(event, target);
      const iso = readIso(target);
      if (!iso || (iso === drag.anchor && !drag.moved)) {
        return;
      }
      drag.moved = true;
      setPair(drag.anchor, iso);
      setIsPending(false);
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', stopDragging);
    window.addEventListener('pointercancel', stopDragging);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', stopDragging);
      window.removeEventListener('pointercancel', stopDragging);
      clearEdge();
    };
  }, [isDragging, clearEdge, updateEdge]);

  const handlePointerDown = (event) => {
    const iso = readIso(event.target);
    const isTouchContinuation = isPending && event.pointerType === 'touch';
    dragRef.current = {
      anchor: iso ? (isTouchContinuation && start) || iso : '',
      moved: false,
    };
    setIsDragging(Boolean(iso));
  };

  const handlePointerOver = (event) => {
    if (!isPending || event.pointerType === 'touch') {
      return;
    }
    setHoverIso(readIso(event.target));
  };

  const handleDayClick = (iso) => {
    if (dragRef.current.moved) {
      dragRef.current.moved = false;
      return;
    }
    setHoverIso('');
    if (isPending) {
      setPair(start, iso);
      setIsPending(false);
      return;
    }
    setPair(iso, iso);
    setIsPending(true);
  };

  const getDayClass = (iso) => {
    if (isPending && hoverIso && hoverIso !== start) {
      const [from, to] = orderPair(start, hoverIso);
      if (iso === start) {
        return `is-edge ${start <= hoverIso ? 'is-start' : 'is-end'}`;
      }
      if (iso === hoverIso) {
        return `is-preview-edge ${start <= hoverIso ? 'is-end' : 'is-start'}`;
      }
      return iso > from && iso < to ? 'is-preview' : '';
    }
    if (!start || iso < start || iso > end) {
      return '';
    }
    const edgeClass = iso === start ? 'is-edge is-start' : 'is-edge';
    if (iso === start || iso === end) {
      return iso === end ? `${edgeClass} is-end` : edgeClass;
    }
    return 'is-selected';
  };

  return {
    start,
    end,
    gridRef,
    reset,
    changeStart,
    changeEnd,
    getDayClass,
    handleDayClick,
    gridHandlers: {
      onPointerDown: handlePointerDown,
      onPointerOver: handlePointerOver,
      onPointerLeave: () => setHoverIso(''),
    },
  };
}
