import { useTranslations } from "next-intl";
import { MessageCircle, Phone } from "lucide-react";
import { DEVELOPER_CONTACT } from "@/lib/config";

/** "Would you like a website like this?" with the developer's numbers. In the footer, and on the page shown to visitors who aren't invited. */
export function DeveloperContact() {
    const t = useTranslations("credit");
    const { call, whatsapp } = DEVELOPER_CONTACT;
    const link = "inline-flex items-center gap-1.5 text-gold/80 underline-offset-4 transition hover:text-gold-soft hover:underline";
    return (
        <div className="mx-auto mt-10 max-w-md border-t border-gold/10 px-6 pt-6 text-center text-xs text-cream/50">
            <p>{t("question")}</p>
            <p className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-1">
                <a href={`tel:${call.number}`} className={link}>
                    <Phone className="size-3.5" aria-hidden />
                    {t("call")} {call.label}
                </a>
                <a href={`https://wa.me/${whatsapp.number}`} target="_blank" rel="noopener noreferrer" className={link}>
                    <MessageCircle className="size-3.5" aria-hidden />
                    {t("whatsapp")} {whatsapp.label}
                </a>
            </p>
        </div>
    );
}
