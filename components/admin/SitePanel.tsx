"use client";
import { useRef, useState, useTransition } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ImagePlus, Plus, RotateCcw, Trash2, Upload } from "lucide-react";
import { resetSiteContent, saveSiteContent } from "@/lib/content-actions";
import { btnGhost, btnGold, field } from "@/lib/admin-ui";
import { uploadImage } from "@/lib/image-upload";
import type { Localized, SiteContent, SitePhotos, SiteTexts, StoryStep } from "@/lib/site-shared";

type Msg = { ok: boolean; text: string } | null;
type Save = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, okText?: string) => void;

const Label = ({ text, children }: { text: string; children: React.ReactNode }) => (
    <label className="block space-y-1.5 text-xs uppercase tracking-[0.15em] text-gold">{text}{children}</label>
);

/** One section of the panel with its own save state ("Enregistré ✓" / error). */
function Card({ title, hint, children, render }: { title: string; hint?: string; children?: React.ReactNode; render?: (save: Save, pending: boolean) => React.ReactNode }) {
    const [msg, setMsg] = useState<Msg>(null);
    const [pending, start] = useTransition();
    const save: Save = (fn, okText = "Enregistré ✓") =>
        start(async () => {
            try {
                const r = await fn();
                setMsg(r.ok ? { ok: true, text: okText } : { ok: false, text: r.error });
            } catch (e) {
                setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur inattendue" });
            }
        });
    return (
        <section className="space-y-4 rounded-xl border border-gold/20 bg-surface p-5">
            <div>
                <h3 className="font-serif text-2xl text-gold-soft">{title}</h3>
                {hint && <p className="mt-1 text-sm text-cream/60">{hint}</p>}
            </div>
            {children}
            {render?.(save, pending)}
            {msg && <p role="status" className={`text-sm ${msg.ok ? "text-emerald-300" : "text-ember"}`}>{msg.text}</p>}
        </section>
    );
}

const Bilingual = ({ label, value, onChange, rows = 1 }: { label: string; value: Localized; onChange: (v: Localized) => void; rows?: number }) => (
    <div className="grid gap-3 sm:grid-cols-2">
        {(["fr", "en"] as const).map((l) => (
            <Label key={l} text={`${label} (${l === "fr" ? "français" : "anglais"})`}>
                {rows > 1
                    ? <textarea rows={rows} value={value[l]} onChange={(e) => onChange({ ...value, [l]: e.target.value })} className={field} />
                    : <input value={value[l]} onChange={(e) => onChange({ ...value, [l]: e.target.value })} className={field} />}
            </Label>
        ))}
    </div>
);

export function SitePanel({ site, defaults }: { site: SiteContent; defaults: SiteContent }) {
    return (
        <div className="space-y-6">
            <p className="max-w-2xl text-sm text-cream/60">
                Tout ce qui est modifié ici apparaît tout de suite sur le site et sur les invitations. « Par défaut » remet le contenu d&apos;origine de la section.
                Les photos sont réduites automatiquement avant l&apos;envoi.
            </p>
            <PhotosCard initial={site.photos} defaults={defaults.photos} />
            <GalleryCard initial={site.gallery} />
            <StoryCard initial={site.story} />
            <TextsCard initial={site.texts} />
            <HashtagCard initial={site.hashtag} />
        </div>
    );
}

/* ───────────── Photos ───────────── */

const PHOTO_LABELS: [keyof SitePhotos, string, string][] = [
    ["bride", "La mariée", "Portrait dans « Les mariés »"],
    ["groom", "Le marié", "Portrait dans « Les mariés »"],
    ["together", "Photo « Ensemble »", "Grande photo du site, aussi utilisée pour les aperçus de lien (WhatsApp…)"],
    ["invitation", "Photo de l'invitation", "Page de gauche de l'invitation dépliée"],
];

