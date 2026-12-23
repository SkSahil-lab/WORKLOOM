export const APP_NAME = "WORKLOOM";
export const APP_TAGLINE = "Work intelligence and daily automation";
const APP = APP_NAME;

export function pageHead(title: string, description: string) {
  const full = `${title} — ${APP}`;
  return {
    meta: [
      { title: full },
      { name: "description", content: description },
      { property: "og:title", content: full },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  };
}