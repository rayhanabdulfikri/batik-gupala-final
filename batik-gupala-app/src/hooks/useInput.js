import { useState, useCallback } from 'react';

// Hook input terkontrol sederhana: const [value, onChange, setValue] = useInput('')
export default function useInput(initial = '') {
  const [value, setValue] = useState(initial);
  const onChange = useCallback((e) => setValue(e.target.value), []);
  return [value, onChange, setValue];
}
