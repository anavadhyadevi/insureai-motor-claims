import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import Home from './pages/Home'
import FileClaim from './pages/FileClaim'
import Policies from './pages/Policies'
import DamageCheck from './pages/DamageCheck'
import QA from './pages/QA'
import FraudCheck from './pages/FraudCheck'

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col bg-gray-50">
        <Navbar />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/file-claim" element={<FileClaim />} />
            <Route path="/policies" element={<Policies />} />
            <Route path="/damage-check" element={<DamageCheck />} />
            <Route path="/qa" element={<QA />} />
            <Route path="/fraud-check" element={<FraudCheck />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </BrowserRouter>
  )
}
