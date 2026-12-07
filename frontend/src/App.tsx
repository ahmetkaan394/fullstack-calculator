import { Calculator } from './components/Calculator'
import './App.css'

function App() {
  return (
    <main className="app">
      <h1 className="app-title">Calculator</h1>
      <p className="app-subtitle">Arithmetic powered by the Go API</p>
      <Calculator />
    </main>
  )
}

export default App
