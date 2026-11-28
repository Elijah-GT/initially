import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { Probe } from './probe/Probe';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

/** Hash routes: #/probe is the Phase 0 probe; anything else is the typing screen. #/eval arrives in Phase 3. */
function Root() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onChange = () => setHash(location.hash);
    addEventListener('hashchange', onChange);
    return () => removeEventListener('hashchange', onChange);
  }, []);
  return hash === '#/probe' ? <Probe /> : <App />;
}

createRoot(root).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
