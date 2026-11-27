import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles/global.css'
import { useStore } from './store/useStore'
import { controller } from './store/controller'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// 调试/自动化入口：便于在控制台或端到端测试中读取引擎状态
;(window as unknown as Record<string, unknown>).__COSMOS__ = { controller, store: useStore }
