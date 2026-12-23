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
    <button
        type="button"
        :class="cn('inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium transition-all', tabs.model.value === props.value ? 'bg-background text-foreground shadow' : '', props.class)"
        @click="tabs.model.value = props.value"
    >
        <slot />
    </button>
</template>
