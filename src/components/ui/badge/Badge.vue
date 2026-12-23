<script setup>
    import { cn } from "@/lib/utils"

    const props = defineProps({
        variant: { type: String, default: "default" },
        class: { type: [String, Array, Object], default: undefined }
    });

    const variantClass = () => {
        switch (props.variant) {
        case "secondary": return "border-transparent bg-secondary text-secondary-foreground";
        case "destructive": return "border-transparent bg-destructive text-destructive-foreground";
        case "outline": return "text-foreground";
        default: return "border-transparent bg-primary text-primary-foreground";
        }
    };
</script>

<template>
    <span :class="cn('inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold transition-colors', variantClass(), props.class)">
        <slot />
    </span>
</template>
