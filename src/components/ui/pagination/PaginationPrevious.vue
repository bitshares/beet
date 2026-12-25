<script setup>
    import { cn } from "@/lib/utils"

    const props = defineProps({
        class: { type: [String, Array, Object], default: undefined }
    });
    const emit = defineEmits(['click']);
</script>

<template>
    <button
        type="button"
        :class="cn('inline-flex h-9 items-center justify-center rounded-md px-3 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground', props.class)"
        @click="emit('click')"
    >
        &lsaquo; Previous
    </button>
</template>
