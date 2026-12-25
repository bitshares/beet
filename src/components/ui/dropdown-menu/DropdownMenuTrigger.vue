<script setup>
    import { inject } from 'vue';
    import { cn } from "@/lib/utils"

    const props = defineProps({
        class: { type: [String, Array, Object], default: undefined }
    });

    const dropdown = inject('dropdownMenu');
</script>

<template>
    <button
        type="button"
        :class="cn('', props.class)"
        @click="dropdown.toggle()"
    >
        <slot />
    </button>
</template>
