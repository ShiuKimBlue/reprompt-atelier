import { BookOpen, ArrowRight } from 'lucide-react'
import { HeroCta, HeroShell } from '@/components/ui/HeroShell'
import type { GrimoireChapter } from '@/types'

const CHAPTER_PHRASES = [
  '从零样本到思维链，掌握核心提示词技巧',
  '探索 ReAct、Reflexion 等前沿范式',
  '构建你的提示词思维',
  '深入了解 ChatGPT、Claude、Gemini 等模型',
  '识别对抗性提示、偏见与真实性的风险',
]

interface GrimoireHeroProps {
  chapters: GrimoireChapter[]
  onSelectChapter: (chapterId: string, sectionId: string | null, subSectionId?: string | null) => void
  onStart: () => void
}

export function GrimoireHero({ chapters, onSelectChapter, onStart }: GrimoireHeroProps) {
  return (
    <HeroShell
      icon={BookOpen}
      title="Grimoire 魔导书"
      subtitle="提示词工程知识体系 · 从入门到精通"
      phrases={CHAPTER_PHRASES}
      tags={['系统', '前沿', '实践']}
      cta={<HeroCta label="开始研读" icon={ArrowRight} onClick={onStart} />}
    >
      <div className="mb-8 grid w-full max-w-md grid-cols-3 gap-2.5 sm:gap-3">
        {chapters.map((chapter, i) => (
          <button
            key={chapter.id}
            type="button"
            onClick={() => onSelectChapter(chapter.id, chapter.sections[0]?.id ?? null)}
            className="hero-reveal-card group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/50"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <span className="text-center text-xs font-medium leading-snug text-[var(--text-secondary)] transition-colors group-hover:text-[var(--accent-primary)] sm:text-sm">
              {chapter.title}
            </span>
          </button>
        ))}
      </div>
    </HeroShell>
  )
}
