import ReactDOM from 'react-dom/client';
import App from './App';
import { benchmarkPhysics } from './tests/performance';
import './styles/main.css';
import './styles/responsive.css';
import './styles/refinements.css';
import './styles/layout-fix.css';
import './styles/mobile-fix.css';
import './styles/timeline.css';

ReactDOM.createRoot(document.getElementById('root')!).render(<App/>);
// Read-only diagnostics for reproducible local performance verification.
Object.assign(globalThis, { cosmosBenchmark: benchmarkPhysics });
