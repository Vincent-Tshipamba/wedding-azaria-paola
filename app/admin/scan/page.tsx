import type { Metadata } from "next";
import { ScannerApp } from "@/components/admin/ScannerApp";
import { appPreview } from "@/lib/og";
import { requireStaff } from "@/lib/auth";
import { getTotals } from "@/lib/scan-actions";

// Its own installable app: "A&P Entrée" (separate icon, opens straight on the scanner).
export const metadata: Metadata = {
    ...appPreview("scan", "Contrôle d'entrée — Azaria & Paola", "Scanner les QR codes des invités à l'entrée, même sans connexion."),
    manifest: "/scan.webmanifest",
    icons: { icon: "/admin/pwa-icon/192?kind=scan", apple: "/admin/pwa-icon/180?kind=scan" },
    appleWebApp: { capable: true, title: "A&P Entrée", statusBarStyle: "black" },
};

export default async function ScanPage() {
    const role = await requireStaff();
    return <ScannerApp initialTotals={await getTotals()} isAdmin={role === "admin"} />;
}