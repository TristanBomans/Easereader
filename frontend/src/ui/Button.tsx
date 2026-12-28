import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '../lib/utils';
import { Spinner } from './Spinner';

const styles = cva(
  'inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-medium transition-[background-color,color,transform,opacity] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-fg hover:brightness-110',
        secondary: 'border border-border bg-elevated text-fg hover:border-border-strong',
        ghost: 'text-fg-2 hover:bg-hover hover:text-fg',
        danger: 'text-danger hover:bg-danger/10',
      },
      size: {
        md: 'h-11 rounded-xl px-4 text-[15px]',
        lg: 'h-13 rounded-2xl px-5 text-base',
        icon: 'size-11 rounded-full',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  }
);

type ButtonProps = React.ComponentProps<'button'> & VariantProps<typeof styles> & { loading?: boolean };

export function Button({ variant, size, loading, disabled, className, children, ...props }: ButtonProps) {
  return (
    <button type="button" className={cn(styles({ variant, size }), className)} disabled={disabled || loading} {...props}>
      {loading && <Spinner />}
      {children}
    </button>
  );
}
