import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Additional Documents | Crestmont Foundation",
  robots: { index: false, follow: false },
};

export default function SelectedLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}