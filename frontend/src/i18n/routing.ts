export const routing = {
  locales: ["vi", "en"] as const,
  defaultLocale: "vi",
};

export type AppLocale = (typeof routing.locales)[number];
