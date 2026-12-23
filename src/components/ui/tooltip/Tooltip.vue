<script setup>
    import { cn } from "@/lib/utils"

    const props = defineProps({
        text: { type: String, default: "" },
        class: { type: [String, Array, Object], default: undefined }
    });
</script>

<template>
    <span :class="cn('group relative inline-flex', props.class)">
        <slot />
        <span
            v-if="props.text"
            role="tooltip"
            class="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1 -translate-x-1/2 whitespace-nowrap rounded-md bg-primary px-2 py-1 text-xs text-primary-foreground opacity-0 shadow transition-opacity group-hover:opacity-100"
        >
            {{ props.text }}
        </span>
    </span>
</template>
