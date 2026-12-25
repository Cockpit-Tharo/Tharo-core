import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "../styles/tharo-platform.css";
import "../styles/salon-mobile.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  title: "Tharo WhatsApp | Enterprise CRM & Messaging Engine",
  description: "Enterprise WhatsApp CRM and Messaging Engine built with Next.js and Node.js",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Tharo WhatsApp",
  },
};

const SALON_MOBILE_PREPAINT_SCRIPT = `(function(){try{if(window.location.pathname!=='/'||window.innerWidth>767)return;var q=new URLSearchParams(window.location.search).get('vertical');var uv=q?q.trim().toLowerCase():'';var h=(window.location.hostname||'').toLowerCase();var hv=h.indexOf('salon.')===0?'salon':(h.indexOf('weds.')===0||h.indexOf('clinic.')===0||h.indexOf('realty.')===0?'other':'');var sv='';try{sv=(window.localStorage.getItem('tharo_active_vertical')||'').trim().toLowerCase();}catch(e){}var v=uv||hv||sv;if(v!=='salon')return;var mm=window.matchMedia;var red=mm&&(mm('(prefers-reduced-motion: reduce)').matches||mm('(prefers-reduced-transparency: reduce)').matches);var crs=mm&&mm('(pointer: coarse)').matches;var nav=window.navigator||{};var cores=typeof nav.hardwareConcurrency==='number'?nav.hardwareConcurrency:8;var mem=typeof nav.deviceMemory==='number'?nav.deviceMemory:8;var ua=nav.userAgent||'';var ios=/iP(hone|ad|od)/i.test(ua)||(nav.platform==='MacIntel'&&(nav.maxTouchPoints||0)>1);var t='high';if(red||(crs&&(cores<=4||mem<=3))){t='lite';}else if(ios||(crs&&window.innerWidth<=767)){t='balanced';}if(t!=='lite'){try{var c=window.sessionStorage.getItem('tharo_salon_perf_tier_v1');if(c==='lite'||(c==='balanced'&&t==='high'))t=c;}catch(e){}}document.documentElement.dataset.app='salon';document.documentElement.dataset.perfTier=t;}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: SALON_MOBILE_PREPAINT_SCRIPT }} />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-[#f8fafc] text-[#111b21] dark:bg-[#0a0a0c] dark:text-zinc-100 transition-colors"
      >
        {children}
      </body>
    </html>
  );
}
