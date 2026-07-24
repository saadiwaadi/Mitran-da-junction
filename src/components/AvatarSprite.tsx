import '../styles/avatar-sprite.css'

/** Renders a claimed/pickable avatar's 2-frame idle loop from its spritesheet PNG (see scripts/gen-avatars.mjs). */
export function AvatarSprite({ avatarId, size = 48 }: { avatarId: string; size?: number }) {
  return (
    <div
      className="avatar-sprite"
      style={{
        width: size,
        height: size,
        backgroundImage: `url(/avatars/${avatarId}.png)`,
        backgroundSize: `${size * 2}px ${size}px`,
      }}
      aria-hidden="true"
    />
  )
}
