import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function Card({ children, className = '', ...rest }: CardProps) {
  return (
    <div
      className={`rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800/80 dark:bg-obsidian-900/95 dark:shadow-lg dark:shadow-black/30 ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '', ...rest }: CardProps) {
  return (
    <div
      className={`border-b border-slate-100 px-5 py-4 dark:border-slate-800/80 ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardTitle({
  children,
  className = '',
  ...rest
}: HTMLAttributes<HTMLHeadingElement> & { children: ReactNode }) {
  return (
    <h2
      className={`text-base font-semibold text-slate-900 dark:text-slate-100 ${className}`}
      {...rest}
    >
      {children}
    </h2>
  );
}

export function CardDescription({
  children,
  className = '',
  ...rest
}: HTMLAttributes<HTMLParagraphElement> & { children: ReactNode }) {
  return (
    <p className={`mt-1 text-sm text-slate-500 dark:text-slate-400 ${className}`} {...rest}>
      {children}
    </p>
  );
}

export function CardContent({ children, className = '', ...rest }: CardProps) {
  return (
    <div className={`px-5 py-4 ${className}`} {...rest}>
      {children}
    </div>
  );
}

export function CardFooter({ children, className = '', ...rest }: CardProps) {
  return (
    <div
      className={`flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3 dark:border-slate-800/80 ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
