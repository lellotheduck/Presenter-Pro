import { createRoot } from 'react-dom/client'
import './styles.css'
import { App } from './App'
import { OutputPage } from './pages/OutputPage'
import { StagePage } from './pages/StagePage'

const route = location.hash.replace(/^#\/?/, '').split('?')[0]
const root = createRoot(document.getElementById('root')!)

if (route === 'output') {
  document.body.classList.add('output-page')
  root.render(<OutputPage />)
} else if (route === 'stage') {
  document.body.classList.add('stage-page')
  root.render(<StagePage />)
} else {
  root.render(<App />)
}
