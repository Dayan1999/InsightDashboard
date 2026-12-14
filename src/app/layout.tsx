import type { Metadata } from 'next';
import { AuthProvider } from '@/context/auth-context';
import { HotelDataProvider } from '@/context/hotel-data-context';
import './globals.css';

export const metadata: Metadata = {
  title: 'Hotel Operations, P&L Calendar & Daily Updates Dashboard',
  description:
    'Mobile-first real-time hotel operations, financial ledger (LKR), room status, functions, and end-of-day manager approval dashboard.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">
        <AuthProvider>
          <HotelDataProvider>{children}</HotelDataProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
