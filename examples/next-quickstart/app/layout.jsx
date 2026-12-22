import '@hzaeonai/kestrel-web/style.css';
import '../../shared/quickstart.css';

export const metadata = { title: 'Kestrel Next.js quickstart' };

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
