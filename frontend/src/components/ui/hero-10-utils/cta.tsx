import * as React from 'react'
import { Button } from '@/components/ui/button'

export interface CtaProps {
  ctaEnabled: boolean
  text: string
  link?: string
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link'
  size?: 'default' | 'sm' | 'lg' | 'icon'
}

export function Cta({ cta }: Readonly<{ cta: CtaProps }>) {
  if (!cta?.ctaEnabled) return null

  return (
    <Button asChild variant={cta.variant} size={cta.size} className="rounded-full font-semibold">
      <a href={cta.link || '#'}>{cta.text}</a>
    </Button>
  )
}
