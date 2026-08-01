import { Images, ArrowRight } from 'lucide-react'
import { HeroCta, HeroShell } from '@/components/ui/HeroShell'

const GALLERY_PHRASES = [
  '用文字编织魔法，将想象变为现实',
  '从赛博朋克到水墨丹青',
  '探索N种风格的提示词创作',
  '感受多元的 Prompt DNA',
  '创意无限，灵感不断',
]

interface GalleryHeroProps {
  onStart: () => void
}

export function GalleryHero({ onStart }: GalleryHeroProps) {
  return (
    <HeroShell
      icon={Images}
      title="Gallery 咒术画廊"
      subtitle="提示词创意集 · 用文字描绘世界"
      phrases={GALLERY_PHRASES}
      tags={['创意', '灵感', '实用']}
      cta={<HeroCta label="立即进入" icon={ArrowRight} onClick={onStart} />}
    />
  )
}
