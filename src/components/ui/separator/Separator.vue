<script setup>
    import { cn } from "@/lib/utils"

    const props = defineProps({
        orientation: { type: String, default: "horizontal" },
        decorative: { type: Boolean, default: true },
        class: { type: [String, Array, Object], default: undefined }
    });
</script>

<template>
    <div
        role="separator"
        :aria-orientation="props.decorative ? undefined : props.orientation"
        :class="cn('shrink-0 bg-border', props.orientation === 'horizontal' ? 'h-px w-full' : 'w-px h-full', props.class)"
    />
</template>
