<script setup>
    import { computed } from "vue"
    import { cn } from "@/lib/utils"

    const props = defineProps({
        value: { type: Number, default: 0 },
        indeterminate: { type: Boolean, default: false },
        class: { type: [String, Array, Object], default: undefined }
    });

    const clamped = computed(() => Math.min(100, Math.max(0, props.value)));
</script>

<template>
    <div
        role="progressbar"
        :aria-valuenow="props.indeterminate ? undefined : clamped"
        aria-valuemin="0"
        aria-valuemax="100"
        :class="cn('relative h-2 w-full overflow-hidden rounded-full bg-primary/20', props.class)"
    >
        <div
            v-if="props.indeterminate"
            class="h-full w-1/3 animate-pulse rounded-full bg-primary"
        />
        <div
            v-else
            class="h-full rounded-full bg-primary transition-all"
            :style="{ width: clamped + '%' }"
        />
    </div>
</template>
