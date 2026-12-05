"use client";

// next/image loader (next.config.ts → images.loaderFile). The couple's photos are private, so Next's built-in optimizer
// (/_next/image, a shared cache without cookies) can't be used: our photo routes resize them instead (?w=), after the access check.
export default function imageLoader({ src, width, quality }: { src: string; width: number; quality?: number }) {
    if (!src.startsWith("/api/photo/") && !src.startsWith("/api/media/")) return src;
    return `${src}${src.includes("?") ? "&" : "?"}w=${width}&q=${quality ?? 75}`;
}
