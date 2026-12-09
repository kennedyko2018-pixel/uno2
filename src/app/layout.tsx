/* eslint-disable @next/next/no-page-custom-font */
import React from 'react';
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'K-UNO | K-Pixel Lab',
  description: 'A versão definitiva em 3D do clássico jogo de cartas, desenvolvida pela K-Pixel Lab.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className="dark"
      style={
        {
          '--font-space-grotesk': '"Space Grotesk", sans-serif',
          '--font-outfit': '"Outfit", sans-serif',
        } as React.CSSProperties
      }
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-kpixel-bg text-white antialiased overflow-hidden">
        {children}
      </body>
    </html>
  );
}
