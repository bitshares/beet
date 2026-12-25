<script setup>
    import { inject } from 'vue';
    import { cn } from "@/lib/utils"

    const props = defineProps({
        class: { type: [String, Array, Object], default: undefined }
    });

    const collapsible = inject('collapsible');
</script>

<template>
    <button
        type="button"
        :class="cn('flex w-full items-center gap-2 text-left', props.class)"
        @click="collapsible.toggle()"
    >
        <slot />
    </button>
</template>
