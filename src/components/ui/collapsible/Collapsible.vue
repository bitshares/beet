<script setup>
    import { provide } from 'vue';

    const props = defineProps({
        defaultOpen: { type: Boolean, default: false }
    });

    const open = defineModel('open', { default: false });

    if (props.defaultOpen) {
        open.value = true;
    }

    function toggle() {
        open.value = !open.value;
    }

    provide('collapsible', { open, toggle });
</script>

<template>
    <div>
        <slot />
    </div>
</template>
