<script setup>
    import { cn } from "@/lib/utils"

    const props = defineProps({
        class: { type: [String, Array, Object], default: undefined },
        disabled: { type: Boolean, default: false }
    });

    const model = defineModel({ default: false });
</script>

<template>
    <input
        v-model="model"
        type="checkbox"
        :disabled="props.disabled"
        :class="cn('h-4 w-4 shrink-0 rounded-sm border border-primary shadow accent-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50', props.class)"
    >
</template>
