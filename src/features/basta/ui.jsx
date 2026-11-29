'use client';

import { cva } from 'class-variance-authority';
import { Progress as ProgressPrimitive, Slot, Switch as SwitchPrimitive } from 'radix-ui';
import { cn } from '@/shared/ui/classNames';
import styles from './basta.module.css';

// shadcn/ui Radix registry recipes themed for the Basta table.
const buttonVariants = cva(styles.button, {
  variants: { variant: { default: styles.primary, outline: styles.outline, ghost: styles.ghost } },
  defaultVariants: { variant: 'default' },
});

export function Button({ className, variant, asChild = false, type = 'button', ...props }) {
  const Component = asChild ? Slot.Root : 'button';
  return <Component data-slot="button" data-variant={variant ?? 'default'}
    className={cn(buttonVariants({ variant }), className)} {...(!asChild && { type })} {...props} />;
}

export function Switch({ className, ...props }) {
  return <SwitchPrimitive.Root data-slot="switch" className={cn(styles.switch, className)} {...props}>
    <SwitchPrimitive.Thumb data-slot="switch-thumb" className={styles.switchThumb} />
  </SwitchPrimitive.Root>;
}

export function Progress({ className, value, ...props }) {
  const percentage = Math.max(0, Math.min(100, value || 0));
  return <ProgressPrimitive.Root data-slot="progress" value={percentage}
    className={cn(styles.meter, className)} {...props}>
    <ProgressPrimitive.Indicator data-slot="progress-indicator" className={styles.meterFill}
      style={{ transform: `translateX(-${100 - percentage}%)` }} />
  </ProgressPrimitive.Root>;
}
