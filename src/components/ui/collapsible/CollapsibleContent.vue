<script setup>
    import { inject } from 'vue';
    import { cn } from "@/lib/utils"

    const props = defineProps({
        class: { type: [String, Array, Object], default: undefined }
    });

    const collapsible = inject('collapsible');
</script>

<template>
    <div v-if="collapsible.open.value" :class="cn('', props.class)">
        <slot />
    </div>
</template>
