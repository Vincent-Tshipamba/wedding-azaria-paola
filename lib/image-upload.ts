// Browser side: shrink a photo (phones produce 3–10 MB files) and send it to /api/media.

const MAX_SIDE = 2000;

async function shrink(file: File): Promise<Blob> {
    try {
        const bmp = await createImageBitmap(file); // applies the EXIF orientation
        const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
        if (scale === 1 && file.size < 1_500_000 && /jpeg|webp/.test(file.type)) return file;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(bmp.width * scale);
        canvas.height = Math.round(bmp.height * scale);
        canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        bmp.close();
        return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/jpeg", 0.85));
    } catch {
        return file; // format the browser can't decode: let the server accept or refuse it
    }
}

/** Upload one image; resolves to its URL (/api/media/<id>). */
export async function uploadImage(file: File): Promise<string> {
    const body = new FormData();
    const blob = await shrink(file);
    body.append("file", blob, blob === file ? file.name : "photo.jpg");
    const res = await fetch("/api/media", { method: "POST", body });
    const json = (await res.json().catch(() => null)) as { src?: string; error?: string } | null;
    if (!res.ok || !json?.src) throw new Error(json?.error ?? "L'envoi de l'image a échoué");
    return json.src;
}
