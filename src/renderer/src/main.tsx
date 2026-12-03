import { createRoot } from 'react-dom/client'
import './styles.css'
import { App } from './App'
import { OutputPage } from './pages/OutputPage'
import { StagePage } from './pages/StagePage'
import { CountdownPage } from './pages/CountdownPage'
import { PhotoPage } from './pages/PhotoPage'
import { CameraMiniPage } from './pages/CameraMiniPage'
import { CameraLivePage } from './pages/CameraLivePage'

const route = location.hash.replace(/^#\/?/, '').split('?')[0]
const root = createRoot(document.getElementById('root')!)

if (route === 'output') {
  document.body.classList.add('output-page')
  root.render(<OutputPage />)
} else if (route === 'kamera') {
  document.body.classList.add('cam-mini-page')
  root.render(<CameraMiniPage />)
} else if (route === 'camera-live') {
  document.body.classList.add('output-page')
  root.render(<CameraLivePage />)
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
