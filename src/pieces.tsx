import { useEffect, useRef, useState } from 'react'
import {
  type Card,
  type DB,
  COLOR_HEX,
  STATE_LABEL,
  STATE_ORDER,
  humanDate,
} from './model'

/* ────────────────────────── 图标：16/20px 单色描边，线宽 1.5 ────────────────────────── */
const paths: Record<string, React.ReactNode> = {
  tree: (
    <>
      <path d="M5.5 2.5v12" />
      <path d="M5.5 7.5h5a3 3 0 0 1 3 3v4" />
      <rect x="3.5" y="14.2" width="4" height="3.2" rx="1" />
      <rect x="11.5" y="14.2" width="4" height="3.2" rx="1" />
    </>
  ),
  today: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6v4l3 2" />
    </>
  ),
  archive: (
    <>
      <path d="M3 5h14v4H3z" />
      <path d="M4.5 9v7.5h11V9" />
      <path d="M8.5 12.5h3" />
    </>
  ),
  quill: (
    <>
      <path d="M16 4c-6 1-10.5 5-11.5 11L16 4z" />
      <path d="M4.5 15.5l7-7" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 6.5h12" />
      <circle cx="8" cy="6.5" r="1.8" />
      <path d="M4 13.5h12" />
      <circle cx="13" cy="13.5" r="1.8" />
    </>
  ),
  plus: <path d="M10 5v10M5 10h10" />,
  chevron: <path d="M8 6.5l4 3.5-4 3.5" />,
  search: (
    <>
      <circle cx="9" cy="9" r="5" />
      <path d="M12.8 12.8L17 17" />
    </>
  ),
  paper: (
    <>
      <rect x="4.5" y="3.5" width="11" height="13" rx="1" />
      <path d="M7 7h6M7 10h6M7 13h3.5" />
    </>
  ),
  close: <path d="M6 6l8 8M14 6l-8 8" />,
}

