import { useCallback, useState } from 'react';
import { Toast } from '../components/ui';

/** Hook notifikasi singkat — pakai: const { toast, showToast } = useToast() */
export function useToast() {
  const [state, setState] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  const showToast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setState({ message, tone });
    window.setTimeout(() => setState(null), 3000);
  }, []);

  const toast = state ? <Toast message={state.message} tone={state.tone} /> : null;
  return { toast, showToast };
}
