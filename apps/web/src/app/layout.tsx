import type { Metadata } from 'next';
import './globals.css';
import { BasketProvider } from '@/lib/basket';

export const metadata: Metadata = {
  title: 'Lab on Call — Home Diagnostic Tests in Lahore',
  description:
    'Book blood tests and health packages in Lahore in under 3 minutes—no account required. Trained phlebotomists visit your doorstep and send verified reports on WhatsApp.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block"
          rel="stylesheet"
        />
      </head>
      <body className="bg-background text-on-background font-body antialiased min-h-screen flex flex-col">
        <BasketProvider>{children}</BasketProvider>
      </body>
    </html>
  );
}
