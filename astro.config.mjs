// @ts-check

import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "astro/config"
import react from "@astrojs/react"

// A static site: the whole builder runs in the browser.
export default defineConfig({
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    // Pre-bundle every island's dependencies when the dev server starts, so
    // none is answered with "504 Outdated Optimize Dep" on first load.
    optimizeDeps: {
      entries: ["src/**/*.{astro,ts,tsx}"],
    },
  },
})
