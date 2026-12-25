<script setup>
    import { inject } from 'vue';
    import { cn } from "@/lib/utils"

    const props = defineProps({
        value: { type: [String, Number], required: true },
        class: { type: [String, Array, Object], default: undefined }
    });

    const tabs = inject('tabs');
</script>

<template>
    <div v-if="tabs.model.value === props.value" :class="cn('mt-2', props.class)">
        <slot />
    </div>
</template>
