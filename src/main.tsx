import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import App from './App'
import { preloadSfx } from './lib/sfx'
import { startSwUpdates } from './lib/swUpdate'
import './styles/tokens.css'
import './styles/app.css'
import './styles/theme.css'
import './styles/nes.css'
import './styles/play-ux.css'
import './styles/play-geo.css'

document.body.classList.add('app-world')
preloadSfx()
// 新版的檢查與套用時機見 lib/swUpdate.ts
startSwUpdates()

// data router：遊戲中按手機「返回」鍵要用 useBlocker 攔下來確認；路由本身仍寫在 App 的 <Routes>
const router = createBrowserRouter([{ path: '*', element: <App /> }], { basename: '/island' })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
