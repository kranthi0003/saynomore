import DefaultTheme from 'vitepress/theme-without-fonts';
import Layout from './Layout.vue';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/bricolage-grotesque';
import './style.css';

export default { extends: DefaultTheme, Layout };
