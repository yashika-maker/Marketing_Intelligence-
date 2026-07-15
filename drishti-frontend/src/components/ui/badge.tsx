import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium ring-1 ring-inset",
  {
    variants: {
      variant: {
        default: "bg-primary-soft text-primary ring-primary/10",
        accent: "bg-accent-soft text-accent ring-accent/10",
        success: "bg-success-soft text-success ring-success/10",
        teal: "bg-teal-soft text-teal ring-teal/10",
        outline: "glass-soft text-foreground/70 ring-transparent",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
