<script setup>
    import { cn } from "@/lib/utils"

    const props = defineProps({
        class: { type: [String, Array, Object], default: undefined },
        disabled: { type: Boolean, default: false }
    });

    const model = defineModel({ default: false });
</script>

<template>
    <button
        type="button"
        role="switch"
        :aria-checked="!!model"
        :disabled="props.disabled"
        :class="cn('peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50', model ? 'bg-primary' : 'bg-input', props.class)"
        @click="model = !model"
    >
        <span
            :class="cn('pointer-events-none block h-4 w-4 rounded-full bg-background shadow-lg ring-0 transition-transform', model ? 'translate-x-4' : 'translate-x-0')"
        />
    </button>
</template>
