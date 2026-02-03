import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Website Knowledge Builder',
  description: 'Admin application for managing website scraping operations',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
