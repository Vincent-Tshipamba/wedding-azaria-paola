import type { MetadataRoute } from "next";

// Private wedding site: search engines are asked to stay out of everything (pages also send "noindex").
export default function robots(): MetadataRoute.Robots {
    return { rules: { userAgent: "*", disallow: "/" } };
}
