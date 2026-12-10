import { addons } from 'storybook/manager-api';
import { create } from 'storybook/theming/create';

const theme = create({
  base: 'dark',
  brandTitle: 'Time to Work — Design System',
  brandUrl: '/',
  brandImage: './logo.png',
  brandTarget: '_self',
  colorPrimary: '#0284c7',
  colorSecondary: '#38bdf8',
  appBg: '#0b0f19',
  appContentBg: '#111827',
  appBorderColor: '#1f2937',
  textColor: '#f1f5f9',
  barBg: '#111827',
  barTextColor: '#94a3b8',
  barSelectedColor: '#38bdf8',
});

addons.setConfig({
  theme,
});
