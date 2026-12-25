<template>
  <span :title="$t('list__collect_count', { count: count.toLocaleString() })">
    <svg-icon name="star-outline" />{{ displayCount }}
  </span>
</template>

<script setup lang="ts">
import { computed } from '@common/utils/vueTools'

const props = defineProps<{ count: number }>()
const displayCount = computed(() => {
  if (props.count >= 100000000) return `${Math.round(props.count / 10000000) / 10}亿`
  if (props.count >= 10000) return `${Math.round(props.count / 1000) / 10}万`
  return String(props.count)
})
</script>
