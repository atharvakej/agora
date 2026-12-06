// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  site: 'https://atharvakej.github.io',
  base: '/agora',
  output: 'static',
  integrations: [react(), sitemap()],

  vite: {
    plugins: [tailwindcss()],
  },
});
