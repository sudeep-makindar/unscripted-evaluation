import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

const doto = localFont({ src: './fonts/doto.woff2', weight: '900', variable: '--font-doto' });
const montserrat = localFont({ src: './fonts/montserrat.woff2', weight: '500 600', variable: '--font-montserrat' });

export const metadata: Metadata = {
  title: 'Evaluation Selection',
  description: "Choose how your team attends the evaluation.",
  robots: { index: false },
};
export const viewport: Viewport = { themeColor: '#111110' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${doto.variable} ${montserrat.variable}`}><body>{children}</body></html>;
}
