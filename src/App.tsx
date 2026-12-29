import { useEffect, useRef, useState } from 'react'
import {
  type AreaColor,
  type Card,
  type DB,
  type Theme,
  type Material,
  AREA_COLORS,
  COLOR_HEX,
  INBOX,
  THEME_LABEL,
  THEME_ORDER,
  STATE_LABEL,
  STATE_ORDER,
  addDays,
  areaColorOf,
  humanDate,
  load,
  parseQuickAdd,
  save,
  seed,
  today,
  uid,
} from './model'
import {
  ActivityBar,
  Icon,
  NotePane,
  Palette,
  Skeleton,
  StatusBar,
  type Cmd,
  type View,
} from './pieces'

const VIEW_LABEL: Record<View, string> = {
  tree: '项目',
  today: '今天',
  archive: '档案',
  materials: '碎片',
  settings: '设置',
}

export default function App() {
  const [db, setDb] = useState<DB>(() => load())
  const [view, setView] = useState<View>('today')
  const [picked, setPicked] = useState<string>('p1')
  const [cardId, setCardId] = useState<string | null>(null)
  const [noteW, setNoteW] = useState(420)
  const [paper, setPaper] = useState(false)
  const [bright, setBright] = useState<'night' | 'read'>('night')
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('nightdesk.theme')
    return (THEME_ORDER as string[]).includes(saved ?? '')
      ? (saved as Theme)
      : 'lavender'
  })
  const [palette, setPalette] = useState(false)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [savedAt, setSavedAt] = useState('--:--')
  const [narrow, setNarrow] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [overlay, setOverlay] = useState(false)
  const [matDraft, setMatDraft] = useState('')
  const [undo, setUndo] = useState<{ label: string; db: DB } | null>(null)
  const undoOnce = useRef(0)

  /* 落盘 + 亮度档 */
  useEffect(() => {
    save(db)
    const d = new Date()
    setSavedAt(
      `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
    )
  }, [db])

  useEffect(() => {
    document.documentElement.dataset.bright = bright
    document.documentElement.dataset.theme = theme
    localStorage.setItem('nightdesk.theme', theme)
  }, [bright, theme])

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)')
    const on = () => setNarrow(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  /* ── 派生数据 ── */
  const curProject = db.projects.find((p) => p.id === picked) ?? null
  const curArea = curProject
    ? db.areas.find((a) => a.id === curProject.areaId)
    : null

  const listFor = (v: View): Card[] => {
    if (v === 'today')
      return db.cards
        .filter(
          (c) =>
            (c.state === 'active' ||
              c.state === 'backlog' ||
              c.state === 'stalled') &&
            c.nextTouch !== null &&
            c.nextTouch <= today(),
        )
        .sort((a, b) => (a.nextTouch! < b.nextTouch! ? -1 : 1))
    if (v === 'tree')
      return db.cards
        .filter((c) => (picked === INBOX ? !c.projectId : c.projectId === picked))
        .sort((a, b) => {
          const d = STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state)
          if (d !== 0) return d
          return (a.nextTouch ?? '9999') < (b.nextTouch ?? '9999') ? -1 : 1
        })
    return []
  }

  const todayCards = listFor('today')
  const projectCards = listFor('tree')
  const archived = db.cards.filter(
    (c) => c.state === 'done' || c.state === 'archived',
  )

  const navCards: Card[] =
    view === 'today'
      ? todayCards
      : view === 'tree'
        ? projectCards
        : view === 'archive'
          ? archived
          : []

  const selected = db.cards.find((c) => c.id === cardId) ?? null

  /* ── 写入 ── */
  const patch = (id: string, p: Partial<Card>) =>
    setDb((d) => ({
      ...d,
      cards: d.cards.map((c) =>
        c.id === id
          ? {
              ...c,
              ...p,
              touchedAt: p.state && p.state !== c.state ? today() : c.touchedAt,
            }
          : c,
      ),
    }))

  /* 录入落在哪：@ 优先；没写 @ 就跟着当前所在的项走，别一律丢进收件箱 */
  const draftTarget = () => {
    if (view === 'tree') {
      const p = db.projects.find((x) => x.id === picked)
      if (p) return { projectId: p.id, nextTouch: addDays(p.cadence) }
      return { projectId: null, nextTouch: null }
    }
    // 今天视角里录入，默认就是今天碰
    return { projectId: null, nextTouch: today() }
  }

  const addCard = (input: string) => {
    const parsed = parseQuickAdd(input, db)
    if (!parsed.title) return
    const ctx = draftTarget()
    const projectId = parsed.projectId ?? ctx.projectId
    const card: Card = {
      id: uid(),
      title: parsed.title,
      note: '',
      state: 'backlog',
      projectId,
      nextTouch: parsed.nextTouch ?? ctx.nextTouch,
      spent: parsed.spent,
      createdAt: today(),
      touchedAt: null,
    }
    setDb((d) => ({ ...d, cards: [card, ...d.cards] }))
    setCardId(card.id)
    // 只跟随项目，不把人从"今天"里踢到项目树
    if (
      view === 'tree' &&
      projectId &&
      projectId !== picked &&
      db.projects.some((p) => p.id === projectId)
    ) {
      setPicked(projectId)
    }
  }

  /** 删除一律先拍一张快照，撤销就是整张回滚，不用逐类写恢复逻辑 */
  const pushUndo = (label: string) => {
    setUndo({ label, db })
    window.clearTimeout(undoOnce.current)
    undoOnce.current = window.setTimeout(() => setUndo(null), 5000)
  }

  const undoRemove = () => {
    if (!undo) return
    window.clearTimeout(undoOnce.current)
    setDb(undo.db)
    setUndo(null)
  }

  const removeMaterial = (m: Material) => {
    pushUndo('已删除一条碎片')
    setDb((d) => ({ ...d, materials: d.materials.filter((x) => x.id !== m.id) }))
  }

  const removeCard = (c: Card) => {
    pushUndo('已删除任务')
    setDb((d) => ({ ...d, cards: d.cards.filter((x) => x.id !== c.id) }))
    if (cardId === c.id) {
      setCardId(null)
      setOverlay(false)
    }
  }

  const addArea = (name: string, color?: AreaColor) => {
    const trimmed = name.trim()
    if (!trimmed) return
    // 自动取「用得最少」的那个颜色角色，避免第六个领域直接撞色
    const tally = (c: AreaColor) => db.areas.filter((a) => a.color === c).length
    const c =
      color ??
      AREA_COLORS.reduce((best, x) => (tally(x) < tally(best) ? x : best), AREA_COLORS[0])
    setDb((d) => ({ ...d, areas: [...d.areas, { id: uid(), name: trimmed, color: c }] }))
  }

  const renameArea = (id: string, name: string) =>
    setDb((d) => ({
      ...d,
      areas: d.areas.map((a) => (a.id === id ? { ...a, name } : a)),
    }))

  const setAreaColor = (id: string, color: AreaColor) =>
    setDb((d) => ({
      ...d,
      areas: d.areas.map((a) => (a.id === id ? { ...a, color } : a)),
    }))

  const removeArea = (id: string) => {
    const area = db.areas.find((a) => a.id === id)
    if (!area) return
    const pids = db.projects.filter((p) => p.areaId === id).map((p) => p.id)
    pushUndo('已删除领域，卡片已进收件箱')
    setDb((d) => ({
      ...d,
      areas: d.areas.filter((a) => a.id !== id),
      projects: d.projects.filter((p) => p.areaId !== id),
      cards: d.cards.map((c) =>
        c.projectId && pids.includes(c.projectId) ? { ...c, projectId: null } : c,
      ),
    }))
    if (pids.includes(picked)) setPicked(INBOX)
  }

  const addProject = (areaId: string, name: string, open = true) => {
    const trimmed = name.trim()
    if (!trimmed) return
    const id = uid()
    setDb((d) => ({
      ...d,
      projects: [...d.projects, { id, areaId, name: trimmed, cadence: 7 }],
    }))
    if (open) {
      setPicked(id)
      setView('tree')
    }
  }

  const renameProject = (id: string, name: string) =>
    setDb((d) => ({
      ...d,
      projects: d.projects.map((p) => (p.id === id ? { ...p, name } : p)),
    }))

  const removeProject = (id: string) => {
    const p = db.projects.find((x) => x.id === id)
    if (!p) return
    pushUndo('已删除项目，卡片已进收件箱')
    setDb((d) => ({
      ...d,
      projects: d.projects.filter((x) => x.id !== id),
      cards: d.cards.map((c) =>
        c.projectId === id ? { ...c, projectId: null } : c,
      ),
    }))
    if (picked === id) setPicked(INBOX)
  }

  const promote = (m: Material) => {
    const card: Card = {
      id: uid(),
      title: m.text.slice(0, 24) + (m.text.length > 24 ? '…' : ''),
      note: m.text,
      state: 'backlog',
      projectId: m.from ?? null,
      nextTouch: addDays(7),
      spent: '',
      createdAt: today(),
      touchedAt: null,
    }
    setDb((d) => ({ ...d, cards: [card, ...d.cards] }))
    setCardId(card.id)
    setView('tree')
    setPicked(m.from ?? INBOX)
  }

  /* ── 键盘：命令面板 / j k 移动 ── */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      const typing =
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((v) => !v)
        return
      }
      if (typing) return
      if (e.key === 'j' || e.key === 'k') {
        const idx = navCards.findIndex((c) => c.id === cardId)
        const next =
          e.key === 'j'
            ? Math.min(idx + 1, navCards.length - 1)
            : Math.max(idx - 1, 0)
        const target = navCards[idx < 0 ? 0 : next]
        if (target) {
          setCardId(target.id)
          if (narrow) setOverlay(true)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navCards, cardId, narrow])

  /* ── 分栏拖动 ── */
  const dragging = useRef(false)
  useEffect(() => {
    const move = (e: MouseEvent) => {
      if (!dragging.current) return
      const w = window.innerWidth - e.clientX
      setNoteW(Math.max(360, Math.min(w, window.innerWidth - 640)))
    }
    const up = () => {
      dragging.current = false
      document.body.style.cursor = ''
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
    }
  }, [])

  /* ── 命令面板 ── */
  const cmds: Cmd[] = [
    { id: 'v-today', label: '跳到 今天', hint: '视图', run: () => setView('today') },
    { id: 'v-tree', label: '跳到 骨架', hint: '视图', run: () => setView('tree') },
    { id: 'v-arch', label: '跳到 档案', hint: '视图', run: () => setView('archive') },
    { id: 'v-mat', label: '跳到 素材', hint: '视图', run: () => setView('materials') },
    { id: 'v-set', label: '跳到 设置', hint: '视图', run: () => setView('settings') },
    {
      id: 't-night',
      label: bright === 'night' ? '切到 夜读档' : '切到 深夜档',
      hint: '亮度',
      run: () => setBright((b) => (b === 'night' ? 'read' : 'night')),
    },
    {
      id: 't-paper',
      label: paper ? '关闭 纸色阅读模式' : '打开 纸色阅读模式',
      hint: '手记',
      run: () => setPaper((p) => !p),
    },
    ...db.projects.map((p) => ({
      id: 'p-' + p.id,
      label: p.name,
      hint: '项目',
      run: () => {
        setPicked(p.id)
        setView('tree')
      },
    })),
  ]

  const color = areaColorOf(db, selected?.projectId ?? (picked === INBOX ? null : picked))

  /* ── 中栏 ── */
  const Center = () => {
    if (view === 'settings') return <Settings />
    if (view === 'materials') return <Materials />
    if (view === 'archive') return <Archive />
    if (view === 'today') return <Today />
    return <Flow />
  }

  const Flow = () => {
    const isInbox = picked === INBOX
    const open = projectCards.filter(
      (c) => c.state !== 'done' && c.state !== 'archived',
    ).length
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="px-6 pb-3 pt-3">
          <div className="flex items-baseline gap-2">
            <span
              className="h-3.5 w-[2px] translate-y-[1px]"
              style={{ background: color }}
            />
            <h1 className="min-w-0 truncate font-serif text-[20px] font-semibold leading-[1.3] text-ink">
              {isInbox ? '收件箱' : curProject?.name}
            </h1>
            <span className="hidden min-w-0 truncate text-[11px] text-ink3 sm:inline">
              {isInbox
                ? '可永远不归类'
                : `${curArea?.name ?? ''} · 每 ${curProject?.cadence} 天一碰`}
            </span>
            <span className="ml-auto font-mono text-[11px] text-ink3">
              {open} 张未结
            </span>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-16">
          {projectCards.length === 0 && (
            <p className="pt-10 text-[12px] leading-[1.8] text-ink3">
              这里还空着。上方输入框写一行就会落成一张卡片。
            </p>
          )}
          <div className="flex flex-col gap-2">
            {projectCards.map((c) => (
              <CardBox key={c.id} card={c} />
            ))}
          </div>
        </div>
      </div>
    )
  }

  const CardBox = ({ card }: { card: Card }) => {
    const isSel = card.id === cardId
    const dead = card.state === 'done' || card.state === 'archived'
    const excerpt = card.note.split('\n').filter((l) => l.trim())[0] ?? ''
    return (
      <button
        onClick={() => {
          setCardId(card.id)
          if (narrow) setOverlay(true)
        }}
        className={`group relative w-full rounded-[6px] border pl-[15px] pr-[14px] py-[10px] text-left transition-colors ${
          isSel
            ? 'border-line2 bg-surface sel-ring'
            : 'border-line bg-surface/70 card-hover'
        }`}
      >
        <span
          className="absolute left-[6px] top-[12px] bottom-[12px] w-[2px] rounded-full"
          style={{
            background: card.state === 'stalled' ? COLOR_HEX.plain : color,
            opacity: card.state === 'stalled' ? 0.5 : 1,
          }}
        />
        <div className="flex items-baseline gap-2">
          <span
            className={`text-[15px] font-medium leading-[1.4] ${
              dead ? 'text-ink3' : 'text-ink'
            } ${dead ? 'group-hover:line-through' : ''}`}
          >
            {card.title}
          </span>
          <span className="ml-auto shrink-0 text-[11px] text-ink3">
            {humanDate(card.nextTouch)}
          </span>
        </div>
        {excerpt && (
          <p className="mt-1 line-clamp-2 text-[13px] leading-[1.6] text-ink2 opacity-80">
            {excerpt}
          </p>
        )}
        <div className="mt-1.5 flex items-center gap-1.5">
          <span className="pill">{STATE_LABEL[card.state]}</span>
          {card.spent && <span className="pill">~{card.spent}</span>}
          <span className="text-[11px] text-ink3">
            {card.touchedAt ? `最近触碰 ${humanDate(card.touchedAt)}` : '还没开始'}
          </span>
        </div>
      </button>
    )
  }

  const Row = ({ card, dense }: { card: Card; dense?: boolean }) => {
    const dead = card.state === 'done' || card.state === 'archived'
    const c = areaColorOf(db, card.projectId)
    return (
      <button
        onClick={() => {
          setCardId(card.id)
          if (narrow) setOverlay(true)
        }}
        className={`group flex w-full items-center gap-2.5 overflow-hidden border-b border-line px-3 text-left ${
          dense ? 'h-7' : 'h-8'
        } ${card.id === cardId ? 'bg-surface' : 'hover:bg-surface/60'}`}
      >
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-[1px]"
          style={{ background: c, opacity: card.state === 'stalled' ? 0.45 : 1 }}
        />
        <span
          className={`truncate text-[13px] ${
            dead ? 'text-ink3 group-hover:line-through' : 'text-ink'
          }`}
        >
          {card.title}
        </span>
        {card.state === 'stalled' && (
          <span className="shrink-0 text-[10px] text-ink3 opacity-70">停滞</span>
        )}
        <span className="ml-auto hidden max-w-[36%] shrink-0 truncate pl-2 font-mono text-[11px] text-ink3 sm:block">
          {card.projectId
            ? db.projects.find((p) => p.id === card.projectId)?.name
            : '收件箱'}
        </span>
        <span className="ml-auto w-[56px] shrink-0 text-right font-mono text-[11px] text-ink3 sm:ml-0 sm:w-[62px]">
          {humanDate(card.nextTouch)}
        </span>
      </button>
    )
  }

  const Today = () => (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-6 pb-2 pt-3">
        <div className="flex items-baseline gap-2">
          <h1 className="shrink-0 whitespace-nowrap font-serif text-[20px] font-semibold leading-[1.3] text-ink">今天</h1>
          <span className="hidden min-w-0 truncate text-[11px] text-ink3 sm:inline">
            到日子了才出现；没碰就静默顺延，不记欠账
          </span>
          <span className="ml-auto shrink-0 font-mono text-[11px] text-ink3">
            {todayCards.length} 张
          </span>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-16">
        {todayCards.length === 0 ? (
          <div className="px-6 pt-10">
            <p className="text-[13px] leading-[1.9] text-ink2">今天没有该碰的。</p>
            <p className="text-[12px] leading-[1.9] text-ink3">
              这不是清零，只是还没到日子。可以去骨架里翻翻。
            </p>
          </div>
        ) : (
          todayCards.map((c) => <Row key={c.id} card={c} />)
        )}
      </div>
    </div>
  )

  const Archive = () => {
    const done = archived.filter((c) => c.state === 'done')
    const sealed = archived.filter((c) => c.state === 'archived')
    return (
      <div className="flex min-h-0 flex-1 flex-col bg-arch">
        <div className="px-6 pb-2 pt-3">
          <div className="flex items-baseline gap-2">
            <h1 className="shrink-0 whitespace-nowrap font-serif text-[20px] font-semibold leading-[1.3] text-ink">档案</h1>
            <span className="hidden text-[11px] text-ink3 sm:inline">完成的不消失，只是搬了家</span>
            <span className="ml-auto font-mono text-[11px] text-ink3">
              {done.length} 完成 · {sealed.length} 封存
            </span>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pb-16">
          <Section title="完成" cards={done} />
          <Section title="封存" cards={sealed} />
        </div>
      </div>
    )
  }

  const Section = ({ title, cards }: { title: string; cards: Card[] }) => (
    <div className="mb-4">
      <div className="px-3 py-1.5 text-[10px] tracking-[0.12em] text-ink3">
        {title}
      </div>
      {cards.length === 0 ? (
        <p className="px-3 pb-2 text-[12px] text-ink3 opacity-60">空的</p>
      ) : (
        cards.map((c) => <Row key={c.id} card={c} dense />)
      )}
    </div>
  )

  const Materials = () => {
    const text = matDraft
    const setText = setMatDraft
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="px-6 pb-3 pt-3">
          <div className="flex items-baseline gap-2">
            <h1 className="shrink-0 whitespace-nowrap font-serif text-[20px] font-semibold leading-[1.3] text-ink">碎片</h1>
            <span className="hidden min-w-0 truncate text-[11px] text-ink3 sm:inline">
              随手记一句，想做了再提升成任务
            </span>
            <span className="ml-auto font-mono text-[11px] text-ink3">
              {db.materials.length} 条
            </span>
          </div>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!text.trim()) return
            setDb((d) => ({
              ...d,
              materials: [
                { id: uid(), text: text.trim(), createdAt: today() },
                ...d.materials,
              ],
            }))
            setText('')
          }}
          className="mx-6 mb-3 flex items-center gap-2 border border-line bg-flow px-3 py-2"
        >
          <Icon name="quill" size={14} className="text-ink3" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="一句灵感、要查的资料、链接…"
            className="min-w-0 flex-1 text-[13px] text-ink placeholder:text-ink3"
          />
          <span className="pill hidden shrink-0 sm:inline-flex">⏎</span>
        </form>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-16">
          {db.materials.map((m) => (
            <div
              key={m.id}
              className="group mb-2 border border-line bg-flow px-3 py-2.5"
            >
              <p className="text-[13px] leading-[1.75] text-ink2">{m.text}</p>
              <div className="mt-1.5 flex items-center gap-2">
                {m.from && (
                  <span className="pill shrink-0">
                    {db.projects.find((p) => p.id === m.from)?.name}
                  </span>
                )}
                <span className="shrink-0 text-[11px] text-ink3">
                  {m.createdAt}
                </span>
                <div className="ml-auto flex shrink-0 items-center gap-3">
                  <button
                    onClick={() => promote(m)}
                    className="text-[11px] text-ink3 underline decoration-line2 underline-offset-2 transition-opacity hover:text-ink sm:opacity-60 sm:group-hover:opacity-100"
                  >
                    提升为任务
                  </button>
                  <button
                    onClick={() => removeMaterial(m)}
                    title="删除这条碎片"
                    className="text-[11px] text-ink3 underline decoration-line2 underline-offset-2 transition-opacity hover:text-ink sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    删除
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  const Settings = () => {
    const exportJSON = () => {
      const blob = new Blob([JSON.stringify(db, null, 2)], {
        type: 'application/json',
      })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `nightdesk-${today()}.json`
      a.click()
      URL.revokeObjectURL(a.href)
    }
    const importJSON = (f: File) => {
      const r = new FileReader()
      r.onload = () => {
        try {
          const parsed = JSON.parse(String(r.result)) as DB
          if (parsed.cards && parsed.areas) setDb(parsed)
        } catch {
          /* 静默失败，不弹窗 */
        }
      }
      r.readAsText(f)
    }
    const row =
      'flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line py-3'
    const lbl = 'w-full shrink-0 text-[12px] text-ink3 sm:w-[96px]'
    const hint =
      'w-full text-[11px] leading-[1.6] text-ink3 sm:ml-auto sm:w-auto'
    return (
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-16">
        <div className="pb-2 pt-3">
          <h1 className="font-serif text-[20px] font-semibold leading-[1.3] text-ink">
            设置
          </h1>
          <p className="mt-1 text-[11px] leading-[1.7] text-ink3">
            四套主题、两档亮度，都是手动切，不跟系统。删除都在 5 秒内可撤销。
          </p>
        </div>
        <div className="max-w-[560px]">
          <div className={row}>
            <span className={lbl}>主题</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {THEME_ORDER.map((t) => (
                <button
                  key={t}
                  onClick={() => setTheme(t)}
                  className={`pill ${theme === t ? 'border-ink2 text-ink' : 'hover:text-ink2'}`}
                >
                  {THEME_LABEL[t]}
                </button>
              ))}
            </div>
            <span className={hint}>换底色不改布局</span>
          </div>

          <div className={row}>
            <span className={lbl}>亮度档</span>
            <div className="flex items-center gap-1.5">
              {(['night', 'read'] as const).map((b) => (
                <button
                  key={b}
                  onClick={() => setBright(b)}
                  className={`pill ${bright === b ? 'border-ink2 text-ink' : ''}`}
                >
                  {b === 'night' ? '深夜档' : '夜读档'}
                </button>
              ))}
            </div>
            <span className={hint}>夜读档整体上抬约 8%</span>
          </div>

          <div className={row}>
            <span className={lbl}>备注纸色</span>
            <button
              onClick={() => setPaper((p) => !p)}
              className={`pill ${paper ? 'border-ink2 text-ink' : ''}`}
            >
              {paper ? '开' : '关'}
            </button>
            <span className={hint}>只作用于备注栏</span>
          </div>

          <div className={row}>
            <span className={lbl}>数据</span>
            <div className="flex items-center gap-1.5">
              <button onClick={exportJSON} className="pill hover:text-ink">
                导出 JSON
              </button>
              <label className="pill cursor-pointer hover:text-ink">
                导入 JSON
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) =>
                    e.target.files?.[0] && importJSON(e.target.files[0])
                  }
                />
              </label>
            </div>
            <span className={hint}>只存本地，不联网</span>
          </div>

          <div className={`${row} border-b-0`}>
            <span className={lbl}>重置</span>
            <button
              onClick={() => {
                setDb(seed())
                setCardId(null)
                setView('today')
              }}
              className="pill hover:text-ink"
            >
              恢复示例数据
            </button>
          </div>

          <div className="border-b border-line py-3">
            <div className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="shrink-0 text-[12px] text-ink3">骨架</span>
              <span className="text-[11px] leading-[1.6] text-ink3">
                名字直接点着改；删项目不动卡片；删领域连项目一起删，卡片落进收件箱
              </span>
            </div>

            <div className="space-y-2">
              {db.areas.map((area) => {
                const ps = db.projects.filter((p) => p.areaId === area.id)
                return (
                  <div
                    key={area.id}
                    className="border border-line bg-flow px-2 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <div className="flex shrink-0 items-center gap-1">
                        {AREA_COLORS.map((c) => (
                          <button
                            key={c}
                            title="换这个领域的色"
                            onClick={() => setAreaColor(area.id, c)}
                            className={`h-2.5 w-2.5 rounded-[1px] transition-opacity ${
                              area.color === c
                                ? 'ring-1 ring-ink2 ring-offset-1 ring-offset-flow'
                                : 'opacity-40 hover:opacity-100'
                            }`}
                            style={{ background: `var(--c-${c})` }}
                          />
                        ))}
                      </div>
                      <input
                        value={area.name}
                        onChange={(e) => renameArea(area.id, e.target.value)}
                        title="点着就能改"
                        className="min-w-0 flex-1 border-b border-transparent text-[12px] text-ink hover:border-line2 focus:border-ink3"
                      />
                      <button
                        onClick={() => removeArea(area.id)}
                        className="pill shrink-0 hover:text-ink"
                      >
                        删除
                      </button>
                    </div>

                    <div className="mt-1.5 space-y-1 pl-0.5">
                      {ps.map((pj) => (
                        <div key={pj.id} className="flex items-center gap-2">
                          <input
                            value={pj.name}
                            onChange={(e) =>
                              renameProject(pj.id, e.target.value)
                            }
                            title="点着就能改"
                            className="min-w-0 flex-1 border-b border-transparent text-[12px] text-ink2 hover:border-line2 focus:border-ink3"
                          />
                          <button
                            onClick={() => removeProject(pj.id)}
                            className="pill shrink-0 hover:text-ink"
                          >
                            删除
                          </button>
                        </div>
                      ))}
                      <input
                        placeholder="+ 项目名，回车添加"
                        onKeyDown={(e) => {
                          if (e.key !== 'Enter') return
                          addProject(area.id, e.currentTarget.value, false)
                          e.currentTarget.value = ''
                        }}
                        className="w-full text-[12px] text-ink2 placeholder:text-ink3"
                      />
                    </div>
                  </div>
                )
              })}
            </div>

            <input
              placeholder="+ 领域名，回车添加"
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return
                addArea(e.currentTarget.value)
                e.currentTarget.value = ''
              }}
              className="mt-2 w-full border-b border-line py-1.5 text-[12px] text-ink2 placeholder:text-ink3 focus:border-line2"
            />
          </div>

          <div className="py-4">
            <p className="mb-2 text-[10px] tracking-[0.12em] text-ink3">
              快捷键
            </p>
            <div className="grid grid-cols-1 gap-y-2 text-[12px] text-ink2 sm:grid-cols-2">
              {[
                ['⌘K / Ctrl K', '命令面板'],
                ['J / K', '下一张 / 上一张'],
                ['⏎', '录入框里落成卡片'],
                ['拖动竖条', '中栏与备注的宽度'],
              ].map(([k, v]) => (
                <div key={k} className="flex min-w-0 items-center gap-2">
                  <span className="pill shrink-0 font-mono">{k}</span>
                  <span className="min-w-0 truncate text-ink2">{v}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="pb-8 text-[11px] leading-[1.9] text-ink3">
            夜案 NightDesk · 暗色版原型。
            <br />
            骨架固定三层加一个收件箱；内容零必填；停滞是合法状态；不记欠账。
          </p>
        </div>
      </div>
    )
  }

  /* ── 面包屑上的一行录入 ── */
  const [draft, setDraft] = useState('')
  const preview = draft.trim() ? parseQuickAdd(draft, db) : null
  const curCtxProject = view === 'tree' ? db.projects.find((x) => x.id === picked) ?? null : null
  const previewTarget = (() => {
    if (preview?.projectName) return { name: preview.projectName, where: '项目' }
    if (curCtxProject) return { name: curCtxProject.name, where: '当前' }
    if (preview) return { name: '收件箱', where: '' }
    return { name: '', where: '' }
  })()

  return (
    <div className="flex h-full flex-col overflow-hidden bg-canvas text-ink">
      <div className="flex min-h-0 flex-1">
        <ActivityBar
          view={view}
          onChange={(v) => {
            setView(v)
            if (narrow && v === 'tree') setDrawer(true)
          }}
        />

        {/* 骨架栏 */}
        {!narrow && (
          <div className="w-[240px] shrink-0 border-r border-line">
            <Skeleton
              db={db}
              selected={picked}
              collapsed={collapsed}
              onDeleteProject={removeProject}
              onAddProject={addProject}
              onAddArea={addArea}
              onRemoveArea={removeArea}
              onRenameArea={renameArea}
              onRenameProject={renameProject}
              onToggle={(id) =>
                setCollapsed((c) => ({ ...c, [id]: !c[id] }))
              }
              onSelect={(t) => {
                setPicked(t)
                setView('tree')
              }}
            />
          </div>
        )}
        {narrow && drawer && (
          <div
            className="fade-in fixed inset-0 z-40 flex bg-black/40"
            onClick={() => setDrawer(false)}
          >
            <div
              className="w-[240px] border-r border-line bg-bar"
              onClick={(e) => e.stopPropagation()}
            >
              <Skeleton
                db={db}
                selected={picked}
                collapsed={collapsed}
                onDeleteProject={removeProject}
                onAddProject={addProject}
                onAddArea={addArea}
                onRemoveArea={removeArea}
                onRenameArea={renameArea}
                onRenameProject={renameProject}
                onToggle={(id) =>
                  setCollapsed((c) => ({ ...c, [id]: !c[id] }))
                }
                onSelect={(t) => {
                  setPicked(t)
                  setView('tree')
                  setDrawer(false)
                }}
              />
            </div>
          </div>
        )}

        {/* 中栏 */}
        <div className="flex min-w-0 flex-1 flex-col bg-flow">
          {/* 面包屑 36px */}
          <div className="flex h-9 shrink-0 items-center gap-2 border-b border-line px-3">
            {narrow && (
              <button
                onClick={() => setDrawer(true)}
                className="text-ink3 hover:text-ink"
              >
                <Icon name="tree" size={16} />
              </button>
            )}
            <span className="min-w-0 truncate font-mono text-[11px] text-ink3">
              {view === 'tree' ? (
                <>
                  {curArea?.name ?? '收件箱'}
                  <span className="mx-1 opacity-50">/</span>
                  {picked === INBOX ? '收件箱' : curProject?.name ?? '—'}
                  <span className="mx-1 opacity-50">/</span>
                  {VIEW_LABEL[view]}
                </>
              ) : (
                <>
                  全部<span className="mx-1 opacity-50">/</span>
                  {VIEW_LABEL[view]}
                </>
              )}
            </span>
            <button
              onClick={() => setPalette(true)}
              className="ml-auto text-ink3 hover:text-ink"
              title="命令面板 ⌘K"
            >
              <Icon name="search" size={14} />
            </button>
          </div>

          {/* 一行录入 */}
          {(view === 'today' || view === 'tree') && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                addCard(draft)
                setDraft('')
              }}
              className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-3"
            >
              <span className="text-ink3">
                <Icon name="plus" size={14} />
              </span>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  curCtxProject
                    ? `一行录入：落到「${curCtxProject.name}」，@别的项 换目标`
                    : '一行录入：第三章开头 @夜行记 ~45m ?下周三'
                }
                className="min-w-0 flex-1 text-[13px] text-ink placeholder:text-ink3"
              />
              {preview && (
                <span className="hidden shrink-0 items-center gap-1.5 text-[11px] text-ink3 sm:flex">
                  <span className="pill">
                    {previewTarget.where === '当前' ? '↓ ' : ''}
                    {previewTarget.name}
                  </span>
                  {preview.nextTouch && (
                    <span className="pill">{humanDate(preview.nextTouch)}</span>
                  )}
                  <span className="font-mono opacity-50">⏎</span>
                </span>
              )}
            </form>
          )}

          <Center />
        </div>

        {/* 手记栏 */}
        {!narrow && (
          <>
            <div
              onMouseDown={() => {
                dragging.current = true
                document.body.style.cursor = 'col-resize'
              }}
              className="w-[4px] shrink-0 cursor-col-resize bg-canvas hover:bg-line2"
            />
            <div
              className="shrink-0 border-l border-line"
              style={{ width: noteW }}
            >
              <NotePane
                card={selected}
                color={color}
                paper={paper}
                onTogglePaper={() => setPaper((p) => !p)}
                onPatch={(p) => selected && patch(selected.id, p)}
                onDelete={() => selected && removeCard(selected)}
              />
            </div>
          </>
        )}
      </div>

      {/* 窄屏手记浮层 */}
      {narrow && overlay && selected && (
        <div
          className="fade-in fixed inset-0 z-50 flex flex-col bg-canvas"
          style={{
            paddingTop: 'env(safe-area-inset-top)',
            paddingBottom: 'env(safe-area-inset-bottom)',
          }}
        >
          <NotePane
            card={selected}
            color={color}
            paper={paper}
            onTogglePaper={() => setPaper((p) => !p)}
            onPatch={(p) => patch(selected.id, p)}
            onClose={() => setOverlay(false)}
            onDelete={() => {
              setOverlay(false)
              removeCard(selected)
            }}
          />
        </div>
      )}

      {undo && (
        <div className="fade-in fixed bottom-[34px] left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-[2px] border border-line2 bg-float px-3 py-2 shadow-[0_4px_16px_rgba(0,0,0,0.35)]">
          <span className="whitespace-nowrap text-[12px] text-ink2">
            {undo.label}
          </span>
          <button
            onClick={undoRemove}
            className="pill shrink-0 border-ink2 text-ink hover:bg-surface"
          >
            撤销
          </button>
        </div>
      )}

      <StatusBar
        project={
          view === 'tree'
            ? picked === INBOX
              ? '收件箱'
              : curProject?.name ?? '未选择'
            : `全部 · ${VIEW_LABEL[view]}`
        }
        nextTouch={humanDate(selected?.nextTouch ?? null)}
        chars={(selected?.note ?? '').replace(/\s/g, '').length}
        savedAt={savedAt}
        bright={bright}
        theme={THEME_LABEL[theme]}
        paper={paper}
      />

      <Palette open={palette} cmds={cmds} onClose={() => setPalette(false)} />
    </div>
  )
}
