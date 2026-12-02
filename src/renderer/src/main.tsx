import { createRoot } from 'react-dom/client'
import './styles.css'
import { App } from './App'
import { OutputPage } from './pages/OutputPage'
import { StagePage } from './pages/StagePage'
import { CountdownPage } from './pages/CountdownPage'
import { PhotoPage } from './pages/PhotoPage'

const route = location.hash.replace(/^#\/?/, '').split('?')[0]
const root = createRoot(document.getElementById('root')!)

if (route === 'output') {
  document.body.classList.add('output-page')
  root.render(<OutputPage />)
} else if (route === 'photo') {
  document.body.classList.add('output-page')
  root.render(<PhotoPage />)
} else if (route === 'countdown') {
  document.body.classList.add('output-page')
  root.render(<CountdownPage />)
} else if (route === 'stage') {
  document.body.classList.add('stage-page')
  root.render(<StagePage />)
} else {
  root.render(<App />)
}
