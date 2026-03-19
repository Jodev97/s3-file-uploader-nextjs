import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'S3 File Uploader',
  description: 'Carga archivos a Amazon S3',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body className="bg-gray-50">
        {children}
      </body>
    </html>
  );
}
