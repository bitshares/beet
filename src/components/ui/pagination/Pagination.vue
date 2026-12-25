<script setup>
    import { cn } from "@/lib/utils"

    const props = defineProps({
        class: { type: [String, Array, Object], default: undefined }
    });
</script>

<template>
    <nav role="navigation" aria-label="pagination" :class="cn('mx-auto flex w-full justify-center', props.class)">
        <slot />
    </nav>
</template>