function PhotosCard({ initial, defaults }: { initial: SitePhotos; defaults: SitePhotos }) {
    const [photos, setPhotos] = useState(initial);
    return (
        <Card title="Photos" hint="Formats acceptés : JPEG, PNG, WebP." render={(save, pending) => {
            const persist = (k: keyof SitePhotos, value: string) => {
                const next = { ...photos, [k]: value };
                setPhotos(next);
                return saveSiteContent("photos", next);
            };
            const update = (k: keyof SitePhotos, value: string) => save(() => persist(k, value));
            return (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {PHOTO_LABELS.map(([k, label, hint]) => (
                        <div key={k} className="space-y-2">
                            <p className="text-xs uppercase tracking-[0.15em] text-gold">{label}</p>
                            <div className="aspect-4/5 overflow-hidden rounded-lg border border-gold/30 bg-black/40">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                {photos[k] ? <img src={photos[k]} alt={label} className="size-full object-cover" /> : <p className="grid size-full place-items-center text-xs text-cream/40">Aucune photo</p>}
                            </div>
                            <p className="text-[11px] text-cream/50">{hint}</p>
                            <div className="flex gap-2">
                                <FilePick disabled={pending} label="Remplacer" onFiles={(files) => save(async () => persist(k, await uploadImage(files[0])))} />
                                <button type="button" title="Photo d'origine" disabled={pending || photos[k] === defaults[k]} onClick={() => update(k, defaults[k])} className={btnGhost}><RotateCcw className="size-4" /></button>
                            </div>
                        </div>
                    ))}
                </div>
            );
        }} />
    );
}

function FilePick({ label, onFiles, disabled, multiple = false, icon = "upload" }: { label: string; onFiles: (f: File[]) => void; disabled?: boolean; multiple?: boolean; icon?: "upload" | "add" }) {
    const ref = useRef<HTMLInputElement>(null);
    return (
        <>
            <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" multiple={multiple} hidden
                onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; if (files.length) onFiles(files); }} />
            <button type="button" disabled={disabled} onClick={() => ref.current?.click()} className={btnGhost}>
                {icon === "add" ? <ImagePlus className="size-4" /> : <Upload className="size-4" />}{label}
            </button>
        </>
    );
}

/* ───────────── Gallery ───────────── */

function GalleryCard({ initial }: { initial: SiteContent["gallery"] }) {
    const [images, setImages] = useState(initial);
    const [progress, setProgress] = useState("");
    return (
        <Card title="Galerie" hint="Les photos de la galerie 3D, dans cet ordre. Chaque modification est enregistrée aussitôt. Sans photo, la galerie est masquée." render={(save, pending) => {
            const commit = (next: SiteContent["gallery"]) => { setImages(next); save(() => saveSiteContent("gallery", next)); };
            const move = (i: number, d: -1 | 1) => { const next = [...images]; [next[i], next[i + d]] = [next[i + d], next[i]]; commit(next); };
            const add = (files: File[]) =>
                save(async () => {
                    const added: SiteContent["gallery"] = [];
                    for (const [n, f] of files.entries()) {
                        setProgress(`Envoi ${n + 1}/${files.length}…`);
                        added.push({ src: await uploadImage(f), alt: "" });
                    }
                    setProgress("");
                    const next = [...images, ...added];
                    setImages(next);
                    return saveSiteContent("gallery", next);
                });
            return (
                <>
                    <div className="flex flex-wrap items-center gap-3">
                        <FilePick multiple icon="add" disabled={pending} label="Ajouter des photos" onFiles={add} />
                        <span className="text-sm text-cream/60">{progress || `${images.length} photo${images.length > 1 ? "s" : ""}`}</span>
                        <button type="button" disabled={pending} onClick={() => confirm("Remettre la galerie d'origine ?") && save(async () => { const r = await resetSiteContent("gallery"); if (r.ok) location.reload(); return r; })} className={btnGhost}><RotateCcw className="size-4" />Par défaut</button>
                    </div>
                    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                        {images.map((img, i) => (
                            <li key={`${img.src}-${i}`} className="space-y-1">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={img.src} alt={img.alt} className="aspect-square w-full rounded-lg border border-gold/30 object-cover" />
                                <div className="flex justify-between">
                                    <button type="button" aria-label="Avant" disabled={pending || i === 0} onClick={() => move(i, -1)} className="p-1 text-gold disabled:opacity-30"><ArrowLeft className="size-4" /></button>
                                    <button type="button" aria-label="Retirer" disabled={pending} onClick={() => confirm("Retirer cette photo de la galerie ?") && commit(images.filter((_, j) => j !== i))} className="p-1 text-ember disabled:opacity-30"><Trash2 className="size-4" /></button>
                                    <button type="button" aria-label="Après" disabled={pending || i === images.length - 1} onClick={() => move(i, 1)} className="p-1 text-gold disabled:opacity-30"><ArrowRight className="size-4" /></button>
                                </div>
                            </li>
                        ))}
                    </ul>
                </>
            );
        }} />
    );
}

