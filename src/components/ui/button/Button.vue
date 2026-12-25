<script setup>
    import { cn } from "@/lib/utils"
    import { buttonVariants } from "."

    const props = defineProps({
        variant: { type: String, default: "default" },
        size: { type: String, default: "default" },
        class: { type: [String, Array, Object], default: undefined },
        type: { type: String, default: "button" }
    });
</script>

<template>
    <button
        :type="props.type"
        :class="cn(buttonVariants({ variant: props.variant, size: props.size }), props.class)"
    >
        <slot />
    </button>
</template>
