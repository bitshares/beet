<script setup>
    import { provide, watch } from 'vue';
    import { cn } from "@/lib/utils"

    const props = defineProps({
        defaultValue: { type: String, default: '' },
        class: { type: [String, Array, Object], default: undefined }
    });

    const model = defineModel({ default: undefined });

    if (model.value === undefined && props.defaultValue) {
        model.value = props.defaultValue;
    }

    provide('tabs', { model });

    watch(model, () => {});
</script>

<template>
    <div :class="cn('w-full', props.class)">
        <slot />
    </div>
</template>
