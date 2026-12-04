import './globals.css';

export const metadata = {
  title: 'AI Explainer Video Generator',
  description: 'Turn any topic into an animated HTML explainer video.'
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
