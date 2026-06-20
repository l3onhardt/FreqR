import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './styles/globals.css'

// Add gradient background before mounting React app
const gradientBg = document.createElement('div');
gradientBg.className = 'gradient-background';
document.body.insertBefore(gradientBg, document.getElementById('root'));

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
