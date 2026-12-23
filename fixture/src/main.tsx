import { createRoot } from 'react-dom/client'
import './style.css'

function Probe() {
  return (
    <main>
      <header>
        <strong>◩ DeployDock</strong>
        <span>01 / FLIGHT CHECK</span>
      </header>
      <section>
        <p>REACT + VITE</p>
        <h1>
          Site online<span>.</span>
        </h1>
        <a href="/flight/check">Check a nested route ↗</a>
      </section>
      <footer>
        <span>REQUEST PATH</span>
        <code>{location.pathname}</code>
      </footer>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<Probe />)
