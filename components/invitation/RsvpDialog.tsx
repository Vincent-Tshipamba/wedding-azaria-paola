"use client";
import { useState } from "react";
import confetti from "canvas-confetti";
import { useLocale, useTranslations } from "next-intl";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btnGold, field } from "@/lib/admin-ui";
import { drinkRoles, pick, type Companion, type DrinkOption } from "@/lib/site-shared";
import { submitRsvp } from "@/lib/rsvp-action";
import { cn } from "@/lib/utils";

export type Rsvp = { status: "pending" | "confirmed" | "declined"; drink: string | null; companionDrink: string | null };

export function RsvpDialog({ open, onOpenChange, token, current, onSaved, drinks, companion }: {
    open: boolean; onOpenChange: (o: boolean) => void; token: string; current: Rsvp; onSaved: (r: Rsvp) => void; drinks: DrinkOption[]; companion: Companion;
}) {
    const t = useTranslations("invitation");
    const locale = useLocale();
    const [attending, setAttending] = useState<boolean | null>(current.status === "pending" ? null : current.status === "confirmed");
    const roles = drinkRoles(companion);
    const known = (k: string | null) => (k && drinks.some((d) => d.key === k) ? k : "");
    const [drink, setDrink] = useState(known(current.drink));
    const [companionDrink, setCompanionDrink] = useState(known(current.companionDrink));
    const [state, setState] = useState<"idle" | "saving" | "done" | "error" | "drink">("idle");

    // Every time the dialog opens, start fresh from the saved answer (no leftover thank-you message,
    // no unsaved choice). Resetting state while rendering is React's recommended pattern for this.
    const [prevOpen, setPrevOpen] = useState(open);
    if (open !== prevOpen) {
        setPrevOpen(open);
        if (open) {
            setState("idle");
            setAttending(current.status === "pending" ? null : current.status === "confirmed");
            setDrink(known(current.drink));
            setCompanionDrink(known(current.companionDrink));
        }
    }

    const submit = async () => {
        if (attending === null) return;
        if (attending && (!drink || (roles.companion && !companionDrink))) return setState("drink");
        setState("saving");
        try {
            const r = await submitRsvp(token, attending, drink, companionDrink);
            if (!r.ok) return setState(r.error === "drink" ? "drink" : "error");
        } catch {
            return setState("error");
        }
        onSaved(attending ? { status: "confirmed", drink, companionDrink: roles.companion ? companionDrink : null } : { ...current, status: "declined" });
        setState("done");
        if (attending) confetti({ particleCount: 160, spread: 85, origin: { y: 0.7 }, colors: ["#d4af37", "#f1d48a", "#e63946", "#ffffff"] });
    };

    const choice = (value: boolean, label: string) => (
        <button type="button" aria-pressed={attending === value} onClick={() => setAttending(value)}
            className={cn("rounded-xl border px-4 py-3 text-left font-serif text-lg transition", attending === value ? "border-gold bg-gold/15 text-gold-soft" : "border-gold/25 text-cream/80 hover:border-gold/60")}>
            {label}
        </button>
    );

    // Required: a drink for the guest and, for a couple, one for the spouse (husband's and wife's chosen separately).
    const drinkSelect = (who: string, value: string, onChange: (v: string) => void) => (
        <label className="block space-y-1.5 text-xs uppercase tracking-[0.15em] text-gold">
            {t("rsvp.drinkFor", { who })} *
            <select required value={value} onChange={(e) => { onChange(e.target.value); if (state === "drink") setState("idle"); }}
                className={cn(field, state === "drink" && !value && "border-ember")}>
                <option value="" disabled>{t("rsvp.drinkPick")}</option>
                {drinks.map((d) => <option key={d.key} value={d.key}>{pick(d, locale)}</option>)}
            </select>
        </label>
    );

    return (
        <Dialog open={open} onOpenChange={(o) => { if (!o) setState("idle"); onOpenChange(o); }}>
            <DialogContent className="border-gold/40 bg-night text-cream sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="font-script text-4xl font-normal text-gold-soft">{t("rsvp.title")}</DialogTitle>
                    <DialogDescription className="text-cream/60">{t("rsvp.desc")}</DialogDescription>
                </DialogHeader>

                {state === "done" ? (
                    <div className="space-y-5 text-center">
                        <p className="font-serif text-2xl text-cream">{attending ? t("rsvp.thanksYes") : t("rsvp.thanksNo")}</p>
                        <button onClick={() => onOpenChange(false)} className={btnGold}>{t("rsvp.close")}</button>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="grid gap-2">{choice(true, t("rsvp.yes"))}{choice(false, t("rsvp.no"))}</div>
                        {attending && (
                            <>
                                {drinkSelect(roles.guest, drink, setDrink)}
                                {roles.companion && drinkSelect(roles.companion, companionDrink, setCompanionDrink)}
                            </>
                        )}
                        {state === "drink" && <p role="alert" className="text-sm text-ember">{t("rsvp.drinkRequired")}</p>}
                        {state === "error" && <p role="alert" className="text-sm text-ember">{t("rsvp.error")}</p>}
                        <button onClick={submit} disabled={attending === null || state === "saving"} className={`${btnGold} w-full`}>
                            {state === "saving" ? t("rsvp.saving") : t("rsvp.submit")}
                        </button>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}