import "./globals.css";

export const metadata = {
  title: "OneClick — Leads",
  description: "Платформа управления лидами для Казахстана"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ru"><body>{children}</body></html>;
}
