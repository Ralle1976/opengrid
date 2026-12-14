import { useState, useCallback, useRef } from 'react';

interface UseDragDropOptions {
  accept: string;
  onDrop: (data: unknown) => void;
}

export function useDragDrop({ accept, onDrop }: UseDragDropOptions) {
  const [isOver, setIsOver] = useState(false);
  const [canDrop, setCanDrop] = useState(false);
  const counterRef = useRef(0);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const types = e.dataTransfer.types;
    const canAccept = types.includes(`application/json`) || types.includes(accept);
    setCanDrop(canAccept);
    setIsOver(true);
  }, [accept]);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    counterRef.current -= 1;
    if (counterRef.current === 0) {
      setIsOver(false);
      setCanDrop(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsOver(false);
    setCanDrop(false);
    counterRef.current = 0;

    try {
      const data = e.dataTransfer.getData('application/json');
      if (data) {
        onDrop(JSON.parse(data));
      }
    } catch {
      // Ignore invalid JSON
    }
  }, [onDrop]);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    counterRef.current += 1;
    const types = e.dataTransfer.types;
    const canAccept = types.includes(`application/json`) || types.includes(accept);
    setCanDrop(canAccept);
    setIsOver(true);
  }, [accept]);

  return {
    dropTargetProps: {
      onDragOver: handleDragOver,
      onDragLeave: handleDragLeave,
      onDrop: handleDrop,
      onDragEnter: handleDragEnter,
    },
    isOver,
    canDrop,
  };
}