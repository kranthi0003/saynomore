<script setup lang="ts">
import DefaultTheme from 'vitepress/theme-without-fonts';
</script>

<template>
  <DefaultTheme.Layout>
    <template #nav-bar-title-after>
      <!-- VitePress puts the title slot inside a link. Keep the credit a sibling. -->
      <ClientOnly>
        <Teleport to=".VPNavBarTitle">
          <small class="credit">powered by <a href="https://kranthikiran.com" target="_blank" rel="noopener noreferrer">kk</a></small>
        </Teleport>
      </ClientOnly>
    </template>
  </DefaultTheme.Layout>
</template>
