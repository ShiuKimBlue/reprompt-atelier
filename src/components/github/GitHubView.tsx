import { Home, ExternalLink } from 'lucide-react'
import { HeroCta, HeroShell } from '@/components/ui/HeroShell'

const GITHUB_URL = 'https://github.com/ShiuKimBlue'

const CREDITS_PHRASES = [
  '欢迎访问 GitHub 探索我的创作',
  '致敬每一个驱动创新的开源项目',
  '每一行代码都站在巨人的肩膀上',
  '开源是一种信仰，也是一种力量',
  '感谢每一位开源贡献者的无私付出',
]

const OPEN_SOURCE_CREDITS = [
  { name: 'React', url: 'https://react.dev' },
  { name: 'Vite', url: 'https://vitejs.dev' },
  { name: 'Tailwind CSS', url: 'https://tailwindcss.com' },
  { name: 'shadcn/ui', url: 'https://ui.shadcn.com' },
  { name: 'Zustand', url: 'https://zustand-demo.pmnd.rs' },
  { name: 'LangChain', url: 'https://js.langchain.com' },
  { name: 'react-markdown', url: 'https://github.com/remarkjs/react-markdown' },
  { name: 'Lucide', url: 'https://lucide.dev' },
  { name: 'Prompt Guide', url: 'https://github.com/dair-ai/Prompt-Engineering-Guide' },
]

export function GitHubView() {
  return (
    <div className="h-full overflow-y-auto scrollbar-gutter-stable">
      <HeroShell
        icon={Home}
        title="GitHub 魔法屋"
        subtitle="开源致敬 · 探索无限可能"
        phrases={CREDITS_PHRASES}
        tags={['开源', '致敬', '探索']}
        cta={<HeroCta label="访问我的 GitHub" icon={ExternalLink} iconPosition="left" href={GITHUB_URL} />}
      >
        <div className="mb-8 grid w-full max-w-md grid-cols-3 gap-2.5 sm:gap-3">
          {OPEN_SOURCE_CREDITS.map((lib, i) => (
            <a
              key={lib.name}
              href={lib.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`打开 ${lib.name}`}
              className="hero-reveal-card group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/50"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <span className="text-center text-xs font-medium leading-snug text-[var(--text-secondary)] transition-colors group-hover:text-[var(--accent-primary)] sm:text-sm">
                {lib.name}
              </span>
            </a>
          ))}
        </div>
      </HeroShell>
    </div>
  )
}
