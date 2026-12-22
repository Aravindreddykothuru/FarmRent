'use client';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface EmptyStateProps {
    icon?: LucideIcon;
    title: string;
    description?: string;
    action?: { label: string; href?: string; onClick?: () => void };
}

export default function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
    return (
        <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
            {Icon && (
                <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-paper-raised">
                    <Icon className="h-5 w-5 text-ink-2" strokeWidth={1.5} aria-hidden="true" />
                </span>
            )}
            <h3 className="text-lg font-medium text-ink">{title}</h3>
            {description && <p className="mt-2 max-w-xs text-sm leading-relaxed text-ink-2">{description}</p>}
            {action && (
                <div className="mt-6">
                    {action.href
                        ? <Button asChild className="h-11 px-5"><Link href={action.href}>{action.label}</Link></Button>
                        : <Button className="h-11 px-5" onClick={action.onClick}>{action.label}</Button>}
                </div>
            )}
        </div>
    );
}
