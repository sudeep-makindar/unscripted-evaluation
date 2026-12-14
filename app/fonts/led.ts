import localFont from 'next/font/local';

/** Full Doto for slides. The site-wide Doto file only holds the letters the login page needs. */
export const led = localFont({ src: './doto-full.ttf', weight: '900', variable: '--font-led', preload: false });