/* ───────────── Story ───────────── */

const newId = () => `step-${Math.random().toString(36).slice(2, 8)}`;

function StoryCard({ initial }: { initial: StoryStep[] }) {
    const [steps, setSteps] = useState(initial);
    const set = (i: number, s: StoryStep) => setSteps(steps.map((x, j) => (j === i ? s : x)));
    const move = (i: number, d: -1 | 1) => { const next = [...steps]; [next[i], next[i + d]] = [next[i + d], next[i]]; setSteps(next); };
    return (
        <Card title="Notre histoire" hint="Les étapes de la frise, dans l'ordre. Un texte laissé vide en anglais reprend le français." render={(save, pending) => (
            <>
                <ol className="space-y-4">
                    {steps.map((s, i) => (
                        <li key={s.id} className="space-y-3 rounded-lg border border-gold/15 p-4">
                            <div className="flex items-center justify-between">
                                <span className="font-serif text-3xl text-crimson/80">{String(i + 1).padStart(2, "0")}</span>
                                <div className="flex gap-1">
                                    <button type="button" aria-label="Monter" disabled={i === 0} onClick={() => move(i, -1)} className={btnGhost}><ArrowUp className="size-4" /></button>
                                    <button type="button" aria-label="Descendre" disabled={i === steps.length - 1} onClick={() => move(i, 1)} className={btnGhost}><ArrowDown className="size-4" /></button>
                                    <button type="button" aria-label="Supprimer l'étape" onClick={() => confirm("Supprimer cette étape ?") && setSteps(steps.filter((_, j) => j !== i))} className={btnGhost}><Trash2 className="size-4" /></button>
                                </div>
                            </div>
                            <Bilingual label="Titre" value={s.title} onChange={(title) => set(i, { ...s, title })} />
                            <Bilingual label="Texte" rows={4} value={s.text} onChange={(text) => set(i, { ...s, text })} />
                        </li>
                    ))}
                </ol>
                <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setSteps([...steps, { id: newId(), title: { fr: "", en: "" }, text: { fr: "", en: "" } }])} className={btnGhost}><Plus className="size-4" />Ajouter une étape</button>
                    <button type="button" disabled={pending} onClick={() => save(() => saveSiteContent("story", steps))} className={btnGold}>{pending ? "Enregistrement…" : "Enregistrer l'histoire"}</button>
                    <button type="button" disabled={pending} onClick={() => confirm("Remettre l'histoire d'origine ?") && save(async () => { const r = await resetSiteContent("story"); if (r.ok) location.reload(); return r; })} className={btnGhost}><RotateCcw className="size-4" />Par défaut</button>
                </div>
            </>
        )} />
    );
}

/* ───────────── Texts ───────────── */

function TextsCard({ initial }: { initial: SiteTexts }) {
    const [texts, setTexts] = useState(initial);
    const set = <K extends keyof SiteTexts>(k: K) => (v: Localized) => setTexts({ ...texts, [k]: v });
    return (
        <Card title="Textes" render={(save, pending) => (
            <>
                <Bilingual label="Présentation de la mariée" rows={4} value={texts.brideBio} onChange={set("brideBio")} />
                <Bilingual label="Présentation du marié" rows={4} value={texts.groomBio} onChange={set("groomBio")} />
                <Bilingual label="Citation « Ensemble »" rows={2} value={texts.quote} onChange={set("quote")} />
                <Bilingual label="Légende de la photo de l'invitation" rows={2} value={texts.invitationCaption} onChange={set("invitationCaption")} />
                <button type="button" disabled={pending} onClick={() => save(() => saveSiteContent("texts", texts))} className={btnGold}>{pending ? "Enregistrement…" : "Enregistrer les textes"}</button>
            </>
        )} />
    );
}

/* ───────────── Hashtag ───────────── */

function HashtagCard({ initial }: { initial: string }) {
    const [hashtag, setHashtag] = useState(initial);
    return (
        <Card title="Hashtag" hint="Affiché dans le bandeau défilant et en bas du site." render={(save, pending) => (
            <div className="flex flex-wrap items-end gap-3">
                <Label text="Hashtag"><input value={hashtag} onChange={(e) => setHashtag(e.target.value)} className={`${field} w-64`} /></Label>
                <button type="button" disabled={pending} onClick={() => save(() => saveSiteContent("hashtag", hashtag))} className={btnGold}>Enregistrer</button>
            </div>
        )} />
    );
}
