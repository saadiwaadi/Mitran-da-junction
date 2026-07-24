import type { ButtonHTMLAttributes } from 'react'
import '../styles/pixel-button.css'

type Variant = 'yellow' | 'red' | 'teal' | 'green' | 'ghost'

interface PixelButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  small?: boolean
  block?: boolean
}

const variantClass: Record<Variant, string> = {
  yellow: '',
  red: 'pixel-btn--red',
  teal: 'pixel-btn--teal',
  green: 'pixel-btn--green',
  ghost: 'pixel-btn--ghost',
}

export function PixelButton({ variant = 'yellow', small, block, className, ...rest }: PixelButtonProps) {
  const classes = [
    'pixel-btn',
    variantClass[variant],
    small ? 'pixel-btn--small' : '',
    block ? 'pixel-btn--block' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ')
  return <button className={classes} {...rest} />
}
