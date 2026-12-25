<script setup lang="ts">
import { LiteStudio } from 'lite-toolkit-vue';
</script>

<template>
  <LiteStudio
    theme="dark"
    github-url="https://github.com/edison199169/lite-toolkit"
    :concurrency="3"
    :default-options="{
      mode: 'target',
      targetBytes: 500 * 1024,
      format: 'auto',
      resize: { maxEdge: 1920 }
    }"
  />
</template>
