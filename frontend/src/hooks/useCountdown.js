import { useState, useEffect, useCallback } from 'react';

export function useCountdown(initialSeconds = 0) {
  const [countdown, setCountdown] = useState(initialSeconds);

  useEffect(() => {
    if (countdown <= 0) return undefined;
    const timer = setTimeout(() => setCountdown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const startCountdown = useCallback((seconds = 60) => {
    setCountdown(seconds);
  }, []);

  return { countdown, startCountdown };
}