export const Icon = ({
  name,
  size = 20,
  className = '',
}: {
  name: keyof typeof paths
  size?: number
  className?: string
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    {paths[name]}
  </svg>
)

/* ────────────────────────── 活动栏：40px，只有 5 个图标 ────────────────────────── */
export type View = 'tree' | 'today' | 'archive' | 'materials' | 'settings'

const NAV: { id: View; icon: keyof typeof paths; label: string }[] = [
  { id: 'tree', icon: 'tree', label: '骨架' },
  { id: 'today', icon: 'today', label: '今天' },
  { id: 'archive', icon: 'archive', label: '档案' },
  { id: 'materials', icon: 'quill', label: '碎片' },
  { id: 'settings', icon: 'sliders', label: '设置' },
]

export const ActivityBar = ({
  view,
  onChange,
}: {
  view: View
  onChange: (v: View) => void
}) => (
  <nav className="flex w-10 shrink-0 flex-col items-center gap-1 border-r border-line bg-bar py-2">
    {NAV.map((n) => (
      <button
        key={n.id}
        title={n.label}
        onClick={() => onChange(n.id)}
        className={`relative flex h-9 w-9 items-center justify-center rounded-[2px] transition-colors ${
          view === n.id
            ? 'text-ink'
            : 'text-ink3 hover:bg-surface hover:text-ink2'
        }`}
      >
        {view === n.id && (
          <span className="absolute left-0 top-1.5 h-6 w-[2px] bg-ink2" />
        )}
        <Icon name={n.icon} size={18} />
      </button>
    ))}
  </nav>
)

/* ────────────────────────── 骨架：24px 行高 + 6px 色块 ────────────────────────── */
export const Skeleton = ({
  db,
  selected,
  collapsed,
  onToggle,
  onSelect,
  onDeleteProject,
  onAddProject,
  onAddArea,
  onRemoveArea,
  onRenameArea,
  onRenameProject,
}: {
  db: DB
  selected: string
  collapsed: Record<string, boolean>
  onToggle: (areaId: string) => void
  onSelect: (target: string) => void
  onDeleteProject?: (id: string) => void
  onAddProject?: (areaId: string, name: string) => void
  onAddArea?: (name: string) => void
  onRemoveArea?: (id: string) => void
  onRenameArea?: (id: string, name: string) => void
  onRenameProject?: (id: string, name: string) => void
}) => {
  const [editId, setEditId] = useState<string | null>(null)
  const [addProj, setAddProj] = useState<string | null>(null)
  const [addArea, setAddArea] = useState(false)

  const openCount = (pid: string | null) =>
    db.cards.filter(
      (c) => c.projectId === pid && c.state !== 'done' && c.state !== 'archived',
    ).length

  const nameField = (
    id: string,
    name: string,
    onRename?: (id: string, name: string) => void,
    serif = false,
  ) =>
    editId === id ? (
      <input
        autoFocus
        defaultValue={name}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onBlur={(e) => {
          const v = e.target.value.trim()
          if (v && v !== name) onRename?.(id, v)
          setEditId(null)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') setEditId(null)
        }}
        className={`min-w-0 flex-1 border-b border-line2 bg-transparent text-[12px] text-ink ${
          serif ? 'font-serif tracking-[0.08em]' : ''
        }`}
      />
    ) : (
      <span
        onDoubleClick={(e) => {
          e.stopPropagation()
          setEditId(id)
        }}
        title="双击改名"
        className={`min-w-0 flex-1 truncate text-left ${
          serif ? 'font-serif text-[12px] tracking-[0.08em]' : ''
        }`}
      >
        {name}
      </span>
    )

  return (
    <aside className="flex w-full flex-col overflow-y-auto bg-bar pb-6 pt-2">
      <div className="px-3 pb-1 text-[10px] tracking-[0.12em] text-ink3">
        骨架
      </div>

      <button
        onClick={() => onSelect('inbox')}
        className={`group flex h-6 items-center gap-2 pl-3 pr-3 text-[13px] ${
          selected === 'inbox' ? 'sel-ring text-ink' : 'text-ink2 hover:text-ink'
        }`}
      >
        <span
          className="h-1.5 w-1.5 rounded-[1px]"
          style={{ background: COLOR_HEX.plain }}
        />
        <span className="flex-1 text-left">收件箱</span>
        <span className="text-[11px] text-ink3">{openCount(null)}</span>
      </button>

      <div className="my-2 h-px bg-line" />

      {db.areas.map((area) => {
        const projects = db.projects.filter((p) => p.areaId === area.id)
        const count = projects.reduce((n, p) => n + openCount(p.id), 0)
        const isCollapsed = collapsed[area.id]
        return (
          <div key={area.id} className="group mb-2">
            <div
              role="button"
              tabIndex={0}
              onClick={() => onToggle(area.id)}
              onKeyDown={(e) => e.key === 'Enter' && onToggle(area.id)}
              className="flex h-6 w-full cursor-pointer items-center gap-1 pl-2 pr-2 text-ink2 hover:text-ink"
            >
              <Icon
                name="chevron"
                size={12}
                className={`shrink-0 transition-transform ${
                  isCollapsed ? '' : 'rotate-90'
                }`}
              />
              {nameField(area.id, area.name, onRenameArea, true)}
              <span className="shrink-0 text-[11px] text-ink3">{count}</span>
              <div className="flex shrink-0 items-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                <button
                  title="在这个领域里加项目"
                  onClick={(e) => {
                    e.stopPropagation()
                    setAddProj(area.id)
                    if (isCollapsed) onToggle(area.id)
                  }}
                  className="flex h-4 w-4 items-center justify-center text-ink3 hover:text-ink"
                >
                  <Icon name="plus" size={12} />
                </button>
                <button
                  title="删掉这个领域，项目一起删，卡片进收件箱"
                  onClick={(e) => {
                    e.stopPropagation()
                    onRemoveArea?.(area.id)
                  }}
                  className="flex h-4 w-4 items-center justify-center text-ink3 hover:text-ink"
                >
                  <Icon name="close" size={12} />
                </button>
              </div>
            </div>

            {addProj === area.id && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const el = e.currentTarget.elements.namedItem(
                    'pn',
                  ) as HTMLInputElement | null
                  if (el && el.value.trim()) onAddProject?.(area.id, el.value)
                  if (el) el.value = ''
                  setAddProj(null)
                }}
                className="pb-1 pl-6 pr-2"
              >
                <input
                  name="pn"
                  autoFocus
                  placeholder="项目名，回车"
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setAddProj(null)
                  }}
                  className="h-5 w-full border-b border-line2 bg-transparent text-[12px] text-ink placeholder:text-ink3"
                />
              </form>
            )}

            {!isCollapsed &&
              projects.map((p) => (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelect(p.id)}
                  onKeyDown={(e) => e.key === 'Enter' && onSelect(p.id)}
                  className={`group/p flex h-6 w-full cursor-pointer items-center gap-2 pl-6 pr-2 text-[13px] ${
                    selected === p.id
                      ? 'sel-ring text-ink'
                      : 'text-ink2 hover:text-ink'
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-[1px]"
                    style={{ background: COLOR_HEX[area.color] }}
                  />
                  {nameField(p.id, p.name, onRenameProject)}
                  <span className="shrink-0 text-[11px] text-ink3 group-hover/p:hidden">
                    {openCount(p.id)}
                  </span>
                  {onDeleteProject && (
                    <button
                      title="删除这个项目，里面的卡进收件箱"
                      onClick={(e) => {
                        e.stopPropagation()
                        onDeleteProject(p.id)
                      }}
                      className="flex h-4 w-4 shrink-0 items-center justify-center text-ink3 hover:text-ink sm:opacity-0 sm:group-hover/p:opacity-100"
                    >
                      <Icon name="close" size={12} />
                    </button>
                  )}
                </div>
              ))}
          </div>
        )
      })}

      <div className="mt-1 px-2">
        {addArea ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const el = e.currentTarget.elements.namedItem(
                'an',
              ) as HTMLInputElement | null
              if (el && el.value.trim()) onAddArea?.(el.value)
              if (el) el.value = ''
              setAddArea(false)
            }}
            className="border border-line bg-flow px-2 py-1.5"
          >
            <input
              name="an"
              autoFocus
              placeholder="领域名，回车"
              onKeyDown={(e) => {
                if (e.key === 'Escape') setAddArea(false)
              }}
              className="h-5 w-full border-b border-line2 bg-transparent text-[12px] text-ink placeholder:text-ink3"
            />
            <p className="mt-1 text-[10px] leading-[1.5] text-ink3">
              颜色按顺序自动取一个还没用过的
            </p>
          </form>
        ) : (
          <button
            onClick={() => setAddArea(true)}
            className="flex h-6 w-full items-center gap-1 text-[12px] text-ink3 hover:text-ink2"
          >
            <Icon name="plus" size={12} />
            新建领域
          </button>
        )}
      </div>
    </aside>
  )
}

/* ────────────────────────── 手记栏：满宽纸面 + 最后一行手迹 ────────────────────────── */
export const NotePane = ({
  card,
  color,
  paper,
  onTogglePaper,
  onPatch,
  onClose,
  onDelete,
}: {
  card: Card | null
  color: string
  paper: boolean
  onTogglePaper: () => void
  onPatch: (patch: Partial<Card>) => void
  onClose?: () => void
  onDelete?: () => void
}) => {
  const ink = paper ? 'text-paperink' : 'text-ink'
  const ink2 = paper ? 'text-paperink/80' : 'text-ink2'
  const line = paper ? 'border-paperink/32' : 'border-line'
  const lines = (card?.note ?? '').split('\n').filter((l) => l.trim())
  const last = lines.length ? lines[lines.length - 1] : ''
  const chars = (card?.note ?? '').replace(/\s/g, '').length

  if (!card) {
    return (
      <section className="flex h-full flex-1 items-center justify-center bg-surface/40">
        <p className="max-w-[220px] text-center text-[12px] leading-[1.7] text-ink3">
          选一张卡片，右侧就是它的备注。
          <br />
          没有必填字段，写多写少都行。
        </p>
      </section>
    )
  }

  return (
    <section
      className={`flex h-full flex-1 flex-col ${paper ? 'bg-paper' : 'bg-surface'}`}
    >
      <header className={`border-b ${line} px-6 pb-3 pt-5`}>
        <div className="flex items-start gap-2">
          <span
            className="mt-2 h-3.5 w-[2px] shrink-0"
            style={{ background: color }}
          />
          <input
            value={card.title}
            onChange={(e) => onPatch({ title: e.target.value })}
            placeholder="标题"
            className={`w-full bg-transparent font-serif text-[20px] font-semibold leading-[1.3] ${ink} placeholder:text-ink3`}
          />
          <button
            onClick={onTogglePaper}
            title="纸色阅读模式"
            className={`mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] border ${line} ${
              paper ? 'text-paperink' : 'text-ink2 hover:text-ink'
            }`}
          >
            <Icon name="paper" size={14} />
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center text-ink3"
            >
              <Icon name="close" size={14} />
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 pl-[10px]">
          {STATE_ORDER.map((s) => {
            const on = card.state === s
            return (
              <button
                key={s}
                onClick={() => onPatch({ state: s })}
                className={`pill transition-colors ${
                  on
                    ? paper
                      ? 'border-paperink/60 text-paperink'
                      : 'border-ink2 text-ink'
                    : paper
                      ? 'border-paperink/32 text-paperink/85'
                      : 'border-line text-ink3 hover:text-ink2'
                }`}
              >
                {s === 'stalled' && on && (
                  <span className="h-1 w-1 rounded-full bg-current opacity-60" />
                )}
                {STATE_LABEL[s]}
              </button>
            )
          })}

          <span className="mx-1 h-3 w-px bg-line2 opacity-60" />

          <label
            className={`pill relative cursor-pointer ${
              paper ? 'border-paperink/32 text-paperink/80' : ''
            }`}
            title="下次触碰"
          >
            <span className="font-mono">下次 · {humanDate(card.nextTouch)}</span>
            <input
              type="date"
              value={card.nextTouch ?? ''}
              onChange={(e) => onPatch({ nextTouch: e.target.value || null })}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0 dateblank"
            />
          </label>

          {card.spent && <span className={`pill ${paper ? 'border-paperink/32 text-paperink/80' : ''}`}>~{card.spent}</span>}

          <span className={`ml-auto hidden text-[11px] sm:inline ${ink2}`}>
            {chars} 字
          </span>

          {onDelete && (
            <button
              onClick={onDelete}
              title="删除这张卡"
              className={`shrink-0 text-[11px] underline decoration-current/30 underline-offset-2 ${ink2} hover:opacity-70`}
            >
              删除
            </button>
          )}
        </div>
      </header>

      <textarea
        value={card.note}
        onChange={(e) => onPatch({ note: e.target.value })}
        placeholder="备注。想怎么写就怎么写。"
        spellCheck={false}
        className={`min-h-0 flex-1 resize-none px-6 py-4 text-[13px] leading-[1.75] ${ink} placeholder:opacity-40 ${
          paper ? 'placeholder:text-paperink/40' : 'placeholder:text-ink3'
        }`}
      />

      <footer
        className={`border-t ${line} px-6 py-2 text-[12px] italic leading-[1.6] ${ink2}`}
      >
        <span className="not-italic opacity-60">最后一行 · </span>
        {last ? last.slice(0, 42) : '还没有落笔'}
        {last.length > 42 ? '…' : ''}
      </footer>
    </section>
  )
}

/* ────────────────────────── 状态栏：24px，只放信息不放按钮 ────────────────────────── */
export const StatusBar = ({
  project,
  nextTouch,
  chars,
  savedAt,
  bright,
  paper,
  theme,
}: {
  project: string
  nextTouch: string
  chars: number
  savedAt: string
  bright: 'night' | 'read'
  paper: boolean
  theme: string
}) => (
  <div className="flex h-6 shrink-0 items-center gap-3 border-t border-line bg-bar px-3 text-[11px] text-ink3">
    <span className="truncate text-ink2">{project}</span>
    <span className="h-2.5 w-px bg-line2" />
    <span>下次触碰 · {nextTouch}</span>
    <span className="h-2.5 w-px bg-line2" />
    <span className="font-mono">{chars} 字</span>
    <span className="ml-auto hidden sm:inline">
      {theme} · {bright === 'read' ? '夜读档' : '深夜档'}
      {paper ? ' · 纸色' : ''}
    </span>
    <span className="h-2.5 w-px bg-line2" />
    <span className="font-mono">{savedAt} 已保存</span>
  </div>
)

/* ────────────────────────── 命令面板：唯一全局入口 ────────────────────────── */
export interface Cmd {
  id: string
  label: string
  hint?: string
  run: () => void
}

export const Palette = ({
  open,
  cmds,
  onClose,
}: {
  open: boolean
  cmds: Cmd[]
  onClose: () => void
}) => {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setQ('')
      setI(0)
      setTimeout(() => inputRef.current?.focus(), 10)
    }
  }, [open])

  if (!open) return null

  const list = cmds.filter(
    (c) =>
      !q ||
      c.label.toLowerCase().includes(q.toLowerCase()) ||
      (c.hint ?? '').toLowerCase().includes(q.toLowerCase()),
  )

  const run = (c: Cmd) => {
    c.run()
    onClose()
  }

  return (
    <div
      className="fade-in fixed inset-0 z-50 flex items-start justify-center bg-black/45 pt-[12vh]"
      onClick={onClose}
    >
      <div
        className="w-[520px] max-w-[92vw] overflow-hidden rounded-[6px] border border-line2 bg-float shadow-[0_4px_16px_rgba(0,0,0,0.4)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
          <span className="text-ink3">
            <Icon name="search" size={14} />
          </span>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setI(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setI((v) => Math.min(v + 1, list.length - 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setI((v) => Math.max(v - 1, 0))
              } else if (e.key === 'Enter' && list[i]) {
                run(list[i])
              } else if (e.key === 'Escape') {
                onClose()
              }
            }}
            placeholder="跳转、新建、切换…"
            className="flex-1 text-[13px] text-ink placeholder:text-ink3"
          />
          <span className="pill">esc</span>
        </div>
        <div className="max-h-[46vh] overflow-y-auto py-1">
          {list.length === 0 && (
            <p className="px-3 py-3 text-[12px] text-ink3">没有匹配项</p>
          )}
          {list.map((c, idx) => (
            <button
              key={c.id}
              onMouseEnter={() => setI(idx)}
              onClick={() => run(c)}
              className={`flex h-8 w-full items-center gap-2 px-3 text-[13px] ${
                idx === i ? 'bg-surface text-ink' : 'text-ink2'
              }`}
            >
              <span className="truncate">{c.label}</span>
              {c.hint && (
                <span className="ml-auto shrink-0 text-[11px] text-ink3">
                  {c.hint}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
