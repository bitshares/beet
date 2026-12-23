<script setup>
    import { inject } from 'vue';
    import { cn } from "@/lib/utils"

    const props = defineProps({
        class: { type: [String, Array, Object], default: undefined },
        align: { type: String, default: 'center' }
    });
    const popover = inject('popover');
</script>

<template>
    <div
        v-if="popover.open.value"
        :class="cn('absolute z-50 mt-1 w-72 rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-none', props.align === 'start' ? 'left-0' : props.align === 'end' ? 'right-0' : 'left-1/2 -translate-x-1/2', props.class)"
    >
        <slot />
    </div>
</template>
