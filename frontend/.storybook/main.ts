import { fileURLToPath, URL } from 'node:url';
import type { StorybookConfig } from '@storybook/react-vite';
import type { PluginOption } from 'vite';

const EXCLUDED_PLUGIN_PREFIXES = ['vite-plugin-pwa', 'serve-storybook-ui'];

function stripAppOnlyPlugins(plugins: PluginOption[] | undefined): PluginOption[] {
  if (!plugins) return [];

  const filtered: PluginOption[] = [];

  for (const plugin of plugins) {
    if (Array.isArray(plugin)) {
      const nested = stripAppOnlyPlugins(plugin);

      if (nested.length > 0) filtered.push(nested);

      continue;
    }

    if (
      plugin &&
      typeof plugin === 'object' &&
      'name' in plugin &&
      typeof plugin.name === 'string' &&
      EXCLUDED_PLUGIN_PREFIXES.some((prefix) => plugin.name.startsWith(prefix))
    )
      continue;

    filtered.push(plugin);
  }

  return filtered;
}

const config: StorybookConfig = {
  stories: ['../src/stories/**/*.mdx', '../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-docs'],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  staticDirs: ['../public'],
  viteFinal: async (viteConfig, { configType }) => {
    viteConfig.plugins = stripAppOnlyPlugins(viteConfig.plugins);
    viteConfig.resolve = viteConfig.resolve ?? {};
    viteConfig.resolve.alias = {
      ...viteConfig.resolve.alias,
      '@': fileURLToPath(new URL('../src', import.meta.url)),
    };

    if (configType === 'PRODUCTION') viteConfig.base = '/ui/';

    return viteConfig;
  },
};

export default config;
