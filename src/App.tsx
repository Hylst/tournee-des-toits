import { useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/GameEngine';

export default function App() {
  const ref = useRef<HTMLElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let engine: GameEngine | null = null;
    try {
      engine = new GameEngine(el);
      engine.start();
    } catch (e) {
      console.error(e);
      setError(e instanceof Error ? e.message : String(e));
    }
    return () => {
      engine?.dispose();
    };
  }, []);

  return (
    <main ref={ref} className="game-root" aria-label="La Tournée des Toits">
      {error && (
        <div className="fatal">
          <h2>La Tournée des Toits</h2>
          <p>WebGL indisponible : ce jeu nécessite un navigateur moderne avec WebGL activé.</p>
          <code>{error}</code>
        </div>
      )}
    </main>
  );
}
