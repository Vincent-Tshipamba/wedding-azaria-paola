"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

const EVERY_MS = 20_000;

/** Applies the admin's changes (photos, texts, story, drinks, events…) to open pages without a reload:
 *  checks a fingerprint every 20 s while the page is visible (never in a background tab), and re-renders the page in place when it changed
 *  (scroll position and open dialogs are kept). */
export function LiveContent({ version }: { version: string }) {
    const router = useRouter();
    useEffect(() => {
        let current = version;
        let busy = false;
        const check = async () => {
            if (busy || document.visibilityState !== "visible") return;
            busy = true;
            try {
                const res = await fetch("/api/site-version"); // served by the CDN (see the route)
                const { v } = (await res.json()) as { v: string };
                if (v && v !== current) {
                    current = v;
                    router.refresh();
                }
            } catch {
                /* offline: try again later */
            } finally {
                busy = false;
            }
        };
        const id = setInterval(check, EVERY_MS);
        const onVisible = () => void check();
        document.addEventListener("visibilitychange", onVisible);
        return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVisible); };
    }, [version, router]);
    return null;
}
