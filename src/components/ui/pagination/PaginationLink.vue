<script setup>
    import { cn } from "@/lib/utils"

    const props = defineProps({
        isActive: { type: Boolean, default: false },
        class: { type: [String, Array, Object], default: undefined }
    });
</script>

<template>
    <button
        type="button"
        :aria-current="props.isActive ? 'page' : undefined"
        :class="cn('inline-flex h-9 items-center justify-center rounded-md px-3 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground', props.isActive ? 'border border-input bg-background shadow-sm' : '', props.class)"
    >
        <slot />
    </button>
</template>
