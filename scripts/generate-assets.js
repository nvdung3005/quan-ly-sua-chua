const fs = require('fs');
const path = require('path');

const assets = [
    // 1. SERVICES
    {
        file: 'public/images/services/thay-man-hinh.svg',
        svg: `<svg viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg1" x1="0" y1="0" x2="400" y2="240" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1E3A8A"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="screenGrad" x1="140" y1="30" x2="260" y2="210" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#38BDF8"/>
      <stop offset="50%" stop-color="#818CF8"/>
      <stop offset="100%" stop-color="#C084FC"/>
    </linearGradient>
  </defs>
  <rect width="400" height="240" rx="16" fill="url(#bg1)"/>
  <circle cx="200" cy="120" r="90" fill="#38BDF8" fill-opacity="0.08"/>
  <circle cx="200" cy="120" r="60" fill="#38BDF8" fill-opacity="0.12"/>
  
  <!-- Phone body shadow -->
  <rect x="145" y="30" width="110" height="180" rx="20" fill="#0284C7" fill-opacity="0.3"/>
  <!-- Phone chassis -->
  <rect x="140" y="25" width="120" height="190" rx="22" fill="#0F172A" stroke="#38BDF8" stroke-width="2.5"/>
  <!-- Screen glass -->
  <rect x="148" y="35" width="104" height="170" rx="14" fill="url(#screenGrad)"/>
  <!-- Notch/Dynamic Island -->
  <rect x="180" y="42" width="40" height="10" rx="5" fill="#0F172A"/>
  <circle cx="210" cy="47" r="2" fill="#38BDF8"/>
  
  <!-- Screen content: Wave / Display Test -->
  <path d="M 148 140 Q 174 120 200 135 T 252 130 L 252 205 L 148 205 Z" fill="#ffffff" fill-opacity="0.25"/>
  <path d="M 148 160 Q 174 140 200 155 T 252 150 L 252 205 L 148 205 Z" fill="#ffffff" fill-opacity="0.35"/>
  
  <!-- Replacement Tools: Suction Cup & Spudger -->
  <path d="M 270 70 L 310 40 L 320 50 L 280 80 Z" fill="#38BDF8"/>
  <circle cx="270" cy="70" r="10" fill="#0284C7" stroke="#BAE6FD" stroke-width="2"/>
  <path d="M 100 160 L 135 130 L 125 120 L 90 150 Z" fill="#F59E0B"/>
  
  <!-- Sparkles -->
  <path d="M 285 140 L 290 155 L 305 160 L 290 165 L 285 180 L 280 165 L 265 160 L 280 155 Z" fill="#FDE047"/>
  <path d="M 105 75 L 108 85 L 118 88 L 108 91 L 105 101 L 102 91 L 92 88 L 102 85 Z" fill="#38BDF8"/>
  
  <!-- Text Label Badge -->
  <rect x="120" y="180" width="160" height="26" rx="13" fill="#0F172A" fill-opacity="0.85" stroke="#38BDF8" stroke-width="1.2"/>
  <text x="200" y="197" fill="#E0F2FE" font-size="11" font-family="system-ui, sans-serif" font-weight="700" text-anchor="middle">OLED / SUPER AMOLED</text>
</svg>`
    },
    {
        file: 'public/images/services/thay-pin.svg',
        svg: `<svg viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg2" x1="0" y1="0" x2="400" y2="240" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#064E3B"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="batGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#10B981"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>
    <linearGradient id="boltGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FEF08A"/>
      <stop offset="100%" stop-color="#F59E0B"/>
    </linearGradient>
  </defs>
  <rect width="400" height="240" rx="16" fill="url(#bg2)"/>
  <circle cx="200" cy="120" r="85" fill="#10B981" fill-opacity="0.1"/>
  
  <!-- Battery Outer Shell -->
  <rect x="120" y="55" width="160" height="110" rx="18" fill="#1E293B" stroke="#10B981" stroke-width="3"/>
  <!-- Battery Terminal -->
  <rect x="280" y="85" width="16" height="50" rx="6" fill="#10B981"/>
  
  <!-- Battery Charge Bars (100%) -->
  <rect x="132" y="68" width="30" height="84" rx="8" fill="url(#batGrad)"/>
  <rect x="168" y="68" width="30" height="84" rx="8" fill="url(#batGrad)"/>
  <rect x="204" y="68" width="30" height="84" rx="8" fill="url(#batGrad)"/>
  <rect x="240" y="68" width="28" height="84" rx="8" fill="url(#batGrad)"/>
  
  <!-- Lightning Bolt -->
  <path d="M 215 50 L 175 115 L 205 115 L 185 170 L 235 100 L 205 100 Z" fill="url(#boltGrad)" stroke="#1E293B" stroke-width="2.5"/>
  
  <!-- Health 100% Badge -->
  <rect x="130" y="180" width="140" height="26" rx="13" fill="#0F172A" stroke="#10B981" stroke-width="1.2"/>
  <text x="200" y="197" fill="#A7F3D0" font-size="11" font-family="system-ui, sans-serif" font-weight="700" text-anchor="middle">PIN ZIN CHÍNH HÃNG 100%</text>
  
  <!-- Sparkles -->
  <circle cx="100" cy="90" r="4" fill="#34D399"/>
  <circle cx="310" cy="160" r="5" fill="#FDE047"/>
</svg>`
    },
    {
        file: 'public/images/services/ep-kinh.svg',
        svg: `<svg viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg3" x1="0" y1="0" x2="400" y2="240" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#164E63"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="glassGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#67E8F9"/>
      <stop offset="100%" stop-color="#0891B2"/>
    </linearGradient>
  </defs>
  <rect width="400" height="240" rx="16" fill="url(#bg3)"/>
  <circle cx="200" cy="115" r="85" fill="#06B6D4" fill-opacity="0.1"/>
  
  <!-- Layer 1: Display base -->
  <path d="M 120 120 L 200 70 L 280 120 L 200 170 Z" fill="#1E293B" stroke="#0891B2" stroke-width="2"/>
  <!-- Layer 2: OCA Optical Glue (Middle glowing) -->
  <path d="M 120 100 L 200 50 L 280 100 L 200 150 Z" fill="#06B6D4" fill-opacity="0.35" stroke="#22D3EE" stroke-width="2"/>
  <!-- Layer 3: Glass top (Lamination) -->
  <path d="M 120 80 L 200 30 L 280 80 L 200 130 Z" fill="url(#glassGrad)" fill-opacity="0.8" stroke="#CFFAFE" stroke-width="2"/>
  
  <!-- Vacuum pressure arrows pointing down -->
  <path d="M 160 20 L 160 40 M 155 35 L 160 42 L 165 35" stroke="#A5F3FC" stroke-width="2" stroke-linecap="round"/>
  <path d="M 200 10 L 200 30 M 195 25 L 200 32 L 205 25" stroke="#A5F3FC" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M 240 20 L 240 40 M 235 35 L 240 42 L 245 35" stroke="#A5F3FC" stroke-width="2" stroke-linecap="round"/>
  
  <!-- Badge -->
  <rect x="110" y="180" width="180" height="26" rx="13" fill="#0F172A" stroke="#22D3EE" stroke-width="1.2"/>
  <text x="200" y="197" fill="#CFFAFE" font-size="11" font-family="system-ui, sans-serif" font-weight="700" text-anchor="middle">ÉP CHÂN KHÔNG • GIỮ MÀN ZIN</text>
</svg>`
    },
    {
        file: 'public/images/services/sua-mainboard.svg',
        svg: `<svg viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg4" x1="0" y1="0" x2="400" y2="240" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#311042"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="chipGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#A855F7"/>
      <stop offset="100%" stop-color="#6B21A8"/>
    </linearGradient>
  </defs>
  <rect width="400" height="240" rx="16" fill="url(#bg4)"/>
  <circle cx="200" cy="115" r="85" fill="#A855F7" fill-opacity="0.1"/>
  
  <!-- PCB Circuit Board -->
  <rect x="110" y="35" width="180" height="135" rx="12" fill="#1E1B4B" stroke="#818CF8" stroke-width="2"/>
  
  <!-- Circuit traces -->
  <path d="M 130 50 H 160 V 80 H 190" stroke="#F59E0B" stroke-width="1.8" stroke-linecap="round"/>
  <circle cx="130" cy="50" r="3" fill="#F59E0B"/>
  <path d="M 270 50 H 240 V 80 H 210" stroke="#F59E0B" stroke-width="1.8" stroke-linecap="round"/>
  <circle cx="270" cy="50" r="3" fill="#F59E0B"/>
  <path d="M 130 150 H 170 V 130" stroke="#38BDF8" stroke-width="1.8" stroke-linecap="round"/>
  <circle cx="130" cy="150" r="3" fill="#38BDF8"/>
  <path d="M 270 150 H 230 V 130" stroke="#38BDF8" stroke-width="1.8" stroke-linecap="round"/>
  <circle cx="270" cy="150" r="3" fill="#38BDF8"/>
  
  <!-- Main CPU / IC Chip -->
  <rect x="165" y="70" width="70" height="70" rx="8" fill="url(#chipGrad)" stroke="#E9D5FF" stroke-width="2"/>
  <!-- Chip Pins -->
  <g fill="#FBBF24">
    <rect x="175" y="62" width="6" height="8" rx="1"/><rect x="187" y="62" width="6" height="8" rx="1"/>
    <rect x="199" y="62" width="6" height="8" rx="1"/><rect x="211" y="62" width="6" height="8" rx="1"/>
    <rect x="175" y="140" width="6" height="8" rx="1"/><rect x="187" y="140" width="6" height="8" rx="1"/>
    <rect x="199" y="140" width="6" height="8" rx="1"/><rect x="211" y="140" width="6" height="8" rx="1"/>
  </g>
  <text x="200" y="110" fill="#FFFFFF" font-size="12" font-family="system-ui, sans-serif" font-weight="900" text-anchor="middle">CPU/IC</text>
  
  <!-- Badge -->
  <rect x="120" y="180" width="160" height="26" rx="13" fill="#0F172A" stroke="#C084FC" stroke-width="1.2"/>
  <text x="200" y="197" fill="#E9D5FF" font-size="11" font-family="system-ui, sans-serif" font-weight="700" text-anchor="middle">SỬA IC NGUỒN &amp; MAINBOARD</text>
</svg>`
    },
    {
        file: 'public/images/services/ve-sinh-may.svg',
        svg: `<svg viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg5" x1="0" y1="0" x2="400" y2="240" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#451A03"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="fanGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#F59E0B"/>
      <stop offset="100%" stop-color="#D97706"/>
    </linearGradient>
  </defs>
  <rect width="400" height="240" rx="16" fill="url(#bg5)"/>
  <circle cx="200" cy="115" r="85" fill="#F59E0B" fill-opacity="0.1"/>
  
  <!-- Cooling Fan housing -->
  <circle cx="160" cy="105" r="50" fill="#1E293B" stroke="#F59E0B" stroke-width="2.5"/>
  <circle cx="160" cy="105" r="16" fill="#F59E0B"/>
  <!-- Fan Blades -->
  <path d="M 160 89 C 175 75 190 85 180 95 Z" fill="url(#fanGrad)"/>
  <path d="M 176 105 C 190 120 180 135 170 125 Z" fill="url(#fanGrad)"/>
  <path d="M 160 121 C 145 135 130 125 140 115 Z" fill="url(#fanGrad)"/>
  <path d="M 144 105 C 130 90 140 75 150 85 Z" fill="url(#fanGrad)"/>
  
  <!-- Thermal Paste Syringe -->
  <g transform="translate(240, 50) rotate(35)">
    <rect x="0" y="0" width="22" height="70" rx="4" fill="#E2E8F0" stroke="#475569" stroke-width="2"/>
    <rect x="6" y="-14" width="10" height="15" fill="#38BDF8"/>
    <rect x="-4" y="-20" width="30" height="8" rx="2" fill="#0284C7"/>
    <rect x="8" y="70" width="6" height="20" fill="#94A3B8"/>
    <circle cx="11" cy="95" r="5" fill="#38BDF8"/>
  </g>
  
  <!-- Clean airflow waves -->
  <path d="M 90 90 Q 105 80 120 90" stroke="#38BDF8" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M 85 105 Q 105 95 125 105" stroke="#38BDF8" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M 90 120 Q 105 110 120 120" stroke="#38BDF8" stroke-width="2.5" stroke-linecap="round"/>
  
  <!-- Badge -->
  <rect x="110" y="180" width="180" height="26" rx="13" fill="#0F172A" stroke="#F59E0B" stroke-width="1.2"/>
  <text x="200" y="197" fill="#FEF3C7" font-size="11" font-family="system-ui, sans-serif" font-weight="700" text-anchor="middle">KEO GỐM KIM CƯƠNG • MÁT MÁY</text>
</svg>`
    },
    {
        file: 'public/images/services/cuu-du-lieu.svg',
        svg: `<svg viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg6" x1="0" y1="0" x2="400" y2="240" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1E1B4B"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="ssdGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#6366F1"/>
      <stop offset="100%" stop-color="#4338CA"/>
    </linearGradient>
  </defs>
  <rect width="400" height="240" rx="16" fill="url(#bg6)"/>
  <circle cx="200" cy="115" r="85" fill="#6366F1" fill-opacity="0.1"/>
  
  <!-- NVMe SSD stick -->
  <rect x="110" y="70" width="180" height="60" rx="8" fill="#1E293B" stroke="#6366F1" stroke-width="2.5"/>
  <!-- Golden PCIe contacts -->
  <g fill="#F59E0B">
    <rect x="114" y="75" width="8" height="6" rx="1"/><rect x="114" y="85" width="8" height="6" rx="1"/>
    <rect x="114" y="95" width="8" height="6" rx="1"/><rect x="114" y="105" width="8" height="6" rx="1"/>
    <rect x="114" y="115" width="8" height="6" rx="1"/>
  </g>
  <!-- NAND Flash Chips -->
  <rect x="140" y="78" width="40" height="44" rx="4" fill="url(#ssdGrad)"/>
  <rect x="190" y="78" width="40" height="44" rx="4" fill="url(#ssdGrad)"/>
  <rect x="240" y="78" width="36" height="44" rx="4" fill="#0284C7"/>
  
  <!-- Data Binary transfer waves -->
  <text x="145" y="55" fill="#818CF8" font-size="10" font-family="monospace">101100101</text>
  <text x="210" y="150" fill="#38BDF8" font-size="10" font-family="monospace">RECOVERED</text>
  
  <!-- Security Shield -->
  <path d="M 285 50 C 295 50 305 40 305 40 C 305 65 295 80 285 85 C 275 80 265 65 265 40 C 265 40 275 50 285 50 Z" fill="#10B981" stroke="#A7F3D0" stroke-width="1.5"/>
  <path d="M 281 60 L 284 64 L 290 57" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
  
  <!-- Badge -->
  <rect x="110" y="180" width="180" height="26" rx="13" fill="#0F172A" stroke="#818CF8" stroke-width="1.2"/>
  <text x="200" y="197" fill="#E0E7FF" font-size="11" font-family="system-ui, sans-serif" font-weight="700" text-anchor="middle">CỨU DỮ LIỆU • NÂNG CẤP SSD</text>
</svg>`
    },

    // 2. QUICK TOOLS
    {
        file: 'public/images/tools/tool-booking.svg',
        svg: `<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="20" fill="#EFF6FF"/>
  <rect x="20" y="24" width="60" height="56" rx="12" fill="#FFFFFF" stroke="#2563EB" stroke-width="3"/>
  <path d="M 20 40 H 80" stroke="#DBEAFE" stroke-width="3"/>
  <rect x="32" y="16" width="6" height="14" rx="3" fill="#2563EB"/>
  <rect x="62" y="16" width="6" height="14" rx="3" fill="#2563EB"/>
  <!-- Checkmark -->
  <circle cx="50" cy="58" r="14" fill="#10B981"/>
  <path d="M 44 58 L 48 62 L 56 54" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`
    },
    {
        file: 'public/images/tools/tool-estimate.svg',
        svg: `<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="20" fill="#ECFDF5"/>
  <rect x="24" y="18" width="52" height="66" rx="12" fill="#FFFFFF" stroke="#059669" stroke-width="3"/>
  <rect x="32" y="26" width="36" height="16" rx="6" fill="#D1FAE5"/>
  <circle cx="36" cy="52" r="4" fill="#10B981"/>
  <circle cx="50" cy="52" r="4" fill="#10B981"/>
  <circle cx="64" cy="52" r="4" fill="#F59E0B"/>
  <circle cx="36" cy="66" r="4" fill="#10B981"/>
  <circle cx="50" cy="66" r="4" fill="#10B981"/>
  <circle cx="64" cy="66" r="4" fill="#2563EB"/>
</svg>`
    },
    {
        file: 'public/images/tools/tool-warranty.svg',
        svg: `<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="20" fill="#FAF5FF"/>
  <path d="M 50 16 C 66 16 80 22 80 22 C 80 58 66 76 50 84 C 34 76 20 58 20 22 C 20 22 34 16 50 16 Z" fill="#7C3AED" stroke="#C4B5FD" stroke-width="2"/>
  <text x="50" y="55" fill="#FFFFFF" font-size="16" font-family="system-ui, sans-serif" font-weight="900" text-anchor="middle">RMA</text>
  <text x="50" y="68" fill="#FDE047" font-size="11" font-family="system-ui, sans-serif" font-weight="800" text-anchor="middle">0 ĐỒNG</text>
</svg>`
    },

    // 3. STEPS
    {
        file: 'public/images/steps/step-1.svg',
        svg: `<svg viewBox="0 0 200 140" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="200" height="140" rx="14" fill="#1E293B"/>
  <rect x="30" y="20" width="80" height="100" rx="8" fill="#FFFFFF" stroke="#38BDF8" stroke-width="2"/>
  <rect x="42" y="32" width="56" height="8" rx="4" fill="#0284C7"/>
  <rect x="42" y="48" width="40" height="4" rx="2" fill="#94A3B8"/>
  <rect x="42" y="56" width="50" height="4" rx="2" fill="#94A3B8"/>
  <rect x="42" y="64" width="30" height="4" rx="2" fill="#94A3B8"/>
  <!-- QR Box -->
  <rect x="42" y="76" width="34" height="34" rx="4" fill="#F1F5F9" stroke="#0F172A" stroke-width="1.5"/>
  <rect x="48" y="82" width="8" height="8" fill="#0F172A"/>
  <rect x="62" y="82" width="8" height="8" fill="#0F172A"/>
  <rect x="48" y="96" width="8" height="8" fill="#0F172A"/>
  <!-- Scanner Icon -->
  <circle cx="145" cy="70" r="28" fill="#0284C7"/>
  <path d="M 135 60 H 140 V 65 M 155 60 H 150 V 65 M 135 80 H 140 V 75 M 155 80 H 150 V 75" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round"/>
</svg>`
    },
    {
        file: 'public/images/steps/step-2.svg',
        svg: `<svg viewBox="0 0 200 140" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="200" height="140" rx="14" fill="#0F172A"/>
  <circle cx="100" cy="70" r="50" fill="#38BDF8" fill-opacity="0.15"/>
  <!-- Microscope -->
  <path d="M 80 115 H 120 M 100 115 V 90" stroke="#94A3B8" stroke-width="4" stroke-linecap="round"/>
  <path d="M 85 90 H 115" stroke="#38BDF8" stroke-width="4" stroke-linecap="round"/>
  <path d="M 100 90 L 130 50" stroke="#64748B" stroke-width="6" stroke-linecap="round"/>
  <rect x="110" y="35" width="20" height="35" rx="4" transform="rotate(35 110 35)" fill="#38BDF8" stroke="#FFFFFF" stroke-width="2"/>
  <!-- Target Sparkle -->
  <circle cx="100" cy="85" r="5" fill="#F59E0B"/>
  <circle cx="100" cy="85" r="10" stroke="#F59E0B" stroke-width="1.5" stroke-dasharray="2 2"/>
</svg>`
    },
    {
        file: 'public/images/steps/step-3.svg',
        svg: `<svg viewBox="0 0 200 140" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="200" height="140" rx="14" fill="#1E1B4B"/>
  <rect x="65" y="15" width="70" height="110" rx="12" fill="#FFFFFF" stroke="#818CF8" stroke-width="2.5"/>
  <rect x="75" y="28" width="50" height="6" rx="3" fill="#6366F1"/>
  <rect x="75" y="40" width="30" height="4" rx="2" fill="#94A3B8"/>
  <!-- Checklist items with checkmarks -->
  <circle cx="80" cy="56" r="5" fill="#10B981"/>
  <rect x="90" y="54" width="35" height="4" rx="2" fill="#334155"/>
  <circle cx="80" cy="72" r="5" fill="#10B981"/>
  <rect x="90" y="70" width="35" height="4" rx="2" fill="#334155"/>
  <!-- Accept Button -->
  <rect x="75" y="92" width="50" height="16" rx="8" fill="#10B981"/>
  <text x="100" y="103" fill="#FFFFFF" font-size="8" font-family="system-ui, sans-serif" font-weight="900" text-anchor="middle">DUYỆT ĐỒNG Ý</text>
</svg>`
    },
    {
        file: 'public/images/steps/step-4.svg',
        svg: `<svg viewBox="0 0 200 140" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="200" height="140" rx="14" fill="#042F2E"/>
  <circle cx="100" cy="70" r="45" fill="#14B8A6" fill-opacity="0.15"/>
  <!-- Crossed Tools: Screwdriver & Wrench -->
  <g stroke="#2DD4BF" stroke-width="5" stroke-linecap="round">
    <line x1="60" y1="40" x2="140" y2="100"/>
    <line x1="140" y1="40" x2="60" y2="100"/>
  </g>
  <circle cx="100" cy="70" r="16" fill="#0F766E" stroke="#5EEAD4" stroke-width="2"/>
  <circle cx="100" cy="70" r="6" fill="#F0FDFA"/>
</svg>`
    },
    {
        file: 'public/images/steps/step-5.svg',
        svg: `<svg viewBox="0 0 200 140" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="200" height="140" rx="14" fill="#172554"/>
  <circle cx="100" cy="70" r="45" fill="#3B82F6" fill-opacity="0.2"/>
  <!-- Hand Heart / Delivery Ribbon Badge -->
  <circle cx="100" cy="65" r="26" fill="#2563EB" stroke="#93C5FD" stroke-width="2.5"/>
  <path d="M 92 65 L 97 70 L 108 59" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
  <!-- Ribbons -->
  <path d="M 88 85 L 80 115 L 95 105 L 105 115 L 100 88" fill="#1D4ED8"/>
  <path d="M 112 85 L 120 115 L 105 105 L 95 115 L 100 88" fill="#1E40AF"/>
  <!-- Stars -->
  <polygon points="145,40 148,48 156,48 150,53 152,61 145,56 138,61 140,53 134,48 142,48" fill="#FDE047"/>
  <polygon points="55,40 58,48 66,48 60,53 62,61 55,56 48,61 50,53 44,48 52,48" fill="#FDE047"/>
</svg>`
    },

    // 4. AVATARS
    {
        file: 'public/images/avatars/avatar-1.svg',
        svg: `<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="50" cy="50" r="50" fill="#DBEAFE"/>
  <!-- Male customer portrait -->
  <circle cx="50" cy="40" r="20" fill="#3B82F6"/>
  <path d="M 22 88 C 22 70 35 62 50 62 C 65 62 78 70 78 88 Z" fill="#1D4ED8"/>
  <!-- Smile & hair -->
  <path d="M 32 32 C 32 20 45 18 55 18 C 65 18 68 25 68 32 C 60 28 40 28 32 32 Z" fill="#1E293B"/>
  <circle cx="44" cy="38" r="2.5" fill="#FFFFFF"/>
  <circle cx="56" cy="38" r="2.5" fill="#FFFFFF"/>
  <path d="M 46 47 Q 50 51 54 47" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
</svg>`
    },
    {
        file: 'public/images/avatars/avatar-2.svg',
        svg: `<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="50" cy="50" r="50" fill="#FCE7F3"/>
  <!-- Female customer portrait -->
  <circle cx="50" cy="42" r="18" fill="#EC4899"/>
  <!-- Hair long -->
  <path d="M 28 35 C 28 18 45 16 55 16 C 70 16 72 25 72 45 C 72 58 68 65 68 65 C 68 65 64 32 50 32 C 36 32 32 65 32 65 C 32 65 28 50 28 35 Z" fill="#831843"/>
  <path d="M 24 88 C 24 70 36 62 50 62 C 64 62 76 70 76 88 Z" fill="#BE185D"/>
  <circle cx="44" cy="40" r="2" fill="#FFFFFF"/>
  <circle cx="56" cy="40" r="2" fill="#FFFFFF"/>
  <path d="M 46 48 Q 50 52 54 48" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
</svg>`
    },
    {
        file: 'public/images/avatars/avatar-3.svg',
        svg: `<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="50" cy="50" r="50" fill="#E0E7FF"/>
  <!-- Male customer portrait with glasses -->
  <circle cx="50" cy="40" r="20" fill="#6366F1"/>
  <path d="M 22 88 C 22 70 35 62 50 62 C 65 62 78 70 78 88 Z" fill="#4338CA"/>
  <!-- Glasses -->
  <circle cx="43" cy="38" r="6" stroke="#FFFFFF" stroke-width="2"/>
  <circle cx="57" cy="38" r="6" stroke="#FFFFFF" stroke-width="2"/>
  <line x1="49" y1="38" x2="51" y2="38" stroke="#FFFFFF" stroke-width="2"/>
  <path d="M 46 48 Q 50 52 54 48" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
</svg>`
    },

    // 5. BANNER
    {
        file: 'public/images/banners/cleanroom-lab.svg',
        svg: `<svg viewBox="0 0 800 400" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="labBg" x1="0" y1="0" x2="800" y2="400" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="50%" stop-color="#1E3A8A"/>
      <stop offset="100%" stop-color="#0284C7"/>
    </linearGradient>
  </defs>
  <rect width="800" height="400" fill="url(#labBg)"/>
  
  <!-- Technical Grid Pattern -->
  <g stroke="#38BDF8" stroke-opacity="0.1" stroke-width="1">
    <line x1="0" y1="50" x2="800" y2="50"/><line x1="0" y1="100" x2="800" y2="100"/>
    <line x1="0" y1="150" x2="800" y2="150"/><line x1="0" y1="200" x2="800" y2="200"/>
    <line x1="0" y1="250" x2="800" y2="250"/><line x1="0" y1="300" x2="800" y2="300"/>
    <line x1="100" y1="0" x2="100" y2="400"/><line x1="200" y1="0" x2="200" y2="400"/>
    <line x1="300" y1="0" x2="300" y2="400"/><line x1="400" y1="0" x2="400" y2="400"/>
    <line x1="500" y1="0" x2="500" y2="400"/><line x1="600" y1="0" x2="600" y2="400"/>
    <line x1="700" y1="0" x2="700" y2="400"/>
  </g>
  
  <!-- High Tech Cleanroom Workstation Desk -->
  <rect x="80" y="220" width="640" height="140" rx="14" fill="#0F172A" stroke="#38BDF8" stroke-width="3"/>
  <rect x="100" y="240" width="600" height="20" fill="#1E293B"/>
  
  <!-- Diagnostic Oscilloscope Screen -->
  <rect x="120" y="100" width="180" height="120" rx="12" fill="#020617" stroke="#38BDF8" stroke-width="3"/>
  <rect x="130" y="110" width="160" height="80" rx="6" fill="#052E16"/>
  <!-- Oscilloscope Waveform -->
  <path d="M 135 150 Q 150 120 165 150 T 195 150 T 225 130 T 255 170 T 285 150" stroke="#22C55E" stroke-width="2.5" fill="none"/>
  
  <!-- Laser Laminating Chamber (Vacuum Machine) -->
  <rect x="340" y="80" width="200" height="140" rx="16" fill="#1E293B" stroke="#06B6D4" stroke-width="3"/>
  <circle cx="440" cy="140" r="45" fill="#0891B2" fill-opacity="0.3" stroke="#67E8F9" stroke-width="2"/>
  <text x="440" y="146" fill="#FFFFFF" font-size="14" font-family="system-ui, sans-serif" font-weight="900" text-anchor="middle">VACUUM 100%</text>
  
  <!-- Digital Microscope -->
  <g transform="translate(580, 70)">
    <rect x="20" y="120" width="60" height="20" rx="4" fill="#64748B"/>
    <rect x="45" y="40" width="10" height="80" fill="#94A3B8"/>
    <circle cx="50" cy="30" r="16" fill="#0284C7" stroke="#38BDF8" stroke-width="2"/>
    <line x1="20" y1="20" x2="80" y2="20" stroke="#E2E8F0" stroke-width="4"/>
  </g>
  
  <!-- Overhead 24/7 Security Camera -->
  <g transform="translate(680, 20)">
    <circle cx="30" cy="20" r="16" fill="#0F172A" stroke="#EF4444" stroke-width="2"/>
    <circle cx="30" cy="20" r="6" fill="#EF4444"/>
    <text x="30" y="50" fill="#F87171" font-size="9" font-family="system-ui, sans-serif" font-weight="700" text-anchor="middle">REC ● 24/7</text>
  </g>
</svg>`
    }
];

assets.forEach(a => {
    const fullPath = path.join(__dirname, '..', a.file);
    fs.writeFileSync(fullPath, a.svg.trim(), 'utf8');
    console.log('Created asset:', a.file);
});
