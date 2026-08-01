import { Sparkles, ArrowRight } from 'lucide-react'
import { HeroCta, HeroShell } from '@/components/ui/HeroShell'
import type { WorkspaceMode } from '@/types'

const PHRASES = [
  '构思一个小红书爆款标题生成器',
  '写一个让 AI 帮忙润色周报的提示词',
  '把参考图反推成可复用的生图提示词',
  '创建一个剖析文章深层含义的解读专家',
]

const MODE_ENTRIES: Array<{
  mode: WorkspaceMode
  title: string
}> = [
  { mode: 'quick', title: '快速优化' },
  { mode: 'deep', title: '深度优化' },
  { mode: 'image2prompt', title: '图转提示' },
]

interface RepromptHeroProps {
  onSelectMode: (mode: WorkspaceMode) => void
}

export function RepromptHero({ onSelectMode }: RepromptHeroProps) {
  return (
    <HeroShell
      icon={Sparkles}
      title="Reprompt 工作台"
      subtitle="一句话让 AI 咒术师帮你把想法变成精准的指令"
      phrases={PHRASES}
      tags={['高效', '精准', '可复用']}
      showParticles={false}
      glowSize={300}
      cta={<HeroCta label="开始设计" icon={ArrowRight} onClick={() => onSelectMode('quick')} />}
    >
      <div className="mb-8 grid w-full max-w-md grid-cols-3 gap-2.5 sm:gap-3">
        {MODE_ENTRIES.map((item, i) => (
          <button
            key={item.mode}
            type="button"
            onClick={() => onSelectMode(item.mode)}
            className="hero-reveal-card group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/50"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <span className="text-center text-xs font-medium leading-snug text-[var(--text-secondary)] transition-colors group-hover:text-[var(--accent-primary)] sm:text-sm">
              {item.title}
            </span>
          </button>
        ))}
      </div>
    </HeroShell>
  )
}
