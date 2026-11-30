import { createRoot } from 'react-dom/client'
import App from './App'
import './styles/global.css'
import { useStore } from './store/useStore'
import { controller } from './store/controller'

// 说明：不启用 StrictMode。开发环境下 StrictMode 会把 R3F Canvas 与物理循环
// 双重挂载/卸载一次，既浪费一次 WebGL 初始化，也会在控制台留下 unmount 警告。
createRoot(document.getElementById('root')!).render(<App />)

// 调试/自动化入口：便于在控制台或端到端测试中读取引擎状态
;(window as unknown as Record<string, unknown>).__COSMOS__ = { controller, store: useStore }
