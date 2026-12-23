<script setup>
    import { inject } from 'vue';
    import { cn } from "@/lib/utils"

    const props = defineProps({
        class: { type: [String, Array, Object], default: undefined }
    });
    const popover = inject('popover');
</script>

<template>
    <button type="button" :class="cn('', props.class)" @click="popover.toggle()">
        <slot />
    </button>
</template>
