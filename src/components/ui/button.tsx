import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { LucideIcon } from "lucide-react";
import BtnIco, { type BtnIcoMotion } from "@/components/BtnIco";
import { cn } from "@/lib/utils";

/**
 * 密度跟控制台 token（40px / 36px）；主色 --accent。
 * - default：扁实心 accent + accent-contrast 字（shadcn 黑白下为深底浅字 / 浅底深字）
 * - secondary：低强调填充，用于并列的次要动作或已选项
 * - outline：细边中性底，用于刷新、筛选、返回等工具动作
 * - ghost：无填充，用于不抢视线的辅助动作
 * hover 略压暗、active 更明确；勿胶囊 / 厚渐变 glow。
 * - icon / iconMotion / iconBusy：为文案按钮补 Lucide 与悬停动效（asChild 时请在子节点内手写 BtnIco）
 */
const buttonVariants = cva(
  "console-action console-control inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-[13px] font-medium transition-[background,border-color,box-shadow,transform,color] duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:shadow-[0_0_0_2px_color-mix(in_srgb,var(--accent)_12%,transparent)] disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 rounded-[var(--control-foundation-radius,var(--radius-control,8px))] motion-safe:active:scale-[0.98]",
  {
    variants: {
      variant: {
        default:
          "border border-[color-mix(in_srgb,var(--accent)_38%,transparent)] bg-[var(--accent)] text-[var(--accent-contrast,#fff)] shadow-[0_1px_2px_color-mix(in_srgb,var(--accent)_22%,transparent)] hover:bg-[color-mix(in_srgb,var(--accent)_90%,#000_10%)] hover:border-[color-mix(in_srgb,var(--accent)_48%,transparent)] hover:shadow-[0_1px_3px_color-mix(in_srgb,var(--accent)_16%,transparent)] active:bg-[color-mix(in_srgb,var(--accent)_82%,#000_18%)] active:border-[color-mix(in_srgb,var(--accent)_55%,transparent)] active:shadow-none",
        destructive:
          "border border-[color-mix(in_srgb,var(--danger,var(--destructive))_38%,transparent)] bg-[var(--danger,var(--destructive))] text-[var(--danger-foreground,#fff)] shadow-[0_1px_2px_color-mix(in_srgb,var(--danger,var(--destructive))_22%,transparent)] hover:bg-[color-mix(in_srgb,var(--danger,var(--destructive))_90%,#000_10%)] active:bg-[color-mix(in_srgb,var(--danger,var(--destructive))_82%,#000_18%)] active:shadow-none",
        outline:
          "border border-[color-mix(in_srgb,var(--foreground,var(--text))_10%,transparent)] bg-[var(--control-bg,#fff)] text-[var(--text)] shadow-[var(--control-foundation-secondary-shadow,0_1px_2px_color-mix(in_srgb,var(--foreground,var(--text))_3%,transparent))] hover:bg-[color-mix(in_srgb,var(--text)_4%,var(--control-bg,#fff))] hover:border-[color-mix(in_srgb,var(--foreground,var(--text))_14%,transparent)] active:bg-[color-mix(in_srgb,var(--text)_7%,var(--control-bg,#fff))]",
        secondary:
          "border border-[var(--control-secondary-border,color-mix(in_srgb,var(--foreground,var(--text))_10%,transparent))] bg-[var(--control-secondary-bg,var(--control-bg,#fff))] text-[var(--text)] shadow-[var(--control-foundation-secondary-shadow,0_1px_2px_color-mix(in_srgb,var(--foreground,var(--text))_4%,transparent))] hover:bg-[var(--control-secondary-hover,color-mix(in_srgb,var(--text)_4%,var(--control-bg,#fff)))] hover:border-[var(--control-secondary-border,color-mix(in_srgb,var(--foreground,var(--text))_14%,transparent))] active:bg-[var(--control-secondary-active,color-mix(in_srgb,var(--text)_7%,var(--control-bg,#fff)))]",
        ghost:
          "border border-transparent bg-transparent text-[var(--text-muted)] shadow-none hover:bg-[color-mix(in_srgb,var(--text)_6%,transparent)] hover:text-[var(--text)] active:bg-[color-mix(in_srgb,var(--text)_9%,transparent)]",
        link: "border-transparent bg-transparent text-[var(--accent)] underline-offset-4 hover:underline shadow-none",
      },
      size: {
        default: "h-[var(--console-row-height,40px)] min-h-[var(--console-row-height,40px)] px-3 py-1.5",
        sm: "h-[var(--console-compact-row-height,36px)] min-h-[var(--console-compact-row-height,36px)] px-2.5 text-xs",
        lg: "h-[var(--console-row-height,40px)] min-h-[var(--console-row-height,40px)] px-3.5 text-sm",
        icon: "h-[var(--console-row-height,40px)] w-[var(--console-row-height,40px)] min-h-[var(--console-row-height,40px)] min-w-[var(--console-row-height,40px)] p-0",
        "icon-sm": "h-[var(--console-compact-row-height,36px)] w-[var(--console-compact-row-height,36px)] min-h-[var(--console-compact-row-height,36px)] min-w-[var(--console-compact-row-height,36px)] p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** 文案前 Lucide 图标（asChild 时忽略，请在子节点内放 BtnIco） */
  icon?: LucideIcon;
  iconMotion?: BtnIcoMotion;
  iconBusy?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      icon,
      iconMotion,
      iconBusy,
      children,
      ...props
    },
    ref,
  ) => {
    const withIcon = Boolean(icon) && !asChild;
    const choice = props["aria-pressed"] != null && size !== "icon" && size !== "icon-sm"
      && variant !== "ghost" && variant !== "link" && variant !== "destructive";
    // asChild 时 Slot 只接受单一 React 元素子节点；勿再塞 null/图标旁路
    if (asChild) {
      return (
        <Slot data-control-variant={variant ?? "default"} data-control-size={size ?? "default"} className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props}>
          {children}
        </Slot>
      );
    }
    return (
      <button
        data-control-variant={variant ?? "default"}
        data-control-size={size ?? "default"}
        className={cn(buttonVariants({ variant, size, className }), choice && "console-control-choice", withIcon && "group")}
        ref={ref}
        {...props}
      >
        {withIcon && icon ? <BtnIco icon={icon} motion={iconMotion} busy={iconBusy} /> : null}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
